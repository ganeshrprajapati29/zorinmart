import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, ClipboardCheck, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { useAuthStore } from '@/store/authStore';
import { post } from '@/lib/apiClient';
import { cn, formatPrice } from '@/lib/formatters';

/** Seller's company details, shown right after an order (client, Nov 2026). */
export function CompanyCard({ company, className }) {
  if (!company) return null;
  const wa = company.whatsapp ? `https://wa.me/91${company.whatsapp}` : null;
  return (
    <section className={cn('rounded-xl border border-green-200 bg-green-50 p-4 text-sm', className)} aria-label="Seller company details">
      <p className="flex items-center gap-2 font-bold text-green-900"><Building2 className="size-4" /> {company.name}{company.verified && <span className="rounded bg-green-700 px-1.5 text-[10px] font-bold text-white uppercase">Verified</span>}</p>
      {company.legalName && company.legalName !== company.name && <p className="text-green-900/80">{company.legalName}</p>}
      <ul className="mt-2 space-y-1 text-green-950">
        {company.phone && <li className="flex items-center gap-2"><Phone className="size-3.5" /><a href={`tel:+91${company.phone}`} className="font-semibold underline">+91 {company.phone}</a></li>}
        {company.email && <li className="flex items-center gap-2"><Mail className="size-3.5" /><a href={`mailto:${company.email}`} className="underline">{company.email}</a></li>}
        {company.address && <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-3.5" />{company.mapLink ? <a href={company.mapLink} target="_blank" rel="noopener noreferrer" className="underline">{company.address}</a> : company.address}</li>}
        {company.gstin && <li>GSTIN: <strong>{company.gstin}</strong></li>}
        {company.website && <li><a href={company.website} target="_blank" rel="noopener noreferrer" className="underline">{company.website}</a></li>}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {company.phone && <Button size="sm" href={`tel:+91${company.phone}`}><Phone className="size-4" /> Call seller</Button>}
        {wa && <Button size="sm" variant="outline" href={wa}><MessageCircle className="size-4" /> WhatsApp</Button>}
      </div>
    </section>
  );
}

/** "Place order" for every product: order request to the seller, then the seller's company details. */
export function PlaceOrderButton({ product, option, className, size }) {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const minQty = option?.moq || product.moq || 1;
  const [f, setF] = useState({ quantity: minQty, name: user?.name || '', phone: user?.phone || '', email: user?.email || '', address: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const start = () => {
    if (!user) { navigate(`/login?next=${encodeURIComponent(pathname)}`); return; }
    setDone(null); setError(''); setF((x) => ({ ...x, quantity: Math.max(Number(x.quantity) || 1, minQty) })); setOpen(true);
  };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      setDone(await post('/order-requests', { productId: product.id, optionKey: option?.key || '', quantity: Number(f.quantity) || minQty, name: f.name, phone: f.phone, email: f.email, address: f.address, note: f.note }));
    } catch (err) {
      setError(err.details?.map((d) => d.message).join(' · ') || err.message);
    } finally { setBusy(false); }
  };
  const unit = option?.priceMinor ?? product.priceMinor;
  return (
    <>
      <Button type="button" variant="navy" size={size} className={className} onClick={start}><ClipboardCheck className="size-4" /> Place order</Button>
      {open && (
        <Modal open onClose={() => !busy && setOpen(false)} title={done ? 'Order placed' : 'Place order'} className="max-w-lg">
          {done ? (
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2 font-semibold text-green-800"><CheckCircle2 className="size-5" /> Your order request for {done.quantity} × {product.title}{done.optionLabel ? ` (${done.optionLabel})` : ''} has been sent to the seller.</p>
              <p className="text-muted">Contact the company below to confirm price, payment and delivery. You can also see it under My enquiries.</p>
              <CompanyCard company={done.company} />
              <div className="flex gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Close</Button><Button variant="ghost" to="/buyer/enquiries">My enquiries</Button></div>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-3 text-sm sm:grid-cols-2">
              <p className="rounded-lg bg-navy-50 p-3 sm:col-span-2"><strong>{product.title}</strong>{option?.label ? <> · {option.label}</> : null}<span className="block text-muted">{unit ? `${formatPrice(unit, product.currency)} each` : 'Price on request — the seller confirms the price'} · minimum {minQty}</span></p>
              <Field label="Quantity" required>{(a) => <Input {...a} type="number" min={minQty} value={f.quantity} onChange={set('quantity')} required />}</Field>
              <Field label="Mobile" required>{(a) => <Input {...a} inputMode="numeric" maxLength={10} value={f.phone} onChange={set('phone')} required />}</Field>
              <Field label="Your name" required>{(a) => <Input {...a} value={f.name} onChange={set('name')} required minLength={2} />}</Field>
              <Field label="E-mail">{(a) => <Input {...a} type="email" value={f.email} onChange={set('email')} />}</Field>
              <Field label="Delivery address" required className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} maxLength={400} value={f.address} onChange={set('address')} required minLength={5} placeholder="Shop / warehouse address with city and pincode" />}</Field>
              <Field label="Note for the seller" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} maxLength={1000} value={f.note} onChange={set('note')} placeholder="Colour, delivery date, payment terms…" />}</Field>
              {unit && Number(f.quantity) > 0 && <p className="font-semibold sm:col-span-2">Approx. total: {formatPrice(unit * Math.max(Number(f.quantity), minQty), product.currency)}</p>}
              {error && <p role="alert" className="text-red-600 sm:col-span-2">{error}</p>}
              <Button type="submit" loading={busy} className="sm:col-span-2">Place order</Button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
