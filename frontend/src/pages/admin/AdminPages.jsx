import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { BadgeCheck, Bell, CheckCircle2, ClipboardList, ExternalLink, Inbox, Landmark, Mail, MessageSquare, Package, Pencil, Plus, Search, Send, Star, Store, Trash2, Truck, Users, XCircle } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Navigation';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatCard } from '@/components/layout/DashboardLayout';
import { ProductForm } from '@/components/dashboard/ProductForm';
import { BulkPartsUpload } from '@/components/dashboard/BulkPartsUpload';
import { PageTitle, StatusPill } from '@/pages/buyer/BuyerPages';
import { LOAN_STATUS, TRANSPORT_STATUS, adminService, useFormOptions } from '@/services/platform';
import { useCategories } from '@/hooks/useCatalog';
import { adminApi, adminHttp } from '@/admin/adminApi';
import { RecordActions } from '@/admin/components/RecordEditor';
import { BUSINESS_TYPES, STATE_NAMES } from '@/lib/constants';
import { cn, formatDate, formatNumber, formatPrice } from '@/lib/formatters';

const when = (d) => formatDate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Shared list scaffolding: status tabs, search, pagination, loading/error/empty states. */
function useAdminList(resource, { defaultStatus = '', extra = {} } = {}) {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? defaultStatus;
  const page = Number(params.get('page') || 1);
  const q = params.get('q') || '';
  const query = useQuery({
    queryKey: ['admin', resource, status, page, q, extra],
    queryFn: () => adminService.list(resource, { status: status || undefined, page, q: q || undefined, ...extra }),
    placeholderData: keepPreviousData,
  });
  const set = (next) => setParams((prev) => {
    const p = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(next)) (v == null || (v === '' && k !== 'status') ? p.delete(k) : p.set(k, String(v)));
    if (!('page' in next)) p.delete('page');
    return p;
  });
  const totalPages = query.data?.meta?.totalPages;
  useEffect(() => {
    if (!query.isPlaceholderData && totalPages && page > totalPages) setParams((prev) => { const next = new URLSearchParams(prev); next.set('page', String(totalPages)); return next; }, { replace: true });
  }, [page, totalPages, query.isPlaceholderData, setParams]);
  return { ...query, resource, status, page, q, set };
}

function ListShell({ list, tabs, searchPlaceholder = 'Search', empty, children }) {
  const [term, setTerm] = useState(list.q);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <RecordActions resource={list.resource} create defaults={list.resource === 'contacts' && ['Dealership', 'Logistics partner', 'Service provider', 'Service'].includes(list.q) ? { subject: list.q, topic: list.q === 'Logistics partner' ? 'logistics' : list.q.startsWith('Service') ? 'services' : 'general' } : undefined} />
        {tabs?.map(([v, l]) => (
          <button key={v} type="button" onClick={() => list.set({ status: v })} className={cn('rounded-full border px-3.5 py-1.5 text-sm font-semibold', list.status === v ? 'border-navy-800 bg-navy-800 text-white' : 'border-line bg-white text-ink hover:border-navy-800')}>{l}</button>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); list.set({ q: term }); }} className="ml-auto flex w-full items-center gap-2 sm:w-72">
          <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder={searchPlaceholder} aria-label="Search" />
          <Button type="submit" variant="outline" size="md" aria-label="Search"><Search className="size-4" /></Button>
        </form>
      </div>
      {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isLoading ? <Skeleton className="h-64 rounded-xl" /> : !list.data.data.length ? empty : (
        <>
          {children(list.data.data)}
          <Pagination page={list.page} totalPages={list.data.meta.totalPages} onChange={(p) => list.set({ page: p })} className="mt-6" />
          <p className="mt-2 text-center text-xs text-muted">{formatNumber(list.data.meta.total)} total</p>
        </>
      )}
    </>
  );
}

function useAction(resource) {
  const qc = useQueryClient();
  return async (id, body, message) => {
    try {
      await adminService.update(resource, id, body);
      if (message) toast.success(message);
      qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (e) {
      toast.error(e.message);
    }
  };
}

// ---------------------------------------------------------------- Dashboard

export function AdminDashboard() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminService.dashboard });
  if (isError) return <ErrorState error={error} onRetry={refetch} />;
  if (isLoading) return <Skeleton className="h-64 rounded-xl" />;
  const c = data.counts;
  const services = [['OTP SMS (APITxT)', data.services.sms, 'Set APITXT_AUTH_KEY on the server'], ['Email (SMTP)', data.services.email, 'Set SMTP_HOST / SMTP_USER / SMTP_PASS / MAIL_FROM'], ['Push notifications (Firebase)', data.services.push, 'Set FIREBASE_SERVICE_ACCOUNT_BASE64']];
  return (
    <>
      <Seo title="Admin" noindex />
      <PageTitle title="Admin dashboard" description="Everything that needs your attention on ZorinMart." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/admin/products?status=submitted"><StatCard icon={Package} label="Products awaiting approval" value={c.productsPending} tone="orange" hint={`${formatNumber(c.products)} live products`} /></Link>
        <Link to="/admin/requirements?status=pending"><StatCard icon={ClipboardList} label="Requirements to review" value={c.rfqPending} tone="orange" hint={`${c.rfqWeek} posted this week`} /></Link>
        <Link to="/admin/sellers?verification=pending"><StatCard icon={BadgeCheck} label="Sellers to verify" value={c.sellersPending} tone="blue" hint={`${formatNumber(c.sellers)} active sellers`} /></Link>
        <Link to="/admin/enquiries"><StatCard icon={Inbox} label="Enquiries this week" value={c.enquiriesWeek} tone="green" /></Link>
        <Link to="/admin/loans?status=submitted"><StatCard icon={Landmark} label="New loan enquiries" value={c.loansOpen} tone="navy" /></Link>
        <Link to="/admin/logistics?status=requested"><StatCard icon={Truck} label="New truck requests" value={c.logisticsOpen} tone="navy" /></Link>
        <Link to="/admin/contacts?status=new"><StatCard icon={Mail} label="New contact requests" value={c.contactsNew} tone="blue" /></Link>
        <Link to="/admin/users"><StatCard icon={Users} label="Registered users" value={formatNumber(c.users)} tone="green" hint={`${formatNumber(c.devices)} app devices`} /></Link>
      </div>
      <h2 className="mt-8 mb-3 text-lg font-bold text-navy-800">Messaging services</h2>
      <div className="card max-w-3xl divide-y divide-line">
        {services.map(([name, okay, how]) => (
          <div key={name} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <div><p className="text-sm font-semibold text-ink">{name}</p>{!okay && <p className="text-xs text-muted">{how}</p>}</div>
            {okay ? <span className="flex items-center gap-1 text-sm font-semibold text-green-700"><CheckCircle2 className="size-4" /> Active</span> : <span className="flex items-center gap-1 text-sm font-semibold text-red-700"><XCircle className="size-4" /> Not configured</span>}
          </div>
        ))}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Products

export function AdminProducts() {
  const list = useAdminList('products', { defaultStatus: 'submitted' });
  const act = useAction('products');
  const qc = useQueryClient();
  const [bulk, setBulk] = useState(false);
  const sellers = useQuery({ queryKey: ['admin', 'sellers-all'], queryFn: () => adminService.list('sellers', { status: 'active', limit: 100 }), enabled: bulk });
  const reject = (p) => {
    const note = window.prompt('Reason for the seller (what to fix)?', 'Please upload clear product photos and complete specifications.');
    if (note !== null) act(p.id, { status: 'rejected', moderationNote: note }, 'Sent back to seller');
  };
  const remove = async (p) => {
    if (!window.confirm(`Remove “${p.title}”?`)) return;
    await adminService.remove('products', p.id);
    toast.success('Product removed');
    qc.invalidateQueries({ queryKey: ['admin'] });
  };
  return (
    <>
      <Seo title="Products · Admin" noindex />
      <PageTitle title="Products" action={<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setBulk(true)}>Bulk upload spare parts</Button><Button to="/admin/products/new"><Plus className="size-4" /> Add product</Button></div>} />
      {bulk && <BulkPartsUpload publishes sellers={sellers.data?.data || []} send={(form) => adminHttp.post('/products/bulk-parts', form, { timeout: 300000 }).then((r) => r.data.data)} downloadTemplate={() => adminApi.download('/products/bulk-parts-template', undefined, 'zorinmart-spare-parts-template.xlsx')} onClose={() => setBulk(false)} onDone={() => qc.invalidateQueries({ queryKey: ['admin'] })} />}
      <ListShell list={list} tabs={[['submitted', 'Awaiting approval'], ['published', 'Live'], ['rejected', 'Rejected'], ['', 'All']]} searchPlaceholder="Search title" empty={<EmptyState icon={Package} title="Nothing here" description="New seller submissions appear under “Awaiting approval”." />}>
        {(items) => (
          <div className="grid gap-3">
            {items.map((p) => (
              <div key={p.id} className="card flex flex-col gap-4 p-4 lg:flex-row lg:items-center">
                <img src={p.images[0]?.url} alt="" className="size-20 shrink-0 rounded-lg border border-line bg-gray-50 object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-ink">{p.title}</p><StatusPill value={p.status} />{p.isFeatured && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">Featured</span>}</div>
                  <p className="mt-1 text-sm text-muted">{p.seller?.name} · {p.category?.name} · {p.priceMinor ? `${formatPrice(p.priceMinor)} / ${p.priceUnit}` : 'Price on request'} · MOQ {p.moq} · {p.images.length} photos · updated {formatDate(p.updatedAt)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.status !== 'published' && <Button size="sm" onClick={() => act(p.id, { status: 'published' }, 'Approved — product is live')}><CheckCircle2 className="size-4" /> Approve</Button>}
                  {p.status !== 'rejected' && <Button size="sm" variant="outline" onClick={() => reject(p)}><XCircle className="size-4" /> Reject</Button>}
                  <Button size="sm" variant="outline" onClick={() => act(p.id, { isFeatured: !p.isFeatured }, p.isFeatured ? 'Removed from featured' : 'Featured on homepage')} aria-label="Toggle featured"><Star className={cn('size-4', p.isFeatured && 'fill-amber-400 text-amber-500')} /></Button>
                  {p.status === 'published' && <Button size="sm" variant="outline" to={`/product/${p.slug}`} aria-label="View live"><ExternalLink className="size-4" /></Button>}
                  <Button size="sm" variant="outline" to={`/admin/products/${p.id}`} aria-label="Edit"><Pencil className="size-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(p)} aria-label="Remove"><Trash2 className="size-4 text-red-600" /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </ListShell>
    </>
  );
}

export function AdminProductEditor() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const qc = useQueryClient();
  const product = useQuery({ queryKey: ['admin', 'product', id], queryFn: () => adminService.get('products', id), enabled: !isNew });
  const sellers = useQuery({ queryKey: ['admin', 'sellers-all'], queryFn: () => adminService.list('sellers', { status: 'active', limit: 100 }) });
  if ((!isNew && product.isLoading) || sellers.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (product.isError) return <ErrorState error={product.error} />;
  const save = async (payload) => {
    if (isNew) await adminService.create('products', payload);
    else {
      const { sellerId: _s, ...rest } = payload;
      await adminService.update('products', id, rest);
    }
    toast.success(isNew ? 'Product published' : 'Product updated');
    qc.invalidateQueries({ queryKey: ['admin'] });
    navigate('/admin/products?status=published');
  };
  const sellerList = sellers.data?.data || [];
  return (
    <>
      <Seo title={isNew ? 'Add product · Admin' : 'Edit product · Admin'} noindex />
      <PageTitle title={isNew ? 'Add product' : 'Edit product'} action={<Link to="/admin/products" className="text-sm font-semibold text-brand-blue hover:underline">Back to products</Link>} />
      {!sellerList.length ? (
        <EmptyState icon={Store} title="Add a seller first" description="Every product belongs to a seller (a real business). Create the seller, then add their products." action={<Button to="/admin/sellers">Go to sellers</Button>} />
      ) : (
        <div className="max-w-4xl"><ProductForm initial={isNew ? null : product.data} sellers={sellerList} uploader={async (files) => (await adminApi.upload('/media', files)).map((a) => a.url)} parsePackingList={async (file) => { const form = new FormData(); form.append('file', file); return (await adminHttp.post('/products/packing-list', form, { timeout: 120000 })).data.data; }} onSubmit={save} submitLabel={isNew ? 'Publish product' : 'Save changes'} note={isNew ? 'Products added by an admin are published immediately.' : null} /></div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Sellers

const sellerSchema = z.object({
  publicName: z.string().trim().min(2, 'Required'),
  legalName: z.string().trim().min(2, 'Required'),
  businessType: z.enum(Object.keys(BUSINESS_TYPES)),
  city: z.string().trim().min(2, 'Required'),
  state: z.string().min(2, 'Select state'),
  gstin: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Invalid GSTIN')]).optional(),
  ownerName: z.string().trim().min(2, 'Required'),
  email: z.string().trim().email('Invalid email'),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, '10-digit mobile'),
  password: z.string().min(8, 'Min 8 characters').regex(/[A-Za-z]/, 'Add a letter').regex(/\d/, 'Add a number'),
  categoryIds: z.array(z.string()).min(1, 'Pick at least one'),
  about: z.string().max(4000).optional(),
  verified: z.boolean().optional(),
});

function AddSeller({ open, onClose }) {
  const qc = useQueryClient();
  const { data: categories = [] } = useCategories();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(sellerSchema), defaultValues: { businessType: 'manufacturer', categoryIds: [], verified: false } });
  const submit = async (v) => {
    try {
      await adminService.create('sellers', { ...v, gstin: v.gstin || '', verified: !!v.verified });
      toast.success('Seller created. Share the login (email + password) with the business owner.');
      reset();
      onClose();
      qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add seller" description="Creates the business profile and a login for the owner." className="max-w-2xl">
      <form onSubmit={handleSubmit(submit)} noValidate className="grid max-h-[70vh] gap-3 overflow-y-auto p-1 sm:grid-cols-2">
        <Field label="Display name" required error={errors.publicName?.message}>{(a) => <Input {...a} {...register('publicName')} />}</Field>
        <Field label="Registered name" required error={errors.legalName?.message}>{(a) => <Input {...a} {...register('legalName')} />}</Field>
        <Field label="Business type">{(a) => <Select {...a} {...register('businessType')}>{Object.entries(BUSINESS_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="GSTIN" error={errors.gstin?.message}>{(a) => <Input {...a} className="uppercase" maxLength={15} {...register('gstin')} />}</Field>
        <Field label="City" required error={errors.city?.message}>{(a) => <Input {...a} {...register('city')} />}</Field>
        <Field label="State" required error={errors.state?.message}>{(a) => <Select {...a} {...register('state')}><option value="">Select</option>{STATE_NAMES.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
        <Field label="Owner name" required error={errors.ownerName?.message}>{(a) => <Input {...a} {...register('ownerName')} />}</Field>
        <Field label="Owner mobile" required error={errors.phone?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} {...register('phone')} />}</Field>
        <Field label="Login email" required error={errors.email?.message}>{(a) => <Input {...a} type="email" {...register('email')} />}</Field>
        <Field label="Temporary password" required error={errors.password?.message}>{(a) => <Input {...a} {...register('password')} />}</Field>
        <fieldset className="sm:col-span-2">
          <legend className="field-label">Categories</legend>
          <div className="flex flex-wrap gap-2">{categories.map((c) => <label key={c.id} className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-sm"><input type="checkbox" value={c.id} {...register('categoryIds')} /> {c.name}</label>)}</div>
          {errors.categoryIds && <p className="mt-1 text-xs text-red-600">{errors.categoryIds.message}</p>}
        </fieldset>
        <Field label="About" className="sm:col-span-2">{(a) => <Textarea {...a} rows={3} {...register('about')} />}</Field>
        <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2"><input type="checkbox" {...register('verified')} /> GST & documents already checked — mark as Verified</label>
        <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting} className="w-full">Create seller</Button></div>
      </form>
    </Modal>
  );
}

export function AdminSellers() {
  const [params] = useSearchParams();
  const verification = params.get('verification') || '';
  const list = useAdminList('sellers', { extra: { verification: verification || undefined } });
  const act = useAction('sellers');
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  return (
    <>
      <Seo title="Sellers · Admin" noindex />
      <PageTitle title="Sellers" action={<Button onClick={() => setAdding(true)}><Plus className="size-4" /> Add seller</Button>} />
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {[['', 'All'], ['pending', 'To verify'], ['verified', 'Verified'], ['unsubmitted', 'No GSTIN'], ['rejected', 'Rejected']].map(([v, l]) => (
          <button key={v} type="button" onClick={() => navigate(v ? `/admin/sellers?verification=${v}` : '/admin/sellers')} className={cn('rounded-full border px-3.5 py-1.5 font-semibold', verification === v ? 'border-navy-800 bg-navy-800 text-white' : 'border-line bg-white')}>{l}</button>
        ))}
      </div>
      <ListShell list={list} searchPlaceholder="Search business or city" empty={<EmptyState icon={Store} title="No sellers yet" description="Sellers register on the website/app, or add a business yourself." action={<Button onClick={() => setAdding(true)}>Add seller</Button>} />}>
        {(items) => (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-line bg-gray-50 text-xs tracking-wide text-muted uppercase"><tr><th className="px-4 py-3">Business</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">GSTIN</th><th className="px-4 py-3">Products</th><th className="px-4 py-3">Verification</th><th className="px-4 py-3" /></tr></thead>
              <tbody className="divide-y divide-line">
                {items.map((s) => (
                  <tr key={s._id} className={cn(s.status === 'suspended' && 'opacity-60')}>
                    <td className="px-4 py-3"><Link to={`/admin/sellers/${s._id}`} className="font-semibold text-navy-800 hover:underline">{s.publicName}</Link><p className="text-xs text-muted">{BUSINESS_TYPES[s.businessType]} · {s.city}, {s.state} · joined {formatDate(s.createdAt)}</p></td>
                    <td className="px-4 py-3">{s.userId?.name}<p className="text-xs text-muted">{s.userId?.email} {s.userId?.phone && `· ${s.userId.phone}`}</p></td>
                    <td className="px-4 py-3 font-mono text-xs">{s.gstin || '—'}</td>
                    <td className="px-4 py-3"><Link to={`/admin/products?status=&q=`} className="hover:underline">{s.productCount}</Link></td>
                    <td className="px-4 py-3"><StatusPill value={s.verificationStatus} />{s.status === 'suspended' && <span className="ml-1"><StatusPill value="suspended" /></span>}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <RecordActions resource="sellers" row={s} />
                        {s.verificationStatus !== 'verified' && <Button size="sm" onClick={() => act(s._id, { verificationStatus: 'verified' }, 'Seller verified')}>Verify</Button>}
                        {s.verificationStatus === 'pending' && <Button size="sm" variant="outline" onClick={() => { const note = window.prompt('Reason (sent to seller)?', 'GSTIN does not match the business name.'); if (note !== null) act(s._id, { verificationStatus: 'rejected', note }, 'Verification rejected'); }}>Reject</Button>}
                        <Button size="sm" variant="ghost" onClick={() => act(s._id, { status: s.status === 'suspended' ? 'active' : 'suspended' }, s.status === 'suspended' ? 'Seller re-activated' : 'Seller suspended')}>{s.status === 'suspended' ? 'Activate' : 'Suspend'}</Button>
                        <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" aria-label={`Delete ${s.publicName}`} onClick={async () => {
                          if (!window.confirm(`Permanently delete ${s.publicName}? Their login account, products, brands, applications and leads are deleted from the database, and the email can register again. This cannot be undone.`)) return;
                          try {
                            await adminApi.remove(`/sellers/${s._id}`);
                            toast.success(`${s.publicName} deleted`);
                            qc.invalidateQueries({ queryKey: ['admin'] });
                          } catch (e) {
                            toast.error(e.message);
                          }
                        }}><Trash2 className="size-4" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ListShell>
      <AddSeller open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

// ---------------------------------------------------------------- Requirements, enquiries

export function AdminRequirements() {
  const list = useAdminList('requirements', { defaultStatus: 'pending' });
  const act = useAction('requirements');
  return (
    <>
      <Seo title="Requirements · Admin" noindex />
      <PageTitle title="Buy requirements" description="Approving a requirement shares it with sellers in that category (they get a push notification)." />
      <ListShell list={list} tabs={[['pending', 'To review'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']]} searchPlaceholder="Search title, name, phone" empty={<EmptyState icon={ClipboardList} title="No requirements here" />}>
        {(items) => (
          <div className="grid gap-3">
            {items.map((r) => (
              <div key={r._id} className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-ink">{r.title}</p><StatusPill value={r.moderationStatus} /><StatusPill value={r.status} /></div>
                  <p className="mt-1 text-sm text-muted">{r.quantity} {r.unit} · {r.categoryId?.name || 'No category'} · {r.city}, {r.state}{r.pincode ? ` ${r.pincode}` : ''} · {when(r.createdAt)}</p>
                  <p className="mt-1 text-sm text-ink">{r.contact?.name} · <a href={`tel:+91${r.contact?.phone}`} className="text-brand-blue">+91 {r.contact?.phone}</a>{r.contact?.email && ` · ${r.contact.email}`}{r.contactVerified && ' · ✔ verified mobile'}</p>
                  {r.message && <p className="mt-1 text-sm text-gray-700">{r.message}</p>}
                </div>
                <div className="flex gap-2">
                  <RecordActions resource="requirements" row={r} />
                  {r.moderationStatus !== 'approved' && <Button size="sm" onClick={() => act(r._id, { moderationStatus: 'approved' }, 'Approved and shared with sellers')}>Approve</Button>}
                  {r.moderationStatus === 'pending' && <Button size="sm" variant="outline" onClick={() => act(r._id, { moderationStatus: 'rejected' }, 'Rejected')}>Reject</Button>}
                  {r.moderationStatus === 'pending' && <Button size="sm" variant="ghost" onClick={() => act(r._id, { moderationStatus: 'spam' }, 'Marked as spam')}>Spam</Button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </ListShell>
    </>
  );
}

export function AdminEnquiries() {
  const list = useAdminList('enquiries');
  const act = useAction('enquiries');
  return (
    <>
      <Seo title="Enquiries · Admin" noindex />
      <PageTitle title="Enquiries" description="Buyer enquiries sent to sellers. Sellers are notified by app, email and dashboard." />
      <ListShell list={list} tabs={[['', 'All'], ['new', 'Unread by seller'], ['replied', 'Replied']]} searchPlaceholder="Search name, phone, message" empty={<EmptyState icon={MessageSquare} title="No enquiries yet" />}>
        {(items) => (
          <div className="grid gap-3">
            {items.map((e) => (
              <div key={e._id} className="card p-4">
                <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-ink">{e.contact?.name} → {e.sellerId?.publicName}</p><StatusPill value={e.status} /><span className="text-xs text-muted">{when(e.createdAt)}</span></div>
                <p className="mt-1 text-sm text-muted">{e.productId?.title || 'Supplier enquiry'}{e.quantity ? ` · qty ${e.quantity}` : ''} · +91 {e.contact?.phone}{e.contact?.email ? ` · ${e.contact.email}` : ''}</p>
                <p className="mt-1 text-sm text-gray-700">{e.message}</p>
                <div className="mt-3 flex flex-wrap gap-2"><RecordActions resource="enquiries" row={e} /><Select className="w-40" value={e.status} onChange={(event) => act(e._id, { status: event.target.value }, 'Status updated')} aria-label="Enquiry status">{['new', 'read', 'replied', 'quoted', 'closed', 'spam'].map((s) => <option key={s} value={s}>{s}</option>)}</Select></div>
              </div>
            ))}
          </div>
        )}
      </ListShell>
    </>
  );
}

// ---------------------------------------------------------------- Loans & logistics

function NoteEditor({ initial, onSave }) {
  const [note, setNote] = useState(initial || '');
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(note); }} className="mt-2 flex gap-2">
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note shown to the customer" aria-label="Note" />
      <Button type="submit" size="sm" variant="outline">Save</Button>
    </form>
  );
}

export function AdminLoans() {
  const { loanLabel } = useFormOptions();
  const list = useAdminList('loans', { defaultStatus: 'submitted' });
  const act = useAction('loans');
  return (
    <>
      <Seo title="Loans · Admin" noindex />
      <PageTitle title="EV loan enquiries" description="Call the applicant, then refer them to a partner lender. Status changes notify the customer." />
      <ListShell list={list} tabs={[['submitted', 'New'], ['contacted', 'Contacted'], ['referred', 'Referred'], ['closed', 'Closed'], ['', 'All']]} searchPlaceholder="Search name, phone, city" empty={<EmptyState icon={Landmark} title="No loan enquiries here" />}>
        {(items) => (
          <div className="grid gap-3">
            {items.map((r) => (
              <div key={r._id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-ink">{r.contact?.name} · {loanLabel(r.purpose)}{r.amountMinor ? ` · ${formatPrice(r.amountMinor)}` : ''}</p>
                  <Select className="w-44" value={r.status} onChange={(e) => act(r._id, { status: e.target.value }, 'Status updated')} aria-label="Status">{Object.entries(LOAN_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
                </div>
                <p className="mt-1 text-sm text-muted"><a href={`tel:+91${r.contact?.phone}`} className="text-brand-blue">+91 {r.contact?.phone}</a>{r.contact?.email ? ` · ${r.contact.email}` : ''} · {r.city}, {r.state}{r.pincode ? ` ${r.pincode}` : ''}{r.businessName ? ` · ${r.businessName}` : ''} · {when(r.createdAt)}</p>
                {r.message && <p className="mt-1 text-sm text-gray-700">{r.message}</p>}
                <NoteEditor initial={r.adminNote} onSave={(adminNote) => act(r._id, { adminNote }, 'Note saved')} />
                <div className="mt-3"><RecordActions resource="loans" row={r} /></div>
              </div>
            ))}
          </div>
        )}
      </ListShell>
    </>
  );
}

export function AdminLogistics() {
  const { loadLabel } = useFormOptions();
  const list = useAdminList('logistics', { defaultStatus: 'requested' });
  const act = useAction('logistics');
  return (
    <>
      <Seo title="Logistics · Admin" noindex />
      <PageTitle title="Truck booking requests" description="Share a quote, then move the booking through confirmation and delivery. Every change notifies the customer." />
      <ListShell list={list} tabs={[['requested', 'New'], ['quoted', 'Quoted'], ['confirmed', 'Confirmed'], ['in_transit', 'In transit'], ['delivered', 'Delivered'], ['', 'All']]} searchPlaceholder="Search name, phone, city" empty={<EmptyState icon={Truck} title="No requests here" />}>
        {(items) => (
          <div className="grid gap-3">
            {items.map((r) => (
              <div key={r._id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-ink">{r.pickup.city}, {r.pickup.state}{r.pickup.pincode ? ` ${r.pickup.pincode}` : ''} → {r.drop.city}, {r.drop.state}{r.drop.pincode ? ` ${r.drop.pincode}` : ''}</p>
                  <Select className="w-44" value={r.status} onChange={(e) => act(r._id, { status: e.target.value }, 'Status updated')} aria-label="Status">{Object.entries(TRANSPORT_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
                </div>
                <p className="mt-1 text-sm text-muted">{loadLabel(r.loadType)} · {r.quantity}{r.preferredDate ? ` · pickup ${formatDate(r.preferredDate)}` : ''} · {r.contact?.name} · <a href={`tel:+91${r.contact?.phone}`} className="text-brand-blue">+91 {r.contact?.phone}</a> · {when(r.createdAt)}</p>
                {r.message && <p className="mt-1 text-sm text-gray-700">{r.message}</p>}
                <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const quote = Number(new FormData(e.currentTarget).get('quote')); if (quote > 0) act(r._id, { quote, status: 'quoted' }, 'Quote sent to customer'); }}>
                  <Input name="quote" inputMode="numeric" placeholder={r.quoteMinor ? `Quoted ${formatPrice(r.quoteMinor)}` : 'Quote amount (₹)'} className="w-48" aria-label="Quote amount" />
                  <Button type="submit" size="sm"><Send className="size-4" /> Send quote</Button>
                </form>
                <NoteEditor initial={r.adminNote} onSave={(adminNote) => act(r._id, { adminNote }, 'Note saved')} />
                <div className="mt-3"><RecordActions resource="logistics" row={r} /></div>
              </div>
            ))}
          </div>
        )}
      </ListShell>
    </>
  );
}

// ---------------------------------------------------------------- Contacts & users

export function AdminContacts({ title = 'Contact & service requests', description }) {
  const list = useAdminList('contacts', { defaultStatus: 'new' });
  const act = useAction('contacts');
  return (
    <>
      <Seo title="Contact requests · Admin" noindex />
      <PageTitle title={title} description={description} />
      <ListShell list={list} tabs={[['new', 'New'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['', 'All']]} searchPlaceholder="Search name, email, message" empty={<EmptyState icon={Mail} title="No requests here" />}>
        {(items) => (
          <div className="grid gap-3">
            {items.map((c) => (
              <div key={c._id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-ink">{c.subject || c.topic} <span className="ml-1 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-muted capitalize">{c.topic}</span></p>
                  <Select className="w-40" value={c.status} onChange={(e) => act(c._id, { status: e.target.value }, 'Updated')} aria-label="Status"><option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></Select>
                </div>
                <p className="mt-1 text-sm text-muted">{c.name} · <a href={`mailto:${c.email}`} className="text-brand-blue">{c.email}</a>{c.phone ? ` · +91 ${c.phone}` : ''} · {when(c.createdAt)}</p>
                <p className="mt-1 text-sm whitespace-pre-line text-gray-700">{c.message}</p>
                <div className="mt-3"><RecordActions resource="contacts" row={c} /></div>
              </div>
            ))}
          </div>
        )}
      </ListShell>
    </>
  );
}

export function AdminUsers({ onOpen, role, title = 'Users' }) {
  const list = useAdminList('users', { extra: role ? { role } : {} });
  const act = useAction('users');
  return (
    <>
      <Seo title="Users · Admin" noindex />
      <PageTitle title={title} />
      <ListShell list={list} tabs={[['', 'All'], ['active', 'Active'], ['suspended', 'Suspended']]} searchPlaceholder="Search name, email, phone" empty={<EmptyState icon={Users} title="No users" />}>
        {(items) => (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line bg-gray-50 text-xs tracking-wide text-muted uppercase"><tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Roles</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr></thead>
              <tbody className="divide-y divide-line">
                {items.map((u) => (
                  <tr key={u._id}>
                    <td className="px-4 py-3 font-semibold">{onOpen ? <button type="button" className="text-left text-navy-800 hover:underline" onClick={() => onOpen(u._id)}>{u.name}</button> : u.name}</td>
                    <td className="px-4 py-3 text-muted">{u.email}{u.phone && <><br />+91 {u.phone} {u.phoneVerifiedAt && '✔'}</>}</td>
                    <td className="px-4 py-3 capitalize">{u.roles.join(', ')}</td>
                    <td className="px-4 py-3">{formatDate(u.createdAt)}</td>
                    <td className="px-4 py-3"><StatusPill value={u.status} /></td>
                    <td className="px-4 py-3 text-right"><RecordActions resource="users" row={u} />{!u.roles.includes('superadmin') && <Button size="sm" variant="ghost" onClick={() => act(u._id, { status: u.status === 'suspended' ? 'active' : 'suspended' }, 'Updated')}>{u.status === 'suspended' ? 'Activate' : 'Suspend'}</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ListShell>
    </>
  );
}

// ---------------------------------------------------------------- Broadcast

const broadcastSchema = z.object({
  title: z.string().trim().min(3).max(80),
  body: z.string().trim().min(3).max(240),
  audience: z.enum(['all', 'buyers', 'sellers']),
  link: z.string().trim().max(200).optional(),
});

export function AdminBroadcast() {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(broadcastSchema), defaultValues: { audience: 'all', link: '' } });
  const submit = async (v) => {
    if (!window.confirm(`Send “${v.title}” to ${v.audience}?`)) return;
    try {
      const r = await adminService.broadcast(v);
      toast.success(r.push ? `Sent to ${r.users} users${r.anonymousDevicesReached ? ` and ${r.anonymousDevicesReached} guest devices` : ''}` : `Saved to ${r.users} inboxes (push not configured)`);
      reset({ audience: v.audience, title: '', body: '', link: '' });
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <>
      <Seo title="Push notification · Admin" noindex />
      <PageTitle title="Send push notification" description="Goes to the app (push + inbox). Use sparingly — offers, new categories, important updates." />
      <form onSubmit={handleSubmit(submit)} noValidate className="card grid max-w-2xl gap-4 p-6">
        <Field label="Audience">{(a) => <Select {...a} {...register('audience')}><option value="all">Everyone (incl. app users not signed in)</option><option value="buyers">Buyers</option><option value="sellers">Sellers</option></Select>}</Field>
        <Field label="Title" required error={errors.title?.message}>{(a) => <Input {...a} maxLength={80} {...register('title')} />}</Field>
        <Field label="Message" required error={errors.body?.message}>{(a) => <Textarea {...a} maxLength={240} rows={3} {...register('body')} />}</Field>
        <Field label="Open screen (optional)" hint="App route, e.g. /category/ev-batteries or /plans">{(a) => <Input {...a} placeholder="/category/ev-batteries" {...register('link')} />}</Field>
        <Button type="submit" loading={isSubmitting}><Bell className="size-4" /> Send notification</Button>
      </form>
    </>
  );
}
