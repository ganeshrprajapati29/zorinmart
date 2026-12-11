import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import { Field, Honeypot, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { LocationFields } from '@/components/forms/LocationFields';
import { emailSchema, nameSchema, phoneSchema } from '@/lib/validators';
import { leadsService, useFormOptions } from '@/services/platform';
import { useAuthStore } from '@/store/authStore';

const optionalEmail = z.union([z.literal(''), emailSchema]).optional();

function Done({ title, text, onAgain }) {
  return (
    <div className="py-8 text-center" role="status">
      <CheckCircle2 className="mx-auto size-14 text-green-600" aria-hidden />
      <p className="mt-4 text-lg font-bold text-navy-800">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
      <Button variant="outline" className="mt-5" onClick={onAgain}>Submit another</Button>
    </div>
  );
}

const required = (label) => z.string().trim().min(2, `Select ${label}`).max(80);
const pin = z.union([z.literal(''), z.string().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code')]).optional();

export function LoanForm() {
  const user = useAuthStore((s) => s.user);
  const { loanPurposes } = useFormOptions();
  const [done, setDone] = useState(false);
  const schema = z.object({
    name: nameSchema,
    phone: phoneSchema,
    email: optionalEmail,
    purpose: z.string().min(1, 'Choose a loan purpose'),
    amount: z.union([z.literal(''), z.coerce.number().int().min(10000, 'Minimum ₹10,000').max(1_000_000_000)]).optional(),
    businessName: z.string().trim().max(160).optional(),
    loanState: required('a state'),
    loanCity: required('a city'),
    loanPincode: pin,
    message: z.string().trim().max(2000).optional(),
    consent: z.literal(true, { message: 'Consent is required to proceed' }),
    website: z.string().optional(),
  });
  const defaults = { name: user?.name || '', phone: user?.phone || '', email: user?.email || '', purpose: '', amount: '', loanState: '', loanCity: '', loanPincode: '', consent: false };
  const { register, handleSubmit, setValue, control, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: defaults });
  const chosen1 = useWatch({ control, name: 'purpose' });

  const onSubmit = async ({ consent: _c, loanState, loanCity, loanPincode, amount, ...v }) => {
    try {
      await leadsService.loan({ ...v, state: loanState, city: loanCity, pincode: loanPincode || undefined, amount: amount || undefined });
      setDone(true);
      reset(defaults);
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (done) return <Done title="Loan enquiry received" text="Our finance desk will call you within one working day." onAgain={() => setDone(false)} />;
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="relative space-y-4">
      <Honeypot register={register} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.name?.message}>{(a) => <Input {...a} autoComplete="name" {...register('name')} />}</Field>
        <Field label="Mobile number" required error={errors.phone?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} autoComplete="tel-national" {...register('phone')} />}</Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Loan purpose" required error={errors.purpose?.message} hint={((o) => o?.link && <a href={o.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-blue hover:underline">Know more about {o.label} →</a>)(loanPurposes.find((x) => x.key === chosen1))}>
          {(a) => (
            <Select {...a} {...register('purpose')}>
              <option value="">Select purpose</option>
              {loanPurposes.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Approx. amount (₹)" error={errors.amount?.message}>{(a) => <Input {...a} inputMode="numeric" placeholder="e.g. 1500000" {...register('amount')} />}</Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Business name" error={errors.businessName?.message}>{(a) => <Input {...a} {...register('businessName')} />}</Field>
        <Field label="Email" error={errors.email?.message}>{(a) => <Input {...a} type="email" autoComplete="email" {...register('email')} />}</Field>
      </div>
      <LocationFields control={control} register={register} setValue={setValue} errors={errors} names={{ state: 'loanState', city: 'loanCity', pincode: 'loanPincode' }} />
      <Field label="Anything else?" error={errors.message?.message}>{(a) => <Textarea {...a} placeholder="Vehicle type, number of units, existing business details…" {...register('message')} />}</Field>
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" className="mt-1 size-4 accent-[var(--color-cta)]" {...register('consent')} />
        <span>I consent to ZorinMart sharing these details with its lending partners for loan assistance. ZorinMart does not approve loans.</span>
      </label>
      {errors.consent && <p className="text-xs font-medium text-red-600" role="alert">{errors.consent.message}</p>}
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">Submit loan enquiry</Button>
    </form>
  );
}

/** Truck request form; `parcel` turns it into the parcel / courier pickup booking. */
export function TransportForm({ parcel = false }) {
  const user = useAuthStore((s) => s.user);
  const { loadTypes } = useFormOptions();
  const [done, setDone] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const schema = z.object({
    name: nameSchema,
    phone: phoneSchema,
    email: optionalEmail,
    pickupState: required('pickup state'),
    pickupCity: required('pickup city'),
    dropState: required('drop state'),
    dropCity: required('drop city'),
    pickupPincode: pin,
    dropPincode: pin,
    loadType: z.string().min(1, 'Choose what you are shipping'),
    quantity: z.string().trim().min(1, 'Enter quantity or weight').max(120),
    preferredDate: z.string().optional(),
    message: z.string().trim().max(2000).optional(),
    website: z.string().optional(),
  });
  const defaults = { name: user?.name || '', phone: user?.phone || '', email: user?.email || '', pickupState: '', pickupCity: '', dropState: '', dropCity: '', pickupPincode: '', dropPincode: '', loadType: parcel ? 'parcel' : '', quantity: '', preferredDate: '' };
  const { register, handleSubmit, setValue, control, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: defaults });
  const chosen2 = useWatch({ control, name: 'loadType' });

  const onSubmit = async ({ preferredDate, pickupPincode, dropPincode, ...v }) => {
    try {
      await leadsService.transport({ ...v, pickupPincode: pickupPincode || undefined, dropPincode: dropPincode || undefined, preferredDate: preferredDate || undefined });
      setDone(true);
      reset(defaults);
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (done) return <Done title={parcel ? 'Parcel pickup booked' : 'Truck booking request received'} text={parcel ? 'Our logistics desk will confirm the pickup time and price shortly.' : 'We will check availability and share a quote shortly.'} onAgain={() => setDone(false)} />;
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="relative space-y-4">
      <Honeypot register={register} />
      <LocationFields control={control} register={register} setValue={setValue} errors={errors} names={{ state: 'pickupState', city: 'pickupCity', pincode: 'pickupPincode' }} labels={['Pickup state', 'Pickup city', 'Pickup PIN code']} />
      <LocationFields control={control} register={register} setValue={setValue} errors={errors} names={{ state: 'dropState', city: 'dropCity', pincode: 'dropPincode' }} labels={['Drop state', 'Drop city', 'Drop PIN code']} />
      <div className="grid gap-4 sm:grid-cols-3">
        {parcel ? <input type="hidden" {...register('loadType')} /> : <Field label="What are you shipping?" required error={errors.loadType?.message} hint={((o) => o?.link && <a href={o.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-blue hover:underline">Know more about {o.label} →</a>)(loadTypes.find((x) => x.key === chosen2))}>
          {(a) => (
            <Select {...a} {...register('loadType')}>
              <option value="">Select load</option>
              {loadTypes.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </Select>
          )}
        </Field>}
        <Field label={parcel ? 'Boxes / weight' : 'Quantity / weight'} required error={errors.quantity?.message}>{(a) => <Input {...a} placeholder={parcel ? 'e.g. 3 boxes, 25 kg' : 'e.g. 40 scooters or 3 t'} {...register('quantity')} />}</Field>
        <Field label="Pickup date" error={errors.preferredDate?.message}>{(a) => <Input {...a} type="date" min={today} {...register('preferredDate')} />}</Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Full name" required error={errors.name?.message}>{(a) => <Input {...a} autoComplete="name" {...register('name')} />}</Field>
        <Field label="Mobile number" required error={errors.phone?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} autoComplete="tel-national" {...register('phone')} />}</Field>
        <Field label="Email" error={errors.email?.message}>{(a) => <Input {...a} type="email" autoComplete="email" {...register('email')} />}</Field>
      </div>
      <Field label="Notes" error={errors.message?.message}>{(a) => <Textarea {...a} placeholder="Packaging, loading help, vehicle preference, delivery deadline…" {...register('message')} />}</Field>
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">{parcel ? 'Book parcel pickup' : 'Request truck booking'}</Button>
    </form>
  );
}
