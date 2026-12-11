import { useState } from 'react';
import { MembershipCard } from '@/pages/shared/MemberLeads';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Eye, ExternalLink, Inbox, Mail, Package, Phone, Store } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { StatCard } from '@/components/layout/DashboardLayout';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Navigation';
import { Button } from '@/components/ui/Button';
import { PageTitle, StatusPill } from '@/pages/buyer/BuyerPages';
import { SellerProfileEditor } from '@/pages/seller/SellerProducts';
import { sellerService } from '@/services/auth';
import { useCategories } from '@/hooks/useCatalog';
import { BUSINESS_TYPES, STATE_NAMES } from '@/lib/constants';
import { cn, formatDate, formatNumber } from '@/lib/formatters';

const onboardingSchema = z.object({
  legalName: z.string().trim().min(2, 'Enter the registered company name'),
  publicName: z.string().trim().min(2, 'Enter the display name'),
  businessType: z.enum(Object.keys(BUSINESS_TYPES)),
  city: z.string().trim().min(2, 'Enter city'),
  state: z.string().min(2, 'Select state'),
  gstin: z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN')]).optional(),
  yearEstablished: z.union([z.literal(''), z.coerce.number().int().min(1900).max(new Date().getFullYear())]).optional(),
  about: z.string().trim().max(4000).optional(),
  categoryIds: z.array(z.string()).min(1, 'Pick at least one category').max(8),
});

function Onboarding() {
  const qc = useQueryClient();
  const { data: categories = [] } = useCategories();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(onboardingSchema), defaultValues: { businessType: 'manufacturer', categoryIds: [] } });
  const onSubmit = async (v) => {
    try {
      await sellerService.onboard({ ...v, yearEstablished: v.yearEstablished || undefined });
      toast.success('Business profile created');
      qc.invalidateQueries({ queryKey: ['seller'] });
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div className="card mx-auto max-w-3xl overflow-hidden">
      <div className="bg-gradient-to-r from-navy-900 to-navy-800 px-6 py-5 text-white">
        <h2 className="text-lg font-bold">Set up your business profile</h2>
        <p className="text-sm text-white/70">This becomes your public supplier page. GST details are kept private and used only for verification.</p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 p-6 sm:grid-cols-2">
        <Field label="Registered company name" required error={errors.legalName?.message}>{(a) => <Input {...a} {...register('legalName')} />}</Field>
        <Field label="Display / brand name" required error={errors.publicName?.message}>{(a) => <Input {...a} {...register('publicName')} />}</Field>
        <Field label="Business type" required>{(a) => <Select {...a} {...register('businessType')}>{Object.entries(BUSINESS_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}</Field>
        <Field label="GSTIN" error={errors.gstin?.message} hint="Optional now — required for the verified badge">{(a) => <Input {...a} className="uppercase" maxLength={15} {...register('gstin')} />}</Field>
        <Field label="City" required error={errors.city?.message}>{(a) => <Input {...a} {...register('city')} />}</Field>
        <Field label="State" required error={errors.state?.message}>{(a) => <Select {...a} {...register('state')}><option value="">Select state</option>{STATE_NAMES.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
        <Field label="Year established" error={errors.yearEstablished?.message}>{(a) => <Input {...a} type="number" {...register('yearEstablished')} />}</Field>
        <div className="sm:col-span-2">
          <p className="field-label">Categories you supply <span className="text-cta">*</span></p>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {categories.map((c) => (
              <label key={c._id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm has-[:checked]:border-navy-800 has-[:checked]:bg-navy-50">
                <input type="checkbox" value={c._id} className="size-4 accent-[var(--color-navy-800)]" {...register('categoryIds')} /> {c.name}
              </label>
            ))}
          </div>
          {errors.categoryIds && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{errors.categoryIds.message}</p>}
        </div>
        <Field label="About your company" className="sm:col-span-2">{(a) => <Textarea {...a} rows={4} placeholder="Products, capacity, certifications, dealer network…" {...register('about')} />}</Field>
        <div className="sm:col-span-2"><Button type="submit" size="lg" loading={isSubmitting}>Create business profile</Button></div>
      </form>
    </div>
  );
}

export function SellerDashboard() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['seller', 'dashboard'], queryFn: sellerService.dashboard });
  if (isError) return <ErrorState error={error} onRetry={refetch} />;
  if (isLoading) return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>;
  if (data.onboardingRequired) {
    return (
      <>
        <Seo title="Seller onboarding" noindex />
        <PageTitle title="Welcome to the Seller Centre" description="Complete your business profile to start listing products and receiving enquiries." />
        <Onboarding />
      </>
    );
  }
  const { profile, stats, recentEnquiries, viewsByCategory = [], topProducts = [] } = data;
  return (
    <>
      <Seo title="Seller dashboard" noindex />
      <PageTitle
        title={profile.publicName}
        description={<span className="flex items-center gap-2">Verification: <StatusPill value={profile.verificationStatus === 'verified' ? 'approved' : profile.verificationStatus === 'unsubmitted' ? 'not submitted' : profile.verificationStatus} /></span>}
        action={<Button to={`/supplier/${profile.slug}`} variant="outline"><ExternalLink className="size-4" /> View public page</Button>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Inbox} label="New enquiries" value={stats.newEnquiries} tone="orange" hint={`${stats.enquiries} total`} />
        <StatCard icon={Package} label="Products" value={stats.products} hint={`${stats.published} published`} />
        <a href="#views-by-category" className="block rounded-xl focus-visible:outline-2"><StatCard icon={Eye} label="Product views" value={formatNumber(stats.views)} tone="blue" hint="Category-wise below" /></a>
        <MembershipCard />
      </div>
      <section id="views-by-category" className="card mt-6 scroll-mt-20 p-5" aria-labelledby="vbc">
        <h2 id="vbc" className="font-bold text-navy-800">Product views by category</h2>
        <p className="mt-0.5 text-xs text-muted">How many times buyers opened your products in each category.</p>
        {viewsByCategory.length === 0 ? <p className="mt-3 text-sm text-muted">No products yet.</p> : (
          <div className="mt-3 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <ul className="space-y-2.5">
              {viewsByCategory.map((r) => {
                const pct = stats.views ? Math.round((r.views / stats.views) * 100) : 0;
                return (
                  <li key={`${r.category}-${r.subcategory}`}>
                    <div className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate"><strong className="text-ink">{r.category}</strong>{r.subcategory && <span className="text-muted"> › {r.subcategory}</span>} <span className="text-xs text-muted">· {r.products} product{r.products === 1 ? '' : 's'}</span></span><span className="shrink-0 font-semibold tabular-nums">{formatNumber(r.views)} <span className="text-xs font-normal text-muted">views</span></span></div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden><div className="h-full rounded-full bg-[#1D4ED8]" style={{ width: `${Math.max(pct, r.views ? 2 : 0)}%` }} /></div>
                  </li>
                );
              })}
            </ul>
            <div>
              <p className="mb-2 text-sm font-semibold text-navy-800">Most viewed products</p>
              <ol className="divide-y divide-line rounded-lg border border-line text-sm">
                {topProducts.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2"><Link to={p.status === 'published' ? `/product/${p.slug}` : `/seller/products/${p.id}`} className="min-w-0 truncate hover:text-cta">{p.title}</Link><span className="shrink-0 font-semibold tabular-nums">{formatNumber(p.views)}</span></li>)}
              </ol>
            </div>
          </div>
        )}
      </section>
      <section className="card mt-6 p-5" aria-labelledby="se">
        <div className="mb-4 flex items-center justify-between"><h2 id="se" className="font-bold text-navy-800">Latest enquiries</h2><Link to="/seller/enquiries" className="text-sm font-semibold text-cta">Open inbox</Link></div>
        {recentEnquiries.length === 0 ? <EmptyState icon={Inbox} title="No enquiries yet" description="Enquiries from buyers will appear here." /> : (
          <ul className="divide-y divide-line">
            {recentEnquiries.map((e) => (
              <li key={e._id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0"><p className="truncate text-sm font-semibold">{e.kind === 'order' && <span className="mr-1.5 rounded bg-green-600 px-1.5 py-0.5 text-[10px] font-bold text-white uppercase">Order</span>}{e.contact?.name} <span className="font-normal text-muted">· {e.productId?.title || 'Company enquiry'}</span></p><p className="truncate text-xs text-muted">{e.message}</p></div>
                <StatusPill value={e.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

const FILTERS = [['', 'All'], ['new', 'New'], ['read', 'Read'], ['replied', 'Replied'], ['closed', 'Closed']];

export function SellerEnquiries() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState(null);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['seller', 'enquiries', page, status], queryFn: () => sellerService.enquiries({ page, status: status || undefined }), placeholderData: keepPreviousData });
  const update = useMutation({
    mutationFn: ({ id, status: s }) => sellerService.updateEnquiry(id, s),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['seller'] }),
    onError: (e) => toast.error(e.message),
  });

  if (isError && error?.code === 'ONBOARDING_REQUIRED') return <EmptyState icon={Store} title="Complete your business profile first" action={<Button to="/seller">Go to onboarding</Button>} />;
  const toggle = (e) => {
    setOpenId(openId === e._id ? null : e._id);
    if (e.status === 'new') update.mutate({ id: e._id, status: 'read' });
  };

  return (
    <>
      <Seo title="Enquiry inbox" noindex />
      <PageTitle title="Enquiry Inbox" description="Buyer enquiries for your products and company." />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {FILTERS.map(([v, l]) => (
          <button key={v || 'all'} type="button" aria-pressed={status === v} onClick={() => { setStatus(v); setPage(1); }} className={cn('rounded-full border px-3.5 py-1.5 text-sm font-medium', status === v ? 'border-navy-800 bg-navy-800 text-white' : 'border-line bg-white hover:border-navy-800')}>{l}</button>
        ))}
      </div>
      {isError ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <Skeleton className="h-64 rounded-xl" /> : data.data.length === 0 ? (
        <EmptyState icon={Inbox} title="No enquiries here" description="When buyers contact you, their enquiries land in this inbox." />
      ) : (
        <ul className="space-y-3">
          {data.data.map((e) => (
            <li key={e._id} className={cn('card overflow-hidden', e.status === 'new' && 'border-l-4 border-l-cta')}>
              <button type="button" onClick={() => toggle(e)} aria-expanded={openId === e._id} className="flex w-full items-center gap-4 p-4 text-left hover:bg-gray-50/60">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-navy-50 font-bold text-navy-800">{e.contact?.name?.[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{e.kind === 'order' && <span className="mr-1.5 rounded bg-green-600 px-1.5 py-0.5 text-[10px] font-bold text-white uppercase">Order</span>}{e.contact?.name} — {e.productId?.title || 'Company enquiry'}</span>
                  <span className="block truncate text-xs text-muted">{formatDate(e.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{e.quantity ? ` · Qty ${e.quantity}` : ''} · {e.message}</span>
                </span>
                <StatusPill value={e.status} />
              </button>
              {openId === e._id && (
                <div className="border-t border-line bg-gray-50/50 p-4">
                  <p className="text-sm whitespace-pre-line text-gray-700">{e.message}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                    {e.contact?.phone && <a href={`tel:+91${e.contact.phone}`} className="flex items-center gap-1.5 font-semibold text-navy-800"><Phone className="size-4" /> +91 {e.contact.phone}</a>}
                    {e.contact?.email && <a href={`mailto:${e.contact.email}`} className="flex items-center gap-1.5 font-semibold text-navy-800"><Mail className="size-4" /> {e.contact.email}</a>}
                    <span className="ml-auto flex gap-2">
                      <Button size="sm" variant="navy" onClick={() => update.mutate({ id: e._id, status: 'replied' })}>Mark replied</Button>
                      <Button size="sm" variant="outline" onClick={() => update.mutate({ id: e._id, status: 'closed' })}>Close</Button>
                      <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => window.confirm('Mark this enquiry as spam?') && update.mutate({ id: e._id, status: 'spam' })}>Spam</Button>
                    </span>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination className="mt-6" page={page} totalPages={data?.meta?.totalPages} onChange={setPage} />
    </>
  );
}

export function SellerCompany() {
  const { data: p, isLoading, isError, error, refetch } = useQuery({ queryKey: ['seller', 'profile'], queryFn: sellerService.profile });
  const [editing, setEditing] = useState(false);
  if (isError) return <ErrorState error={error} onRetry={refetch} />;
  if (isLoading) return <Skeleton className="h-64 rounded-xl" />;
  if (!p) return <EmptyState icon={Store} title="No business profile yet" action={<Button to="/seller">Complete onboarding</Button>} />;
  const rows = [['Registered name', p.legalName], ['Display name', p.publicName], ['Business type', BUSINESS_TYPES[p.businessType]], ['Location', `${p.city}, ${p.state}`], ['Established', p.yearEstablished || '—'], ['Categories', p.categoryIds.map((c) => c.name).join(', ')], ['Verification', p.verificationStatus]];
  return (
    <>
      <Seo title="Company profile" noindex />
      <PageTitle title="Company Profile" description="How buyers see your business." action={<div className="flex gap-2"><Button variant={editing ? 'outline' : 'navy'} onClick={() => setEditing((e) => !e)}>{editing ? 'Cancel' : 'Edit profile'}</Button><Button to={`/supplier/${p.slug}`} variant="outline"><ExternalLink className="size-4" /> Public page</Button></div>} />
      {editing && <div className="mb-6"><SellerProfileEditor profile={p} onSaved={() => { setEditing(false); refetch(); }} /></div>}
      <div className="card max-w-3xl divide-y divide-line">
        {rows.map(([k, v]) => <div key={k} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[200px_1fr]"><dt className="text-sm text-muted">{k}</dt><dd className="text-sm font-medium text-ink capitalize">{v}</dd></div>)}
        {p.about && <div className="px-5 py-4"><p className="text-sm text-muted">About</p><p className="mt-1 text-sm text-gray-700">{p.about}</p></div>}
      </div>
      <p className="mt-4 text-xs text-muted">Verification is done by the ZorinMart team using your GSTIN. Contact support to change your registered name, city or business type.</p>
    </>
  );
}
