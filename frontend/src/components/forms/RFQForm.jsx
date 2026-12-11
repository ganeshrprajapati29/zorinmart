import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Minus, Plus, Send } from 'lucide-react';
import { Field, Honeypot, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { catalogKeys, catalogService, formsService } from '@/services/catalog';
import { UNITS } from '@/lib/constants';
import { LocationFields } from '@/components/forms/LocationFields';
import { rfqDefaults, rfqSchema } from '@/lib/validators';

export function QuantityStepper({ value, onChange, id, ...aria }) {
  const n = Number(value) || 0;
  const btn = 'grid w-11 shrink-0 place-items-center bg-gray-50 text-navy-800 hover:bg-navy-50 disabled:opacity-40';
  return (
    <div className="flex h-[42px] overflow-hidden rounded-lg border border-line focus-within:border-brand-blue focus-within:ring-2 focus-within:ring-brand-blue/15">
      <button type="button" className={btn} onClick={() => onChange(Math.max(1, n - 1))} disabled={n <= 1} aria-label="Decrease quantity"><Minus className="size-4" /></button>
      <input id={id} {...aria} type="number" inputMode="numeric" min={1} value={value} onChange={(e) => onChange(e.target.value)} className="w-full min-w-0 border-x border-line text-center text-sm font-semibold focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
      <button type="button" className={btn} onClick={() => onChange(n + 1)} aria-label="Increase quantity"><Plus className="size-4" /></button>
    </div>
  );
}

export function RfqSuccess({ id, onReset }) {
  return (
    <div className="py-8 text-center" role="status">
      <CheckCircle2 className="mx-auto size-16 text-green-600" aria-hidden />
      <h3 className="mt-4 text-xl font-bold text-navy-800">Requirement received!</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted">Our team will review it and share it with matching EV suppliers. Expect quotations on your mobile and email.</p>
      <p className="mt-3 text-sm">Reference <span className="rounded bg-gray-100 px-2 py-0.5 font-mono font-semibold">RFQ-{id.slice(-8).toUpperCase()}</span></p>
      <Button variant="outline" className="mt-6" onClick={onReset}>Post another requirement</Button>
    </div>
  );
}

/** Compact single-page RFQ form used on the homepage and product pages. */
export function RFQForm({ source = 'home-form', defaultTitle = '' }) {
  const [doneId, setDoneId] = useState(null);
  const { data: categories = [] } = useQuery({ queryKey: catalogKeys.categories, queryFn: catalogService.categories, staleTime: 5 * 60_000 });
  const { register, handleSubmit, control, reset, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(rfqSchema),
    defaultValues: { ...rfqDefaults, title: defaultTitle },
  });

  const onSubmit = async (values) => {
    try {
      const res = await formsService.postRequirement({ ...values, categoryId: values.categoryId || undefined, pincode: values.pincode || undefined, source });
      setDoneId(res.id);
      toast.success(res.duplicate ? 'We already have this requirement — no need to resend.' : 'Requirement posted successfully');
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (doneId) return <RfqSuccess id={doneId} onReset={() => { reset({ ...rfqDefaults }); setDoneId(null); }} />;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="relative grid gap-4 sm:grid-cols-2">
      <Honeypot register={register} />
      <Field label="Product / Service" required error={errors.title?.message} className="sm:col-span-2">
        {(a) => <Input {...a} placeholder="e.g. 51V 105Ah LFP e-rickshaw battery" {...register('title')} />}
      </Field>
      <Field label="Category" error={errors.categoryId?.message} className="sm:col-span-2">
        {(a) => (
          <Select {...a} {...register('categoryId')}>
            <option value="">Select category (optional)</option>
            {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </Select>
        )}
      </Field>
      <Field label="Full name" required error={errors.name?.message}>{(a) => <Input {...a} autoComplete="name" placeholder="Your name" {...register('name')} />}</Field>
      <Field label="Mobile number" required error={errors.phone?.message}>
        {(a) => (
          <div className="flex">
            <span className="grid place-items-center rounded-l-lg border border-r-0 border-line bg-gray-50 px-3 text-sm text-muted">+91</span>
            <Input {...a} inputMode="numeric" maxLength={10} autoComplete="tel-national" placeholder="10-digit mobile" className="rounded-l-none" {...register('phone')} />
          </div>
        )}
      </Field>
      <Field label="Email" error={errors.email?.message}>{(a) => <Input {...a} type="email" autoComplete="email" placeholder="you@company.com" {...register('email')} />}</Field>
      <div className="grid grid-cols-[1fr_110px] gap-2">
        <Field label="Quantity" required error={errors.quantity?.message}>
          {(a) => <Controller control={control} name="quantity" render={({ field }) => <QuantityStepper {...a} value={field.value} onChange={field.onChange} />} />}
        </Field>
        <Field label="Unit">{(a) => <Select {...a} {...register('unit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select>}</Field>
      </div>
      <div className="sm:col-span-2"><LocationFields control={control} register={register} setValue={setValue} errors={errors} /></div>
      <Field label="Requirement details" error={errors.message?.message} className="sm:col-span-2">
        {(a) => <Textarea {...a} rows={3} placeholder="Specifications, delivery timeline, budget, brand preference…" {...register('message')} />}
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" loading={isSubmitting} className="w-full bg-gradient-to-r from-navy-800 to-brand-blue text-white hover:opacity-95">
          <Send className="size-4" aria-hidden /> Get Quotes from Suppliers
        </Button>
        <p className="mt-2 text-center text-xs text-muted">Free for buyers. Your details are shared only with matched suppliers.</p>
      </div>
    </form>
  );
}
