import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Check, ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/formatters';
import { BATTERY_ROWS, CARGO_OPTIONS, CATEGORY_BY_KEY, CKD_OPTIONS, LEGACY_SPEC_FIELDS, LOGISTICS_RATES, PASSENGER_OPTIONS, SPARE_GROUPS, VEHICLE_OPTIONS, VENDOR_CATEGORIES, WARRANTY_CHOICES } from '@/pages/vendor/vendorConfig';
import { CHARGER_REQUIRED, REQUIRED_SPECS, basePrices, emptyListing } from './listingDetailsData';
import { formFor, isHidden, isRequired, useListingForms, visibleExtras } from './listingFormFields';

const emptyProduct = () => ({ brandName: '', modelName: '', variant: '', exFactoryPrice: '', dealerPrice: '', mrp: '', colors: '', launchYear: '', specs: {}, pricing: [] });

function Chip({ active, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition', active ? 'border-cta bg-cta/10 text-cta-600' : 'border-line bg-white text-gray-700 hover:border-navy-800')}>
      {active && <Check className="size-3.5" aria-hidden />}
      {children}
    </button>
  );
}

function Section({ title, description, children }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h3 className="text-lg font-bold text-navy-800">{title}</h3>
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const MANUAL = '__manual__';

/** Fields added by the admin (Admin → Product form fields). */
function ExtraFields({ form, values = {}, onSet, error }) {
  const list = visibleExtras(form);
  if (!list.length) return null;
  return (
    <>
      <p className="mt-5 mb-2 rounded-md bg-navy-50 px-3 py-1.5 text-sm font-bold text-navy-800">More details</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((x) => <Choice key={x.key} label={x.label} value={values[x.key]} options={x.type === 'select' ? x.options : []} numeric={x.type === 'number'} unit={x.unit || undefined} required={x.required} error={error(x.key)} onChange={(v) => onSet(x.key, v)} />)}
      </div>
    </>
  );
}

/** Dropdown with the usual values plus "Type manually" — the client wants every spec to accept a typed value too. */
function Choice({ label, value, onChange, options = [], required, error, placeholder, numeric, unit, className, max }) {
  const current = value ?? '';
  const [manual, setManual] = useState(() => current !== '' && !options.includes(String(current)));
  const showInput = numeric || !options.length || manual;
  return (
    <Field label={unit ? `${label} (${unit})` : label} required={required} error={error} className={className}>
      {(a) => (showInput ? (
        <div className="flex gap-1.5">
          <Input {...a} value={current} placeholder={placeholder || (numeric ? 'Enter value' : 'Type value')} maxLength={120}
            type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined} max={max} step="any" inputMode={numeric ? 'decimal' : undefined}
            onChange={(e) => onChange(e.target.value)} />
          {!numeric && options.length > 0 && (
            <button type="button" className="shrink-0 rounded-lg border border-line px-2 text-xs font-semibold text-navy-800 hover:border-navy-800" onClick={() => { setManual(false); onChange(''); }} title="Choose from the list">List</button>
          )}
        </div>
      ) : (
        <Select {...a} value={options.includes(String(current)) ? String(current) : ''} onChange={(e) => {
          if (e.target.value === MANUAL) { setManual(true); onChange(''); } else onChange(e.target.value);
        }}>
          <option value="">{placeholder || `Select ${label.toLowerCase()}`}</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
          <option value={MANUAL}>✎ Type manually…</option>
        </Select>
      ))}
    </Field>
  );
}

function Radios({ label, value, options, onChange, required, error }) {
  return (
    <div>
      <p className="field-label">{label} {required && <span className="text-cta" aria-hidden>*</span>}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-2" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <label key={o} className="inline-flex items-center gap-2 text-sm">
            <input type="radio" className="size-4 accent-[var(--color-cta)]" checked={value === o} onChange={() => onChange(o)} /> {o}
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  );
}

const inr = (x) => `₹${Number(x || 0).toLocaleString('en-IN')}`;

function SubHead({ children }) {
  return <p className="mt-5 mb-2 rounded-md bg-navy-50 px-3 py-1.5 text-sm font-bold text-navy-800">{children}</p>;
}

/** One vehicle model: price & warranty, technical specification, (e-rickshaw details), battery, summary. */
const COMMON_COLOURS = ['Black', 'White', 'Grey', 'Silver', 'Red', 'Blue', 'Green', 'Yellow', 'Orange', 'Matte Black', 'Pearl White', 'Cherry Red', 'Sky Blue'];
const COLOUR_HEX = { Black: '#111111', White: '#f5f5f5', Grey: '#8a8f98', Silver: '#c0c4cc', Red: '#d32f2f', Blue: '#1d4ed8', Green: '#16a34a', Yellow: '#facc15', Orange: '#f97316', 'Matte Black': '#262626', 'Pearl White': '#f8f6f0', 'Cherry Red': '#9f1239', 'Sky Blue': '#38bdf8' };
const numOrBlank = (v) => (v === '' ? '' : Number(v));

/** Dynamic rows: one per colour, each with its own photos and (optional) own prices. */
function ColourRows({ rows, onChange, uploader, errors, index, base }) {
  const set = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={i} className="rounded-lg border border-line p-3">
          <div className="grid items-end gap-3 sm:grid-cols-[1.4fr_70px_1fr_1fr_auto]">
            <Choice label={`Colour ${i + 1}`} value={r.name} options={COMMON_COLOURS} required error={errors[`${index}.colour.${i}`]} onChange={(v) => set(i, { name: v, ...(COLOUR_HEX[v] && !r.hex ? { hex: COLOUR_HEX[v] } : {}) })} />
            <Field label="Shade">{(a) => <input {...a} type="color" className="h-10 w-full cursor-pointer rounded-lg border border-line bg-white p-1" value={r.hex || '#000000'} onChange={(e) => set(i, { hex: e.target.value })} />}</Field>
            <Field label="Price without warranty (₹)" hint={base.no ? `Empty = ${inr(base.no)}` : undefined}>{(a) => <Input {...a} type="number" min={0} value={r.price ?? ''} onChange={(e) => set(i, { price: numOrBlank(e.target.value) })} />}</Field>
            <Field label="Price with warranty (₹)" hint={base.yes ? `Empty = ${inr(base.yes)}` : undefined}>{(a) => <Input {...a} type="number" min={0} value={r.warrantyPrice ?? ''} onChange={(e) => set(i, { warrantyPrice: numOrBlank(e.target.value) })} />}</Field>
            <Button variant="ghost" size="sm" aria-label={`Remove colour ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="size-4 text-red-600" /></Button>
          </div>
          <div className="mt-3"><PhotoPicker label={`Photos of the ${r.name || 'this'} colour`} value={r.images || []} onChange={(images) => set(i, { images })} uploader={uploader} max={8} maxMb={8} /></div>
        </div>
      ))}
      {rows.length < 12 && <Button variant="outline" size="sm" onClick={() => onChange([...rows, { name: '', hex: '', images: [], price: '', warrantyPrice: '' }])}><Plus className="size-4" /> Add colour</Button>}
      <p className="text-xs text-muted">Buyers pick a colour on the product page — its photos and price are shown. Leave the prices empty to use the model prices above.</p>
    </div>
  );
}

/** Dynamic battery options; each adds its price to the vehicle price (with / without warranty). */
/** Battery variant field → built-in field id (Admin → Product form fields hides / requires them). */
const VARIANT_SPEC = { type: 'batteryType', condition: 'batteryCondition', chemistry: 'batteryChemistry', voltage: 'batteryVoltage', capacity: 'batteryCapacity', chargingTime: 'chargingTime', range: 'range' };

/** Variants already on the listing, or the older single battery details / battery options turned into variants. */
function startingVariants(p) {
  if (Array.isArray(p.batteryVariants)) return p.batteryVariants;
  const fromSpecs = Object.fromEntries(Object.entries(VARIANT_SPEC).map(([k, s]) => [k, p.specs?.[s] ?? '']));
  const hasSpecs = Object.values(fromSpecs).some((v) => v !== '');
  const old = (p.batteries || []).filter((b) => b.label).map((b) => ({ chemistry: b.label, price: b.price ?? b.warrantyPrice ?? '' }));
  if (old.length) return old.map((o, i) => (i === 0 && hasSpecs ? { ...fromSpecs, ...o } : o));
  return hasSpecs ? [{ ...fromSpecs, warranty: '', price: '', remarks: '' }] : [];
}

/** EV segment: battery details as variants (Add variant), each with warranty, price and remarks typed by the seller. */
function BatteryVariants({ rows, onChange, form, errors, index }) {
  const set = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const show = (k) => !isHidden(form, VARIANT_SPEC[k]);
  const req = (k) => isRequired(form, VARIANT_SPEC[k], false);
  const num = (i, r, k, label, unit, max) => show(k) && <Choice key={k} label={label} unit={unit} numeric max={max} value={r[k]} required={req(k)} error={errors[`${index}.variant.${i}.${k}`]} onChange={(v) => set(i, { [k]: v })} />;
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={i} className="rounded-lg border border-line p-3">
          <div className="mb-2 flex items-center justify-between"><p className="text-sm font-bold text-navy-800">Battery variant {i + 1}</p><Button variant="ghost" size="sm" aria-label={`Remove battery variant ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="size-4 text-red-600" /> Remove</Button></div>
          <div className="grid gap-4 sm:grid-cols-2">
            {show('type') && <Radios label="Battery type" required={req('type')} value={r.type || ''} options={VEHICLE_OPTIONS.batteryType} onChange={(v) => set(i, { type: v })} error={errors[`${index}.variant.${i}.type`]} />}
            {show('condition') && <Radios label="Battery condition" required={req('condition')} value={r.condition || ''} options={VEHICLE_OPTIONS.batteryCondition} onChange={(v) => set(i, { condition: v })} error={errors[`${index}.variant.${i}.condition`]} />}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {show('chemistry') && <Choice label="Battery chemistry" value={r.chemistry} options={VEHICLE_OPTIONS.batteryChemistry} required={req('chemistry')} error={errors[`${index}.variant.${i}.chemistry`]} onChange={(v) => set(i, { chemistry: v })} />}
            {num(i, r, 'voltage', 'Battery voltage', 'V', 200)}
            {num(i, r, 'capacity', 'Battery capacity', 'Ah', 1000)}
            {show('chargingTime') && <Choice label="Charging time" value={r.chargingTime} options={VEHICLE_OPTIONS.chargingTime} required={req('chargingTime')} error={errors[`${index}.variant.${i}.chargingTime`]} onChange={(v) => set(i, { chargingTime: v })} />}
            {num(i, r, 'range', 'Range', 'km', 1000)}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_2fr]">
            <Field label="Warranty" hint="Years, e.g. 1 + 2">{(a) => <Input {...a} value={r.warranty ?? ''} maxLength={40} placeholder="1 + 2" onChange={(e) => set(i, { warranty: e.target.value })} />}</Field>
            <Field label="Battery price (₹)" required error={errors[`${index}.variant.${i}.price`]} hint="Added to the vehicle price">{(a) => <Input {...a} type="number" min={0} value={r.price ?? ''} onChange={(e) => set(i, { price: e.target.value === '' ? '' : Number(e.target.value) })} />}</Field>
            <Field label="Remarks">{(a) => <Input {...a} value={r.remarks ?? ''} maxLength={200} placeholder="e.g. with charger, BIS certified" onChange={(e) => set(i, { remarks: e.target.value })} />}</Field>
          </div>
        </div>
      ))}
      {rows.length < 10 && <Button variant="outline" size="sm" onClick={() => onChange([...rows, { type: '', condition: '', chemistry: '', voltage: '', capacity: '', chargingTime: '', range: '', warranty: '', price: '', remarks: '' }])}><Plus className="size-4" /> Add variant</Button>}
      <p className="text-xs text-muted">No variants = sold without battery. Each variant becomes a battery choice for the buyer (vehicle price + battery price).</p>
    </div>
  );
}

/** Colour × battery price table; price and warranty are worked out, remarks are typed by the seller. */
function PriceSummary({ colours, variants, base, remarks = {}, onRemark }) {
  const named = colours.filter((c) => c.name);
  const priced = variants.filter((v) => Number(v.price) > 0);
  const rows = (named.length ? named.map((c, ci) => ({ c, ci })) : [{ c: {}, ci: -1 }]).flatMap(({ c, ci }) => [{ v: null, bi: -1 }, ...priced.map((v, bi) => ({ v, bi }))].map(({ v, bi }) => ({ c, ci, v, bi })));
  const money = (n) => (n ? inr(n) : '—');
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-navy-50 text-left text-xs text-navy-800"><tr><th className="px-3 py-2">Colour</th><th className="px-3 py-2">Battery</th><th className="px-3 py-2">Warranty</th><th className="px-3 py-2">Price</th><th className="px-3 py-2">Remarks</th></tr></thead>
        <tbody>
          {rows.map(({ c, ci, v, bi }) => {
            const add = v ? Number(v.price) || 0 : 0;
            const no = Number(c.price) || Number(base.no) || 0;
            const yes = Number(c.warrantyPrice) || Number(base.yes) || 0;
            const battery = v ? [v.chemistry || v.type, v.voltage && `${v.voltage}V`, v.capacity && `${v.capacity}Ah`].filter(Boolean).join(' ') || 'Battery' : 'Without battery';
            const key = `${ci}|${bi}`;
            return (
              <tr key={key} className="border-t border-line">
                <td className="px-3 py-1.5">{c.name || '—'}</td>
                <td className="px-3 py-1.5">{battery}</td>
                <td className="px-3 py-1.5">{v?.warranty || (yes ? '1 yr vehicle (option)' : '—')}</td>
                <td className="px-3 py-1.5 font-semibold">{money(no && no + add)}{yes ? <span className="block text-xs font-normal text-muted">{money(yes + add)} with 1-yr vehicle warranty</span> : null}</td>
                <td className="px-3 py-1"><Input aria-label={`Remarks for ${c.name || 'model'} ${battery}`} className="h-8" maxLength={200} value={remarks[key] ?? ''} onChange={(e) => onRemark(key, e.target.value)} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** One vehicle model: prices (without / with warranty), colours with photos, battery options, specification, summary. */
function VehicleModelCard({ index, p, cat, onChange, onRemove, errors = {}, uploader, form }) {
  const up = (k, val) => onChange({ ...p, [k]: val });
  const spec = (k) => p.specs?.[k] ?? '';
  const setSpec = (k, val) => onChange({ ...p, specs: { ...p.specs, [k]: val } });
  const err = (k) => errors[`${index}.${k}`];
  const rickshaw = cat.key === 'e-rickshaw';
  const cargo = rickshaw && spec('modelType') === 'Cargo';
  const typeOptions = cargo ? CARGO_OPTIONS : PASSENGER_OPTIONS;
  const base = basePrices(p);
  // First edit moves legacy price fields into the new ones (see cleanListing).
  const variants = startingVariants(p);
  const edit = (patch) => onChange({ ...p, priceNoWarranty: base.no, priceWarranty: base.yes, colorways: p.colorways || [], batteryVariants: variants, batteries: [], ...patch });
  const colours = p.colorways || [];
  const c = (k, label, options, extra = {}) => (isHidden(form, k) ? null : <Choice key={k} label={label} value={spec(k)} options={options} onChange={(v) => setSpec(k, v)} required={isRequired(form, k, REQUIRED_SPECS(cat.key, p).includes(k))} error={err(k)} {...extra} />);
  const tyres = rickshaw ? VEHICLE_OPTIONS.tyre3w : VEHICLE_OPTIONS.tyre2w;
  const allPrices = [base.no, base.yes, ...colours.flatMap((x) => [x.price, x.warrantyPrice])].map(Number).filter((n) => n > 0);
  const legacyRows = (p.pricing || []).filter((r) => !WARRANTY_CHOICES.includes(r.label) && Number(r.price) > 0);

  return (
    <div className="rounded-xl border border-line p-4">
      <div className="mb-3 flex items-center justify-between"><p className="font-semibold text-navy-800">Model {index + 1}</p>{onRemove && <Button size="sm" variant="ghost" onClick={onRemove}><Trash2 className="size-4" /> Remove</Button>}</div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[['brandName', 'Brand name'], ['modelName', 'Model name'], ['variant', 'Variant']].map(([k, l]) => <Field key={k} label={l}>{(a) => <Input {...a} value={p[k] ?? ''} maxLength={120} onChange={(e) => up(k, e.target.value)} />}</Field>)}
        {!rickshaw && c('vehicleType', 'Vehicle type', VEHICLE_OPTIONS.vehicleType)}
        <Field label="Launch year">{(a) => <Input {...a} type="number" value={p.launchYear ?? ''} onChange={(e) => up('launchYear', e.target.value === '' ? '' : Number(e.target.value))} />}</Field>
      </div>

      <SubHead>Price & warranty</SubHead>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Price without battery — no warranty (₹)" required error={err('price')}>{(a) => <Input {...a} type="number" min={0} placeholder="Enter price" value={base.no} onChange={(e) => edit({ priceNoWarranty: numOrBlank(e.target.value) })} />}</Field>
        <Field label="Price without battery — 1-year warranty (₹)" hint="Motor, controller, wiring harness, chassis">{(a) => <Input {...a} type="number" min={0} placeholder="Enter price" value={base.yes} onChange={(e) => edit({ priceWarranty: numOrBlank(e.target.value) })} />}</Field>
      </div>
      <p className="mt-1 text-xs text-muted">Fill one or both. Buyers choose “without warranty” or “1-year warranty” on the product page.</p>

      <SubHead>Colours & photos</SubHead>
      <ColourRows rows={colours} onChange={(rows) => edit({ colorways: rows })} uploader={uploader} errors={errors} index={index} base={base} />


      {rickshaw && (
        <>
          <SubHead>E-rickshaw details</SubHead>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {c('vehicleCategory', 'Vehicle category', VEHICLE_OPTIONS.vehicleCategory)}
            {c('modelType', 'Model type', VEHICLE_OPTIONS.modelType)}
            {c('seats', 'No. of seats', typeOptions.seats)}
            {c('usageType', 'Usage type', VEHICLE_OPTIONS.usageType)}
            {c('roofType', 'Roof type', VEHICLE_OPTIONS.roofType)}
          </div>
          <p className="mt-1 text-xs text-muted">{cargo ? 'Cargo model: body type and seat options are for loaders and carts.' : 'Passenger model: choose Cargo above to see loader / cart options.'}</p>
        </>
      )}

      <SubHead>Technical specification</SubHead>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {c('motorPower', 'Motor power', VEHICLE_OPTIONS.motorPower)}
        {c('motorCompany', 'Motor company (OEM)', VEHICLE_OPTIONS.motorCompany)}
        {c('controller', 'Controller voltage', VEHICLE_OPTIONS.controller)}
        {c('controllerCurrent', 'Controller current', VEHICLE_OPTIONS.controllerCurrent)}
        {c('topSpeed', 'Top speed', [], { numeric: true, unit: 'km/h', max: 300 })}
        {rickshaw && c('seatingCapacity', 'Seating capacity', typeOptions.seatingCapacity)}
        {rickshaw && c('bodyType', 'Body type', typeOptions.bodyType)}
        {c('frontBrake', 'Front brake', VEHICLE_OPTIONS.frontBrake)}
        {c('rearBrake', 'Rear brake', VEHICLE_OPTIONS.rearBrake)}
        {c('frontSuspension', 'Front suspension', VEHICLE_OPTIONS.frontSuspension)}
        {c('rearSuspension', 'Rear suspension', VEHICLE_OPTIONS.rearSuspension)}
        {c('frontTyre', 'Front tyre size', tyres)}
        {c('rearTyre', 'Rear tyre size', tyres)}
        {c('chassisWeight', 'Chassis weight', [], { numeric: true, unit: 'kg', max: 5000 })}
        {c('loadCapacity', 'Load capacity', [], { numeric: true, unit: 'kg', max: 10000 })}
        {c('bodyMaterial', 'Body material', VEHICLE_OPTIONS.bodyMaterial)}
        {LEGACY_SPEC_FIELDS.filter(([k]) => spec(k)).map(([k, lb]) => <Field key={k} label={lb} hint="Move this into the front / rear fields, then clear it">{(a) => <Input {...a} value={spec(k)} maxLength={120} onChange={(e) => setSpec(k, e.target.value)} />}</Field>)}
      </div>

      <SubHead>Battery details (variants of the battery you supply)</SubHead>
      <BatteryVariants rows={variants} onChange={(rows) => edit({ batteryVariants: rows })} form={form} errors={errors} index={index} />

      <ExtraFields form={form} values={p.specs || {}} onSet={setSpec} error={err} />

      <SubHead>Summary</SubHead>
      <PriceSummary colours={colours} variants={variants} base={base} remarks={p.summaryRemarks || {}} onRemark={(key, text) => edit({ summaryRemarks: { ...(p.summaryRemarks || {}), [key]: text } })} />
      <p className="mt-1 text-xs text-muted">{allPrices.length ? `Prices from ${inr(Math.min(...allPrices))}` : 'Enter a price above.'}{spec('range') || variants[0]?.range ? ` · Range ${spec('range') || variants[0]?.range} km` : ''}</p>

      {legacyRows.length > 0 && (
        <details className="mt-4 rounded-lg border border-amber-200 bg-amber-50/40">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-navy-800">Older price list ({legacyRows.length} rows) — still shown to buyers</summary>
          <div className="divide-y divide-line border-t border-line">
            {legacyRows.map((r) => (
              <div key={r.label} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="flex-1 text-gray-700">{r.label}</span><span className="font-semibold">{inr(r.price)}</span>
                <Button variant="ghost" size="sm" aria-label={`Remove ${r.label}`} onClick={() => up('pricing', (p.pricing || []).filter((x) => x.label !== r.label))}><Trash2 className="size-4 text-red-600" /></Button>
              </div>
            ))}
          </div>
        </details>
      )}
      <details className="mt-2 rounded-lg border border-line">
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-navy-800">Ex-factory / dealer price / MRP — optional</summary>
        <div className="grid gap-3 border-t border-line p-3 sm:grid-cols-3">
          {[['exFactoryPrice', 'Ex-factory price (₹)'], ['dealerPrice', 'Dealer price (₹)'], ['mrp', 'MRP (₹)']].map(([k, l]) => <Field key={k} label={l}>{(a) => <Input {...a} type="number" min={0} value={p[k] ?? ''} onChange={(e) => up(k, e.target.value === '' ? '' : Number(e.target.value))} />}</Field>)}
        </div>
      </details>
    </div>
  );
}

/** Generic photo picker (colour photos, CKD model photos). */
export function PhotoPicker({ label, value = [], onChange, uploader, error, max = 5, maxMb = 5, required }) {
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const add = async (fileList) => {
    const all = [...fileList];
    const files = all.filter((f) => f.size <= maxMb * 1024 * 1024).slice(0, max - value.length);
    if (all.length > files.length) toast.error(`Up to ${max} photos, ${maxMb} MB each`);
    if (!files.length || !uploader) return;
    setBusy(true);
    try {
      const urls = await uploader(files);
      onChange([...value, ...urls].slice(0, max));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  return (
    <div>
      <p className="field-label">{label} {required && <span className="text-cta" aria-hidden>*</span>}</p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {value.map((url, i) => (
          <div key={url} className="relative aspect-square overflow-hidden rounded-lg border border-line bg-gray-50">
            <img src={url} alt="" className="size-full object-cover" />
            {i === 0 && <span className="absolute top-1 left-1 rounded bg-navy-800 px-1 text-[9px] font-bold text-white">Main</span>}
            <button type="button" onClick={() => onChange(value.filter((u) => u !== url))} className="absolute top-1 right-1 rounded-md bg-white/95 p-1 text-red-600 shadow" aria-label="Remove photo"><X className="size-3.5" /></button>
          </div>
        ))}
        {value.length < max && (
          <button type="button" onClick={() => ref.current?.click()} disabled={busy || !uploader} className="grid aspect-square place-items-center rounded-lg border-2 border-dashed border-line text-xs font-semibold text-muted hover:border-cta hover:text-cta disabled:opacity-60">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <span className="flex flex-col items-center gap-1"><ImagePlus className="size-5" /> Add</span>}
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden onChange={(e) => add(e.target.files)} />
      <p className="mt-1 text-xs text-muted">Select several photos at once · up to {max} · max {maxMb} MB each</p>
      {error && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  );
}

const years = Array.from({ length: 10 }, (_, i) => `${i + 1} year${i ? 's' : ''}`);
const CHARGER_OPTIONS = {
  madeIn: ['India', 'Imported'],
  chargerType: ['LFP charger', 'NMC charger', 'Sodium charger', 'Lead acid charger', 'Lithium-ion charger'],
  chargerCategory: ['Portable charger', 'Fixed charger', 'Onboard charger'],
  compatibleVehicle: ['2-Wheeler', '3-Wheeler', '2 & 3-Wheeler'],
  compatibleBattery: ['LFP', 'NMC', 'Sodium', 'Lead acid'],
  connectorType: ['3-Pin', 'Chogori', 'Anderson', 'XT60', 'XT90', 'Type 2'],
  inputVoltage: ['110V', '220V', '230V', '240V'],
  chargingMode: ['CC (constant current)', 'CV (constant voltage)', 'CC / CV', 'Smart charging'],
  coolingType: ['Fan cooling', 'Natural cooling'],
  bmsCommunication: ['Smart', 'Non smart', 'Not available'],
  warrantyYears: years,
};
const SAFETY = [['autoCutOff', 'Auto cut-off'], ['overVoltageProtection', 'Over voltage protection'], ['overCurrentProtection', 'Over current protection'], ['shortCircuitProtection', 'Short circuit protection'], ['reversePolarityProtection', 'Reverse polarity protection']];

const chargerProduct = () => ({ ...emptyProduct(), specs: Object.fromEntries(SAFETY.map(([k]) => [k, 'Yes'])) });

/** Charger listing form (client sheet, Nov 2026). */
function ChargerModelCard({ index, p, onChange, onRemove, errors = {}, form }) {
  const up = (k, val) => onChange({ ...p, [k]: val });
  const spec = (k) => p.specs?.[k] ?? '';
  const setSpecs = (patch) => onChange({ ...p, specs: { ...p.specs, ...patch } });
  const err = (k) => errors[`${index}.${k}`];
  const c = (k, label, options, extra = {}) => (isHidden(form, k) ? null : <Choice key={k} label={label} value={spec(k)} options={options} onChange={(val) => setSpecs({ [k]: val })} required={isRequired(form, k, CHARGER_REQUIRED.includes(k))} error={err(k)} {...extra} />);
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="mb-3 flex items-center justify-between"><p className="font-semibold text-navy-800">Charger {index + 1}</p>{onRemove && <Button size="sm" variant="ghost" onClick={onRemove}><Trash2 className="size-4" /> Remove</Button>}</div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[['brandName', 'Brand name'], ['modelName', 'Model name']].map(([k, l]) => <Field key={k} label={l}>{(a) => <Input {...a} value={p[k] ?? ''} maxLength={120} onChange={(e) => up(k, e.target.value)} />}</Field>)}
      </div>
      <SubHead>Charger selection</SubHead>
      <div className="grid gap-3 sm:grid-cols-3">
        {c('madeIn', 'Made in', CHARGER_OPTIONS.madeIn)}
        {c('chargerType', 'Charger type', CHARGER_OPTIONS.chargerType)}
        {c('chargerCategory', 'Charger category', CHARGER_OPTIONS.chargerCategory)}
      </div>
      <SubHead>Compatibility & technical specifications</SubHead>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {c('outputVoltage', 'Volt', [], { numeric: true, unit: 'V', placeholder: 'e.g. 60', max: 1000 })}
        {c('batteryCapacitySupport', 'Ah', [], { numeric: true, unit: 'Ah', placeholder: 'e.g. 30', max: 2000 })}
        {c('cutOff', 'Cut off', [], { numeric: true, unit: 'V', placeholder: 'Cut-off voltage', max: 1000 })}
        <Field label="Price (₹)" required error={err('price')}>{(a) => <Input {...a} type="number" min={0} placeholder="Enter price" value={p.price ?? ''} onChange={(e) => up('price', e.target.value === '' ? '' : Number(e.target.value))} />}</Field>
      </div>
      <SubHead>Safety & smart features</SubHead>
      <div className="grid gap-4 sm:grid-cols-3">
        {SAFETY.filter(([k]) => !isHidden(form, k)).map(([k, l]) => <Radios key={k} label={l} value={spec(k) || 'Yes'} options={['Yes', 'No']} onChange={(val) => setSpecs({ [k]: val })} />)}
        {c('bmsCommunication', 'BMS communication', CHARGER_OPTIONS.bmsCommunication)}
      </div>
      <SubHead>Warranty & stock</SubHead>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {c('warrantyYears', 'Warranty', CHARGER_OPTIONS.warrantyYears)}
        {c('plusWarrantyYears', 'Plus warranty', CHARGER_OPTIONS.warrantyYears)}
        {c('stockQty', 'Product quantity (in stock)', [], { numeric: true, placeholder: 'Enter quantity', max: 1000000 })}
      </div>
      <ExtraFields form={form} values={p.specs || {}} onSet={(k, val) => setSpecs({ [k]: val })} error={err} />
      <p className="mt-2 text-xs text-muted">Product photos: add them in the Photos section at the top (up to 8).</p>
    </div>
  );
}

function ChargerModels({ v, set, errors, form }) {
  const list = v.products.length ? v.products : [chargerProduct()];
  return (
    <Section title="Add charger product" description="Choose from the lists or pick “Type manually”. Fields marked * are required.">
      <div className="space-y-4">
        {list.map((p, i) => <ChargerModelCard key={i} index={i} p={p} errors={errors} form={form} onChange={(np) => set('products', list.map((x, j) => (j === i ? np : x)))} onRemove={list.length > 1 ? () => set('products', list.filter((_, j) => j !== i)) : null} />)}
      </div>
      {list.length < 5 && <Button variant="outline" className="mt-4" onClick={() => set('products', [...list, chargerProduct()])}><Plus className="size-4" /> Add another charger</Button>}
    </Section>
  );
}

function VehicleProducts({ v, set, cat, errors, uploader, form }) {
  const list = v.products.length ? v.products : [emptyProduct()];
  return (
    <Section title={cat.key === 'e-rickshaw' ? 'Add e-rickshaw / L5 models' : 'Add EV vehicle models'} description="Choose from the lists or pick “Type manually” to write your own value. Fields marked * are required.">
      <div className="space-y-4">
        {list.map((p, i) => <VehicleModelCard key={i} index={i} p={p} cat={cat} errors={errors} uploader={uploader} form={form} onChange={(np) => set('products', list.map((x, j) => (j === i ? np : x)))} onRemove={list.length > 1 ? () => set('products', list.filter((_, j) => j !== i)) : null} />)}
      </div>
      {list.length < 5 && <Button variant="outline" className="mt-4" onClick={() => set('products', [...list, emptyProduct()])}><Plus className="size-4" /> Add another model</Button>}
    </Section>
  );
}

/** Generic "name + MOQ + price" rows (chargers, accessories, extra battery items). */
function ProductRows({ v, set, group, title }) {
  const rows = v.items.filter((i) => i.group === group);
  const others = v.items.filter((i) => i.group !== group);
  const update = (idx, patch) => set('items', [...others, ...rows.map((r, j) => (j === idx ? { ...r, ...patch } : r))]);
  return (
    <Section title={title} description="Product name, minimum order quantity and price per unit.">
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_110px_130px_auto]">
            <Input aria-label="Product name & specification" placeholder="Product name & key specification" maxLength={120} value={r.name} onChange={(e) => update(i, { name: e.target.value })} />
            <Input aria-label="MOQ" type="number" min={1} placeholder="MOQ" value={r.moq ?? ''} onChange={(e) => update(i, { moq: e.target.value === '' ? '' : Number(e.target.value) })} />
            <Input aria-label="Price" type="number" min={0} placeholder="₹ price" value={r.price ?? ''} onChange={(e) => update(i, { price: e.target.value === '' ? '' : Number(e.target.value) })} />
            <Button variant="ghost" size="sm" onClick={() => set('items', [...others, ...rows.filter((_, j) => j !== i)])} aria-label="Remove row"><Trash2 className="size-4" /></Button>
          </div>
        ))}
      </div>
      {rows.length < 30 && <Button variant="outline" className="mt-3" onClick={() => set('items', [...others, ...rows, { group, name: '', moq: '', price: '' }])}><Plus className="size-4" /> Add product</Button>}
    </Section>
  );
}

/** Checklist with optional MOQ/price per selected line (spare parts) or Yes/No (services). */
function Checklist({ v, set, groups, withPrice, title, description }) {
  const has = (g, n) => v.items.some((i) => i.group === g && i.name === n);
  const item = (g, n) => v.items.find((i) => i.group === g && i.name === n) || {};
  const toggle = (g, n) => set('items', has(g, n) ? v.items.filter((i) => !(i.group === g && i.name === n)) : [...v.items, { group: g, name: n, moq: '', price: '' }]);
  const patch = (g, n, p) => set('items', v.items.map((i) => (i.group === g && i.name === n ? { ...i, ...p } : i)));
  return (
    <Section title={title} description={description}>
      <div className="space-y-5">
        {Object.entries(groups).map(([g, names]) => (
          <div key={g}>
            <p className="mb-2 text-sm font-semibold text-navy-800">{g}</p>
            {withPrice ? (
              <div className="divide-y divide-line rounded-lg border border-line">
                {names.map((n) => (
                  <div key={n} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <label className="flex flex-1 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-navy-800)]" checked={has(g, n)} onChange={() => toggle(g, n)} /> {n}</label>
                    {has(g, n) && (
                      <>
                        <Input type="number" min={1} aria-label={`MOQ for ${n}`} placeholder="MOQ" className="h-9 w-24" value={item(g, n).moq ?? ''} onChange={(e) => patch(g, n, { moq: e.target.value === '' ? '' : Number(e.target.value) })} />
                        <Input type="number" min={0} aria-label={`Price for ${n}`} placeholder="₹ price" className="h-9 w-28" value={item(g, n).price ?? ''} onChange={(e) => patch(g, n, { price: e.target.value === '' ? '' : Number(e.target.value) })} />
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">{names.map((n) => <Chip key={n} active={has(g, n)} onClick={() => toggle(g, n)}>{n}</Chip>)}</div>
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Colour-wise quantity in one container, e.g. Black 10 / White 10 / Blue 15. */
function CkdColours({ rows, onChange }) {
  const setRow = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = rows.reduce((n, r) => n + (Number(r.qty) || 0), 0);
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_120px_auto] items-end gap-2">
          <Choice label={`Colour ${i + 1}`} value={r.color} options={COMMON_COLOURS} onChange={(val) => setRow(i, { color: val })} />
          <Field label="Quantity">{(a) => <Input {...a} type="number" min={0} value={r.qty ?? ''} onChange={(e) => setRow(i, { qty: e.target.value === '' ? '' : Number(e.target.value) })} />}</Field>
          <Button variant="ghost" size="sm" aria-label="Remove colour" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="size-4 text-red-600" /></Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        {rows.length < 30 && <Button variant="outline" size="sm" onClick={() => onChange([...rows, { color: '', qty: '' }])}><Plus className="size-4" /> Add colour</Button>}
        {rows.length > 0 && <span className="text-sm text-muted">Total: <strong className="text-ink">{total}</strong> units</span>}
      </div>
    </div>
  );
}

/** CKD packing list: upload the factory Excel (ITEM, CN name, EN name, Box qty, Qty/Box, Unit, Total) or edit rows. */
function PackingList({ v, set, parse }) {
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const rows = v.items.filter((i) => i.group === 'Packing list');
  const others = v.items.filter((i) => i.group !== 'Packing list');
  const put = (list) => set('items', [...others, ...list.map((r) => ({ ...r, group: 'Packing list' }))]);
  const edit = (i, patch) => put(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const upload = async (file) => {
    if (!file || !parse) return;
    setBusy(true);
    try {
      const parsed = await parse(file);
      put(parsed);
      toast.success(`${parsed.length} parts read from the packing list`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  const total = rows.reduce((n, r) => n + (Number(r.qty) || 0), 0);
  const boxes = rows.reduce((n, r) => n + (Number(r.boxes) || 0), 0);
  const numCell = (r, i, k) => <Input aria-label={k} type="number" min={0} className="h-8 w-20" value={r[k] ?? ''} onChange={(e) => edit(i, { [k]: e.target.value === '' ? '' : Number(e.target.value) })} />;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" loading={busy} disabled={!parse} onClick={() => ref.current?.click()}>Upload packing list (Excel)</Button>
        <Button variant="ghost" size="sm" onClick={() => put([...rows, { sn: '', name: '', cn: '', boxes: '', perBox: '', qty: '', unit: 'pcs' }])}><Plus className="size-4" /> Add row</Button>
        {rows.length > 0 && <Button variant="ghost" size="sm" className="text-red-600" onClick={() => { if (window.confirm('Remove the whole packing list?')) put([]); }}>Clear</Button>}
        <input ref={ref} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => upload(e.target.files?.[0])} />
      </div>
      <p className="mt-1 text-xs text-muted">Factory list as .xlsx with columns ITEM, Accessory CN Name, Accessory EN Name, Box Qty, Qty/Box, Unit, Total. Save a PDF list as Excel first.</p>
      {rows.length > 0 && (
        <div className="mt-3 max-h-96 overflow-auto rounded-lg border border-line">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 bg-navy-50 text-left text-xs text-navy-800"><tr><th className="p-2">Item</th><th className="p-2">Part (English)</th><th className="p-2">Chinese name</th><th className="p-2">Boxes</th><th className="p-2">Qty / box</th><th className="p-2">Unit</th><th className="p-2">Total</th><th /></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="p-1"><Input aria-label="Item no" className="h-8 w-20" value={r.sn ?? ''} maxLength={30} onChange={(e) => edit(i, { sn: e.target.value })} /></td>
                  <td className="p-1"><Input aria-label="Part name" className="h-8" value={r.name ?? ''} maxLength={160} onChange={(e) => edit(i, { name: e.target.value })} /></td>
                  <td className="p-1"><Input aria-label="Chinese name" className="h-8" value={r.cn ?? ''} maxLength={120} onChange={(e) => edit(i, { cn: e.target.value })} /></td>
                  <td className="p-1">{numCell(r, i, 'boxes')}</td>
                  <td className="p-1">{numCell(r, i, 'perBox')}</td>
                  <td className="p-1"><Input aria-label="Unit" className="h-8 w-16" value={r.unit ?? ''} maxLength={20} onChange={(e) => edit(i, { unit: e.target.value })} /></td>
                  <td className="p-1">{numCell(r, i, 'qty')}</td>
                  <td className="p-1"><button type="button" aria-label="Remove row" className="p-1 text-red-600" onClick={() => put(rows.filter((_, j) => j !== i))}><X className="size-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 0 && <p className="mt-2 text-sm text-muted">{rows.length} parts · {boxes} boxes · {total} pieces</p>}
    </div>
  );
}

function CkdFields({ v, set, uploader, errors = {}, parsePackingList, form }) {
  const d = v.details;
  const n = (k) => Number(d[k]) || 0;
  const single = (d.modelType || 'Single model') !== 'Mix model';
  const totalNo = n('singleQty') * n('singleNoWarranty') + (single ? 0 : n('doubleQty') * n('doubleNoWarranty'));
  const totalW = n('singleQty') * n('singleWarranty') + (single ? 0 : n('doubleQty') * n('doubleWarranty'));
  const err = (k) => errors[`ckd.${k}`];
  const num = (k, label) => isHidden(form, k) ? null : <Field key={k} label={label} required={isRequired(form, k, true)} error={err(k)}>{(a) => <Input {...a} type="number" min={0} placeholder={label.includes('Qty') ? 'Enter quantity' : 'Enter price'} value={d[k] ?? ''} onChange={(e) => set(`details.${k}`, e.target.value === '' ? '' : Number(e.target.value))} />}</Field>;
  const choice = (k, label, options, extra = {}) => (isHidden(form, k) ? null : <Choice key={k} label={label} value={d[k]} options={options} required={isRequired(form, k, true)} error={err(k)} onChange={(val) => set(`details.${k}`, val)} {...extra} />);
  return (
    <Section title="CKD / SKD container details" description="Complete knock down / semi knock down kit. Motor, controller, wiring harness and chassis carry a 1-year warranty in the 'with warranty' price.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {choice('modelType', 'Model type', CKD_OPTIONS.modelType)}
        {!isHidden(form, 'modelName') && <Field label="Model name" required={isRequired(form, 'modelName', true)} error={err('modelName')}>{(a) => <Input {...a} value={d.modelName || ''} maxLength={120} placeholder="Enter model name" onChange={(e) => set('details.modelName', e.target.value)} />}</Field>}
        {choice('containerType', 'Container type', CKD_OPTIONS.containerType)}
        {num('qtyPerContainer', 'Quantity per container')}
        {!isHidden(form, 'oemBrand') && <Field label="OEM brand" required={isRequired(form, 'oemBrand', true)} error={err('oemBrand')}>{(a) => <Input {...a} value={d.oemBrand || ''} maxLength={80} placeholder="Enter OEM brand" onChange={(e) => set('details.oemBrand', e.target.value)} />}</Field>}
      </div>
      <div className="mt-4 grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-3">
        <p className="text-sm font-bold text-navy-800 sm:col-span-3">Single light model</p>
        {num('singleQty', 'Single light model — Qty')}{num('singleNoWarranty', 'Single light — price without warranty (₹)')}{num('singleWarranty', 'Single light — price with warranty (₹)')}
        {!single && <>
          <p className="text-sm font-bold text-navy-800 sm:col-span-3">Double light model</p>
          {num('doubleQty', 'Double light model — Qty')}{num('doubleNoWarranty', 'Double light — price without warranty (₹)')}{num('doubleWarranty', 'Double light — price with warranty (₹)')}
        </>}
        {single && <p className="text-xs text-muted sm:col-span-3">Choose “Mix model” to add double light models to the same container.</p>}
      </div>
      <div className="mt-3 grid gap-3 rounded-lg bg-navy-50 p-3 text-sm sm:grid-cols-2">
        <p>Total without warranty: <strong>{inr(totalNo)}</strong></p>
        <p>Total with warranty: <strong>{inr(totalW)}</strong></p>
      </div>
      <div className="mt-4">{!isHidden(form, 'modelPhotos') && <PhotoPicker label="Model photos" required={isRequired(form, 'modelPhotos', true)} value={Array.isArray(d.modelPhotos) ? d.modelPhotos : []} onChange={(list) => set('details.modelPhotos', list)} uploader={uploader} error={err('modelPhotos')} max={5} maxMb={5} />}</div>
      <SubHead>Colours & quantity in the container</SubHead>
      <CkdColours rows={Array.isArray(d.colourQty) ? d.colourQty : []} onChange={(rows) => set('details.colourQty', rows)} />
      <SubHead>Technical specification</SubHead>
      <div className="grid gap-3 sm:grid-cols-3">
        {choice('chassisWeight', 'Chassis weight', [], { numeric: true, unit: 'kg', placeholder: 'e.g. 17.5', max: 5000 })}
        {choice('bodyMaterial', 'Body material', CKD_OPTIONS.bodyMaterial)}
        {choice('motor', 'Motor', CKD_OPTIONS.motor)}
        {choice('motorBrand', 'Motor brand', CKD_OPTIONS.motorBrand)}
        {choice('controller', 'Controller', CKD_OPTIONS.controller)}
        {choice('controllerCurrent', 'Controller current', CKD_OPTIONS.controllerCurrent)}
      </div>
      <ExtraFields form={form} values={d} onSet={(k, val) => set(`details.${k}`, val)} error={err} />
      <SubHead>Packing list (container contents)</SubHead>
      <PackingList v={v} set={set} parse={parsePackingList} />
    </Section>
  );
}

function BatteryTable({ v, set }) {
  const years = ['1', '2', '3'];
  const get = (row, y) => v.items.find((i) => i.group === 'Battery prices' && i.name === row && i.note === `${y}-year warranty`)?.price ?? '';
  const put = (row, y, val) => {
    const rest = v.items.filter((i) => !(i.group === 'Battery prices' && i.name === row && i.note === `${y}-year warranty`));
    set('items', val === '' ? rest : [...rest, { group: 'Battery prices', name: row, note: `${y}-year warranty`, price: Number(val) }]);
  };
  return (
    <Section title="Battery prices" description="Price per battery for each warranty period. Leave blank what you don't offer.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead><tr className="text-left text-xs text-muted"><th className="py-2 font-semibold">Battery / cell</th>{years.map((y) => <th key={y} className="py-2 font-semibold">{y}-year warranty</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {BATTERY_ROWS.map((row) => (
              <tr key={row}>
                <td className="py-2 pr-3 text-gray-700">{row}</td>
                {years.map((y) => <td key={y} className="py-1.5 pr-2"><Input type="number" min={0} aria-label={`${row} ${y}-year price`} placeholder="₹" className="h-9" value={get(row, y)} onChange={(e) => put(row, y, e.target.value)} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Field label="BMS" className="mt-4 max-w-xs">{(a) => <Select {...a} value={v.details.bms || ''} onChange={(e) => set('details.bms', e.target.value)}><option value="">Select…</option><option>Smart BMS</option><option>Non-smart BMS</option><option>Both</option></Select>}</Field>
    </Section>
  );
}

function LogisticsFields({ v, set }) {
  const get = (name) => v.items.find((i) => i.group === 'Rates' && i.name === name)?.price ?? '';
  const put = (name, unit, val) => {
    const rest = v.items.filter((i) => !(i.group === 'Rates' && i.name === name));
    set('items', val === '' ? rest : [...rest, { group: 'Rates', name, unit, price: Number(val) }]);
  };
  return (
    <Section title="Fleet & rates" description="Share your standard rates. Final prices are confirmed per booking.">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Vehicle details" className="sm:col-span-3">{(a) => <Textarea {...a} rows={2} maxLength={500} placeholder="e.g. 6 container trucks (32 ft), 4 tempos" value={v.details.vehicleDetails || ''} onChange={(e) => set('details.vehicleDetails', e.target.value)} />}</Field>
        <Field label="GPS tracking available">{(a) => <Select {...a} value={v.details.gpsTracking || ''} onChange={(e) => set('details.gpsTracking', e.target.value)}><option value="">Select…</option><option>Yes</option><option>No</option></Select>}</Field>
        <Field label="Live tracking link for customers">{(a) => <Select {...a} value={v.details.liveTracking || ''} onChange={(e) => set('details.liveTracking', e.target.value)}><option value="">Select…</option><option>Yes</option><option>No</option></Select>}</Field>
        <Field label="Google Business profile link">{(a) => <Input {...a} value={v.details.googleProfile || ''} maxLength={300} onChange={(e) => set('details.googleProfile', e.target.value)} />}</Field>
      </div>
      <div className="mt-4 divide-y divide-line rounded-lg border border-line">
        {LOGISTICS_RATES.map(([name, unit]) => (
          <div key={name} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <span className="flex-1 text-sm text-gray-700">{name} <span className="text-xs text-muted">· {unit}</span></span>
            <Input type="number" min={0} aria-label={`${name} rate`} placeholder={unit === 'Per kg' ? '₹ / kg' : '₹ / km'} className="h-9 w-28" value={get(name)} onChange={(e) => put(name, unit, e.target.value)} />
          </div>
        ))}
      </div>
    </Section>
  );
}

function DealerFields({ v, set }) {
  const t = (k, label, ph) => <Field label={label}>{(a) => <Input {...a} value={v.details[k] || ''} placeholder={ph} maxLength={200} onChange={(e) => set(`details.${k}`, e.target.value)} />}</Field>;
  return (
    <Section title="Showroom details">
      <div className="grid gap-3 sm:grid-cols-2">
        {t('brandsDealt', 'Brands you currently deal in', 'e.g. 3 scooter brands, 1 e-rickshaw brand')}
        {t('showroomArea', 'Showroom area', 'e.g. 1,200 sq ft')}
        {t('monthlyVolume', 'Average monthly sales (units)', 'e.g. 40')}
        {t('serviceCenter', 'Service centre available?', 'Yes / No')}
      </div>
    </Section>
  );
}

function ProductsStep({ v, set, cat, uploader, errors, parsePackingList, form }) {
  return (
    <div className="space-y-5">
      {cat.kind === 'vehicle' && <VehicleProducts v={v} set={set} cat={cat} errors={errors} uploader={uploader} form={form} />}
      {cat.kind === 'ckd' && <CkdFields v={v} set={set} uploader={uploader} errors={errors} parsePackingList={parsePackingList} form={form} />}
      {cat.kind === 'battery' && <><BatteryTable v={v} set={set} /><ProductRows v={v} set={set} group="Other battery products" title="Other battery products" /></>}
      {cat.kind === 'parts' && <Checklist v={v} set={set} groups={SPARE_GROUPS} withPrice title="Spare parts you supply" description="Tick the parts you supply and add MOQ and price per piece." />}
      {cat.kind === 'charger' && <><ChargerModels v={v} set={set} errors={errors} form={form} /><ProductRows v={v} set={set} group="Chargers & solar" title="Other charger & solar products (optional)" /></>}
      {cat.kind === 'services' && <Checklist v={v} set={set} groups={cat.services} title="Services you offer" description="Tap to select every service you provide." />}
      {cat.kind === 'logistics' && <><Checklist v={v} set={set} groups={cat.services} title="Logistics services" /><LogisticsFields v={v} set={set} /></>}
      {cat.kind === 'dealer' && <DealerFields v={v} set={set} />}
      {cat.kind === 'gifts' && <><Checklist v={v} set={set} groups={cat.services} title="Items you supply" description="Tap to select." /><ProductRows v={v} set={set} group="Products" title="Products with prices (optional)" /></>}
      <Section title="Anything else we should know?">
        <Textarea aria-label="Notes" rows={3} maxLength={2000} value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Certifications, dealer terms, delivery timelines…" />
      </Section>
    </div>
  );
}


export function ListingDetails({ value, onChange, uploader, errors = {}, parsePackingList }) {
  const v = { ...emptyListing(), ...value };
  const { data: config } = useListingForms();
  const form = formFor(config, v.category);
  const set = (path, val) => {
    const [key, child] = path.split('.');
    onChange(child ? { ...v, [key]: { ...v[key], [child]: val } } : { ...v, [key]: val });
  };
  return <section className="space-y-4"><h2 className="text-lg font-bold">Products & services</h2>
    <Field label="Product / service type" hint="Choose the fields for this listing.">{(a) => <Select {...a} value={v.category} onChange={(e) => onChange({ ...emptyListing(), category: e.target.value })}><option value="">Choose type (optional)</option>{VENDOR_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.title}</option>)}</Select>}</Field>
    {CATEGORY_BY_KEY[v.category] && <ProductsStep v={v} set={set} cat={CATEGORY_BY_KEY[v.category]} uploader={uploader} errors={errors} parsePackingList={parsePackingList} form={form} />}
  </section>;
}
