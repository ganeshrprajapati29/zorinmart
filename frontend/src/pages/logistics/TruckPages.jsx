import { Suspense, lazy, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, CheckCircle2, List, LocateFixed, Map as MapIcon, MapPin, Navigation, Pencil, Plus, Satellite, Search, Trash2, Truck, X } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PageTitle } from '@/pages/buyer/BuyerPages';
import { api, get, getEnvelope, post } from '@/lib/apiClient';
import { INDIA_STATES } from '@/lib/constants';
import { useAuthStore } from '@/store/authStore';
import { cn, formatDate, formatPrice } from '@/lib/formatters';

const STATES = Object.keys(INDIA_STATES);
// OpenStreetMap (Leaflet) loads only on the truck pages.
const TruckMap = lazy(() => import('@/components/maps/TruckMaps').then((m) => ({ default: m.TruckMap })));
const LocationPicker = lazy(() => import('@/components/maps/TruckMaps').then((m) => ({ default: m.LocationPicker })));
const MapFallback = ({ height = 420 }) => <div style={{ height }}><Skeleton className="size-full rounded-xl" /></div>;
const RADII = [25, 50, 100, 200, 500];
/** Nominatim state names → our state list (e.g. "Delhi" stays, case-insensitive match). */
const matchState = (name) => STATES.find((s) => s.toLowerCase() === String(name || '').toLowerCase()) || '';
const STATUS_STYLE = { awaiting_token: 'bg-amber-100 text-amber-900', requested: 'bg-yellow-100 text-yellow-900', confirmed: 'bg-blue-100 text-blue-900', in_transit: 'bg-purple-100 text-purple-900', delivered: 'bg-green-100 text-green-900', rejected: 'bg-red-100 text-red-800', cancelled: 'bg-gray-100 text-gray-700' };
const FLOW = ['requested', 'confirmed', 'in_transit', 'delivered'];
const FLOW_LABEL = { requested: 'Booking requested', confirmed: 'Booking confirmed', in_transit: 'In transit', delivered: 'Delivered' };
const TOKEN_SLABS = [[1000000, 25000], [2500000, 50000], [5000000, 100000], [Infinity, 200000]];
const tokenFor = (estimate) => TOKEN_SLABS.find(([max]) => estimate <= max)[1];
const today = () => new Date().toISOString().slice(0, 10);
const route = (t) => `${[t.from?.city, t.from?.state].filter(Boolean).join(', ')} → ${[t.to?.city, t.to?.state].filter(Boolean).join(', ')}`;

const trucksService = {
  meta: () => get('/trucks/meta'),
  search: (params) => getEnvelope('/trucks', params),
  map: (params) => get('/trucks/map', params),
  book: (body) => post('/truck-bookings', body),
  myBookings: (page) => getEnvelope('/truck-bookings', { page }),
  booking: (id) => get(`/truck-bookings/${id}`),
  payToken: (id, body) => post(`/truck-bookings/${id}/token`, body),
  cancel: (id) => post(`/truck-bookings/${id}/cancel`),
  myTrucks: () => get('/seller/trucks'),
  saveTruck: (id, body) => (id ? api.patch(`/seller/trucks/${id}`, body).then((r) => r.data.data) : post('/seller/trucks', body)),
  removeTruck: (id) => api.delete(`/seller/trucks/${id}`),
  sellerBookings: (page) => getEnvelope('/seller/truck-bookings', { page }),
  setStatus: (id, status, note = '') => post(`/seller/truck-bookings/${id}/status`, { status, note }),
};
const useMeta = () => useQuery({ queryKey: ['trucks', 'meta'], queryFn: trucksService.meta, staleTime: 60 * 60_000 });

export function StatusBadge({ status, label }) {
  return <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold', STATUS_STYLE[status] || 'bg-gray-100')}>{label || status}</span>;
}

/** Requested → Confirmed → In transit → Delivered. */
export function StatusFlow({ status }) {
  const at = FLOW.indexOf(status);
  if (at < 0) return null;
  return (
    <ol className="flex flex-wrap items-center gap-1 text-[11px]">
      {FLOW.map((s, i) => <li key={s} className={cn('flex items-center gap-1 rounded-full px-2 py-0.5', i <= at ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-500')}>{i <= at && <CheckCircle2 className="size-3" />}{FLOW_LABEL[s]}</li>)}
    </ol>
  );
}

function TruckCard({ t, onBook }) {
  return (
    <article className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-navy-50 text-navy-800">{t.photo ? <img src={t.photo} alt="" className="size-full object-cover" /> : <Truck className="size-7" />}</div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-bold text-ink"><MapPin className="size-4 text-cta" />{route(t)}</p>
        <p className="mt-1 text-sm text-muted">{t.service} · {t.vehicleTypes.join(', ')} · {t.truckNumber}{t.vehicleModel ? ` · ${t.vehicleModel}` : ''}{t.bodyType ? ` · ${t.bodyType}` : ''}{t.lengthFt ? ` · ${t.lengthFt} ft` : ''}</p>
        {(t.address?.city || t.address?.line) && <p className="mt-1 flex items-center gap-1 text-xs text-gray-700"><Navigation className="size-3.5 text-green-700" /> Truck now at: {[t.address.line, t.address.city, t.address.state, t.address.pincode].filter(Boolean).join(', ')}</p>}
        {t.distanceKm != null && <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800"><LocateFixed className="size-3.5" /> {t.distanceKm} km from you</p>}
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>Capacity <strong>{t.capacity} {t.capacityUnit}</strong></span>
          <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" /> Available {formatDate(t.availableDate)}</span>
          {t.gps && <span className="inline-flex items-center gap-1 text-green-700"><Satellite className="size-3.5" /> GPS tracking</span>}
        </p>
        {t.transporter && <p className="mt-1 text-xs text-muted">Transporter: <Link to={`/supplier/${t.transporter.slug}`} className="font-semibold text-navy-800 hover:text-cta">{t.transporter.name}</Link>{t.transporter.verified ? ' · Verified' : ''}</p>}
      </div>
      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
        <p className="text-right"><span className="text-xl font-extrabold text-navy-800">{formatPrice(t.rateMinor)}</span><span className="block text-xs text-muted">{t.rateType === 'fixed' ? 'whole trip' : t.rateLabel?.toLowerCase()}</span></p>
        <Button onClick={() => onBook(t)}><Truck className="size-4" /> Add to truck</Button>
      </div>
    </article>
  );
}

/** Book: details → estimate & token → pay token by UPI → UTR. */
function BookTruck({ truck, onClose }) {
  const user = useAuthStore((s) => s.user);
  const [f, setF] = useState({ pickupDate: truck.availableDate?.slice(0, 10) > today() ? truck.availableDate.slice(0, 10) : today(), vehicleType: truck.vehicleTypes[0], quantity: truck.capacity, distanceKm: '', name: user?.name || '', phone: user?.phone || '', note: '', pickupAddress: '', dropAddress: '' });
  const [booking, setBooking] = useState(null);
  const [utr, setUtr] = useState('');
  const [method, setMethod] = useState('upi');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const estimate = truck.rateType === 'fixed' ? truck.rateMinor : Math.round(truck.rateMinor * (Number(f.distanceKm) || 0));
  const token = estimate ? tokenFor(estimate) : 0;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const book = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { setBooking(await trucksService.book({ truckId: truck.id, ...f, quantity: Number(f.quantity), distanceKm: Number(f.distanceKm) || 0, pickupDate: new Date(f.pickupDate).toISOString() })); }
    catch (err) { setError(err.details?.map((d) => d.message).join(' · ') || err.message); } finally { setBusy(false); }
  };
  const pay = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await trucksService.payToken(booking._id, { method, utr }); toast.success('Booking requested — the transporter confirms after the token is verified'); onClose(); navigate('/buyer/truck-bookings'); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={() => !busy && onClose()} title={booking ? `Pay token — ${booking.reference}` : 'Book this truck'} className="max-w-2xl">
      <div className="max-h-[76vh] overflow-y-auto p-1 text-sm">
        <p className="mb-3 rounded-lg bg-navy-50 p-3"><strong>{route(truck)}</strong> · {truck.truckNumber} · {truck.capacity} {truck.capacityUnit} · {formatPrice(truck.rateMinor)} {truck.rateType === 'fixed' ? 'whole trip' : '/ km'}</p>
        {!booking ? (
          <form onSubmit={book} className="grid gap-3 sm:grid-cols-2">
            <Field label="Pickup date" required>{(a) => <Input {...a} type="date" min={today()} value={f.pickupDate} onChange={set('pickupDate')} required />}</Field>
            <Field label="What are you sending?" required>{(a) => <Select {...a} value={f.vehicleType} onChange={set('vehicleType')}>{truck.vehicleTypes.map((v) => <option key={v}>{v}</option>)}</Select>}</Field>
            <Field label={`Quantity (${truck.capacityUnit})`} required hint={`Up to ${truck.capacity}`}>{(a) => <Input {...a} type="number" min={1} max={truck.capacity} value={f.quantity} onChange={set('quantity')} required />}</Field>
            {truck.rateType !== 'fixed' && <Field label="Distance (approx. km)" required>{(a) => <Input {...a} type="number" min={1} max={10000} value={f.distanceKm} onChange={set('distanceKm')} required />}</Field>}
            <Field label="Contact name" required>{(a) => <Input {...a} value={f.name} onChange={set('name')} required minLength={2} />}</Field>
            <Field label="Mobile" required>{(a) => <Input {...a} value={f.phone} onChange={set('phone')} inputMode="numeric" maxLength={10} required />}</Field>
            <Field label="Pickup address" required className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} maxLength={300} value={f.pickupAddress} onChange={set('pickupAddress')} required minLength={5} placeholder="Factory / warehouse address with city and pincode" />}</Field>
            <Field label="Drop address" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} maxLength={300} value={f.dropAddress} onChange={set('dropAddress')} placeholder="Dealer / delivery address" />}</Field>
            <Field label="Note for the transporter" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} maxLength={1000} value={f.note} onChange={set('note')} placeholder="Pickup address, loading time, models…" />}</Field>
            <dl className="grid grid-cols-3 gap-2 rounded-lg border border-line p-3 sm:col-span-2">
              <div><dt className="text-xs text-muted">Total cost (approx.)</dt><dd className="font-bold">{estimate ? formatPrice(estimate) : '—'}</dd></div>
              <div><dt className="text-xs text-muted">Booking token (pay now)</dt><dd className="font-bold text-cta">{token ? formatPrice(token) : '—'}</dd></div>
              <div><dt className="text-xs text-muted">Remaining (to transporter)</dt><dd className="font-bold text-green-700">{estimate ? formatPrice(Math.max(0, estimate - token)) : '—'}</dd></div>
            </dl>
            {error && <p role="alert" className="text-red-600 sm:col-span-2">{error}</p>}
            {user ? <Button type="submit" loading={busy} className="sm:col-span-2">Continue to token payment</Button> : <Button to={`/login?next=${encodeURIComponent('/trucks')}`} className="sm:col-span-2">Sign in to book</Button>}
          </form>
        ) : (
          <form onSubmit={pay} className="space-y-3">
            <p>Pay the booking token of <strong>{formatPrice(booking.tokenMinor)}</strong> to ZorinMart. The remaining <strong>{formatPrice(booking.remainingMinor)}</strong> is settled with the transporter.</p>
            <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
              {booking.qrDataUrl && <img src={booking.qrDataUrl} alt="UPI QR code for the token" className="w-44 rounded-lg border border-line" />}
              <dl className="space-y-1 text-sm">
                <div><dt className="inline text-muted">UPI ID: </dt><dd className="inline font-semibold">{booking.merchant.vpa}</dd></div>
                <div><dt className="inline text-muted">Account: </dt><dd className="inline font-semibold">{booking.merchant.accountHolder} · {booking.merchant.bankName} · {booking.merchant.accountNumber} · IFSC {booking.merchant.ifsc}</dd></div>
                <div><dt className="inline text-muted">Reference: </dt><dd className="inline font-semibold">{booking.reference}</dd></div>
                <a href={booking.upiUri} className="inline-block pt-1 font-semibold text-cta sm:hidden">Open UPI app</a>
              </dl>
            </div>
            <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
              <Field label="Paid by">{(a) => <Select {...a} value={method} onChange={(e) => setMethod(e.target.value)}><option value="upi">UPI</option><option value="bank">Bank transfer</option></Select>}</Field>
              <Field label="UTR / transaction reference" required>{(a) => <Input {...a} value={utr} onChange={(e) => setUtr(e.target.value)} minLength={6} maxLength={40} required />}</Field>
            </div>
            {error && <p role="alert" className="text-red-600">{error}</p>}
            <div className="flex flex-wrap gap-2"><Button type="submit" loading={busy}>Submit token payment</Button><Button variant="ghost" onClick={() => { onClose(); navigate('/buyer/truck-bookings'); }}>Pay later</Button></div>
          </form>
        )}
      </div>
    </Modal>
  );
}

/** Public: search and book trucks (OEM / dealer). */
export function TruckSearch({ embedded = false }) {
  const meta = useMeta();
  const [form, setForm] = useState({ from: '', to: '', date: '', vehicleType: '', capacity: '' });
  const [params, setParams] = useState({ page: 1 });
  const [booking, setBooking] = useState(null);
  const [near, setNear] = useState(null); // { lat, lng, label }
  const [radiusKm, setRadiusKm] = useState(100);
  const [locating, setLocating] = useState(false);
  const [view, setView] = useState('both'); // both | list
  const geo = near ? { lat: near.lat, lng: near.lng, radiusKm } : {};
  const q = useQuery({ queryKey: ['trucks', 'search', params, geo], queryFn: () => trucksService.search({ ...params, ...geo }), placeholderData: keepPreviousData });
  const { page: _page, ...mapParams } = params;
  const mapQ = useQuery({ queryKey: ['trucks', 'map', mapParams, geo], queryFn: () => trucksService.map({ ...mapParams, ...geo }), placeholderData: keepPreviousData, enabled: view === 'both' });
  const set = (k) => (e) => setForm((x) => ({ ...x, [k]: e.target.value }));
  const search = (e) => { e.preventDefault(); setParams({ ...Object.fromEntries(Object.entries(form).filter(([, v]) => v)), page: 1 }); };
  const nearMe = () => {
    if (!navigator.geolocation) { toast.error('This browser cannot share its location'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocating(false); setNear({ lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)), label: 'Your location' }); setParams((p) => ({ ...p, page: 1 })); },
      (err) => { setLocating(false); toast.error(err.code === 1 ? 'Location permission denied — allow it in the browser to see trucks near you' : 'Could not get your location'); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  };
  const nearPlace = async () => {
    const text = form.from.trim();
    if (text.length < 3) { toast.error('Type a city, area or pincode in "From" first'); return; }
    setLocating(true);
    try {
      const [hit] = await get('/geo/places', { q: text });
      if (!hit) toast.error('Place not found on the map'); else { setNear({ lat: hit.lat, lng: hit.lng, label: hit.label }); setParams((p) => { const { from: _f, ...rest } = p; return { ...rest, page: 1 }; }); }
    } catch (err) { toast.error(err.message); } finally { setLocating(false); }
  };
  return (
    <section className={cn(!embedded && 'container-page py-8')}>
      {!embedded && <><Seo title="Book a truck for EVs, batteries & spare parts" description="Search transporters by route, date, vehicle type and capacity, and book with a small token." /><h1 className="text-2xl font-extrabold text-navy-800">Book a truck</h1><p className="mt-1 text-muted">Search available trucks, check capacity, rate and GPS tracking, and book with a small token.</p></>}
      <form onSubmit={search} className="card mt-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_160px_160px_130px_auto]">
        <Field label="From">{(a) => <Input {...a} list="truck-states" value={form.from} onChange={set('from')} placeholder="State or city" />}</Field>
        <Field label="To">{(a) => <Input {...a} list="truck-states" value={form.to} onChange={set('to')} placeholder="State or city" />}</Field>
        <Field label="Pickup date">{(a) => <Input {...a} type="date" min={today()} value={form.date} onChange={set('date')} />}</Field>
        <Field label="Vehicle type">{(a) => <Select {...a} value={form.vehicleType} onChange={set('vehicleType')}><option value="">Any</option>{(meta.data?.vehicleTypes || []).map((v) => <option key={v}>{v}</option>)}</Select>}</Field>
        <Field label="Capacity">{(a) => <Input {...a} type="number" min={1} value={form.capacity} onChange={set('capacity')} placeholder="e.g. 12" />}</Field>
        <div className="flex items-end"><Button type="submit" className="w-full"><Search className="size-4" /> Search truck</Button></div>
        <datalist id="truck-states">{STATES.map((s) => <option key={s} value={s} />)}</datalist>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 sm:col-span-2 lg:col-span-6">
          <Button type="button" variant="outline" size="sm" onClick={nearMe} loading={locating && !near}><LocateFixed className="size-4" /> Trucks near me</Button>
          <Button type="button" variant="outline" size="sm" onClick={nearPlace} disabled={locating}><MapPin className="size-4" /> Near the "From" place</Button>
          <label className="flex items-center gap-1.5 text-sm text-gray-700">within <Select value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} className="h-9 w-24">{RADII.map((r) => <option key={r} value={r}>{r} km</option>)}</Select></label>
          {near && <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">Near: {near.label?.split(',').slice(0, 2).join(',')}<button type="button" onClick={() => setNear(null)} aria-label="Clear location" className="ml-1"><X className="size-3.5" /></button></span>}
          <span className="ml-auto inline-flex overflow-hidden rounded-lg border border-line text-sm">
            <button type="button" onClick={() => setView('both')} className={cn('inline-flex items-center gap-1 px-3 py-1.5', view === 'both' ? 'bg-navy-800 text-white' : 'bg-white')}><MapIcon className="size-4" /> Map</button>
            <button type="button" onClick={() => setView('list')} className={cn('inline-flex items-center gap-1 px-3 py-1.5', view === 'list' ? 'bg-navy-800 text-white' : 'bg-white')}><List className="size-4" /> List</button>
          </span>
        </div>
      </form>
      {view === 'both' && (
        <div className="mt-4">
          <Suspense fallback={<MapFallback />}>
            <TruckMap trucks={mapQ.data || []} near={near} radiusKm={radiusKm} onBook={setBooking} emptyText={mapQ.isPending ? 'Loading trucks…' : near ? `No trucks within ${radiusKm} km — try a bigger distance` : 'No trucks on the map for this search'} />
          </Suspense>
          <p className="mt-1 text-xs text-muted">Green markers show where each truck stands now. Click a marker to see the truck and book it.</p>
        </div>
      )}
      <div className="mt-5 space-y-3">
        {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isPending ? <Skeleton className="h-40 rounded-xl" /> : !q.data.data.length ? <EmptyState icon={Truck} title="No trucks found" description="Try another route or date — or post a transport request below and our logistics desk will arrange one." /> : q.data.data.map((t) => <TruckCard key={t.id} t={t} onBook={setBooking} />)}
      </div>
      {q.data && <Pagination className="mt-4" page={params.page} totalPages={q.data.meta.totalPages} onChange={(page) => setParams((p) => ({ ...p, page }))} />}
      {meta.data && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="card p-4 text-sm"><p className="font-bold text-navy-800">How booking works</p><ol className="mt-2 list-decimal space-y-1 pl-5 text-gray-700"><li>Search the truck by route, date, vehicle type and capacity.</li><li>Click “Add to truck” and pay a small token by UPI.</li><li>ZorinMart verifies the token and the transporter confirms.</li><li>Get the transporter's contact; track In transit → Delivered.</li></ol></div>
          <div className="card p-4 text-sm"><p className="font-bold text-navy-800">Token payment</p><table className="mt-2 w-full"><tbody>{meta.data.tokenSlabs.map((s, i, arr) => <tr key={i} className="border-t border-line"><td className="py-1.5">{i === 0 ? `Up to ${formatPrice(s.upToMinor)}` : s.upToMinor ? `${formatPrice(arr[i - 1].upToMinor + 100)} – ${formatPrice(s.upToMinor)}` : `Above ${formatPrice(arr[i - 1].upToMinor)}`}</td><td className="py-1.5 text-right font-semibold">{formatPrice(s.tokenMinor)}</td></tr>)}</tbody></table></div>
        </div>
      )}
      {booking && <BookTruck truck={booking} onClose={() => setBooking(null)} />}
    </section>
  );
}

/** Buyer: my truck bookings. */
export function MyTruckBookings() {
  const [page, setPage] = useState(1);
  const [paying, setPaying] = useState(null);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['truck-bookings', page], queryFn: () => trucksService.myBookings(page), placeholderData: keepPreviousData });
  const cancel = async (b) => {
    if (!window.confirm(`Cancel booking ${b.reference}?`)) return;
    try { await trucksService.cancel(b._id); toast.success('Booking cancelled'); qc.invalidateQueries({ queryKey: ['truck-bookings'] }); } catch (e) { toast.error(e.message); }
  };
  return (
    <>
      <Seo title="My truck bookings" noindex />
      <PageTitle title="Truck bookings" description="Trucks you booked for vehicles, batteries and parts." action={<Button to="/trucks"><Truck className="size-4" /> Book a truck</Button>} />
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isPending ? <Skeleton className="h-48 rounded-xl" /> : !q.data.data.length ? <EmptyState icon={Truck} title="No truck bookings yet" action={<Button to="/trucks">Search trucks</Button>} /> : (
        <div className="space-y-3">
          {q.data.data.map((b) => (
            <article key={b._id} className="card p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="font-bold text-ink">{b.reference} · {route(b.truck)}</p><p className="text-muted">{b.truck.transporter} · {b.truck.truckNumber} · pickup {formatDate(b.pickupDate)} · {b.quantity} × {b.vehicleType}</p></div>
                <StatusBadge status={b.status} label={b.statusLabel} />
              </div>
              <div className="mt-2"><StatusFlow status={b.status} /></div>
              <p className="mt-2">Total (approx.) <strong>{formatPrice(b.estimateMinor)}</strong> · Token <strong>{formatPrice(b.tokenMinor)}</strong>{b.payment?.status === 'verified' ? ' (verified)' : b.payment?.status === 'submitted' ? ' (being verified)' : b.payment?.status === 'rejected' ? ` (not verified: ${b.payment.note})` : ''} · Remaining <strong>{formatPrice(b.remainingMinor)}</strong></p>
              {(b.pickupAddress || b.dropAddress) && <p className="mt-1 text-gray-700">Pickup: {b.pickupAddress || '—'}{b.dropAddress ? ` · Drop: ${b.dropAddress}` : ''}</p>}
              {b.transporterContact && <p className="mt-2 rounded-lg bg-green-50 p-2 text-green-900">Transporter: <strong>{b.transporterContact.name}</strong>{b.transporterContact.phone && <> · <a href={`tel:+91${b.transporterContact.phone}`} className="font-semibold underline">+91 {b.transporterContact.phone}</a></>}{b.transporterContact.email && <> · {b.transporterContact.email}</>}{b.transporterContact.driverName && <> · Driver {b.transporterContact.driverName}</>}{b.transporterContact.driverPhone && <> <a href={`tel:+91${b.transporterContact.driverPhone}`} className="font-semibold underline">+91 {b.transporterContact.driverPhone}</a></>}</p>}
              <History items={b.history} />
              <div className="mt-3 flex flex-wrap gap-2">
                {b.status === 'awaiting_token' && <Button size="sm" onClick={() => setPaying(b)}>Pay token</Button>}
                {['awaiting_token', 'requested'].includes(b.status) && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => cancel(b)}>Cancel</Button>}
              </div>
            </article>
          ))}
        </div>
      )}
      {q.data && <Pagination className="mt-4" page={page} totalPages={q.data.meta.totalPages} onChange={setPage} />}
      {paying && <PayTokenModal id={paying._id} onClose={() => { setPaying(null); qc.invalidateQueries({ queryKey: ['truck-bookings'] }); }} />}
    </>
  );
}

function PayTokenModal({ id, onClose }) {
  const q = useQuery({ queryKey: ['truck-booking', id], queryFn: () => trucksService.booking(id) });
  const [utr, setUtr] = useState(''); const [method, setMethod] = useState('upi'); const [busy, setBusy] = useState(false);
  const b = q.data;
  const pay = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await trucksService.payToken(id, { method, utr }); toast.success('Token submitted'); onClose(); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={b ? `Pay token — ${b.reference}` : 'Pay token'} className="max-w-lg">
      {!b ? <Skeleton className="h-48" /> : (
        <form onSubmit={pay} className="space-y-3 text-sm">
          <p>Token: <strong>{formatPrice(b.tokenMinor)}</strong> · UPI {b.merchant.vpa}</p>
          {b.qrDataUrl && <img src={b.qrDataUrl} alt="UPI QR code" className="w-44 rounded-lg border border-line" />}
          <div className="grid gap-3 sm:grid-cols-[130px_1fr]">
            <Field label="Paid by">{(a) => <Select {...a} value={method} onChange={(e) => setMethod(e.target.value)}><option value="upi">UPI</option><option value="bank">Bank transfer</option></Select>}</Field>
            <Field label="UTR / reference" required>{(a) => <Input {...a} value={utr} onChange={(e) => setUtr(e.target.value)} minLength={6} required />}</Field>
          </div>
          <Button type="submit" loading={busy}>Submit</Button>
        </form>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- transporter panel

const emptyTruck = () => ({ location: null, service: 'EV Vehicle Transporter', vehicleTypes: ['2-Wheeler'], truckNumber: '', capacity: '', capacityUnit: 'vehicles', from: { state: '', city: '' }, to: { state: '', city: '' }, availableDate: today(), rateType: 'up-down-per-km', rate: '', gps: false, notes: '', status: 'active', vehicleModel: '', bodyType: '', lengthFt: '', driverName: '', driverPhone: '', address: { line: '', city: '', state: '', pincode: '' } });

function TruckEditor({ truck, onClose, onSaved }) {
  const meta = useMeta();
  const [f, setF] = useState(() => (truck?.id ? { ...emptyTruck(), ...truck, rate: truck.rateMinor / 100, availableDate: truck.availableDate?.slice(0, 10), photo: truck.photo || '', lengthFt: truck.lengthFt ?? '', address: { ...emptyTruck().address, ...(truck.address || {}) }, location: truck.location?.source === 'pin' ? { lat: truck.location.lat, lng: truck.location.lng } : null } : emptyTruck()));
  // Pin dropped / GPS: OpenStreetMap's address fills the city, state and pincode.
  const fillFromMap = (p) => setF((x) => ({ ...x, address: { ...x.address, line: x.address.line || p.line || '', city: p.city || x.address.city, state: matchState(p.state) || x.address.state, pincode: p.pincode || x.address.pincode } }));
  const addressText = [f.address.line, f.address.city, f.address.state, f.address.pincode].filter(Boolean).join(', ');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const body = { service: f.service, vehicleTypes: f.vehicleTypes, truckNumber: f.truckNumber, capacity: Number(f.capacity), capacityUnit: f.capacityUnit, from: f.from, to: f.to, availableDate: new Date(f.availableDate).toISOString(), rateType: f.rateType, rate: Number(f.rate), gps: !!f.gps, notes: f.notes || '', photo: f.photo || '', status: f.status, vehicleModel: f.vehicleModel || '', bodyType: f.bodyType || '', lengthFt: f.lengthFt === '' || f.lengthFt == null ? '' : Number(f.lengthFt), driverName: f.driverName || '', driverPhone: f.driverPhone || '', address: f.address, location: f.location || null };
      await trucksService.saveTruck(truck?.id, body);
      toast.success('Truck saved and published'); onSaved();
    } catch (err) { setError(err.details?.map((d) => `${d.path}: ${d.message}`).join(' · ') || err.message); } finally { setBusy(false); }
  };
  const m = meta.data;
  return (
    <Modal open onClose={() => !busy && onClose()} title={truck?.id ? 'Edit truck' : 'Add truck listing'} className="max-w-3xl">
      {!m ? <Skeleton className="h-64" /> : (
        <form onSubmit={save} className="grid max-h-[76vh] gap-3 overflow-y-auto p-1 sm:grid-cols-2">
          <Field label="Logistics service" required>{(a) => <Select {...a} value={f.service} onChange={(e) => set('service', e.target.value)}>{m.services.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
          <div><p className="field-label">Vehicle type <span className="text-cta">*</span></p><div className="flex flex-wrap gap-x-4 gap-y-1">{m.vehicleTypes.map((v) => <label key={v} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={f.vehicleTypes.includes(v)} onChange={() => set('vehicleTypes', f.vehicleTypes.includes(v) ? f.vehicleTypes.filter((x) => x !== v) : [...f.vehicleTypes, v])} /> {v}</label>)}</div></div>
          <Field label="Truck number" required hint="e.g. HR26AB1234">{(a) => <Input {...a} value={f.truckNumber} onChange={(e) => set('truckNumber', e.target.value.toUpperCase())} maxLength={16} required />}</Field>
          <div className="grid grid-cols-[1fr_130px] gap-2">
            <Field label="Truck capacity" required>{(a) => <Input {...a} type="number" min={1} list="cap-opts" value={f.capacity} onChange={(e) => set('capacity', e.target.value)} required />}</Field>
            <Field label="Unit">{(a) => <Select {...a} value={f.capacityUnit} onChange={(e) => set('capacityUnit', e.target.value)}>{['vehicles', 'kg', 'tonnes', 'boxes'].map((u) => <option key={u}>{u}</option>)}</Select>}</Field>
            <datalist id="cap-opts">{[6, 8, 10, 12, 15, 18, 24, 32, 40].map((n) => <option key={n} value={n} />)}</datalist>
          </div>
          {['from', 'to'].map((k) => (
            <div key={k} className="grid grid-cols-2 gap-2">
              <Field label={k === 'from' ? 'From state' : 'To state'} required>{(a) => <Select {...a} value={f[k].state} onChange={(e) => set(k, { ...f[k], state: e.target.value })} required><option value="">Select</option><option>PAN India</option>{STATES.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
              <Field label="City (optional)">{(a) => <Input {...a} value={f[k].city} maxLength={80} onChange={(e) => set(k, { ...f[k], city: e.target.value })} />}</Field>
            </div>
          ))}
          <p className="rounded-md bg-navy-50 px-3 py-1.5 text-sm font-bold text-navy-800 sm:col-span-2">Truck details</p>
          <Field label="Vehicle make / model">{(a) => <Input {...a} list="truck-models" value={f.vehicleModel} maxLength={80} placeholder="e.g. Tata 1109, Eicher Pro 2049" onChange={(e) => set('vehicleModel', e.target.value)} />}</Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Body type">{(a) => <Input {...a} list="truck-bodies" value={f.bodyType} maxLength={40} onChange={(e) => set('bodyType', e.target.value)} />}</Field>
            <Field label="Length (ft)">{(a) => <Input {...a} type="number" min={0} max={100} value={f.lengthFt} onChange={(e) => set('lengthFt', e.target.value)} />}</Field>
          </div>
          <datalist id="truck-models">{['Tata 407', 'Tata 1109', 'Eicher Pro 2049', 'Ashok Leyland Dost', 'Mahindra Bolero Pickup', 'BharatBenz 1015R'].map((m) => <option key={m} value={m} />)}</datalist>
          <datalist id="truck-bodies">{['Open body', 'Closed container', 'Two-wheeler carrier (double deck)', 'Three-wheeler carrier', 'Flatbed', 'Canter'].map((m) => <option key={m} value={m} />)}</datalist>
          <Field label="Driver name">{(a) => <Input {...a} value={f.driverName} maxLength={80} onChange={(e) => set('driverName', e.target.value)} />}</Field>
          <Field label="Driver mobile" hint="Shared with the buyer only after you confirm">{(a) => <Input {...a} value={f.driverPhone} inputMode="numeric" maxLength={10} onChange={(e) => set('driverPhone', e.target.value.replace(/\D/g, ''))} />}</Field>
          <p className="rounded-md bg-navy-50 px-3 py-1.5 text-sm font-bold text-navy-800 sm:col-span-2">Where the truck is now</p>
          <Field label="Address" className="sm:col-span-2" hint="Buyers searching from this city / pincode find your truck">{(a) => <Input {...a} value={f.address.line} maxLength={200} placeholder="Transport Nagar, Gate 2" onChange={(e) => set('address', { ...f.address, line: e.target.value })} />}</Field>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <Field label="City">{(a) => <Input {...a} value={f.address.city} maxLength={80} onChange={(e) => set('address', { ...f.address, city: e.target.value })} />}</Field>
            <Field label="State">{(a) => <Select {...a} value={f.address.state} onChange={(e) => set('address', { ...f.address, state: e.target.value })}><option value="">Select</option>{STATES.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
            <Field label="Pincode">{(a) => <Input {...a} value={f.address.pincode} inputMode="numeric" maxLength={6} onChange={(e) => set('address', { ...f.address, pincode: e.target.value.replace(/\D/g, '') })} />}</Field>
          </div>
          <div className="sm:col-span-2">
            <p className="field-label">Truck location on map (OpenStreetMap)</p>
            <Suspense fallback={<MapFallback height={300} />}>
              <LocationPicker value={f.location} onChange={(p) => set('location', p)} onAddress={fillFromMap} addressText={addressText} fallback={!f.location && truck?.location?.source === 'address' ? truck.location : null} />
            </Suspense>
          </div>
          <p className="rounded-md bg-navy-50 px-3 py-1.5 text-sm font-bold text-navy-800 sm:col-span-2">Route, date & rate</p>
          <Field label="Available date" required>{(a) => <Input {...a} type="date" min={today()} value={f.availableDate} onChange={(e) => set('availableDate', e.target.value)} required />}</Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Rate type" required>{(a) => <Select {...a} value={f.rateType} onChange={(e) => set('rateType', e.target.value)}>{Object.entries(m.rateTypes).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
            <Field label={f.rateType === 'fixed' ? 'Charges (₹ trip)' : 'Charges (₹ / km)'} required>{(a) => <Input {...a} type="number" min={1} step="any" value={f.rate} onChange={(e) => set('rate', e.target.value)} required />}</Field>
          </div>
          <div><p className="field-label">GPS tracking</p><div className="flex gap-4">{[[true, 'Yes'], [false, 'No']].map(([v, l]) => <label key={l} className="flex items-center gap-1.5 text-sm"><input type="radio" checked={!!f.gps === v} onChange={() => set('gps', v)} /> {l}</label>)}</div></div>
          <Field label="Status">{(a) => <Select {...a} value={f.status === 'blocked' ? 'paused' : f.status} onChange={(e) => set('status', e.target.value)}><option value="active">Active — shown to buyers</option><option value="paused">Paused</option></Select>}</Field>
          <Field label="Notes" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} maxLength={1000} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Loading help, insurance, battery handling…" />}</Field>
          {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
          <Button type="submit" loading={busy} className="sm:col-span-2"><CheckCircle2 className="size-4" /> Save & publish</Button>
        </form>
      )}
    </Modal>
  );
}

export function SellerTrucks() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const q = useQuery({ queryKey: ['seller', 'trucks'], queryFn: trucksService.myTrucks });
  const refresh = () => qc.invalidateQueries({ queryKey: ['seller', 'trucks'] });
  const remove = async (t) => {
    if (!window.confirm(`Delete truck ${t.truckNumber}?`)) return;
    try { await trucksService.removeTruck(t.id); toast.success('Truck deleted'); refresh(); } catch (e) { toast.error(e.message); }
  };
  return (
    <>
      <Seo title="My trucks" noindex />
      <PageTitle title="My trucks" description="List your trucks with route, date, capacity and rate. OEMs and dealers book them with a small token." action={<div className="flex gap-2"><Button variant="outline" to="/seller/truck-bookings">Bookings</Button><Button onClick={() => setEditing({})}><Plus className="size-4" /> Add truck</Button></div>} />
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isPending ? <Skeleton className="h-48 rounded-xl" /> : !q.data.length ? <EmptyState icon={Truck} title="No trucks listed" description="Add your first truck so buyers can book it." action={<Button onClick={() => setEditing({})}><Plus className="size-4" /> Add truck</Button>} /> : (
        <div className="grid gap-3">
          <Suspense fallback={<MapFallback height={300} />}><TruckMap trucks={q.data} height={300} emptyText="Add a map pin or address to show your trucks here" /></Suspense>
          {q.data.map((t) => (
            <article key={t.id} className="card flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1"><p className="font-bold text-ink">{t.truckNumber} · {route(t)}</p><p className="text-muted">{t.service} · {t.vehicleTypes.join(', ')} · {t.capacity} {t.capacityUnit} · {formatPrice(t.rateMinor)} {t.rateType === 'fixed' ? 'trip' : '/ km'} · available {formatDate(t.availableDate)}{t.gps ? ' · GPS' : ''}</p>{(t.address?.city || t.address?.line) && <p className="text-xs text-gray-600">Now at: {[t.address.line, t.address.city, t.address.state, t.address.pincode].filter(Boolean).join(', ')}{t.driverName ? ` · Driver ${t.driverName}` : ''}</p>}<p className={cn('text-xs', t.location ? 'text-green-700' : 'text-amber-700')}>{t.location ? (t.location.source === 'pin' ? 'On map: exact pin' : 'On map: from address (approximate)') : 'Not on map yet — edit and drop a pin'}</p></div>
              <span className={cn('w-fit rounded-full px-2 py-0.5 text-xs font-semibold', t.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600')}>{t.status === 'active' ? 'Live' : t.status}</span>
              <div className="flex gap-1"><Button size="sm" variant="outline" onClick={() => setEditing(t)}><Pencil className="size-4" /> Edit</Button><Button size="sm" variant="ghost" onClick={() => remove(t)} aria-label="Delete truck"><Trash2 className="size-4 text-red-600" /></Button></div>
            </article>
          ))}
        </div>
      )}
      {editing && <TruckEditor truck={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
    </>
  );
}

export function SellerTruckBookings() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['seller', 'truck-bookings', page], queryFn: () => trucksService.sellerBookings(page), placeholderData: keepPreviousData });
  const move = async (b, status) => {
    const note = window.prompt(status === 'rejected' ? 'Reason for the buyer' : 'Note for the buyer (optional) — e.g. driver details, location, expected time', status === 'rejected' ? 'Truck not available on this date' : '');
    if (note === null || (status === 'rejected' && !note)) return;
    try { await trucksService.setStatus(b._id, status, note || ''); toast.success('Booking updated'); qc.invalidateQueries({ queryKey: ['seller', 'truck-bookings'] }); } catch (e) { toast.error(e.message); }
  };
  return (
    <>
      <Seo title="Truck bookings" noindex />
      <PageTitle title="Truck bookings" description="Confirm bookings after ZorinMart verifies the token, then update the trip status." action={<Button variant="outline" to="/seller/trucks"><Truck className="size-4" /> My trucks</Button>} />
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.isPending ? <Skeleton className="h-48 rounded-xl" /> : !q.data.data.length ? <EmptyState icon={Truck} title="No bookings yet" /> : (
        <div className="space-y-3">
          {q.data.data.map((b) => (
            <article key={b._id} className="card p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="font-bold text-ink">{b.reference} · {route(b.truck)}</p><p className="text-muted">{b.truck.truckNumber} · pickup {formatDate(b.pickupDate)} · {b.quantity} × {b.vehicleType}{b.distanceKm ? ` · ${b.distanceKm} km` : ''}</p></div>
                <StatusBadge status={b.status} label={b.statusLabel} />
              </div>
              <div className="mt-2"><StatusFlow status={b.status} /></div>
              <p className="mt-2">Buyer: <strong>{b.contact?.name}</strong> · <a href={`tel:+91${b.contact?.phone}`} className="text-cta">+91 {b.contact?.phone}</a> · Total {formatPrice(b.estimateMinor)} · token {formatPrice(b.tokenMinor)} {b.payment?.status === 'verified' ? '✔ verified' : '(waiting for verification)'}</p>
              {b.pickupAddress && <p className="mt-1">Pickup: <strong>{b.pickupAddress}</strong>{b.dropAddress ? <> · Drop: <strong>{b.dropAddress}</strong></> : ''}</p>}
              {b.note && <p className="mt-1 text-muted">Note: {b.note}</p>}
              <History items={b.history} />
              <div className="mt-3 flex flex-wrap gap-2">
                {b.status === 'requested' && <><Button size="sm" disabled={b.payment?.status !== 'verified'} onClick={() => move(b, 'confirmed')}>Confirm booking</Button><Button size="sm" variant="outline" onClick={() => move(b, 'rejected')}>Reject</Button></>}
                {b.status === 'confirmed' && <Button size="sm" onClick={() => move(b, 'in_transit')}><Navigation className="size-4" /> Mark in transit</Button>}
                {b.status === 'in_transit' && <Button size="sm" onClick={() => move(b, 'delivered')}><CheckCircle2 className="size-4" /> Mark delivered</Button>}
              </div>
            </article>
          ))}
        </div>
      )}
      {q.data && <Pagination className="mt-4" page={page} totalPages={q.data.meta.totalPages} onChange={setPage} />}
    </>
  );
}

/** Status timeline with the transporter's notes. */
function History({ items = [] }) {
  if (!items?.length) return null;
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer font-semibold text-navy-800">Status updates ({items.length})</summary>
      <ol className="mt-1 space-y-0.5 border-l-2 border-line pl-3">
        {items.map((h, i) => <li key={i}><span className="font-semibold">{FLOW_LABEL[h.status] || h.status.replace('_', ' ')}</span> · {formatDate(h.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · by {h.by}{h.note ? ` — ${h.note}` : ''}</li>)}
      </ol>
    </details>
  );
}

export function TruckSearchPage() {
  const { pathname } = useLocation();
  return <TruckSearch key={pathname} />;
}
