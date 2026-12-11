import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, ExternalLink, ImagePlus, Loader2, Megaphone, Plus, Trash2, X } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { PageTitle } from '@/pages/buyer/BuyerPages';
import { get, patch, post } from '@/lib/apiClient';
import { INDIA_STATES } from '@/lib/constants';
import { cn, formatDate, formatPrice } from '@/lib/formatters';
import { useCategories } from '@/hooks/useCatalog';
import { uploadService } from '@/services/platform';
import { LeadsTable } from '@/pages/shared/MemberLeads';

const STATES = Object.keys(INDIA_STATES);
const MOBILE = /^[6-9]\d{9}$/;
const YOUTUBE = /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{6,}/;

function Card({ title, description, children }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-base font-bold text-navy-800">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function MembershipNote({ status }) {
  if (!status) return null;
  if (status.subscriber) {
    return <p className="flex items-start gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-800"><CheckCircle2 className="mt-0.5 size-4 shrink-0" /> {status.kind === 'trial' ? 'Free trial' : 'Membership'} active{status.until ? ` until ${formatDate(status.until)}` : ''} — dealers see your Call and WhatsApp buttons.</p>;
  }
  return <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Your trial has ended. Dealers can still send enquiries, but the Call and WhatsApp buttons appear only with an active membership. <a href="/packages" className="font-semibold underline">View membership</a></p>;
}

// ================================================================ My storefront

export function SellerStorefront() {
  const q = useQuery({ queryKey: ['seller', 'storefront'], queryFn: () => get('/seller/storefront'), refetchOnWindowFocus: false });
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  return <StorefrontForm data={q.data} />;
}

function StorefrontForm({ data }) {
  const qc = useQueryClient();
  const q = { data };
  const [f, setF] = useState(data);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [video, setVideo] = useState('');
  const [offering, setOffering] = useState('');
  const up = (path, value) => setF((cur) => {
    const [a, b, c] = path.split('.');
    if (c) return { ...cur, [a]: { ...cur[a], [b]: { ...cur[a][b], [c]: value } } };
    if (b) return { ...cur, [a]: { ...cur[a], [b]: value } };
    return { ...cur, [a]: value };
  });
  const text = (label, path, props = {}) => {
    const value = path.split('.').reduce((o, k) => o?.[k], f) ?? '';
    return <Field label={label} hint={props.hint}>{(a) => <Input {...a} value={value} onChange={(e) => up(path, e.target.value)} {...props.input} />}</Field>;
  };
  const upload = async (e) => {
    const files = [...e.target.files].slice(0, Math.max(0, 16 - f.gallery.length));
    e.target.value = '';
    if (!files.length) return;
    setUploading(true);
    try {
      const urls = await uploadService.images(files.slice(0, 6));
      up('gallery', [...f.gallery, ...urls]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };
  const save = async () => {
    for (const [label, v] of [['Call number', f.contact.phone], ['WhatsApp number', f.contact.whatsapp]]) if (v && !MOBILE.test(v)) return toast.error(`${label}: enter a valid 10-digit mobile number`);
    setBusy(true);
    try {
      const { display, contact, address, factory, team, offerings, serviceArea, serviceStates, gallery, videos } = f;
      const saved = await patch('/seller/storefront', { display, contact, address, factory, team, offerings, serviceArea, serviceStates, gallery, videos });
      setF({ ...f, ...saved });
      qc.invalidateQueries({ queryKey: ['seller', 'storefront'] });
      toast.success('Storefront saved — dealers see the changes now');
    } catch (err) {
      toast.error(err.details?.[0]?.message || err.message);
    } finally {
      setBusy(false);
    }
  };
  const sections = Object.entries(q.data.sections);

  return (
    <>
      <Seo title="My storefront" noindex />
      <PageTitle title="My Storefront" description="Choose what dealers see on your supplier page — on the website and in the app." action={<div className="flex gap-2"><Button to={`/supplier/${q.data.slug}`} variant="outline" target="_blank"><ExternalLink className="size-4" /> View my page</Button><Button onClick={save} loading={busy}>Save changes</Button></div>} />
      <div className="max-w-4xl space-y-5">
        <MembershipNote status={q.data.status} />
        <Card title="Show on my profile" description="Tick what dealers should see. Unticked sections are hidden everywhere.">
          <ul className="grid gap-2 sm:grid-cols-2">
            {sections.map(([key, s]) => (
              <li key={key}>
                <label className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3', f.display[key] ? 'border-cta bg-cta/5' : 'border-line')}>
                  <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-cta)]" checked={!!f.display[key]} onChange={(e) => up(`display.${key}`, e.target.checked)} />
                  <span><span className="block text-sm font-semibold text-ink">{s.label}</span><span className="block text-xs text-muted">{s.hint}</span></span>
                </label>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Contact buttons" description="Numbers used by the Call Now and WhatsApp buttons.">
          <div className="grid gap-3 sm:grid-cols-2">
            {text('Call number', 'contact.phone', { input: { inputMode: 'numeric', maxLength: 10, placeholder: '10-digit mobile' } })}
            {text('WhatsApp number', 'contact.whatsapp', { input: { inputMode: 'numeric', maxLength: 10, placeholder: '10-digit mobile' } })}
            {text('Business email', 'contact.email', { input: { type: 'email' } })}
            {text('Website', 'contact.website', { input: { placeholder: 'https://' } })}
          </div>
        </Card>
        <Card title="Address & service area">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">{text('Office address', 'address.line')}</div>
            {text('Google Maps link', 'address.mapLink', { input: { placeholder: 'https://maps.google.com/…' } })}
            {text('Service area', 'serviceArea', { input: { placeholder: 'e.g. PAN India' } })}
            {text('Factory city', 'factory.city')}
            {text('Factory state', 'factory.state')}
            {text('Factory address', 'factory.address')}
            {text('Production capacity (units / month)', 'factory.capacity')}
          </div>
        </Card>
        <Card title="What you offer" description="Items and services shown under Categories on your page.">
          <div className="flex flex-wrap gap-2">
            {f.offerings.map((o) => <span key={o} className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-3 py-1 text-sm text-navy-800">{o}<button type="button" onClick={() => up('offerings', f.offerings.filter((x) => x !== o))} aria-label={`Remove ${o}`}><X className="size-3.5" /></button></span>)}
          </div>
          <form className="mt-3 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); const v = offering.trim(); if (v && !f.offerings.includes(v)) up('offerings', [...f.offerings, v]); setOffering(''); }}>
            <Input value={offering} onChange={(e) => setOffering(e.target.value)} placeholder="e.g. LFP battery 60V 30Ah" maxLength={120} />
            <Button type="submit" variant="outline"><Plus className="size-4" /> Add</Button>
          </form>
        </Card>
        <Card title="Photos" description="Factory, showroom and product photos (up to 16).">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {f.gallery.map((src) => (
              <div key={src} className="group relative aspect-square overflow-hidden rounded-lg border border-line">
                <img src={src} alt="" className="size-full object-cover" />
                <button type="button" onClick={() => up('gallery', f.gallery.filter((x) => x !== src))} className="absolute top-1 right-1 rounded-full bg-white/90 p-1 text-red-600 shadow" aria-label="Remove photo"><Trash2 className="size-3.5" /></button>
              </div>
            ))}
            {f.gallery.length < 16 && (
              <label className={cn('grid aspect-square cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line text-muted hover:border-navy-800', uploading && 'pointer-events-none opacity-60')}>
                {uploading ? <Loader2 className="size-6 animate-spin" /> : <span className="text-center text-xs"><ImagePlus className="mx-auto mb-1 size-6" />Add photos</span>}
                <input type="file" accept="image/*" multiple hidden onChange={upload} />
              </label>
            )}
          </div>
        </Card>
        <Card title="Videos" description="Paste YouTube links (youtube.com or youtu.be), up to 8.">
          <ul className="space-y-2">
            {f.videos.map((v) => <li key={v} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm"><span className="truncate">{v}</span><button type="button" onClick={() => up('videos', f.videos.filter((x) => x !== v))} className="text-red-600" aria-label="Remove video"><Trash2 className="size-4" /></button></li>)}
          </ul>
          {f.videos.length < 8 && (
            <form className="mt-3 flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); const v = video.trim(); if (!YOUTUBE.test(v)) return toast.error('Paste a YouTube link, e.g. https://youtu.be/…'); if (!f.videos.includes(v)) up('videos', [...f.videos, v]); setVideo(''); }}>
              <Input value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
              <Button type="submit" variant="outline"><Plus className="size-4" /> Add</Button>
            </form>
          )}
        </Card>
        <Card title="Team contacts" description="Shown only if “Team contacts” is ticked above.">
          <div className="space-y-3">
            {[['md', 'Managing director'], ['sales', 'Sales'], ['service', 'Service']].map(([k, label]) => (
              <div key={k} className="grid gap-3 sm:grid-cols-3">
                {text(`${label} — name`, `team.${k}.name`)}
                {text('Mobile', `team.${k}.mobile`, { input: { inputMode: 'numeric', maxLength: 10 } })}
                {text('Email', `team.${k}.email`, { input: { type: 'email' } })}
              </div>
            ))}
          </div>
        </Card>
        <div className="flex justify-end"><Button onClick={save} loading={busy} size="lg">Save changes</Button></div>
      </div>
    </>
  );
}

// ================================================================ Facebook leads

const ORDER_STATUS = {
  awaiting_payment: ['Awaiting payment', 'bg-amber-100 text-amber-900'],
  payment_submitted: ['Payment under review', 'bg-blue-100 text-blue-900'],
  active: ['Active — receiving leads', 'bg-green-100 text-green-800'],
  completed: ['Completed', 'bg-gray-100 text-gray-700'],
  rejected: ['Payment not verified', 'bg-red-100 text-red-800'],
  cancelled: ['Cancelled', 'bg-gray-100 text-gray-500'],
};
export const OrderStatus = ({ status }) => <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', ORDER_STATUS[status]?.[1])}>{ORDER_STATUS[status]?.[0] || status}</span>;

function PayForm({ order, onDone }) {
  const [v, setV] = useState({ method: 'upi', utr: '', payerName: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (v.utr.trim().length < 6) return toast.error('Enter the UTR / transaction reference from your bank or UPI app');
    setBusy(true);
    try {
      await post(`/lead-orders/${order._id}/submit`, { method: v.method, utr: v.utr.trim(), payerName: v.payerName.trim() });
      toast.success('Payment submitted. Leads start arriving once our team verifies it.');
      onDone();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <Field label="Paid by">{(a) => <Select {...a} value={v.method} onChange={(e) => setV({ ...v, method: e.target.value })}><option value="upi">UPI</option><option value="bank">Bank transfer (NEFT / IMPS / RTGS)</option></Select>}</Field>
      <Field label="UTR / transaction ref." required>{(a) => <Input {...a} value={v.utr} onChange={(e) => setV({ ...v, utr: e.target.value })} maxLength={40} />}</Field>
      <Field label="Payer name">{(a) => <Input {...a} value={v.payerName} onChange={(e) => setV({ ...v, payerName: e.target.value })} maxLength={120} />}</Field>
      <Button type="submit" loading={busy} className="sm:col-span-3">I have paid — submit</Button>
    </form>
  );
}

function OrderView({ id, onClose }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lead-orders', id], queryFn: () => get(`/lead-orders/${id}`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['lead-orders'] }); };
  const o = q.data;
  const cancel = async () => {
    if (!window.confirm('Cancel this unpaid order?')) return;
    try { await post(`/lead-orders/${id}/cancel`); toast.success('Order cancelled'); refresh(); onClose(); } catch (err) { toast.error(err.message); }
  };
  return (
    <Modal open onClose={onClose} title={o ? `${o.packName} — ${o.quantity} leads` : 'Lead order'} className="max-w-3xl">
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : !o ? <Skeleton className="h-64" /> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{o.reference} · {formatPrice(o.amountMinor)} incl. GST</span>
            <OrderStatus status={o.status} />
          </div>
          {o.reviewNote && o.status === 'rejected' && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{o.reviewNote}</p>}
          {['awaiting_payment', 'rejected'].includes(o.status) && (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                {o.qrDataUrl && <div className="text-center"><img src={o.qrDataUrl} alt={`UPI QR, ${formatPrice(o.amountMinor)}`} className="mx-auto size-56 max-w-full" /><Button href={o.upiUri} size="sm" className="mt-2">Open UPI app</Button></div>}
                <dl className="space-y-2 text-sm">{[['Amount', formatPrice(o.amountMinor)], ['Bank', o.merchant.bankName], ['Account holder', o.merchant.accountHolder], ['Account number', o.merchant.accountNumber], ['IFSC', o.merchant.ifsc], ['UPI ID', o.merchant.vpa]].map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-semibold break-all">{v}</dd></div>)}</dl>
              </div>
              <PayForm order={o} onDone={() => { refresh(); q.refetch(); }} />
              {o.status === 'awaiting_payment' && <button type="button" onClick={cancel} className="text-sm text-red-600 hover:underline">Cancel order</button>}
            </>
          )}
          {o.status === 'payment_submitted' && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">UTR {o.payment?.utr} submitted on {formatDate(o.payment?.submittedAt)}. Our team verifies the credit within one working day.</p>}
          {['active', 'completed'].includes(o.status) && (
            <div>
              <p className="mb-2 text-sm font-semibold text-navy-800">{o.delivered} of {o.quantity} leads delivered{o.status === 'active' ? ' — new leads arrive automatically' : ''}</p>
              {o.leads?.length ? (
                <LeadsTable leads={o.leads.map((l) => ({ ...l, unlocked: true }))} />
              ) : <EmptyState compact title="Leads are on the way" description="Matching Facebook leads are delivered here as soon as they come in." />}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function SellerFacebookLeads() {
  const qc = useQueryClient();
  const offer = useQuery({ queryKey: ['lead-packs'], queryFn: () => get('/lead-packs') });
  const orders = useQuery({ queryKey: ['lead-orders'], queryFn: () => get('/lead-orders') });
  const { data: categories = [] } = useCategories();
  const [pick, setPick] = useState({ packKey: '', categoryIds: [], states: [], note: '' });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);

  if (offer.isError) return <ErrorState error={offer.error} onRetry={offer.refetch} />;
  if (offer.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  const o = offer.data;
  const toggle = (key, value) => setPick((p) => ({ ...p, [key]: p[key].includes(value) ? p[key].filter((x) => x !== value) : [...p[key], value] }));
  const buy = async () => {
    if (!pick.packKey) return toast.error('Choose a lead pack');
    setBusy(true);
    try {
      const order = await post('/lead-orders', pick);
      qc.invalidateQueries({ queryKey: ['lead-orders'] });
      setOpen(order._id);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Seo title="Buy Facebook leads" noindex />
      <PageTitle title={o.title} description={o.description} />
      <div className="max-w-5xl space-y-6">
        {!o.enabled ? <EmptyState icon={Megaphone} title="Lead packs are paused" description="New Facebook lead packs are not on sale right now. Your existing orders keep receiving leads." /> : (
          <section className="card p-5 sm:p-6">
            <h2 className="text-base font-bold text-navy-800">1. Choose a pack</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {o.packs.map((p) => (
                <button key={p.key} type="button" onClick={() => setPick({ ...pick, packKey: p.key })} className={cn('rounded-xl border p-4 text-left transition', pick.packKey === p.key ? 'border-cta bg-cta/5 ring-2 ring-cta/30' : 'border-line hover:border-navy-800')}>
                  <p className="font-semibold text-navy-800">{p.name}</p>
                  <p className="mt-1 text-2xl font-extrabold text-ink">{p.leads} <span className="text-sm font-medium text-muted">leads</span></p>
                  <p className="text-sm text-gray-700">{formatPrice(p.priceMinor)} + {p.taxPercent}% GST = <strong>{formatPrice(p.amountMinor)}</strong></p>
                  <p className="text-xs text-muted">{formatPrice(Math.round(p.priceMinor / p.leads))} per lead</p>
                </button>
              ))}
            </div>
            <h2 className="mt-6 text-base font-bold text-navy-800">2. Which leads do you want? <span className="text-sm font-normal text-muted">(optional — leave empty for all)</span></h2>
            <p className="mt-3 text-sm font-semibold">Categories</p>
            <div className="mt-2 flex flex-wrap gap-2">{categories.map((c) => <button key={c.id || c._id} type="button" onClick={() => toggle('categoryIds', String(c.id || c._id))} aria-pressed={pick.categoryIds.includes(String(c.id || c._id))} className={cn('rounded-full border px-3 py-1 text-sm', pick.categoryIds.includes(String(c.id || c._id)) ? 'border-navy-800 bg-navy-800 text-white' : 'border-line')}>{c.name}</button>)}</div>
            <p className="mt-4 text-sm font-semibold">States</p>
            <div className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto">{STATES.map((s) => <button key={s} type="button" onClick={() => toggle('states', s)} aria-pressed={pick.states.includes(s)} className={cn('rounded-full border px-3 py-1 text-xs', pick.states.includes(s) ? 'border-navy-800 bg-navy-800 text-white' : 'border-line')}>{s}</button>)}</div>
            <Field label="Note for our team" className="mt-4 max-w-xl">{(a) => <Textarea {...a} rows={2} maxLength={1000} value={pick.note} onChange={(e) => setPick({ ...pick, note: e.target.value })} placeholder="e.g. Only dealers looking for 10+ scooters" />}</Field>
            <Button onClick={buy} loading={busy} size="lg" className="mt-4">3. Continue to payment</Button>
          </section>
        )}
        <section>
          <h2 className="mb-3 text-lg font-bold text-navy-800">My lead orders</h2>
          {orders.isError ? <ErrorState error={orders.error} onRetry={orders.refetch} /> : orders.isLoading ? <Skeleton className="h-32 rounded-xl" /> : !orders.data.length ? <EmptyState icon={Megaphone} title="No lead packs yet" description="Buy a pack above — leads appear here with name, phone and requirement." /> : (
            <ul className="space-y-2">
              {orders.data.map((r) => (
                <li key={r._id}>
                  <button type="button" onClick={() => setOpen(r._id)} className="card flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left hover:border-navy-800">
                    <span><span className="font-semibold text-ink">{r.packName} — {r.quantity} leads</span><span className="block text-xs text-muted">{r.reference} · {formatDate(r.createdAt)} · {formatPrice(r.amountMinor)}</span></span>
                    <span className="flex items-center gap-3 text-sm">{['active', 'completed'].includes(r.status) && <strong>{r.delivered}/{r.quantity}</strong>}<OrderStatus status={r.status} /></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {open && <OrderView id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
