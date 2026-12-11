import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, CheckCheck, Landmark, ShieldAlert, Truck, UserX } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Navigation';
import { Button } from '@/components/ui/Button';
import { PageTitle, StatusPill } from '@/pages/buyer/BuyerPages';
import { accountService, leadsService, notificationsService, useFormOptions } from '@/services/platform';
import { LoanForm, TransportForm } from '@/components/forms/ServiceForms';
import { authService } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { cn, formatDate, formatPrice } from '@/lib/formatters';

/** Notification links use app routes; map the few that differ on the website. */
const webLink = (link) => (link.startsWith('/account/') ? '/buyer/services' : link);

export function Notifications() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['notifications', page], queryFn: () => notificationsService.list(page), placeholderData: keepPreviousData });
  const readAll = async () => {
    await notificationsService.readAll();
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  return (
    <>
      <Seo title="Notifications" noindex />
      <PageTitle title="Notifications" description="Enquiries, approvals, leads and booking updates." action={data?.meta?.unread ? <Button variant="outline" onClick={readAll}><CheckCheck className="size-4" /> Mark all read</Button> : null} />
      {isError ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? <Skeleton className="h-48 rounded-xl" /> : !data.data.length ? (
        <EmptyState icon={Bell} title="You're all caught up" description="Updates about your enquiries, products and requests will appear here." />
      ) : (
        <>
          <ul className="card divide-y divide-line">
            {data.data.map((n) => (
              <li key={n._id} className={cn('flex gap-3 px-5 py-4', !n.readAt && 'bg-cta-50/50')}>
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-cta')} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-gray-700">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted">{formatDate(n.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                </div>
                {n.link && n.link.startsWith('/') && <Link to={webLink(n.link)} className="self-center text-sm font-semibold text-brand-blue hover:underline">Open</Link>}
              </li>
            ))}
          </ul>
          <Pagination page={page} totalPages={data.meta.totalPages} onChange={setPage} className="mt-6" />
        </>
      )}
    </>
  );
}

function RequestList({ queryKey, fn, empty, render }) {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey, queryFn: () => fn(1) });
  if (isError) return <ErrorState error={error} onRetry={refetch} />;
  if (isLoading) return <Skeleton className="h-32 rounded-xl" />;
  if (!data.data.length) return empty;
  return <div className="grid gap-3">{data.data.map(render)}</div>;
}

/** Buyer "Loans & Requests" and seller "Parcel pickup" / "Loan apply": book a parcel pickup or apply for an EV loan, and track both. */
export function MyServiceRequests({ show = ['parcel', 'loans'] }) {
  const { loanLabel, loadLabel } = useFormOptions();
  const [form, setForm] = useState(show.length === 1 ? show[0] : '');
  const title = show.length === 2 ? 'Parcel pickup & loans' : show[0] === 'parcel' ? 'Parcel pickup' : 'EV loan';
  return (
    <>
      <Seo title={title} noindex />
      <PageTitle title={title} description="Book a parcel / courier pickup or apply for EV loan assistance, and track your requests here." />
      {show.includes('parcel') && <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold text-navy-800"><Truck className="size-5" /> Parcel pickup</h2><div className="flex gap-2"><Button size="sm" onClick={() => setForm(form === 'parcel' ? '' : 'parcel')}>{form === 'parcel' ? 'Hide form' : 'Book parcel pickup'}</Button><Button size="sm" variant="outline" to="/trucks">Book a full truck</Button></div></div>
      {form === 'parcel' && <div className="card mb-4 p-5"><TransportForm parcel /></div>}
      <RequestList
        queryKey={['my', 'transport']}
        fn={leadsService.myTransport}
        empty={<EmptyState icon={Truck} title="No parcel or transport requests yet" description="Book a parcel pickup with the button above." />}
        render={(r) => (
          <div key={r._id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold text-ink">{r.pickup.city} → {r.drop.city}</p>
              <p className="text-sm text-muted">{loadLabel(r.loadType)} · {r.quantity} · requested {formatDate(r.createdAt)}{r.preferredDate ? ` · pickup ${formatDate(r.preferredDate)}` : ''}</p>
              {r.quoteMinor && <p className="mt-1 text-sm font-semibold text-cta-600">Quote: {formatPrice(r.quoteMinor)}</p>}
              {r.adminNote && <p className="mt-1 text-sm text-gray-700">{r.adminNote}</p>}
            </div>
            <StatusPill value={r.status} />
          </div>
        )}
      />
      </>}
      {show.includes('loans') && <>
      <div className="mt-8 mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold text-navy-800"><Landmark className="size-5" /> EV loan</h2><Button size="sm" onClick={() => setForm(form === 'loans' ? '' : 'loans')}>{form === 'loans' ? 'Hide form' : 'Apply for loan'}</Button></div>
      {form === 'loans' && <div className="card mb-4 p-5"><LoanForm /></div>}
      <RequestList
        queryKey={['my', 'loans']}
        fn={leadsService.myLoans}
        empty={<EmptyState icon={Landmark} title="No loan enquiries yet" description="Apply with the button above." />}
        render={(r) => (
          <div key={r._id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold text-ink">{loanLabel(r.purpose)}{r.amountMinor ? ` · ${formatPrice(r.amountMinor)}` : ''}</p>
              <p className="text-sm text-muted">{r.city}, {r.state} · submitted {formatDate(r.createdAt)}</p>
              {r.adminNote && <p className="mt-1 text-sm text-gray-700">{r.adminNote}</p>}
            </div>
            <StatusPill value={r.status} />
          </div>
        )}
      />
      </>}
    </>
  );
}

export function AccountSettings() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      await accountService.remove();
      await authService.logout().catch(() => {});
      toast.success('Your account has been deleted');
      navigate('/', { replace: true });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Seo title="Account settings" noindex />
      <PageTitle title="Account settings" />
      <div className="card max-w-2xl divide-y divide-line">
        {[['Name', user?.name], ['Email', user?.email || '—'], ['Mobile', user?.phone ? `+91 ${user.phone}` : '—'], ['Mobile verified', user?.phoneVerified ? 'Yes' : 'No']].map(([k, v]) => (
          <div key={k} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[180px_1fr]"><dt className="text-sm text-muted">{k}</dt><dd className="text-sm font-medium text-ink">{v}</dd></div>
        ))}
        <div className="px-5 py-3.5 text-sm"><Link to="/forgot-password" className="font-semibold text-brand-blue hover:underline">Change password</Link></div>
      </div>
      <div className="card mt-8 max-w-2xl border-red-200 p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-red-700"><UserX className="size-5" /> Delete account</h2>
        <p className="mt-2 text-sm text-gray-700">This permanently removes your name, email, mobile number, notifications and app sessions. Seller products are taken down. Records we must keep by law (e.g. invoices) are retained in anonymised form.</p>
        <label className="mt-4 block text-sm font-medium text-ink" htmlFor="del-confirm">Type <strong>DELETE</strong> to confirm</label>
        <input id="del-confirm" className="field-input mt-1 max-w-xs" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        <Button className="mt-4 bg-red-600 hover:bg-red-700" disabled={confirm !== 'DELETE'} loading={busy} onClick={remove}><ShieldAlert className="size-4" /> Delete my account</Button>
      </div>
    </>
  );
}
