import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi, adminCan, useAdminStore } from '@/admin/adminApi';
import { AdminHeader, Panel, tdCls, thCls } from '@/admin/components/AdminUI';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Field, Input, Select } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { DocketView, OrderTimeline, ShipForm, StatusPill } from '@/pages/shop/ShopPages';
import { CHECKOUT_STATUS, ORDER_STATUS, errorText } from '@/services/shop';
import { cn, formatDate, formatPrice } from '@/lib/formatters';

const TABS = [['payments', 'Payments to verify'], ['', 'All orders'], ['confirmed', 'To pack'], ['packed', 'To ship'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled'], ['refund_pending', 'Refunds due'], ['pending_payment', 'Unpaid']];

function Payments({ canPay }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('payment_submitted');
  const q = useQuery({ queryKey: ['admin', 'shop-payments', status], queryFn: () => adminApi.get('/shop-orders/payments', { status }), refetchInterval: 20000 });
  const [review, setReview] = useState(null);
  return (
    <>
      <Select className="mb-4 w-56" aria-label="Payment status" value={status} onChange={(e) => setStatus(e.target.value)}>{Object.entries(CHECKOUT_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value="">All</option></Select>
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isPending ? <Skeleton className="h-48" /> : !q.data.length ? <EmptyState title="Nothing here" description="Buyer payments for cart orders appear here after they submit the UTR." /> : (
        <div className="space-y-3">
          {q.data.map((c) => (
            <article key={c._id} className="rounded-xl border p-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div><h3 className="font-bold">{c.reference} · ₹{(c.amountMinor / 100).toLocaleString('en-IN', { minimumFractionDigits: c.amountMinor % 100 ? 2 : 0 })}</h3><p className="text-sm">{c.buyerId?.name} · {c.buyerId?.phone} · {c.buyerId?.email}</p><p className="text-xs text-gray-500">{CHECKOUT_STATUS[c.status]} · {formatDate(c.payment?.submittedAt || c.createdAt)}</p></div>
                {canPay && c.status === 'payment_submitted' && <div className="flex gap-2"><Button size="sm" onClick={() => setReview({ c, action: 'approve' })}>Verify & approve</Button><Button size="sm" variant="outline" onClick={() => setReview({ c, action: 'reject' })}>Reject</Button></div>}
              </div>
              <div className="mt-3 grid gap-2 rounded-lg bg-gray-50 p-3 text-sm sm:grid-cols-2"><p>Method: <strong>{c.payment?.method || '—'}</strong></p><p className="break-all">UTR: <strong>{c.payment?.utr || '—'}</strong></p><p>Payer: {c.payment?.payerName || '—'}</p><p>Deliver to: {c.address?.city}, {c.address?.state} {c.address?.pincode}</p></div>
              <ul className="mt-2 text-sm">{c.orders.map((o) => <li key={o._id}>{o.orderNumber} · {o.sellerName} · {formatPrice(o.totalMinor)} · {ORDER_STATUS[o.status]?.label}</li>)}</ul>
              {c.reviewNote && <p className="mt-2 text-sm">Review: {c.reviewNote}</p>}
            </article>
          ))}
        </div>
      )}
      {review && <ReviewModal value={review} onClose={() => setReview(null)} onDone={() => { setReview(null); qc.invalidateQueries({ queryKey: ['admin'] }); }} />}
    </>
  );
}

function ReviewModal({ value: { c, action }, onClose, onDone }) {
  const [amount, setAmount] = useState(''); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const approving = action === 'approve';
  return (
    <Modal open onClose={() => !busy && onClose()} title={approving ? 'Verify order payment' : 'Reject order payment'}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError('');
        try { await adminApi.post(`/shop-orders/payments/${c._id}/${action}`, approving ? { receivedAmount: Number(amount), note: text } : { reason: text }); toast.success(approving ? 'Payment approved — orders sent to sellers' : 'Payment rejected'); onDone(); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
      }}>
        <p className="text-sm">{c.reference} · UTR <strong>{c.payment?.utr}</strong> · total <strong>₹{(c.amountMinor / 100).toFixed(2).replace(/\.00$/, '')}</strong></p>
        {approving && <Field label="Amount credited in the bank (INR)" required hint="Must match the order total (a difference under ₹1 is accepted).">{(a) => <Input {...a} type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>}
        <Field label={approving ? 'Note (optional)' : 'Reason shown to the buyer'} required={!approving}>{(a) => <Input {...a} required={!approving} minLength={approving ? undefined : 3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <Button type="submit" loading={busy} className="w-full">{approving ? 'Approve & send to sellers' : 'Reject payment'}</Button>
      </form>
    </Modal>
  );
}

function OrderDrawer({ id, onClose, canManage }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'shop-order', id], queryFn: () => adminApi.get(`/shop-orders/${id}`) });
  const [busy, setBusy] = useState(false); const [shipping, setShipping] = useState(false);
  const act = async (url, body, msg) => { setBusy(true); try { await adminApi.post(url, body); toast.success(msg); setShipping(false); await q.refetch(); qc.invalidateQueries({ queryKey: ['admin', 'shop-orders'] }); } catch (err) { toast.error(errorText(err)); } finally { setBusy(false); } };
  const o = q.data;
  return (
    <Modal open onClose={onClose} title={o ? `Order ${o.orderNumber}` : 'Order'} className="max-w-3xl">
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : !o ? <Skeleton className="h-64" /> : shipping ? <ShipForm busy={busy} onSubmit={(b) => act(`/shop-orders/${o._id}/status`, b, 'Marked shipped')} /> : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2"><StatusPill status={o.status} refund={o.refund?.status} /><span className="text-gray-500">Payment {o.checkoutId?.reference} · {CHECKOUT_STATUS[o.checkoutId?.status]}</span></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Buyer</p><p className="font-semibold">{o.buyerId?.name || 'Deleted user'}</p><p>{o.buyerId?.phone} · {o.buyerId?.email}</p><p className="mt-1 text-xs">{o.address.name}, {o.address.line1}{o.address.line2 && `, ${o.address.line2}`}, {o.address.city}, {o.address.state} {o.address.pincode}{o.address.gstin && ` · GSTIN ${o.address.gstin}`}</p></div>
            <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Seller</p><p className="font-semibold">{o.sellerId?.publicName || o.sellerName}</p><p>{o.sellerId?.city}, {o.sellerId?.state}</p>{o.shipment?.carrier && <p className="mt-1">Shipped: {o.shipment.carrier} · {o.shipment.trackingNumber}</p>}<DocketView shipment={o.shipment} /></div>
          </div>
          <table className="w-full"><thead><tr><th className={thCls}>Item</th><th className={thCls}>Qty</th><th className={thCls}>Amount</th></tr></thead><tbody>{o.items.map((i, n) => <tr key={n}><td className={tdCls}>{i.title}<p className="text-xs text-gray-500">{i.optionLabel}</p></td><td className={tdCls}>{i.quantity}</td><td className={tdCls}>{formatPrice(i.lineTotalMinor)}</td></tr>)}</tbody></table>
          <p className="text-right font-bold">Total {formatPrice(o.totalMinor)}</p>
          <OrderTimeline order={o} />
          {canManage && (
            <div className="flex flex-wrap gap-2 border-t pt-3">
              {o.status === 'confirmed' && <Button size="sm" loading={busy} onClick={() => act(`/shop-orders/${o._id}/status`, { status: 'packed' }, 'Marked packed')}>Mark packed</Button>}
              {['confirmed', 'packed'].includes(o.status) && <Button size="sm" onClick={() => setShipping(true)}>Mark shipped</Button>}
              {o.status === 'shipped' && <Button size="sm" loading={busy} onClick={() => act(`/shop-orders/${o._id}/status`, { status: 'delivered' }, 'Marked delivered')}>Mark delivered</Button>}
              {!['delivered', 'cancelled'].includes(o.status) && <Button size="sm" variant="outline" className="text-red-600" onClick={() => { const r = window.prompt('Reason for cancelling'); if (r) act(`/shop-orders/${o._id}/status`, { status: 'cancelled', note: r }, 'Order cancelled'); }}>Cancel order</Button>}
              {o.refund?.status === 'pending' && <Button size="sm" variant="outline" onClick={() => { const ref = window.prompt(`Refund ₹${o.refund.amountMinor / 100} — enter the bank / UPI refund reference`); if (ref) act(`/shop-orders/${o._id}/refund`, { reference: ref, amount: o.refund.amountMinor / 100 }, 'Refund recorded'); }}>Record refund</Button>}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function ShopOrdersPage() {
  const admin = useAdminStore((s) => s.admin);
  const [tab, setTab] = useState('payments');
  const [filters, setFilters] = useState({ q: '', page: 1 });
  const [open, setOpen] = useState(null);
  const summary = useQuery({ queryKey: ['admin', 'shop-orders', 'summary'], queryFn: () => adminApi.get('/shop-orders/summary'), refetchInterval: 30000 });
  const list = useQuery({ queryKey: ['admin', 'shop-orders', tab, filters], queryFn: () => adminApi.list('/shop-orders', { status: tab, ...filters }), enabled: tab !== 'payments', placeholderData: keepPreviousData });
  const s = summary.data;
  const badge = (k) => (k === 'payments' ? s?.paymentsToVerify : k === 'refund_pending' ? s?.refundsPending : k ? s?.byStatus?.[k]?.count : null);
  return (
    <>
      <AdminHeader title="Shop orders" description="Cart orders from the website and app: verify the buyer's UPI / bank payment, then sellers pack and ship. Follow every order and settle refunds here." />
      <Panel>
        <div className="mb-4 flex flex-wrap gap-2">{TABS.map(([k, l]) => <button key={k} type="button" onClick={() => { setTab(k); setFilters({ q: '', page: 1 }); }} className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold', tab === k ? 'border-[#0B2A4A] bg-[#0B2A4A] text-white' : 'border-gray-200')}>{l}{badge(k) ? ` (${badge(k)})` : ''}</button>)}</div>
        {tab === 'payments' ? <Payments canPay={adminCan(admin, 'payments.manage')} /> : (
          <>
            <Input className="mb-4 max-w-sm" aria-label="Search orders" placeholder="Order no., seller, buyer, phone, product or LR no." value={filters.q} onChange={(e) => setFilters({ q: e.target.value, page: 1 })} />
            {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? <Skeleton className="h-64" /> : !list.data.data.length ? <EmptyState title="No orders" /> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px]"><thead><tr><th className={thCls}>Order</th><th className={thCls}>Buyer</th><th className={thCls}>Seller</th><th className={thCls}>Total</th><th className={thCls}>Status</th><th className={thCls}>Placed</th></tr></thead>
                  <tbody>{list.data.data.map((o) => (
                    <tr key={o._id} className="cursor-pointer hover:bg-gray-50" onClick={() => setOpen(o._id)}>
                      <td className={tdCls}><span className="font-semibold text-[#1D4ED8]">{o.orderNumber}</span><p className="text-xs text-gray-500">{o.items.length} item(s)</p></td>
                      <td className={tdCls}>{o.address.name}<p className="text-xs text-gray-500">{o.address.city} · {o.address.phone}</p></td>
                      <td className={tdCls}>{o.sellerName}</td>
                      <td className={tdCls}>{formatPrice(o.totalMinor)}</td>
                      <td className={tdCls}><StatusPill status={o.status} refund={o.refund?.status} /></td>
                      <td className={tdCls}>{formatDate(o.createdAt)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            {list.data && <Pagination className="mt-4" page={filters.page} totalPages={list.data.meta.totalPages} onChange={(page) => setFilters({ ...filters, page })} />}
          </>
        )}
      </Panel>
      {open && <OrderDrawer id={open} onClose={() => setOpen(null)} canManage={adminCan(admin, 'orders.manage')} />}
    </>
  );
}
