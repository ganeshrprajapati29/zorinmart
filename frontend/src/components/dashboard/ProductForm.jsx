import { ListingDetails, PhotoPicker } from './ListingDetails';
import { cleanListing, emptyListing, listingErrors, listingMainPrice } from './listingDetailsData';
import { formFor, useListingForms } from './listingFormFields';
import { useRef, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ImagePlus, Loader2, Plus, Star, Trash2, X } from 'lucide-react';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useQuery } from '@tanstack/react-query';
import { useCategories } from '@/hooks/useCatalog';
import { catalogKeys, catalogService } from '@/services/catalog';
import { UNITS } from '@/lib/constants';
import { sellerProductsService, uploadService } from '@/services/platform';
import { cn } from '@/lib/formatters';

const CURRENCIES = [['INR', '₹ INR — Indian rupee'], ['CNY', '¥ CNY — Chinese yuan'], ['USD', '$ USD — US dollar'], ['EUR', '€ EUR — Euro'], ['AED', 'AED — UAE dirham'], ['GBP', '£ GBP — British pound'], ['JPY', '¥ JPY — Japanese yen']];

const schema = z.object({
  title: z.string().trim().min(5, 'Use at least 5 characters').max(160),
  categoryId: z.string().min(1, 'Choose a category'),
  subcategoryId: z.string().optional(),
  childCategoryId: z.string().optional(),
  brandId: z.string().optional(),
  productType: z.string().trim().max(80).optional(),
  variants: z.array(z.object({ name: z.string().trim().max(120), sku: z.string().trim().max(60).optional(), price: z.union([z.literal(''), z.coerce.number().min(1).max(100_000_000)]), moq: z.union([z.literal(''), z.coerce.number().int().min(1)]).optional(), warranty: z.string().trim().max(120).optional(), images: z.array(z.string()).max(6).optional() })).max(30),
  shortDescription: z.string().trim().max(300).optional(),
  description: z.string().trim().max(8000).optional(),
  price: z.union([z.literal(''), z.coerce.number().min(1, 'Price must be positive').max(100_000_000)]).optional(),
  priceUnit: z.string().min(1),
  currency: z.string().min(3).max(3),
  moq: z.coerce.number().int().min(1, 'Minimum 1').max(1_000_000),
  moqUnit: z.string().min(1),
  tags: z.string().max(400).optional(),
  specifications: z.array(z.object({ label: z.string().trim().max(60), value: z.string().trim().max(160) })).max(30),
  sellerId: z.string().optional(),
  isFeatured: z.boolean().optional(),
});

/** Converts an API product row into form defaults. */
function productToForm(p) {
  return {
    title: p?.title || '',
    categoryId: p?.categoryId ? String(p.categoryId) : '',
    subcategoryId: p?.subcategoryId ? String(p.subcategoryId) : '',
    childCategoryId: p?.childCategoryId ? String(p.childCategoryId) : '',
    brandId: p?.brandId ? String(p.brandId) : '',
    productType: p?.productType || '',
    variants: (p?.variants || []).map((v) => ({ name: v.name, sku: v.sku || '', price: v.price ?? '', moq: v.moq ?? '', warranty: v.warranty || '', images: v.images || [] })),
    shortDescription: p?.shortDescription || '',
    description: p?.description || '',
    price: p?.priceMinor ? p.priceMinor / 100 : '',
    priceUnit: p?.priceUnit || 'Piece',
    currency: p?.currency || 'INR',
    moq: p?.moq || 1,
    moqUnit: p?.moqUnit || 'Piece',
    tags: (p?.tags || []).join(', '),
    specifications: p?.specifications?.length ? p.specifications : [{ label: '', value: '' }],
    sellerId: p?.seller?.id ? String(p.seller.id) : '',
    isFeatured: !!p?.isFeatured,
  };
}

/**
 * Product editor shared by sellers and admins.
 * `sellers` (admin only) renders a seller picker; `onSubmit(payload)` receives the API body.
 * The form mounts only once categories and brands are loaded: the selects are uncontrolled, so a
 * product opened straight from a link showed "Choose category" (and no EV battery-variant form)
 * when its options arrived after the form (Nov 2026).
 */
export function ProductForm(props) {
  const cats = useCategories();
  const brands = useQuery({ queryKey: catalogKeys.brands, queryFn: catalogService.brands, staleTime: 10 * 60_000 });
  if (cats.isPending || brands.isPending) {
    return <div className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white p-8 text-sm text-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> Loading form…</div>;
  }
  return <ProductFormBody {...props} />;
}

function ProductFormBody({ initial, onSubmit, submitLabel = 'Save product', sellers, note, uploader = uploadService.images, parsePackingList = sellerProductsService.packingList }) {
  const { data: categories = [] } = useCategories();
  const [listing, setListing] = useState(initial?.listingDetails || emptyListing());
  const [listingErrs, setListingErrs] = useState({});
  const { data: formConfig } = useListingForms();
  const [images, setImages] = useState(initial?.images || []);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState('');
  const fileRef = useRef(null);
  const { register, control, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(sellers ? schema.extend({ sellerId: z.string().min(1, 'Choose the seller') }) : schema),
    defaultValues: productToForm(initial),
  });
  const specs = useFieldArray({ control, name: 'specifications' });
  const variants = useFieldArray({ control, name: 'variants' });
  const categoryId = useWatch({ control, name: 'categoryId' });
  const variantValues = useWatch({ control, name: 'variants' }) || [];
  const subcategoryId = useWatch({ control, name: 'subcategoryId' });
  const subcategories = categories.find((c) => String(c._id || c.id) === categoryId)?.children || [];
  const childCategories = subcategories.find((c) => String(c._id || c.id) === subcategoryId)?.children || [];
  const { data: brands = [] } = useQuery({ queryKey: catalogKeys.brands, queryFn: catalogService.brands, staleTime: 10 * 60_000 });

  const addFiles = async (fileList) => {
    const files = [...fileList].slice(0, 8 - images.length);
    if (!files.length) return;
    setUploading(true);
    setImageError('');
    try {
      const urls = await uploader(files);
      setImages((prev) => [...prev, ...urls.map((url) => ({ url }))]);
    } catch (e) {
      setImageError(e.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const submit = async (v) => {
    if (!images.length) {
      setImageError('Add at least one product photo');
      return;
    }
    const check = listingErrors(listing, formFor(formConfig, listing.category));
    setListingErrs(check.errors);
    if (check.missing.length) {
      toast.error(`Fill the required fields: ${check.missing.slice(0, 6).join(', ')}${check.missing.length > 6 ? ` and ${check.missing.length - 6} more` : ''}`);
      document.getElementById('listing-details')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const mainPrice = v.price === '' || v.price == null ? listingMainPrice(listing) : v.price;
    const payload = {
      listingDetails: cleanListing(listing),
      title: v.title,
      categoryId: v.categoryId,
      subcategoryId: v.subcategoryId || '',
      childCategoryId: v.childCategoryId || '',
      brandId: v.brandId || '',
      productType: v.productType || '',
      variants: v.variants.filter((x) => x.name && x.price !== '').map((x) => ({ name: x.name, sku: x.sku || '', price: Number(x.price), moq: x.moq === '' || x.moq == null ? '' : Number(x.moq), warranty: x.warranty || '', images: x.images || [] })),
      shortDescription: v.shortDescription || '',
      description: v.description || '',
      price: mainPrice === '' ? '' : mainPrice,
      priceUnit: v.priceUnit,
      currency: v.currency,
      moq: v.moq,
      moqUnit: v.moqUnit,
      tags: (v.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 15),
      specifications: v.specifications.filter((s) => s.label && s.value),
      images: images.map((i) => ({ url: i.url, alt: v.title })),
      ...(sellers ? { sellerId: v.sellerId, isFeatured: !!v.isFeatured } : {}),
    };
    try {
      await onSubmit(payload);
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="space-y-6">
      {note && <p className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-navy-800">{note}</p>}

      <section className="card p-5">
        <h2 className="text-base font-bold text-navy-800">Photos</h2>
        <p className="mt-0.5 text-xs text-muted">Real product photos on a plain background work best. The first photo is the cover. JPG, PNG, WEBP or HEIC up to 8 MB each, max 8.</p>
        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {images.map((img, i) => (
            <div key={img.url} className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-gray-50">
              <img src={img.url} alt="" className="size-full object-cover" />
              {i === 0 && <span className="absolute top-1.5 left-1.5 rounded bg-navy-800 px-1.5 py-0.5 text-[10px] font-bold text-white">Cover</span>}
              <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                {i > 0 ? (
                  <button type="button" onClick={() => setImages((p) => [p[i], ...p.filter((_, j) => j !== i)])} className="rounded-md bg-white/95 p-1.5 shadow" aria-label="Make cover photo"><Star className="size-3.5" /></button>
                ) : <span />}
                <button type="button" onClick={() => setImages((p) => p.filter((_, j) => j !== i))} className="rounded-md bg-white/95 p-1.5 text-red-600 shadow" aria-label="Remove photo"><X className="size-3.5" /></button>
              </div>
            </div>
          ))}
          {images.length < 8 && (
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="grid aspect-square place-items-center rounded-xl border-2 border-dashed border-line text-muted transition hover:border-cta hover:text-cta disabled:opacity-60">
              {uploading ? <Loader2 className="size-6 animate-spin" /> : <span className="flex flex-col items-center gap-1 text-xs font-semibold"><ImagePlus className="size-6" /> Add photos</span>}
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        {imageError && <p className="mt-2 text-xs font-medium text-red-600" role="alert">{imageError}</p>}
      </section>

      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="text-base font-bold text-navy-800 sm:col-span-2">Product details</h2>
        {sellers && (
          <Field label="Seller" required error={errors.sellerId?.message} className="sm:col-span-2">
            {(a) => (
              <Select {...a} {...register('sellerId')}>
                <option value="">Choose seller</option>
                {sellers.map((s) => <option key={s._id} value={s._id}>{s.publicName} — {s.city}</option>)}
              </Select>
            )}
          </Field>
        )}
        <Field label="Product title" required error={errors.title?.message} className="sm:col-span-2" hint="Brand + model + key spec, e.g. “Voltline 60V 30Ah Li-ion Scooter Battery”">
          {(a) => <Input {...a} {...register('title')} />}
        </Field>
        <Field label="Category" required error={errors.categoryId?.message}>
          {(a) => (
            <Select {...a} {...register('categoryId', { onChange: () => { setValue('subcategoryId', ''); setValue('childCategoryId', ''); } })}>
              <option value="">Choose category</option>
              {categories.map((c) => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Sub-category">
          {(a) => (
            <Select {...a} disabled={!subcategories.length} {...register('subcategoryId', { onChange: () => setValue('childCategoryId', '') })}>
              <option value="">{subcategories.length ? 'Choose sub-category' : '—'}</option>
              {subcategories.map((c) => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Child category" hint={childCategories.length ? undefined : 'Admin can add child categories under a sub-category'}>
          {(a) => (
            <Select {...a} disabled={!childCategories.length} {...register('childCategoryId')}>
              <option value="">{childCategories.length ? 'Choose child category' : '—'}</option>
              {childCategories.map((c) => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Brand">
          {(a) => (
            <Select {...a} {...register('brandId')}>
              <option value="">{brands.length ? 'Choose brand (optional)' : 'No brands yet'}</option>
              {brands.map((b) => <option key={b._id || b.id || b.slug} value={b._id || b.id}>{b.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Product type" className="sm:col-span-2" hint="e.g. Low speed, High speed, Passenger, Loader, Lithium, Lead-acid">
          {(a) => <><Input {...a} list="product-type-options" maxLength={80} {...register('productType')} /><datalist id="product-type-options">{['Low speed', 'High speed', 'Passenger', 'Loader', 'Lithium-ion', 'LFP', 'Lead-acid', 'Fast charger', 'Slow charger', 'Spare part', 'Accessory'].map((t) => <option key={t} value={t} />)}</datalist></>}
        </Field>
        <Field label="Price (₹)" error={errors.price?.message} hint="Leave empty for “Price on request”">{(a) => <Input {...a} inputMode="decimal" {...register('price')} />}</Field>
        <Field label="Price per">{(a) => <Select {...a} {...register('priceUnit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select>}</Field>
        <Field label="Currency" hint="Foreign suppliers (e.g. China) can list in their currency. Non-INR listings get enquiries / quotations instead of online checkout." className="sm:col-span-2">{(a) => <Select {...a} {...register('currency')}>{CURRENCIES.map(([c, l]) => <option key={c} value={c}>{l}</option>)}</Select>}</Field>
        <Field label="Minimum order quantity" required error={errors.moq?.message}>{(a) => <Input {...a} type="number" min={1} {...register('moq')} />}</Field>
        <Field label="MOQ unit">{(a) => <Select {...a} {...register('moqUnit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select>}</Field>
        <Field label="Short description" className="sm:col-span-2" error={errors.shortDescription?.message} hint="One or two lines shown in search results">{(a) => <Input {...a} maxLength={300} {...register('shortDescription')} />}</Field>
        <Field label="Full description" className="sm:col-span-2">{(a) => <Textarea {...a} rows={6} {...register('description')} />}</Field>
        <Field label="Search keywords" className="sm:col-span-2" hint="Comma separated, e.g. lfp battery, rickshaw battery">{(a) => <Input {...a} {...register('tags')} />}</Field>
        {sellers && (
          <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
            <input type="checkbox" className="size-4 accent-[var(--color-cta)]" {...register('isFeatured')} /> Feature on the homepage
          </label>
        )}
      </section>

      <section className="card p-5">
        <div className="flex items-center justify-between">
          <div><h2 className="text-base font-bold text-navy-800">Colours & variants</h2><p className="mt-0.5 text-xs text-muted">Colour, model or pack size with its own photos, price and warranty terms — buyers pick one on the product page and its photos are shown.</p></div>
          <Button type="button" variant="outline" size="sm" onClick={() => variants.append({ name: '', sku: '', price: '', moq: '', warranty: '', images: [] })} disabled={variants.fields.length >= 30}><Plus className="size-4" /> Add colour / variant</Button>
        </div>
        <div className="mt-3 space-y-2">
          {variants.fields.map((f, i) => (
            <div key={f.id} className="rounded-lg border border-line p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.6fr_1fr_1fr_0.8fr_1.4fr_auto]">
                <Input placeholder="e.g. Red · 60V 32Ah lead-acid" aria-label={`Variant ${i + 1} name`} {...register(`variants.${i}.name`)} />
                <Input placeholder="SKU (optional)" aria-label={`Variant ${i + 1} SKU`} {...register(`variants.${i}.sku`)} />
                <Input placeholder="₹ price" inputMode="decimal" aria-label={`Variant ${i + 1} price`} {...register(`variants.${i}.price`)} />
                <Input placeholder="MOQ" type="number" min={1} aria-label={`Variant ${i + 1} MOQ`} {...register(`variants.${i}.moq`)} />
                <Input placeholder="Warranty terms (e.g. 1 year)" maxLength={120} aria-label={`Variant ${i + 1} warranty terms`} {...register(`variants.${i}.warranty`)} />
                <button type="button" onClick={() => variants.remove(i)} className="rounded-lg px-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove variant"><Trash2 className="size-4" /></button>
              </div>
              <div className="mt-2"><PhotoPicker label="Photos of this colour / variant (optional)" value={variantValues[i]?.images || []} onChange={(list) => setValue(`variants.${i}.images`, list, { shouldDirty: true })} uploader={uploader} max={6} maxMb={8} /></div>
            </div>
          ))}
          {!variants.fields.length && <p className="text-sm text-muted">No variants — buyers buy at the main price.</p>}
        </div>
      </section>

      <div id="listing-details" className="scroll-mt-20"><ListingDetails value={listing} onChange={setListing} uploader={uploader} parsePackingList={parsePackingList} errors={listingErrs} /></div>

      <section className="card p-5">
        <div className="flex items-center justify-between">
          <div><h2 className="text-base font-bold text-navy-800">Extra specifications</h2><p className="mt-0.5 text-xs text-muted">Add any field you need — name and value — and remove it any time.</p></div>
          <Button type="button" variant="ghost" size="sm" onClick={() => specs.append({ label: '', value: '' })} disabled={specs.fields.length >= 30}><Plus className="size-4" /> Add row</Button>
        </div>
        <div className="mt-3 space-y-2">
          {specs.fields.map((f, i) => (
            <div key={f.id} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
              <Input placeholder="e.g. Range" aria-label={`Specification ${i + 1} name`} {...register(`specifications.${i}.label`)} />
              <Input placeholder="e.g. 120 km" aria-label={`Specification ${i + 1} value`} {...register(`specifications.${i}.value`)} />
              <button type="button" onClick={() => specs.remove(i)} className="rounded-lg px-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove row"><Trash2 className="size-4" /></button>
            </div>
          ))}
        </div>
      </section>

      <div className={cn('sticky bottom-0 -mx-4 flex justify-end gap-3 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border')}>
        <Button type="submit" size="lg" loading={isSubmitting || uploading}>{submitLabel}</Button>
      </div>
    </form>
  );
}
