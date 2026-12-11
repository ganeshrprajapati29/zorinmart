import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, ClipboardList, FileText, MessageSquareText, Plus, Scale } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { StatCard } from '@/components/layout/DashboardLayout';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Navigation';
import { Button } from '@/components/ui/Button';
import { buyerService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { formatDate } from '@/lib/formatters';
import { cn } from '@/lib/formatters';

const STATUS = {
  open: 'bg-green-50 text-green-700', quoted: 'bg-blue-50 text-brand-blue', closed: 'bg-gray-100 text-gray-600', expired: 'bg-gray-100 text-gray-500',
  pending: 'bg-amber-50 text-amber-800', approved: 'bg-green-50 text-green-700', rejected: 'bg-red-50 text-red-700', spam: 'bg-red-50 text-red-700',
  new: 'bg-amber-50 text-amber-800', read: 'bg-blue-50 text-brand-blue', replied: 'bg-green-50 text-green-700',
  published: 'bg-green-50 text-green-700', submitted: 'bg-amber-50 text-amber-800', draft: 'bg-gray-100 text-gray-600', archived: 'bg-gray-100 text-gray-500',
  verified: 'bg-green-50 text-green-700', unsubmitted: 'bg-gray-100 text-gray-600', active: 'bg-green-50 text-green-700', suspended: 'bg-red-50 text-red-700',
  contacted: 'bg-blue-50 text-brand-blue', referred: 'bg-green-50 text-green-700', requested: 'bg-amber-50 text-amber-800', confirmed: 'bg-green-50 text-green-700',
  in_transit: 'bg-blue-50 text-brand-blue', delivered: 'bg-green-50 text-green-700', cancelled: 'bg-gray-100 text-gray-500', in_progress: 'bg-blue-50 text-brand-blue', resolved: 'bg-green-50 text-green-700',
};
export function StatusPill({ value }) {
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-semibold capitalize', STATUS[value] || 'bg-gray-100')}>{value === 'submitted' ? 'in review' : value === 'published' ? 'live' : value?.replace('_', ' ')}</span>;
}

export function PageTitle({ title, description, action }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-extrabold text-navy-800">{title}</h1>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</div>
      {action}
    </div>
  );
}

function VerifyBanner() {
  const user = useAuthStore((s) => s.user);
  if (!user || user.phoneVerified) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <AlertTriangle className="size-5 shrink-0" aria-hidden />
      <p className="flex-1">Verify your mobile number to link requirements you posted as a guest and to receive supplier quotes.</p>
      <Button to={`/verify-otp?phone=${user.phone}&next=/buyer`} size="sm" variant="navy">Verify now</Button>
    </div>
  );
}

export function BuyerDashboard() {
  const user = useAuthStore((s) => s.user);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['buyer', 'dashboard'], queryFn: buyerService.dashboard });
  return (
    <>
      <Seo title="Buyer dashboard" noindex />
      <PageTitle title={`Namaste, ${user?.name?.split(' ')[0] || 'there'}`} description="Track your requirements, enquiries and quotations." action={<Button to="/post-requirement"><Plus className="size-4" /> New requirement</Button>} />
      <VerifyBanner />
      {isError ? <ErrorState error={error} onRetry={refetch} /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {isLoading ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32 rounded-xl" />) : (
              <>
                <StatCard icon={ClipboardList} label="Requirements posted" value={data.stats.requirements} />
                <StatCard icon={FileText} label="Open requirements" value={data.stats.openRequirements} tone="green" />
                <StatCard icon={MessageSquareText} label="Enquiries sent" value={data.stats.enquiries} tone="orange" />
                <StatCard icon={Scale} label="Quotations received" value={data.stats.quotations} tone="blue" hint="Quotations open with the seller quoting release" />
              </>
            )}
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <section className="card p-5" aria-labelledby="rr">
              <div className="mb-4 flex items-center justify-between"><h2 id="rr" className="font-bold text-navy-800">Recent requirements</h2><Link to="/buyer/requirements" className="text-sm font-semibold text-cta">View all</Link></div>
              {isLoading ? <Skeleton className="h-40" /> : data.recentRequirements.length === 0 ? <EmptyState title="No requirements yet" action={<Button to="/post-requirement" size="sm">Post your first requirement</Button>} /> : (
                <ul className="divide-y divide-line">
                  {data.recentRequirements.map((r) => (
                    <li key={r._id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{r.title}</p><p className="text-xs text-muted">{r.quantity} {r.unit} · {r.city}, {r.state} · {formatDate(r.createdAt)}</p></div>
                      <StatusPill value={r.moderationStatus === 'pending' ? 'pending' : r.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card p-5" aria-labelledby="re">
              <div className="mb-4 flex items-center justify-between"><h2 id="re" className="font-bold text-navy-800">Recent enquiries</h2><Link to="/buyer/enquiries" className="text-sm font-semibold text-cta">View all</Link></div>
              {isLoading ? <Skeleton className="h-40" /> : data.recentEnquiries.length === 0 ? <EmptyState title="No enquiries yet" action={<Button to="/search" size="sm" variant="outline">Browse products</Button>} /> : (
                <ul className="divide-y divide-line">
                  {data.recentEnquiries.map((e) => (
                    <li key={e._id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{e.productId ? <Link to={`/product/${e.productId.slug}`} className="hover:text-navy-800">{e.productId.title}</Link> : 'General enquiry'}</p>
                        <p className="text-xs text-muted">{e.sellerId?.publicName} · {formatDate(e.createdAt)}</p>
                      </div>
                      <StatusPill value={e.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

export function BuyerRequirements() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['buyer', 'requirements', page], queryFn: () => buyerService.requirements({ page }), placeholderData: keepPreviousData });
  const close = useMutation({
    mutationFn: buyerService.closeRequirement,
    onSuccess: () => {
      toast.success('Requirement closed');
      qc.invalidateQueries({ queryKey: ['buyer'] });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <Seo title="My requirements" noindex />
      <PageTitle title="My Requirements" description="Requirements you've posted and their review status." action={<Button to="/post-requirement"><Plus className="size-4" /> New requirement</Button>} />
      <VerifyBanner />
      {isError ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <Skeleton className="h-64 rounded-xl" /> : data.data.length === 0 ? (
        <EmptyState icon={ClipboardList} title="You haven't posted any requirements" description="Tell suppliers what you need and receive quotations." action={<Button to="/post-requirement">Post requirement</Button>} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line bg-gray-50 text-xs tracking-wide text-muted uppercase">
              <tr><th className="px-4 py-3 font-semibold">Requirement</th><th className="px-4 py-3 font-semibold">Quantity</th><th className="px-4 py-3 font-semibold">Location</th><th className="px-4 py-3 font-semibold">Posted</th><th className="px-4 py-3 font-semibold">Review</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.data.map((r) => (
                <tr key={r._id} className="hover:bg-gray-50/60">
                  <td className="px-4 py-3"><p className="font-semibold text-ink">{r.title}</p>{r.categoryId && <p className="text-xs text-muted">{r.categoryId.name}</p>}</td>
                  <td className="px-4 py-3">{r.quantity} {r.unit}</td>
                  <td className="px-4 py-3">{r.city}, {r.state}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                  <td className="px-4 py-3"><StatusPill value={r.moderationStatus} /></td>
                  <td className="px-4 py-3"><StatusPill value={r.status} /></td>
                  <td className="px-4 py-3 text-right">
                    {['open', 'quoted'].includes(r.status) && (
                      <Button size="sm" variant="outline" loading={close.isPending && close.variables === r._id} onClick={() => window.confirm('Close this requirement? Suppliers will stop responding to it.') && close.mutate(r._id)}>Close</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination className="mt-6" page={page} totalPages={data?.meta?.totalPages} onChange={setPage} />
    </>
  );
}

export function BuyerEnquiries() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['buyer', 'enquiries', page], queryFn: () => buyerService.enquiries({ page }), placeholderData: keepPreviousData });
  return (
    <>
      <Seo title="My enquiries" noindex />
      <PageTitle title="My Enquiries" description="Enquiries you've sent to suppliers." />
      {isError ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <Skeleton className="h-64 rounded-xl" /> : data.data.length === 0 ? (
        <EmptyState icon={MessageSquareText} title="No enquiries yet" description="Use “Send Enquiry” on any product to contact the supplier." action={<Button to="/search">Browse products</Button>} />
      ) : (
        <ul className="space-y-3">
          {data.data.map((e) => (
            <li key={e._id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              {e.productId?.images?.[0] && <img src={e.productId.images[0].url} alt="" className="size-16 rounded-lg border border-line object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{e.productId ? <Link to={`/product/${e.productId.slug}`} className="hover:text-navy-800">{e.productId.title}</Link> : 'General enquiry'}</p>
                <p className="text-xs text-muted">To <Link to={`/supplier/${e.sellerId?.slug}`} className="font-medium text-navy-800">{e.sellerId?.publicName}</Link> · {formatDate(e.createdAt)}{e.quantity ? ` · Qty ${e.quantity}` : ''}</p>
                <p className="mt-1 line-clamp-2 text-sm text-gray-600">{e.message}</p>
              </div>
              <StatusPill value={e.status} />
            </li>
          ))}
        </ul>
      )}
      <Pagination className="mt-6" page={page} totalPages={data?.meta?.totalPages} onChange={setPage} />
    </>
  );
}
