import { Suspense, lazy, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi, adminCan, useAdminStore } from '@/admin/adminApi';
import { AdminHeader, Panel, tdCls, thCls } from '@/admin/components/AdminUI';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { cn, formatDate, formatPrice } from '@/lib/formatters';

const TruckMap = lazy(() => import('@/components/maps/TruckMaps').then((m) => ({ default: m.TruckMap })));

const STATUSES = [['', 'All'], ['requested', 'Requested'], ['confirmed', 'Confirmed'], ['in_transit', 'In transit'], ['delivered', 'Delivered'], ['awaiting_token', 'Token pending'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']];
const NEXT = { requested: [['confirmed', 'Confirm'], ['rejected', 'Reject']], confirmed: [['in_transit', 'In transit'], ['cancelled', 'Cancel']], in_transit: [['delivered', 'Delivered']] };
const route = (t) => `${[t.from?.city, t.from?.state].filter(Boolean).join(', ')} → ${[t.to?.city, t.to?.state].filter(Boolean).join(', ')}`;

/** Admin → Truck listings & bookings (EV logistics booking flow). */
export function TrucksPage() {
  const admin = useAdminStore((s) => s.admin);
  const canManage = adminCan(admin, 'logistics.manage');
  const canPay = canManage || adminCan(admin, 'payments.manage');
  const qc = useQueryClient();
  const [tab, setTab] = useState('bookings');
  const [status, setStatus] = useState('');
  const [tokens, setTokens] = useState(false);
  const [page, setPage] = useState(1);
  const bookings = useQuery({ queryKey: ['admin', 'truck-bookings', status, tokens, page], queryFn: () => adminApi.list('/truck-bookings', { status: status || undefined, payment: tokens ? 'submitted' : undefined, page }), placeholderData: keepPreviousData, enabled: tab === 'bookings' });
  const trucks = useQuery({ queryKey: ['admin', 'trucks', page], queryFn: () => adminApi.list('/trucks', { page }), placeholderData: keepPreviousData, enabled: tab === 'trucks' });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const act = async (fn, done) => { try { await fn(); toast.success(done); refresh(); } catch (e) { toast.error(e.message); } };
  const verify = (b) => {
    const amount = window.prompt(`Amount credited for ${b.reference} (₹, must be ${(b.tokenMinor / 100).toFixed(2)})`, (b.tokenMinor / 100).toFixed(2));
    if (amount !== null) act(() => adminApi.post(`/truck-bookings/${b._id}/verify-token`, { receivedAmount: Number(amount) }), 'Token verified — the transporter can confirm now');
  };
  const rejectToken = (b) => {
    const reason = window.prompt('Reason sent to the buyer', 'Payment not found for this UTR.');
    if (reason) act(() => adminApi.post(`/truck-bookings/${b._id}/reject-token`, { reason }), 'Token rejected');
  };
  const move = (b, to) => act(() => adminApi.post(`/truck-bookings/${b._id}/status`, { status: to, note: 'Updated by ZorinMart' }), 'Booking updated');
  const counts = bookings.data?.meta?.counts || {};

  return (
    <>
      <AdminHeader title="Trucks & bookings" description="Transporters list trucks; OEMs / dealers book with a token. Verify token payments here — the transporter can confirm only after that." />
      <div className="mb-4 flex gap-2">
        {[['bookings', `Bookings${bookings.data?.meta?.tokensToVerify ? ` · ${bookings.data.meta.tokensToVerify} tokens to verify` : ''}`], ['trucks', 'Truck listings']].map(([k, l]) => <button key={k} type="button" onClick={() => { setTab(k); setPage(1); }} className={cn('rounded-full border px-4 py-1.5 text-sm font-semibold', tab === k ? 'border-[#08245A] bg-[#08245A] text-white' : 'border-gray-300')}>{l}</button>)}
      </div>
      {tab === 'bookings' ? (
        <Panel>
          <div className="mb-4 flex flex-wrap gap-2">
            {STATUSES.map(([k, l]) => <button key={k} type="button" onClick={() => { setStatus(k); setPage(1); }} className={cn('rounded-full border px-3 py-1 text-sm', status === k ? 'border-[#08245A] bg-[#08245A] text-white' : 'border-gray-300')}>{l}{k && counts[k] ? ` (${counts[k]})` : ''}</button>)}
            <label className="ml-auto flex items-center gap-2 text-sm"><input type="checkbox" checked={tokens} onChange={(e) => { setTokens(e.target.checked); setPage(1); }} /> Tokens to verify only</label>
          </div>
          {bookings.isError ? <ErrorState error={bookings.error} onRetry={bookings.refetch} /> : bookings.isPending ? <Skeleton className="h-48" /> : !bookings.data.data.length ? <EmptyState title="No bookings" /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-sm">
                <thead className="bg-gray-50"><tr>{['Booking', 'Route & truck', 'Buyer', 'Amounts', 'Token payment', 'Status', ''].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {bookings.data.data.map((b) => (
                    <tr key={b._id}>
                      <td className={tdCls}><p className="font-semibold">{b.reference}</p><p className="text-xs text-gray-500">{formatDate(b.createdAt)} · pickup {formatDate(b.pickupDate)}</p></td>
                      <td className={tdCls}>{route(b.truck)}<p className="text-xs text-gray-500">{b.truck.truckNumber} · {b.truck.transporter} · {b.quantity} × {b.vehicleType}</p></td>
                      <td className={tdCls}>{b.contact?.name}<p className="text-xs text-gray-500">+91 {b.contact?.phone}</p></td>
                      <td className={tdCls}>{formatPrice(b.estimateMinor)}<p className="text-xs text-gray-500">token {formatPrice(b.tokenMinor)}</p></td>
                      <td className={tdCls}>{b.payment?.utr || '—'}<p className="text-xs text-gray-500">{b.payment?.status || 'unpaid'}</p>{canPay && b.payment?.status === 'submitted' && <div className="mt-1 flex gap-1"><Button size="sm" onClick={() => verify(b)}>Verify</Button><Button size="sm" variant="outline" onClick={() => rejectToken(b)}>Reject</Button></div>}</td>
                      <td className={tdCls}>{b.statusLabel}</td>
                      <td className={cn(tdCls, 'whitespace-nowrap')}>{canManage && (NEXT[b.status] || []).map(([to, l]) => <Button key={to} size="sm" variant="ghost" onClick={() => move(b, to)}>{l}</Button>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination className="mt-4" page={page} totalPages={bookings.data?.meta?.totalPages} onChange={setPage} />
        </Panel>
      ) : (
        <Panel>
          {trucks.isError ? <ErrorState error={trucks.error} onRetry={trucks.refetch} /> : trucks.isPending ? <Skeleton className="h-48" /> : !trucks.data.data.length ? <EmptyState title="No trucks listed yet" /> : (
            <div className="overflow-x-auto">
              <div className="mb-3"><Suspense fallback={<div style={{ height: 320 }}><Skeleton className="size-full" /></div>}><TruckMap trucks={trucks.data.data} height={320} emptyText="No truck on this page has a map location yet" /></Suspense></div>
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-gray-50"><tr>{['Truck', 'Route', 'Transporter', 'Capacity & rate', 'Available', 'Map', 'Status', ''].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {trucks.data.data.map((t) => (
                    <tr key={t.id}>
                      <td className={tdCls}><p className="font-semibold">{t.truckNumber}</p><p className="text-xs text-gray-500">{t.service}</p></td>
                      <td className={tdCls}>{route(t)}</td>
                      <td className={tdCls}>{t.transporter?.name || '—'}</td>
                      <td className={tdCls}>{t.capacity} {t.capacityUnit}<p className="text-xs text-gray-500">{formatPrice(t.rateMinor)} · {t.rateLabel}</p></td>
                      <td className={tdCls}>{formatDate(t.availableDate)}</td>
                      <td className={tdCls}>{t.location ? <a className="text-xs font-semibold text-brand-blue hover:underline" href={`https://www.openstreetmap.org/?mlat=${t.location.lat}&mlon=${t.location.lng}#map=14/${t.location.lat}/${t.location.lng}`} target="_blank" rel="noopener noreferrer">{t.location.source === 'pin' ? 'Pin' : 'Address'} ↗</a> : <span className="text-xs text-amber-700">Not placed</span>}</td>
                      <td className={tdCls}>{t.status}</td>
                      <td className={tdCls}>{canManage && (t.status === 'blocked' ? <Button size="sm" variant="outline" onClick={() => act(() => adminApi.patch(`/trucks/${t.id}`, { status: 'active' }), 'Truck activated')}>Activate</Button> : <Button size="sm" variant="ghost" className="text-red-600" onClick={() => act(() => adminApi.patch(`/trucks/${t.id}`, { status: 'blocked' }), 'Truck blocked')}>Block</Button>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination className="mt-4" page={page} totalPages={trucks.data?.meta?.totalPages} onChange={setPage} />
        </Panel>
      )}
    </>
  );
}
