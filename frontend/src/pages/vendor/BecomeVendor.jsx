import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, BadgeCheck, Check, CheckCircle2, FileUp, Loader2, ShieldCheck, X } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { api } from '@/lib/apiClient';
import { INDIA_STATES } from '@/lib/constants';
import { cn } from '@/lib/formatters';
import { ANY_OF_LABELS, CATEGORY_BY_KEY, DEFAULT_PROFILE_DISPLAY, PICKUP_OPTIONS, PLATFORM_BENEFITS, PROFILE_SECTIONS, TRIAL_DAYS, VENDOR_BENEFITS, VENDOR_CATEGORIES, combineCategories } from './vendorConfig';

const DRAFT_KEY = 'gek-vendor-draft-v1';
const STEPS = ['Category', 'Business details', 'Documents', 'Profile page', 'Membership'];
const LAST = STEPS.length - 1;
const STATES = Object.keys(INDIA_STATES);
const MOBILE = /^[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const EMPTY = {
  businessType: '', categories: [], subCategories: [], otherCategory: '', origin: '', registrationType: '',
  company: { name: '', brandName: '', establishedYear: '', profile: '', website: '', gstNumber: '' },
  contactPerson: { name: '', mobile: '', email: '', designation: '', whatsapp: '' },
  profileDisplay: DEFAULT_PROFILE_DISPLAY,
  team: { md: { name: '', mobile: '', email: '' }, sales: { name: '', mobile: '', email: '' }, service: { name: '', mobile: '', email: '' } },
  pickupFacility: '', financerAvailable: false,
  headOffice: { state: '', city: '', address: '', mapLink: '' }, factory: { state: '', city: '', address: '', capacity: '' },
  serviceArea: '', serviceStates: [], documents: [], plan: 'vendor-monthly', acceptTerms: false,
};

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return EMPTY;
    const saved = JSON.parse(raw);
    // Drafts from the single-category form keep their choice.
    const categories = Array.isArray(saved.categories) ? saved.categories : saved.category ? [saved.category] : [];
    const { category: _old, ...rest } = saved;
    return { ...EMPTY, ...rest, categories, contactPerson: { ...EMPTY.contactPerson, ...rest.contactPerson }, profileDisplay: { ...DEFAULT_PROFILE_DISPLAY, ...rest.profileDisplay }, acceptTerms: false };
  } catch {
    return EMPTY;
  }
}
function saveDraft(v) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(v));
  } catch {
    // storage unavailable (private mode) — the form still works
  }
}
function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

/** Immutable set by dotted path, e.g. set(v, 'company.name', 'X'). */
function setPath(obj, path, value) {
  const [head, ...rest] = path.split('.');
  if (!rest.length) return { ...obj, [head]: value };
  return { ...obj, [head]: setPath(obj?.[head] ?? {}, rest.join('.'), value) };
}
const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

function validate(step, v, cat) {
  const e = {};
  if (step === 0) {
    if (!v.businessType) e.businessType = 'Tell us whether you are an OEM, dealer, importer…';
    if (!v.categories.length) e.category = 'Choose at least one business category';
    else if (!v.subCategories.length && !v.otherCategory.trim()) e.subCategories = 'Select at least one option or write your own';
    if (cat?.registrationTypes && !v.registrationType) e.registrationType = 'Select the type of organisation';
  }
  if (step === 1) {
    if (v.company.name.trim().length < 2) e['company.name'] = 'Enter the registered company / firm name';
    if (v.company.gstNumber && !GSTIN.test(v.company.gstNumber.trim().toUpperCase())) e['company.gstNumber'] = 'Enter a valid 15-character GSTIN';
    if (v.company.website && !/^https?:\/\/\S+\.\S+/.test(v.company.website)) e['company.website'] = 'Enter a full link, e.g. https://example.com';
    if (v.company.establishedYear && !(v.company.establishedYear >= 1900 && v.company.establishedYear <= new Date().getFullYear())) e['company.establishedYear'] = 'Enter a valid year';
    if (v.contactPerson.name.trim().length < 2) e['contactPerson.name'] = 'Enter your name';
    if (!MOBILE.test(v.contactPerson.mobile)) e['contactPerson.mobile'] = 'Enter a valid 10-digit mobile number';
    if (!EMAIL.test(v.contactPerson.email)) e['contactPerson.email'] = 'Enter a valid email address';
    if (v.contactPerson.whatsapp && !MOBILE.test(v.contactPerson.whatsapp)) e['contactPerson.whatsapp'] = 'Enter a valid 10-digit WhatsApp number';
    for (const role of ['md', 'sales', 'service']) {
      const p = v.team[role];
      if (p.mobile && !MOBILE.test(p.mobile)) e[`team.${role}.mobile`] = 'Enter a valid 10-digit mobile number';
      if (p.email && !EMAIL.test(p.email)) e[`team.${role}.email`] = 'Enter a valid email address';
    }
    if (!v.headOffice.state) e['headOffice.state'] = 'Select the state';
    if (v.headOffice.city.trim().length < 2) e['headOffice.city'] = 'Enter the city';
    if (v.headOffice.mapLink && !/^https?:\/\/\S+/.test(v.headOffice.mapLink)) e['headOffice.mapLink'] = 'Paste the full Google Maps link';
  }
  if (step === 2) {
    const groups = {};
    for (const d of cat?.docs || []) {
      const has = v.documents.some((x) => x.type === d.key);
      if (d.required && !has) e[`doc.${d.key}`] = 'Required';
      if (d.anyOf) (groups[d.anyOf] ||= []).push({ key: d.key, has });
    }
    for (const [group, list] of Object.entries(groups)) {
      if (!list.some((x) => x.has)) for (const x of list) e[`doc.${x.key}`] = ANY_OF_LABELS[group] || 'Upload any one of these documents';
    }
  }
  if (step === LAST && !v.acceptTerms) e.acceptTerms = 'Please accept the terms to submit';
  return e;
}

/** Strips empty rows so the API only receives what the vendor filled in. */
function payload(v) {
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== '' && x != null && !(Array.isArray(x) && !x.length)));
  const team = Object.fromEntries(Object.entries(v.team).map(([k, p]) => [k, clean(p)]).filter(([, p]) => Object.keys(p).length));
  return {
    ...Object.fromEntries(Object.entries(v).filter(([key]) => !['products', 'items', 'details', 'notes'].includes(key))),
    company: { ...v.company, gstNumber: v.company.gstNumber.trim().toUpperCase(), establishedYear: v.company.establishedYear || undefined },
    category: v.categories[0],
    categories: v.categories,
    contactPerson: clean(v.contactPerson),
    origin: v.origin || undefined,
    team,
  };
}

// ---------------- small building blocks ----------------

function Text({ label, path, value, onChange, error, required, type = 'text', placeholder, hint, className, inputMode, maxLength }) {
  return (
    <Field label={label} required={required} error={error} hint={hint} className={className}>
      {(a) => <Input {...a} type={type} value={value ?? ''} placeholder={placeholder} inputMode={inputMode} maxLength={maxLength} onChange={(e) => onChange(path, type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />}
    </Field>
  );
}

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

function Stepper({ step, onGo }) {
  return (
    <ol className="flex gap-2 overflow-x-auto pb-1" aria-label="Application steps">
      {STEPS.map((s, i) => (
        <li key={s} className="flex shrink-0 items-center gap-2">
          <button type="button" disabled={i > step} onClick={() => onGo(i)} aria-current={i === step ? 'step' : undefined}
            className={cn('flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold', i === step ? 'bg-navy-800 text-white' : i < step ? 'bg-green-50 text-green-800 hover:bg-green-100' : 'bg-gray-100 text-gray-500')}>
            <span className={cn('grid size-5 place-items-center rounded-full text-xs', i === step ? 'bg-white text-navy-800' : i < step ? 'bg-green-600 text-white' : 'bg-white text-gray-500')}>{i < step ? <Check className="size-3" /> : i + 1}</span>
            {s}
          </button>
          {i < STEPS.length - 1 && <span className="h-px w-4 bg-line" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

// ---------------- step 1 ----------------

const BUSINESS_KINDS = [
  ['oem', 'OEM / Brand owner', 'Own EV brand'],
  ['manufacturer', 'Manufacturer', 'Factory / assembly unit'],
  ['dealer', 'Dealer', 'Showroom / retail dealer'],
  ['distributor', 'Distributor', 'Area / state distributor'],
  ['importer', 'Importer', 'CKD / SKD importer'],
  ['trader', 'Trader / Wholesaler', 'Parts & accessories trade'],
  ['service', 'Service provider', 'Finance, logistics, marketing'],
];

function CategoryStep({ v, set, errors }) {
  const combined = combineCategories(v.categories);
  const toggle = (s) => set('subCategories', v.subCategories.includes(s) ? v.subCategories.filter((x) => x !== s) : [...v.subCategories, s]);
  const toggleCategory = (key) => {
    const on = v.categories.includes(key);
    const next = on ? v.categories.filter((k) => k !== key) : [...v.categories, key];
    set('categories', next);
    if (on) {
      // Drop sub-options that only belonged to the removed category.
      const keep = new Set(next.flatMap((k) => CATEGORY_BY_KEY[k].sub));
      set('subCategories', v.subCategories.filter((s) => keep.has(s)));
      if (!combineCategories(next)?.registrationTypes) set('registrationType', '');
    }
  };
  return (
    <div className="space-y-5">
      <Section title="You are registering as" description="Pick what describes your business best. Dealers and distributors get the dealer storefront; OEMs and manufacturers get the brand storefront.">
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {BUSINESS_KINDS.map(([key, title, hint]) => (
            <button key={key} type="button" onClick={() => set('businessType', key)} aria-pressed={v.businessType === key}
              className={cn('rounded-xl border p-3 text-left transition', v.businessType === key ? 'border-cta bg-cta/5 ring-2 ring-cta/30' : 'border-line hover:border-navy-800')}>
              <span className="block font-semibold text-ink">{title}</span><span className="block text-xs text-muted">{hint}</span>
            </button>
          ))}
        </div>
        {errors.businessType && <p className="mt-2 text-xs font-medium text-red-600" role="alert">{errors.businessType}</p>}
      </Section>
      <Section title="What do you sell or offer?" description="One GST, many product lines: tick every category you sell — e.g. EV scooters and e-rickshaws and batteries. You can list products in all of them.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {VENDOR_CATEGORIES.map((c) => {
            const active = v.categories.includes(c.key);
            return (
              <button key={c.key} type="button" onClick={() => toggleCategory(c.key)} aria-pressed={active}
                className={cn('relative flex items-start gap-3 rounded-xl border p-4 text-left transition', active ? 'border-cta bg-cta/5 ring-2 ring-cta/30' : 'border-line hover:border-navy-800')}>
                <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', active ? 'bg-cta text-white' : 'bg-navy-50 text-navy-800')}><c.icon className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1 pr-6"><span className="block font-semibold text-ink">{c.title}</span><span className="block text-xs text-muted">{c.subtitle}</span></span>
                <span className={cn('absolute top-3 right-3 grid size-5 place-items-center rounded border', active ? 'border-cta bg-cta text-white' : 'border-gray-300 bg-white')} aria-hidden>{active && <Check className="size-3.5" />}</span>
              </button>
            );
          })}
        </div>
        {v.categories.length > 0 && <p className="mt-3 text-sm text-muted">{v.categories.length} selected: <span className="font-semibold text-navy-800">{combined.title}</span></p>}
        {errors.category && <p className="mt-2 text-sm font-medium text-red-600" role="alert">{errors.category}</p>}
      </Section>
      {combined && (combined.registrationTypes || combined.origin) && (
        <Section title="About your business">
          {combined.registrationTypes && (
            <Field label="Type of organisation (banking & finance)" required error={errors.registrationType} className="mb-4 max-w-sm">
              {(a) => <Select {...a} value={v.registrationType} onChange={(e) => set('registrationType', e.target.value)}><option value="">Select…</option>{combined.registrationTypes.map((t) => <option key={t}>{t}</option>)}</Select>}
            </Field>
          )}
          {combined.origin && (
            <div>
              <p className="field-label">Brand origin</p>
              <div className="flex flex-wrap gap-2">{[['indian', 'Made in India'], ['imported', 'Imported'], ['both', 'Both']].map(([k, l]) => <Chip key={k} active={v.origin === k} onClick={() => set('origin', k)}>{l}</Chip>)}</div>
            </div>
          )}
        </Section>
      )}
      {v.categories.map((key) => {
        const cat = CATEGORY_BY_KEY[key];
        return (
          <Section key={key} title={`${cat.title} — select what applies`} description="You can select more than one.">
            <div className="flex flex-wrap gap-2">{cat.sub.map((s) => <Chip key={s} active={v.subCategories.includes(s)} onClick={() => toggle(s)}>{s}</Chip>)}</div>
          </Section>
        );
      })}
      {combined && (
        <Section title="Anything else?">
          <Text className="max-w-md" label="Other (write your category)" path="otherCategory" value={v.otherCategory} onChange={set} maxLength={120} />
          {errors.subCategories && <p className="mt-2 text-sm font-medium text-red-600" role="alert">{errors.subCategories}</p>}
        </Section>
      )}
    </div>
  );
}

// ---------------- step 4 — public profile ----------------

function ProfileStep({ v, set }) {
  const d = { ...DEFAULT_PROFILE_DISPLAY, ...v.profileDisplay };
  return (
    <Section title="Your profile page — what dealers will see" description="Choose what to show on your ZorinMart supplier page. Your choices appear on the website and the app, and you can change them any time from Seller Hub. Call and WhatsApp buttons are shown while your membership (or free trial) is active.">
      <ul className="grid gap-2 sm:grid-cols-2">
        {PROFILE_SECTIONS.map(([key, label, hint]) => (
          <li key={key}>
            <label className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition', d[key] ? 'border-cta bg-cta/5' : 'border-line hover:border-navy-800')}>
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-cta)]" checked={d[key]} onChange={(e) => set('profileDisplay', { ...d, [key]: e.target.checked })} />
              <span><span className="block text-sm font-semibold text-ink">{label}</span><span className="block text-xs text-muted">{hint}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => set('profileDisplay', Object.fromEntries(PROFILE_SECTIONS.map(([k]) => [k, true])))}>Show everything</Button>
        <Button size="sm" variant="ghost" onClick={() => set('profileDisplay', DEFAULT_PROFILE_DISPLAY)}>Recommended</Button>
      </div>
    </Section>
  );
}

// ---------------- step 2 ----------------

function PersonFields({ title, base, v, set, errors, required }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-navy-800">{title}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Text label="Full name" path={`${base}.name`} value={getPath(v, `${base}.name`)} onChange={set} error={errors[`${base}.name`]} required={required} maxLength={120} />
        <Text label="Mobile number" path={`${base}.mobile`} value={getPath(v, `${base}.mobile`)} onChange={set} error={errors[`${base}.mobile`]} required={required} inputMode="numeric" maxLength={10} placeholder="10-digit mobile" />
        <Text label="Email" type="email" path={`${base}.email`} value={getPath(v, `${base}.email`)} onChange={set} error={errors[`${base}.email`]} required={required} />
      </div>
    </div>
  );
}

function PlaceFields({ base, v, set, errors, required, withMap, withCapacity }) {
  const value = getPath(v, base);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="State" required={required} error={errors[`${base}.state`]}>
        {(a) => <Select {...a} value={value.state} onChange={(e) => set(`${base}.state`, e.target.value)}><option value="">Select state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</Select>}
      </Field>
      <Text label="City" path={`${base}.city`} value={value.city} onChange={set} error={errors[`${base}.city`]} required={required} maxLength={80} />
      <Field label="Complete address" className="sm:col-span-2">{(a) => <Textarea {...a} rows={2} maxLength={400} value={value.address} onChange={(e) => set(`${base}.address`, e.target.value)} />}</Field>
      {withMap && <Text label="Google Maps location link" path={`${base}.mapLink`} value={value.mapLink} onChange={set} error={errors[`${base}.mapLink`]} placeholder="https://maps.google.com/…" />}
      {withCapacity && <Text label="Production capacity (units per month)" path={`${base}.capacity`} value={value.capacity} onChange={set} maxLength={80} />}
    </div>
  );
}

function BusinessStep({ v, set, errors, cat }) {
  return (
    <div className="space-y-5">
      <Section title="Company information">
        <div className="grid gap-3 sm:grid-cols-2">
          <Text label="Company / firm registered name" path="company.name" value={v.company.name} onChange={set} error={errors['company.name']} required maxLength={160} />
          <Text label={cat.services ? 'Brand / trade name' : 'EV brand name'} path="company.brandName" value={v.company.brandName} onChange={set} maxLength={120} />
          <Text label="Year of establishment" type="number" path="company.establishedYear" value={v.company.establishedYear} onChange={set} error={errors['company.establishedYear']} placeholder="e.g. 2015" />
          <Text label="GST number" path="company.gstNumber" value={v.company.gstNumber} onChange={set} error={errors['company.gstNumber']} maxLength={15} placeholder="15-character GSTIN" />
          <Text label="Website" path="company.website" value={v.company.website} onChange={set} error={errors['company.website']} placeholder="https://" className="sm:col-span-2" />
          <Field label="Company profile (about your business)" className="sm:col-span-2">{(a) => <Textarea {...a} rows={4} maxLength={3000} value={v.company.profile} onChange={(e) => set('company.profile', e.target.value)} />}</Field>
        </div>
      </Section>
      <Section title="Your contact details" description="We use these to verify your application and set up your account.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Text label="Your name" path="contactPerson.name" value={v.contactPerson.name} onChange={set} error={errors['contactPerson.name']} required maxLength={120} />
          <Text label="Designation" path="contactPerson.designation" value={v.contactPerson.designation} onChange={set} placeholder="e.g. Director, Sales Head" maxLength={80} />
          <Text label="Mobile number" path="contactPerson.mobile" value={v.contactPerson.mobile} onChange={set} error={errors['contactPerson.mobile']} required inputMode="numeric" maxLength={10} />
          <Text label="Email" type="email" path="contactPerson.email" value={v.contactPerson.email} onChange={set} error={errors['contactPerson.email']} required />
          <Text label="WhatsApp number (for dealers)" path="contactPerson.whatsapp" value={v.contactPerson.whatsapp} onChange={set} error={errors['contactPerson.whatsapp']} inputMode="numeric" maxLength={10} hint="Leave empty to use your mobile number" />
        </div>
      </Section>
      {cat.team && (
        <Section title="Team contacts" description="Managing director, sales and service contacts for dealers and buyers.">
          <div className="space-y-4">
            <PersonFields title="Managing director" base="team.md" v={v} set={set} errors={errors} />
            <PersonFields title="Sales team" base="team.sales" v={v} set={set} errors={errors} />
            <PersonFields title="Service team" base="team.service" v={v} set={set} errors={errors} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Service-related pickup facility">{(a) => <Select {...a} value={v.pickupFacility} onChange={(e) => set('pickupFacility', e.target.value)}><option value="">Select…</option>{PICKUP_OPTIONS.map((o) => <option key={o}>{o}</option>)}</Select>}</Field>
              <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-navy-800)]" checked={v.financerAvailable} onChange={(e) => set('financerAvailable', e.target.checked)} /> Financer available for our customers / dealers</label>
            </div>
          </div>
        </Section>
      )}
      <Section title="Head office">
        <PlaceFields base="headOffice" v={v} set={set} errors={errors} required withMap />
      </Section>
      {cat.factory && (
        <Section title="Factory / warehouse in India" description="Leave blank if you don't have one.">
          <PlaceFields base="factory" v={v} set={set} errors={errors} withCapacity />
        </Section>
      )}
      {!cat.factory && (
        <Section title="Service area">
          <Text label="Cities / states you serve" path="serviceArea" value={v.serviceArea} onChange={set} placeholder="e.g. PAN India, or Delhi NCR & Haryana" maxLength={300} />
        </Section>
      )}
    </div>
  );
}

// ---------------- step 3 ----------------

function DocRow({ doc, files, onAdd, onRemove, error }) {
  const [busy, setBusy] = useState(false);
  const upload = async (e) => {
    const picked = [...e.target.files];
    e.target.value = '';
    for (const file of picked) {
      if (file.size > 10 * 1024 * 1024) { toast.error(`${file.name} is larger than 10 MB`); continue; }
      setBusy(true);
      try {
        const form = new FormData();
        form.append('file', file);
        const { data } = await api.post('/vendor-applications/files', form, { timeout: 120000 });
        onAdd({ type: doc.key, label: doc.label, ...data.data });
      } catch (err) {
        toast.error(err.message || 'Upload failed. Please try again.');
      } finally {
        setBusy(false);
      }
    }
  };
  const canAdd = doc.multiple ? files.length < 8 : files.length === 0;
  return (
    <li className={cn('flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center', error ? 'border-red-300 bg-red-50/40' : 'border-line')}>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{doc.label} {doc.required ? <span className="text-cta">*</span> : doc.anyOf ? <span className="text-xs font-normal text-cta">* ({ANY_OF_LABELS[doc.anyOf] || 'any one required'})</span> : <span className="text-xs font-normal text-muted">(optional)</span>}</p>
        {files.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {files.map((f) => (
              <li key={f.fileId} className="inline-flex items-center gap-1 rounded-md bg-green-50 px-2 py-0.5 text-xs text-green-800">
                <CheckCircle2 className="size-3.5" /> <span className="max-w-[180px] truncate">{f.name}</span>
                <button type="button" onClick={() => onRemove(f.fileId)} aria-label={`Remove ${f.name}`} className="ml-0.5 text-green-900 hover:text-red-600"><X className="size-3.5" /></button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
      </div>
      {canAdd && (
        <label className={cn('inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-semibold text-navy-800 hover:border-navy-800', busy && 'pointer-events-none opacity-60')}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />} {busy ? 'Uploading…' : files.length ? 'Add more' : 'Upload'}
          <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" multiple={doc.multiple} onChange={upload} />
        </label>
      )}
    </li>
  );
}

function DocumentsStep({ v, set, errors, cat }) {
  return (
    <Section title="Company verification documents" description="PDF or photo, up to 10 MB each. Documents are stored privately and seen only by the ZorinMart verification team.">
      <ul className="space-y-2">
        {cat.docs.map((d) => (
          <DocRow key={d.key} doc={d} error={errors[`doc.${d.key}`]} files={v.documents.filter((x) => x.type === d.key)}
            onAdd={(f) => set('documents', (cur) => [...cur, f])} onRemove={(id) => set('documents', (cur) => cur.filter((x) => x.fileId !== id))} />
        ))}
      </ul>
      <p className="mt-4 flex items-start gap-2 rounded-lg bg-navy-50 p-3 text-xs text-navy-800"><ShieldCheck className="mt-0.5 size-4 shrink-0" /> Bank details for payouts are collected securely after your application is approved — never on this form.</p>
    </Section>
  );
}

// ---------------- step 5 ----------------

function PlanStep({ v, set, errors }) {
  const dealer = v.categories.length === 1 && v.categories[0] === 'dealer-network';
  return (
    <div className="space-y-5">
      <Section title="Membership" description="No payment now — your account is activated after our team verifies your documents.">
        <div className="grid gap-3 sm:grid-cols-2">
          {[['vendor-monthly', 'Vendor membership', '₹999', `${TRIAL_DAYS}-day free trial`], ['dealer-monthly', 'Dealer membership', '₹499', 'Digital showroom for dealers']].map(([key, name, price, note]) => (
            <button key={key} type="button" onClick={() => set('plan', key)} className={cn('rounded-xl border p-4 text-left', v.plan === key ? 'border-cta bg-cta/5 ring-2 ring-cta/30' : 'border-line hover:border-navy-800')}>
              <p className="font-semibold text-navy-800">{name}{(key === 'dealer-monthly') === dealer && <span className="ml-2 rounded bg-green-100 px-1.5 text-xs text-green-800">Recommended</span>}</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{price}<span className="text-sm font-medium text-muted"> / month + GST</span></p>
              <p className="text-xs text-muted">{note}</p>
            </button>
          ))}
        </div>
        <div className="mt-5 overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-muted"><tr><th className="px-3 py-2 font-semibold">Benefit</th><th className="px-3 py-2 font-semibold">Limit</th></tr></thead>
            <tbody className="divide-y divide-line">{VENDOR_BENEFITS.map(([b, l]) => <tr key={b}><td className="px-3 py-2 font-medium text-ink">{b}</td><td className="px-3 py-2 text-gray-700">{l}</td></tr>)}</tbody>
          </table>
        </div>
      </Section>
      <Section title="Verification & terms">
        <ol className="space-y-2 text-sm text-gray-700">
          <li className="flex gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-green-600" /> The ZorinMart verification team checks your documents and calls you within 1–2 working days.</li>
          <li className="flex gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-green-600" /> Your {TRIAL_DAYS}-day free trial starts when your account is activated. Monthly charges apply after the trial.</li>
          <li className="flex gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-green-600" /> You can then upload products and services with images from your Seller Hub.</li>
        </ol>
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-navy-800)]" checked={v.acceptTerms} onChange={(e) => set('acceptTerms', e.target.checked)} />
          <span>I confirm the information and documents are genuine and I agree to the <Link to="/terms" target="_blank" className="font-semibold text-navy-800 underline">Terms of Use</Link> and <Link to="/privacy" target="_blank" className="font-semibold text-navy-800 underline">Privacy Policy</Link>.</span>
        </label>
        {errors.acceptTerms && <p className="mt-1 text-sm font-medium text-red-600" role="alert">{errors.acceptTerms}</p>}
      </Section>
    </div>
  );
}

// ---------------- page ----------------

export function BecomeVendor() {
  const [v, setV] = useState(loadDraft);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(null);
  const cat = combineCategories(v.categories);

  const set = (path, value) => setV((cur) => {
    const next = setPath(cur, path, typeof value === 'function' ? value(getPath(cur, path)) : value);
    saveDraft(next);
    return next;
  });
  const go = (i) => { setStep(i); setErrors({}); window.scrollTo({ top: document.getElementById('vendor-form')?.offsetTop - 80 || 0, behavior: 'smooth' }); };
  const next = () => {
    const e = validate(step, v, cat);
    setErrors(e);
    if (Object.keys(e).length) { toast.error('Please complete the highlighted fields'); return; }
    go(step + 1);
  };
  const submit = async () => {
    const e = validate(LAST, v, cat);
    setErrors(e);
    if (Object.keys(e).length) return;
    setSending(true);
    try {
      const { data } = await api.post('/vendor-applications', payload(v));
      clearDraft();
      setDone(data.data.reference);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const field = err.details?.[0];
      toast.error(field ? field.message : err.message || 'Could not submit. Please try again.');
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <section className="container-page max-w-2xl py-16 text-center">
        <Seo title="Application received" noindex />
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-green-100 text-green-700"><CheckCircle2 className="size-8" /></span>
        <h1 className="mt-4 text-3xl font-extrabold text-navy-800">Application received</h1>
        <p className="mt-2 text-gray-700">Your reference number is <strong>{done}</strong>. We've emailed you a copy. The ZorinMart team will verify your documents and call you within 1–2 working days.</p>
        <div className="mt-6 flex justify-center gap-3"><Button to="/">Back to home</Button><Button to="/packages" variant="outline">View membership</Button></div>
      </section>
    );
  }

  return (
    <>
      <Seo title="Become a Vendor — Sell on ZorinMart" description={`Register your EV brand, battery, spare parts, e-rickshaw, CKD, charger, logistics, finance, legal or marketing business on ZorinMart. ${TRIAL_DAYS}-day free trial, then ₹999/month.`} />
      <section className="bg-gradient-to-br from-navy-900 via-navy-800 to-brand-blue text-white">
        <div className="container-page grid gap-8 py-12 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <p className="text-sm font-semibold tracking-wider text-cta-bright uppercase">Become a Vendor</p>
            <h1 className="mt-2 text-3xl leading-tight font-extrabold sm:text-4xl">Grow your EV business with India's EV B2B marketplace</h1>
            <p className="mt-3 max-w-xl text-white/80">Connect with dealers, distributors, service centres and suppliers across India. Register in 5 simple steps — choose every category you deal in and what dealers see on your profile. Documents are verified by the ZorinMart team.</p>
            <div className="mt-5 flex flex-wrap gap-2 text-sm">
              {[`${TRIAL_DAYS}-day free trial`, '₹999/month after trial', '10 dealer leads every month', 'PAN India dealer network'].map((t) => <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1"><Check className="size-4 text-cta-bright" /> {t}</span>)}
            </div>
            <Button href="#vendor-form" size="lg" className="mt-6">Start registration</Button>
          </div>
          <div className="rounded-2xl bg-white/10 p-5 backdrop-blur">
            <p className="font-semibold">Platform benefits</p>
            <ul className="mt-3 grid gap-2 text-sm text-white/85 sm:grid-cols-2">{PLATFORM_BENEFITS.map((b) => <li key={b} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-cta-bright" /> {b}</li>)}</ul>
          </div>
        </div>
      </section>

      <section id="vendor-form" className="container-page max-w-5xl scroll-mt-20 py-10">
        <Stepper step={step} onGo={go} />
        <div className="mt-6">
          {step === 0 && <CategoryStep v={v} set={set} errors={errors} />}
          {step === 1 && cat && <BusinessStep v={v} set={set} errors={errors} cat={cat} />}
          {step === 2 && cat && <DocumentsStep v={v} set={set} errors={errors} cat={cat} />}
          {step === 3 && <ProfileStep v={v} set={set} />}
          {step === 4 && <PlanStep v={v} set={set} errors={errors} />}
        </div>
        <div className="mt-6 flex items-center justify-between gap-3">
          {step > 0 ? <Button variant="outline" onClick={() => go(step - 1)}><ArrowLeft className="size-4" /> Back</Button> : <span />}
          {step < STEPS.length - 1
            ? <Button onClick={next}>Continue <ArrowRight className="size-4" /></Button>
            : <Button onClick={submit} loading={sending}>Submit application</Button>}
        </div>
        <p className="mt-4 text-center text-xs text-muted">Your progress is saved on this device until you submit.</p>
      </section>
    </>
  );
}
