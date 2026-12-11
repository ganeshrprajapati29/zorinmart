import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ExternalLink, FileSpreadsheet, ImagePlus, Loader2, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Navigation';
import { Button } from '@/components/ui/Button';
import { ProductForm } from '@/components/dashboard/ProductForm';
import { BulkPartsUpload } from '@/components/dashboard/BulkPartsUpload';
import { PageTitle, StatusPill } from '@/pages/buyer/BuyerPages';
import { sellerProductsService, uploadService } from '@/services/platform';
import { cn, formatDate, formatPrice } from '@/lib/formatters';

const FILTERS = [['', 'All'], ['published', 'Live'], ['submitted', 'In review'], ['rejected', 'Needs changes']];

export function SellerProducts() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [bulk, setBulk] = useState(false);
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['seller', 'products', status, page],
    queryFn: () => sellerProductsService.list({ status: status || undefined, page }),
    placeholderData: keepPreviousData,
  });

  const remove = async (p) => {
    if (!window.confirm(`Remove “${p.title}” from your catalogue?`)) return;
    try {
      await sellerProductsService.remove(p.id);
      toast.success('Product removed');
      qc.invalidateQueries({ queryKey: ['seller'] });
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <>
      <Seo title="My products" noindex />
      <PageTitle title="Products" description="New and edited products are reviewed by ZorinMart before they go live — usually within a few hours." action={<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setBulk(true)}><FileSpreadsheet className="size-4" /> Bulk upload spare parts</Button><Button to="/seller/products/new"><Plus className="size-4" /> Add product</Button></div>} />
      {bulk && <BulkPartsUpload send={sellerProductsService.bulkParts} downloadTemplate={sellerProductsService.partsTemplate} onClose={() => setBulk(false)} onDone={() => qc.invalidateQueries({ queryKey: ['seller'] })} />}
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map(([v, l]) => (
          <button key={v} type="button" onClick={() => { setStatus(v); setPage(1); }} className={cn('rounded-full border px-3.5 py-1.5 text-sm font-semibold', status === v ? 'border-navy-800 bg-navy-800 text-white' : 'border-line bg-white text-ink hover:border-navy-800')}>{l}</button>
        ))}
      </div>
      {isError ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <Skeleton className="h-64 rounded-xl" /> : !data.data.length ? (
        <EmptyState icon={Package} title="No products yet" description="Add your first product with real photos, price and MOQ. Buyers can then find and enquire about it." action={<Button to="/seller/products/new"><Plus className="size-4" /> Add product</Button>} />
      ) : (
        <>
          <div className="grid gap-3">
            {data.data.map((p) => (
              <div key={p.id} className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <img src={p.images[0]?.url} alt="" className="size-20 shrink-0 rounded-lg border border-line bg-gray-50 object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{p.title}</p>
                    <StatusPill value={p.status} />
                  </div>
                  <p className="mt-1 text-sm text-muted">{p.category?.name} · {p.priceMinor ? `${formatPrice(p.priceMinor)} / ${p.priceUnit}` : 'Price on request'} · MOQ {p.moq} {p.moqUnit} · Updated {formatDate(p.updatedAt)}</p>
                  {p.status === 'rejected' && p.moderationNote && <p className="mt-1 text-sm text-red-700">Reviewer note: {p.moderationNote}</p>}
                </div>
                <div className="flex gap-2">
                  {p.status === 'published' && <Button to={`/product/${p.slug}`} variant="outline" size="sm"><ExternalLink className="size-4" /> View</Button>}
                  <Button to={`/seller/products/${p.id}`} variant="outline" size="sm"><Pencil className="size-4" /> Edit</Button>
                  <Button variant="ghost" size="sm" onClick={() => remove(p)} aria-label={`Remove ${p.title}`}><Trash2 className="size-4 text-red-600" /></Button>
                </div>
              </div>
            ))}
          </div>
          <Pagination page={page} totalPages={data.meta.totalPages} onChange={setPage} className="mt-6" />
        </>
      )}
    </>
  );
}

export function SellerProductEditor() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({ queryKey: ['seller', 'product', id], queryFn: () => sellerProductsService.get(id), enabled: !isNew });
  if (!isNew && isError) return <ErrorState error={error} />;
  if (!isNew && isLoading) return <Skeleton className="h-96 rounded-xl" />;

  const save = async (payload) => {
    if (isNew) await sellerProductsService.create(payload);
    else await sellerProductsService.update(id, payload);
    toast.success(isNew ? 'Product submitted for review' : 'Changes submitted for review');
    qc.invalidateQueries({ queryKey: ['seller'] });
    navigate('/seller/products');
  };

  return (
    <>
      <Seo title={isNew ? 'Add product' : 'Edit product'} noindex />
      <PageTitle title={isNew ? 'Add product' : 'Edit product'} action={<Link to="/seller/products" className="text-sm font-semibold text-brand-blue hover:underline">Back to products</Link>} />
      <div className="max-w-4xl">
        <ProductForm initial={isNew ? null : data} onSubmit={save} submitLabel={isNew ? 'Submit for review' : 'Save & resubmit'} note={!isNew && data?.status === 'published' ? 'Saving changes sends this product back for a quick review; it stays visible to buyers only after approval.' : null} />
      </div>
    </>
  );
}

const profileSchema = z.object({
  publicName: z.string().trim().min(2).max(160),
  about: z.string().trim().max(4000).optional(),
  yearEstablished: z.union([z.literal(''), z.coerce.number().int().min(1900).max(new Date().getFullYear())]).optional(),
  employeeRange: z.string().optional(),
  gstin: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN')]).optional(),
});

export function SellerProfileEditor({ profile, onSaved }) {
  const [logo, setLogo] = useState(profile.logo || '');
  const [uploading, setUploading] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { publicName: profile.publicName, about: profile.about || '', yearEstablished: profile.yearEstablished || '', employeeRange: profile.employeeRange || '', gstin: '' },
  });

  const uploadLogo = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const [url] = await uploadService.images([file]);
      setLogo(url);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (v) => {
    try {
      await sellerProductsService.updateProfile({
        publicName: v.publicName,
        about: v.about,
        logo,
        yearEstablished: v.yearEstablished || undefined,
        employeeRange: v.employeeRange || undefined,
        gstin: v.gstin || undefined,
      });
      toast.success('Profile updated');
      onSaved?.();
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="card grid max-w-3xl gap-4 p-6 sm:grid-cols-2">
      <div className="flex items-center gap-4 sm:col-span-2">
        <div className="grid size-20 place-items-center overflow-hidden rounded-xl border border-line bg-gray-50">
          {logo ? <img src={logo} alt="Company logo" className="size-full object-contain" /> : <ImagePlus className="size-7 text-muted" aria-hidden />}
        </div>
        <label className="cursor-pointer text-sm font-semibold text-brand-blue hover:underline">
          {uploading ? <Loader2 className="inline size-4 animate-spin" /> : logo ? 'Change logo' : 'Upload logo'}
          <input type="file" accept="image/*" hidden onChange={(e) => uploadLogo(e.target.files?.[0])} />
        </label>
      </div>
      <Field label="Display name" required error={errors.publicName?.message}>{(a) => <Input {...a} {...register('publicName')} />}</Field>
      <Field label="Year established" error={errors.yearEstablished?.message}>{(a) => <Input {...a} type="number" {...register('yearEstablished')} />}</Field>
      <Field label="Team size">
        {(a) => (
          <Select {...a} {...register('employeeRange')}>
            <option value="">Select</option>
            {['1–10', '11–50', '51–100', '101–500', '500+'].map((r) => <option key={r}>{r}</option>)}
          </Select>
        )}
      </Field>
      <Field label={profile.gstinMasked ? `GSTIN (on file: ${profile.gstinMasked})` : 'GSTIN'} error={errors.gstin?.message} hint="Adding a GSTIN starts verification for the Verified badge">
        {(a) => <Input {...a} className="uppercase" maxLength={15} placeholder={profile.gstinMasked ? 'Enter only to replace' : ''} {...register('gstin')} />}
      </Field>
      <Field label="About your business" className="sm:col-span-2">{(a) => <Textarea {...a} rows={5} {...register('about')} />}</Field>
      <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}>Save profile</Button></div>
    </form>
  );
}

