import { useState } from 'react';
import { CompanyCard } from '@/components/shop/PlaceOrder';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Circle, Copy, Minus, Package, Plus, ShoppingCart, Trash2, Truck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Navigation';
import { Modal } from '@/components/ui/Modal';
import { LocationFields } from '@/components/forms/LocationFields';
import { PageTitle } from '@/pages/buyer/BuyerPages';
import { useAuthStore } from '@/store/authStore';
import { CHECKOUT_STATUS, ORDER_STATUS, errorText, shopKeys, shopService, useCart, useSetCart } from '@/services/shop';
import { uploadService } from '@/services/platform';
import { cn, formatDate, formatPrice } from '@/lib/formatters';

const STEPS = ['pending_payment', 'payment_review', 'confirmed', 'packed', 'shipped', 'delivered'];

export function StatusPill({ status, refund }) {
  const s = refund === 'refunded' ? ORDER_STATUS.refunded : ORDER_STATUS[status] || { label: status, tone: 'bg-gray-100' };
  return <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold', s.tone)}>{s.label}{refund === 'pending' ? ' · refund due' : ''}</span>;
}

/** Flipkart-style progress bar + dated event list. */
export function OrderTimeline({ order }) {
  const reached = new Set(order.timeline.map((t) => t.status));
  return (
    <div>
      {order.status !== 'cancelled' && (
        <ol className="mb-4 grid grid-cols-3 gap-y-3 sm:grid-cols-6">
          {STEPS.map((st) => {
            const done = reached.has(st) || STEPS.indexOf(order.status) >= STEPS.indexOf(st);
            return <li key={st} className="flex flex-col items-center gap-1 text-center text-[11px]">{done ? <CheckCircle2 className="size-6 text-green-600" /> : <Circle className="size-6 text-gray-300" />}<span className={done ? 'font-semibold text-ink' : 'text-muted'}>{ORDER_STATUS[st].label}</span></li>;
          })}
        </ol>
      )}
      <ul className="space-y-2 border-l-2 border-line pl-4 text-sm">
        {[...order.timeline].reverse().map((t, i) => <li key={i}><p className="font-semibold">{ORDER_STATUS[t.status]?.label || t.status} <span className="text-xs font-normal text-muted">· {formatDate(t.at)} · by {t.by}</span></p>{t.note && <p className="text-muted">{t.note}</p>}</li>)}
      </ul>
    </div>
  );
}

function Items({ items }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((i, n) => (
        <li key={n} className="flex gap-3 py-3">
          {i.image ? <img src={i.image} alt="" className="size-16 shrink-0 rounded-lg border border-line object-cover" /> : <div className="grid size-16 shrink-0 place-items-center rounded-lg bg-gray-50"><Package className="size-6 text-muted" /></div>}
          <div className="min-w-0 flex-1 text-sm">
            {i.slug ? <Link to={`/product/${i.slug}`} className="font-semibold text-ink hover:text-navy-800">{i.title}</Link> : <p className="font-semibold">{i.title}</p>}
            <p className="text-xs text-muted">{i.optionLabel}</p>
            <p className="mt-1">{i.quantity} × {formatPrice(i.unitPriceMinor)} = <strong>{formatPrice(i.lineTotalMinor)}</strong></p>
            {i.specs?.length > 0 && <details className="mt-1 text-xs"><summary className="cursor-pointer text-brand-blue">Specifications</summary><dl className="mt-1 grid grid-cols-2 gap-x-3">{i.specs.map((s) => <div key={s.label} className="flex gap-1"><dt className="text-muted">{s.label}:</dt><dd className="font-medium">{s.value}</dd></div>)}</dl></details>}
          </div>
        </li>
      ))}
    </ul>
  );
}

const Address = ({ a }) => <p className="text-sm leading-relaxed">{a.name} · +91 {a.phone}<br />{a.businessName && <>{a.businessName}<br /></>}{a.line1}{a.line2 && `, ${a.line2}`}{a.landmark && `, ${a.landmark}`}<br />{a.city}, {a.state} – {a.pincode}{a.gstin && <><br />GSTIN {a.gstin}</>}</p>;

// ------------------------------------------------------------------ cart

export function CartPage() {
  const cart = useCart();
  const setCart = useSetCart();
  const [busy, setBusy] = useState('');
  if (cart.isPending) return <div className="container-page py-8"><Skeleton className="h-64 rounded-xl" /></div>;
  if (cart.isError) return <div className="container-page py-8"><ErrorState error={cart.error} onRetry={cart.refetch} /></div>;
  const c = cart.data;
  const act = async (id, fn) => { setBusy(id); try { setCart(await fn()); } catch (err) { toast.error(errorText(err)); } finally { setBusy(''); } };
  if (!c.items.length) return <div className="container-page py-12"><EmptyState icon={ShoppingCart} title="Your cart is empty" description="Open any product with a price and tap Add to cart." action={<Button to="/categories">Browse products</Button>} /></div>;
  const groups = Object.values(c.items.reduce((m, l) => { const k = l.seller?.id || 'none'; (m[k] ||= { seller: l.seller, lines: [] }).lines.push(l); return m; }, {}));
  return (
    <div className="container-page grid gap-6 py-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <h1 className="text-2xl font-extrabold text-navy-800">My cart ({c.count})</h1>
        {groups.map((g) => (
          <section key={g.seller?.id || 'none'} className="card p-4">
            <p className="mb-2 text-sm text-muted">Sold by {g.seller ? <Link to={`/supplier/${g.seller.slug}`} className="font-semibold text-navy-800">{g.seller.name}</Link> : '—'}{g.seller?.city && ` · ${g.seller.city}`}</p>
            <ul className="divide-y divide-line">
              {g.lines.map((l) => (
                <li key={l.id} className="flex gap-3 py-3">
                  {l.image ? <img src={l.image} alt="" className="size-20 shrink-0 rounded-lg border border-line object-cover" /> : <div className="size-20 shrink-0 rounded-lg bg-gray-50" />}
                  <div className="min-w-0 flex-1">
                    {l.slug ? <Link to={`/product/${l.slug}`} className="font-semibold text-ink hover:text-navy-800">{l.title}</Link> : <p className="font-semibold">{l.title}</p>}
                    <p className="text-xs text-muted">{l.optionLabel}</p>
                    {l.unitPriceMinor != null && <p className="mt-1 font-bold">{formatPrice(l.unitPriceMinor)} <span className="text-xs font-normal text-muted">/ {l.unit}</span></p>}
                    {l.problem && <p className="mt-1 text-sm text-red-600">{l.problem}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <div className="flex items-center overflow-hidden rounded-lg border border-line">
                        <button type="button" aria-label="Decrease" disabled={busy === l.id || l.quantity <= l.moq} onClick={() => act(l.id, () => shopService.setQty(l.id, l.quantity - 1))} className="grid size-9 place-items-center disabled:opacity-40"><Minus className="size-4" /></button>
                        <span className="w-12 text-center text-sm font-semibold">{l.quantity}</span>
                        <button type="button" aria-label="Increase" disabled={busy === l.id} onClick={() => act(l.id, () => shopService.setQty(l.id, l.quantity + 1))} className="grid size-9 place-items-center disabled:opacity-40"><Plus className="size-4" /></button>
                      </div>
                      <span className="text-xs text-muted">Min {l.moq}</span>
                      <button type="button" disabled={busy === l.id} onClick={() => act(l.id, () => shopService.remove(l.id))} className="inline-flex items-center gap-1 text-sm font-semibold text-red-600"><Trash2 className="size-4" /> Remove</button>
                    </div>
                  </div>
                  <p className="font-bold whitespace-nowrap">{formatPrice(l.lineTotalMinor)}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="card space-y-3 p-5">
          <h2 className="font-bold text-navy-800">Price details</h2>
          <div className="flex justify-between text-sm"><span>Items ({c.count})</span><span>{formatPrice(c.totalMinor)}</span></div>
          <div className="flex justify-between text-sm"><span>Sellers</span><span>{c.sellers} (one order each)</span></div>
          <div className="flex justify-between border-t border-line pt-3 text-lg font-extrabold"><span>Total payable</span><span>{formatPrice(c.totalMinor)}</span></div>
          <p className="text-xs text-muted">Listed prices. Freight, if any, is agreed with the seller before dispatch.</p>
          <Button to="/cart/checkout" disabled={!c.checkoutReady} className={cn('w-full bg-amber-500 hover:bg-amber-600', !c.checkoutReady && 'pointer-events-none opacity-50')}>Place order</Button>
          {!c.checkoutReady && <p className="text-xs text-red-600">Remove the unavailable items to continue.</p>}
        </div>
      </aside>
    </div>
  );
}

// ------------------------------------------------------------------ checkout (address)

const optional = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const addressSchema = z.object({
  name: z.string().trim().min(2, 'Enter the receiver name').max(120),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  businessName: optional(160),
  gstin: z.string().trim().toUpperCase().regex(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid GSTIN').optional(),
  line1: z.string().trim().min(5, 'Enter the delivery address').max(200),
  line2: optional(200),
  landmark: optional(120),
  state: z.string().trim().min(2, 'Select the state'),
  city: z.string().trim().min(2, 'Enter the city').max(80),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter the 6-digit PIN code'),
  note: optional(1000),
});
const ADDR_KEY = 'gek-delivery-address';
const savedAddress = () => { try { return JSON.parse(localStorage.getItem(ADDR_KEY) || 'null'); } catch { return null; } };

export function CheckoutPage() {
  const cart = useCart();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, control, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(addressSchema),
    defaultValues: { name: user?.name || '', phone: user?.phone || '', businessName: '', gstin: '', line1: '', line2: '', landmark: '', state: '', city: '', pincode: '', note: '', ...savedAddress() },
  });
  if (cart.isPending) return <div className="container-page py-8"><Skeleton className="h-64 rounded-xl" /></div>;
  if (cart.isError) return <div className="container-page py-8"><ErrorState error={cart.error} onRetry={cart.refetch} /></div>;
  const c = cart.data;
  if (!c.items.length) return <div className="container-page py-12"><EmptyState title="Nothing to check out" action={<Button to="/cart">Go to cart</Button>} /></div>;
  const submit = async ({ note, ...address }) => {
    setError('');
    try {
      const clean = Object.fromEntries(Object.entries(address).map(([k, v]) => [k, v || '']));
      const res = await shopService.checkout({ address: clean, note: note || '' });
      try { localStorage.setItem(ADDR_KEY, JSON.stringify(clean)); } catch { /* private mode */ }
      qc.invalidateQueries({ queryKey: ['cart'] });
      navigate(`/pay/${res._id}`, { replace: true });
    } catch (err) { setError(errorText(err)); }
  };
  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="container-page grid gap-6 py-8 lg:grid-cols-[1fr_340px]">
      <section className="card space-y-4 p-5">
        <h1 className="text-xl font-extrabold text-navy-800">Delivery address</h1>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Receiver name" required error={errors.name?.message}>{(a) => <Input {...a} autoComplete="name" {...register('name')} />}</Field>
          <Field label="Mobile number" required error={errors.phone?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} autoComplete="tel-national" {...register('phone')} />}</Field>
          <Field label="Business name" error={errors.businessName?.message}>{(a) => <Input {...a} autoComplete="organization" {...register('businessName')} />}</Field>
          <Field label="GSTIN (for GST invoice)" error={errors.gstin?.message}>{(a) => <Input {...a} maxLength={15} className="uppercase" {...register('gstin')} />}</Field>
          <Field label="Address (shop / house no., street)" required error={errors.line1?.message} className="sm:col-span-2">{(a) => <Input {...a} autoComplete="address-line1" {...register('line1')} />}</Field>
          <Field label="Area / locality" error={errors.line2?.message}>{(a) => <Input {...a} autoComplete="address-line2" {...register('line2')} />}</Field>
          <Field label="Landmark" error={errors.landmark?.message}>{(a) => <Input {...a} {...register('landmark')} />}</Field>
        </div>
        <LocationFields control={control} register={register} setValue={setValue} errors={errors} pincodeRequired />
        <Field label="Note for the seller" error={errors.note?.message}>{(a) => <Textarea {...a} rows={2} placeholder="Delivery timing, unloading help…" {...register('note')} />}</Field>
      </section>
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="card space-y-3 p-5">
          <h2 className="font-bold text-navy-800">Order summary</h2>
          {c.items.map((l) => <div key={l.id} className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate">{l.quantity} × {l.title}</span><span className="whitespace-nowrap">{formatPrice(l.lineTotalMinor)}</span></div>)}
          <div className="flex justify-between border-t border-line pt-3 text-lg font-extrabold"><span>Total</span><span>{formatPrice(c.totalMinor)}</span></div>
          <p className="text-xs text-muted">Next: pay by UPI or bank transfer to the ZorinMart company account and enter the UTR. Each seller gets its order after the payment is verified.</p>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <Button type="submit" loading={isSubmitting} className="w-full bg-amber-500 hover:bg-amber-600">Continue to payment</Button>
          <Button to="/cart" variant="ghost" className="w-full">Back to cart</Button>
        </div>
      </aside>
    </form>
  );
}

// ------------------------------------------------------------------ payment

export function PayPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['checkout', id], queryFn: () => shopService.checkoutDetails(id), refetchInterval: (s) => (s.state.data?.status === 'payment_submitted' ? 15000 : false) });
  const [f, setF] = useState({ method: 'upi', utr: '', payerName: '' });
  const [busy, setBusy] = useState(false);
  if (q.isPending) return <div className="container-page py-8"><Skeleton className="h-96 rounded-xl" /></div>;
  if (q.isError) return <div className="container-page py-8"><ErrorState error={q.error} onRetry={q.refetch} /></div>;
  const c = q.data;
  const canPay = ['awaiting_payment', 'rejected'].includes(c.status);
  const copy = (v) => navigator.clipboard?.writeText(v).then(() => toast.success('Copied'));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await shopService.pay(id, f); toast.success('Payment submitted. We will verify it shortly.'); await q.refetch(); qc.invalidateQueries({ queryKey: shopKeys.orders }); } catch (err) { toast.error(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <div className="container-page grid gap-6 py-8 lg:grid-cols-2">
      <section className="card space-y-4 p-5">
        <p className="text-xs text-muted">Payment {c.reference}</p>
        <h1 className="text-2xl font-extrabold text-navy-800">{formatPrice(c.amountMinor)}</h1>
        <p className={cn('rounded-lg p-3 text-sm font-semibold', c.status === 'paid' ? 'bg-green-50 text-green-800' : c.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-800')}>{CHECKOUT_STATUS[c.status]}</p>
        {c.status === 'rejected' && c.reviewNote && <p className="text-sm text-red-700">Reason: {c.reviewNote}. Check the UTR and submit again — no need to pay twice.</p>}
        {c.status === 'payment_submitted' && <p className="text-sm">UTR <strong>{c.payment?.utr}</strong> submitted. Orders go to the sellers as soon as the credit is verified (usually within one working day).</p>}
        {c.status === 'paid' && <p className="text-sm">Payment verified. Your orders are with the sellers for packing.</p>}
        <div><p className="mb-1 font-semibold">{c.orders.length} order{c.orders.length > 1 ? 's' : ''}</p>{c.orders.map((o) => <Link key={o._id} to={`/orders/${o._id}`} className="flex justify-between border-t border-line py-2 text-sm hover:text-navy-800"><span>{o.orderNumber} · {o.sellerName}</span><span className="font-semibold">{formatPrice(o.totalMinor)}</span></Link>)}</div>
        <div><p className="mb-1 font-semibold">Deliver to</p><Address a={c.address} /></div>
        {canPay && (
          <form onSubmit={submit} className="space-y-3 border-t border-line pt-4">
            <h2 className="font-bold">Paid? Enter the reference</h2>
            <Field label="Paid by">{(a) => <Select {...a} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="upi">UPI</option><option value="bank">Bank transfer (NEFT / RTGS / IMPS)</option></Select>}</Field>
            <Field label="UTR / transaction reference" required>{(a) => <Input {...a} required minLength={6} maxLength={40} autoComplete="off" value={f.utr} onChange={(e) => setF({ ...f, utr: e.target.value })} />}</Field>
            <Field label="Payer name (optional)">{(a) => <Input {...a} maxLength={120} value={f.payerName} onChange={(e) => setF({ ...f, payerName: e.target.value })} />}</Field>
            <Button type="submit" loading={busy} className="w-full">Submit payment</Button>
            <Button variant="ghost" className="w-full text-red-600" onClick={async () => { if (!window.confirm('Cancel these orders?')) return; try { await shopService.cancelCheckout(id); await q.refetch(); } catch (err) { toast.error(errorText(err)); } }}>Cancel order</Button>
          </form>
        )}
      </section>
      {canPay && (
        <section className="card space-y-4 p-5">
          <h2 className="font-bold">Pay to ZorinMart</h2>
          {c.qrDataUrl && <div className="text-center"><img src={c.qrDataUrl} alt={`UPI QR, ${formatPrice(c.amountMinor)}`} className="mx-auto size-64 max-w-full" /><p className="text-sm">Scan with any UPI app and pay exactly {formatPrice(c.amountMinor)}.</p><Button href={c.upiUri} variant="outline" className="mt-2 sm:hidden">Open UPI app</Button></div>}
          <dl className="space-y-2 text-sm">{[['Bank', c.merchant.bankName], ['Account holder', c.merchant.accountHolder], ['Account number', c.merchant.accountNumber], ['IFSC', c.merchant.ifsc], ['UPI ID', c.merchant.vpa]].filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex items-center justify-between gap-2"><dt className="text-muted">{k}</dt><dd className="flex items-center gap-2 font-semibold break-all">{v}<button type="button" aria-label={`Copy ${k}`} onClick={() => copy(v)}><Copy className="size-4 text-muted" /></button></dd></div>)}</dl>
          <p className="text-xs text-muted">Write {c.reference} in the payment remarks if your app allows it.</p>
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ buyer orders

export function MyOrders() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: [...shopKeys.orders, page], queryFn: () => shopService.orders({ page }) });
  return (
    <>
      <PageTitle title="My orders" action={<Button to="/cart" variant="outline"><ShoppingCart className="size-4" /> Cart</Button>} />
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isPending ? <Skeleton className="h-64" /> : !q.data.data.length ? <EmptyState icon={Package} title="No orders yet" description="Products with a price can be bought online — add them to your cart." action={<Button to="/categories">Browse products</Button>} /> : (
        <div className="space-y-3">
          {q.data.data.map((o) => (
            <Link key={o._id} to={`/orders/${o._id}`} className="card flex flex-wrap items-center gap-4 p-4 hover:border-navy-800">
              {o.items[0]?.image ? <img src={o.items[0].image} alt="" className="size-14 rounded-lg object-cover" /> : <Package className="size-10 text-muted" />}
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{o.items[0]?.title}{o.items.length > 1 && ` +${o.items.length - 1} more`}</p><p className="text-xs text-muted">{o.orderNumber} · {o.sellerName} · {formatDate(o.createdAt)}</p></div>
              <div className="text-right"><p className="font-bold">{formatPrice(o.totalMinor)}</p><StatusPill status={o.status} refund={o.refund?.status} /></div>
            </Link>
          ))}
          <Pagination page={page} totalPages={q.data.meta.totalPages} onChange={setPage} />
        </div>
      )}
    </>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const q = useQuery({ queryKey: [...shopKeys.orders, id], queryFn: () => shopService.order(id) });
  const [busy, setBusy] = useState(false);
  if (q.isPending) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const o = q.data;
  const act = async (status, note = '') => { setBusy(true); try { await shopService.orderStatus(o._id, { status, note }); await q.refetch(); toast.success('Order updated'); } catch (err) { toast.error(errorText(err)); } finally { setBusy(false); } };
  return (
    <>
      <PageTitle title={`Order ${o.orderNumber}`} description={`Placed ${formatDate(o.createdAt)} · sold by ${o.sellerName}`} action={<StatusPill status={o.status} refund={o.refund?.status} />} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <section className="card p-5"><OrderTimeline order={o} /></section>
          {o.shipment?.carrier && <section className="card p-5 text-sm"><h2 className="mb-2 flex items-center gap-2 font-bold"><Truck className="size-4" /> Shipment</h2><p>{o.shipment.carrier} · Tracking / LR <strong>{o.shipment.trackingNumber}</strong>{o.shipment.vehicleNumber && ` · Vehicle ${o.shipment.vehicleNumber}`}</p>{o.shipment.expectedDelivery && <p>Expected by {formatDate(o.shipment.expectedDelivery)}</p>}{o.shipment.trackingUrl && <a href={o.shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-blue">Track shipment →</a>}<DocketView shipment={o.shipment} /></section>}
          <section className="card p-5"><Items items={o.items} /><p className="mt-2 flex justify-between border-t border-line pt-3 font-extrabold"><span>Order total</span><span>{formatPrice(o.totalMinor)}</span></p></section>
        </div>
        <aside className="space-y-4">
          {o.company && <CompanyCard company={o.company} />}
          <section className="card p-5"><h2 className="mb-2 font-bold">Delivery address</h2><Address a={o.address} /></section>
          {o.cancel?.reason && <section className="card p-5 text-sm"><p><strong>Cancelled</strong> by {o.cancel.by}: {o.cancel.reason}</p>{o.refund?.status === 'pending' && <p className="mt-1">Refund of {formatPrice(o.refund.amountMinor)} is being processed.</p>}{o.refund?.status === 'refunded' && <p className="mt-1 text-green-700">Refunded {formatPrice(o.refund.amountMinor)} · {o.refund.reference}</p>}</section>}
          <section className="card space-y-2 p-5">
            {['pending_payment', 'payment_review'].includes(o.status) && <Button to={`/pay/${o.checkoutId?._id || o.checkoutId}`} className="w-full">{o.status === 'pending_payment' ? 'Pay now' : 'View payment'}</Button>}
            {o.status === 'shipped' && <Button loading={busy} className="w-full" onClick={() => act('delivered')}>I have received it</Button>}
            {['confirmed', 'packed'].includes(o.status) && <Button variant="outline" loading={busy} className="w-full text-red-600" onClick={() => { const r = window.prompt('Reason for cancelling (refund goes to your account)'); if (r !== null) act('cancelled', r); }}>Cancel order</Button>}
            {o.sellerId?.slug && <Button to={`/supplier/${o.sellerId.slug}`} variant="ghost" className="w-full">Contact seller</Button>}
          </section>
        </aside>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ seller order desk

const SELLER_TABS = [['', 'All'], ['confirmed', 'To pack'], ['packed', 'To ship'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];

export function SellerOrders() {
  const [status, setStatus] = useState('confirmed');
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: [...shopKeys.sellerOrders, status, page], queryFn: () => shopService.sellerOrders({ status: status || undefined, page }), refetchInterval: 60_000 });
  const counts = q.data?.meta?.counts || {};
  return (
    <>
      <PageTitle title="Orders" description="Paid orders appear here after ZorinMart verifies the buyer's payment. Pack, ship with tracking / LR number, then mark delivered." />
      <div className="mb-4 flex flex-wrap gap-2">{SELLER_TABS.map(([k, l]) => <button key={k} type="button" onClick={() => { setStatus(k); setPage(1); }} className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold', status === k ? 'border-navy-800 bg-navy-800 text-white' : 'border-line')}>{l}{k && counts[k] ? ` (${counts[k]})` : ''}</button>)}</div>
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isPending ? <Skeleton className="h-64" /> : !q.data.data.length ? <EmptyState icon={Package} title="No orders here" description="Buyers order your priced listings with Add to cart / Buy now." /> : (
        <div className="space-y-3">
          {q.data.data.map((o) => (
            <Link key={o._id} to={`/seller/orders/${o._id}`} className="card flex flex-wrap items-center gap-4 p-4 hover:border-navy-800">
              <div className="min-w-0 flex-1"><p className="font-semibold">{o.orderNumber} · {o.items.map((i) => `${i.quantity} × ${i.title}`).join(', ')}</p><p className="text-xs text-muted">{o.address.name} · {o.address.city}, {o.address.state} {o.address.pincode} · {formatDate(o.createdAt)}</p></div>
              <div className="text-right"><p className="font-bold">{formatPrice(o.totalMinor)}</p><StatusPill status={o.status} refund={o.refund?.status} /></div>
            </Link>
          ))}
          <Pagination page={page} totalPages={q.data.meta.totalPages} onChange={setPage} />
        </div>
      )}
    </>
  );
}

/** Uploads docket / LR / e-way bill photos; returns their URLs through onChange. */
export function DocketUpload({ value, onChange }) {
  const [busy, setBusy] = useState(false);
  const add = async (files) => {
    if (!files?.length) return;
    setBusy(true);
    try { onChange([...value, ...(await uploadService.images([...files].slice(0, 6 - value.length)))]); } catch (err) { toast.error(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <div>
      <p className="field-label">Docket / LR / e-way bill photos</p>
      <div className="flex flex-wrap gap-2">
        {value.map((u) => <span key={u} className="relative"><img src={u} alt="Docket" className="size-16 rounded-lg border object-cover" /><button type="button" aria-label="Remove" onClick={() => onChange(value.filter((x) => x !== u))} className="absolute -top-1.5 -right-1.5 rounded-full bg-white px-1 text-xs shadow">✕</button></span>)}
        {value.length < 6 && <label className={cn('grid size-16 cursor-pointer place-items-center rounded-lg border-2 border-dashed text-xs text-muted', busy && 'opacity-50')}>{busy ? '…' : '+ Photo'}<input type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => add(e.target.files)} /></label>}
      </div>
    </div>
  );
}

export function DocketView({ shipment }) {
  if (!shipment?.docketImages?.length && !shipment?.ewayBill && !shipment?.invoiceNumber) return null;
  return (
    <div className="mt-3 text-sm">
      {(shipment.invoiceNumber || shipment.ewayBill) && <p>{shipment.invoiceNumber && <>Invoice <strong>{shipment.invoiceNumber}</strong> </>}{shipment.ewayBill && <>· E-way bill <strong>{shipment.ewayBill}</strong></>}</p>}
      {shipment.docketImages?.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{shipment.docketImages.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer"><img src={u} alt="Dispatch docket" className="size-20 rounded-lg border object-cover" /></a>)}</div>}
    </div>
  );
}

export function ShipForm({ onSubmit, busy }) {
  const [f, setF] = useState({ carrier: '', trackingNumber: '', vehicleNumber: '', trackingUrl: '', expectedDelivery: '', invoiceNumber: '', ewayBill: '', note: '' });
  const [dockets, setDockets] = useState([]);
  const bind = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ status: 'shipped', ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), ...(dockets.length ? { docketImages: dockets } : {}) }); }}>
      <Field label="Courier / transporter" required>{(a) => <Input {...a} required maxLength={120} placeholder="e.g. VRL Logistics, Delhivery, own vehicle" {...bind('carrier')} />}</Field>
      <Field label="Tracking / LR / docket number" required>{(a) => <Input {...a} required maxLength={120} {...bind('trackingNumber')} />}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Vehicle number">{(a) => <Input {...a} maxLength={40} {...bind('vehicleNumber')} />}</Field>
        <Field label="Expected delivery">{(a) => <Input {...a} type="date" {...bind('expectedDelivery')} />}</Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Invoice number">{(a) => <Input {...a} maxLength={60} {...bind('invoiceNumber')} />}</Field>
        <Field label="E-way bill number">{(a) => <Input {...a} maxLength={40} {...bind('ewayBill')} />}</Field>
      </div>
      <DocketUpload value={dockets} onChange={setDockets} />
      <Field label="Tracking link">{(a) => <Input {...a} type="url" maxLength={500} placeholder="https://" {...bind('trackingUrl')} />}</Field>
      <Field label="Note to buyer">{(a) => <Input {...a} maxLength={500} {...bind('note')} />}</Field>
      <Button type="submit" loading={busy} className="w-full">Mark as shipped</Button>
    </form>
  );
}

function AddDocket({ onSave }) {
  const [urls, setUrls] = useState([]);
  const [busy, setBusy] = useState(false);
  return (
    <div className="border-t border-line pt-3">
      <DocketUpload value={urls} onChange={setUrls} />
      {urls.length > 0 && <Button size="sm" className="mt-2 w-full" loading={busy} onClick={async () => { setBusy(true); try { await onSave(urls); setUrls([]); } catch (err) { toast.error(errorText(err)); } finally { setBusy(false); } }}>Save docket</Button>}
    </div>
  );
}

export function SellerOrderDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...shopKeys.sellerOrders, id], queryFn: () => shopService.sellerOrder(id) });
  const [busy, setBusy] = useState(false);
  const [shipping, setShipping] = useState(false);
  if (q.isPending) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const o = q.data;
  const act = async (body) => { setBusy(true); try { await shopService.sellerStatus(o._id, body); setShipping(false); await q.refetch(); qc.invalidateQueries({ queryKey: shopKeys.sellerOrders }); toast.success('Order updated — buyer notified'); } catch (err) { toast.error(errorText(err)); } finally { setBusy(false); } };
  return (
    <>
      <PageTitle title={`Order ${o.orderNumber}`} description={`Paid order · placed ${formatDate(o.createdAt)}`} action={<StatusPill status={o.status} refund={o.refund?.status} />} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <section className="card p-5"><Items items={o.items} /><p className="mt-2 flex justify-between border-t border-line pt-3 font-extrabold"><span>Order value</span><span>{formatPrice(o.totalMinor)}</span></p>{o.note && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">Buyer note: {o.note}</p>}</section>
          <section className="card p-5"><OrderTimeline order={o} /></section>
        </div>
        <aside className="space-y-4">
          <section className="card p-5"><h2 className="mb-2 font-bold">Ship to</h2><Address a={o.address} />{o.buyerId?.email && <p className="mt-2 text-xs text-muted">{o.buyerId.email}</p>}</section>
          <section className="card space-y-2 p-5">
            {o.status === 'confirmed' && <Button loading={busy} className="w-full" onClick={() => act({ status: 'packed' })}>Mark as packed</Button>}
            {o.status === 'packed' && <Button className="w-full" onClick={() => setShipping(true)}>Ship order</Button>}
            {o.status === 'shipped' && <Button loading={busy} className="w-full" onClick={() => act({ status: 'delivered' })}>Mark as delivered</Button>}
            {['confirmed', 'packed'].includes(o.status) && <Button variant="outline" loading={busy} className="w-full text-red-600" onClick={() => { const r = window.prompt('Why are you cancelling? The buyer is refunded.'); if (r) act({ status: 'cancelled', note: r }); }}>Cancel order</Button>}
            {o.shipment?.carrier && <p className="text-sm">Shipped via {o.shipment.carrier} · {o.shipment.trackingNumber}</p>}
            <DocketView shipment={o.shipment} />
            {['shipped', 'delivered'].includes(o.status) && <AddDocket onSave={async (urls) => { await shopService.sellerDocket(o._id, { docketImages: urls }); await q.refetch(); toast.success('Docket uploaded — buyer notified'); }} />}
          </section>
        </aside>
      </div>
      <Modal open={shipping} onClose={() => !busy && setShipping(false)} title="Ship order"><ShipForm busy={busy} onSubmit={act} /></Modal>
    </>
  );
}
