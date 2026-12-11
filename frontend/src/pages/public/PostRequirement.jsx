import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, Check, ClipboardList, MapPin, User } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { PageHero } from '@/components/layout/PageHero';
import { Field, Honeypot, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { QuantityStepper, RfqSuccess } from '@/components/forms/RFQForm';
import { rfqDefaults, rfqSchema } from '@/lib/validators';
import { useCategories } from '@/hooks/useCatalog';
import { formsService } from '@/services/catalog';
import { UNITS } from '@/lib/constants';
import { LocationFields } from '@/components/forms/LocationFields';
import { cn } from '@/lib/formatters';

const STEPS = [
  { title: 'What you need', icon: ClipboardList, fields: ['title', 'categoryId', 'message'] },
  { title: 'Quantity & delivery', icon: MapPin, fields: ['quantity', 'unit', 'state', 'city', 'pincode'] },
  { title: 'Your contact', icon: User, fields: ['name', 'phone', 'email'] },
];

export default function PostRequirement() {
  const [params] = useSearchParams();
  const [step, setStep] = useState(0);
  const [doneId, setDoneId] = useState(null);
  const { data: categories = [] } = useCategories();
  const { register, handleSubmit, control, trigger, setValue, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(rfqSchema),
    defaultValues: { ...rfqDefaults, title: params.get('title') || '' },
    mode: 'onTouched',
  });
  const values = useWatch({ control });

  const next = async () => {
    if (await trigger(STEPS[step].fields)) setStep((s) => s + 1);
  };
  const onSubmit = async (v) => {
    try {
      const res = await formsService.postRequirement({ ...v, categoryId: v.categoryId || undefined, pincode: v.pincode || undefined, source: 'wizard' });
      setDoneId(res.id);
      toast.success('Requirement posted');
    } catch (e) {
      toast.error(e.message);
    }
  };
  const catName = categories.find((c) => c._id === values.categoryId)?.name;

  return (
    <>
      <Seo title="Post a Buy Requirement" description="Post a bulk-buy requirement for free and receive offers from verified sellers across India." />
      <PageHero breadcrumbs={[{ name: 'Post Requirement', href: '/post-requirement' }]} title="Post Your Buy Requirement" description="Three quick steps. Free for buyers — suppliers send you quotations." />
      <div className="container-page grid gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="card overflow-hidden">
          {doneId ? (
            <div className="p-6"><RfqSuccess id={doneId} onReset={() => { reset(rfqDefaults); setStep(0); setDoneId(null); }} /></div>
          ) : (
            <>
              <ol className="grid grid-cols-3 border-b border-line" aria-label="Progress">
                {STEPS.map((s, i) => (
                  <li key={s.title} className={cn('flex items-center gap-2 px-3 py-4 text-xs font-semibold sm:px-5 sm:text-sm', i === step ? 'bg-navy-50 text-navy-800' : i < step ? 'text-green-700' : 'text-muted')} aria-current={i === step ? 'step' : undefined}>
                    <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-xs', i < step ? 'bg-green-600 text-white' : i === step ? 'bg-navy-800 text-white' : 'bg-gray-100')}>
                      {i < step ? <Check className="size-4" /> : i + 1}
                    </span>
                    <span className="hidden sm:inline">{s.title}</span>
                  </li>
                ))}
              </ol>
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="relative space-y-5 p-5 sm:p-7">
                <Honeypot register={register} />
                <h2 className="text-lg font-bold text-navy-800">{STEPS[step].title}</h2>
                {step === 0 && (
                  <>
                    <Field label="Product / Service name" required error={errors.title?.message}>{(a) => <Input {...a} placeholder="e.g. 50 wireless earbuds for corporate gifting" {...register('title')} />}</Field>
                    <Field label="Category" hint="Helps us match the right suppliers">
                      {(a) => (
                        <Select {...a} {...register('categoryId')}>
                          <option value="">Select a category</option>
                          {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                        </Select>
                      )}
                    </Field>
                    <Field label="Specifications & details" error={errors.message?.message}>{(a) => <Textarea {...a} rows={5} placeholder="Range, battery type, voltage, brand preference, certifications, budget, delivery timeline…" {...register('message')} />}</Field>
                  </>
                )}
                {step === 1 && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Quantity" required error={errors.quantity?.message}>{(a) => <Controller control={control} name="quantity" render={({ field }) => <QuantityStepper {...a} value={field.value} onChange={field.onChange} />} />}</Field>
                    <Field label="Unit">{(a) => <Select {...a} {...register('unit')}>{UNITS.map((u) => <option key={u}>{u}</option>)}</Select>}</Field>
                    <div className="sm:col-span-2"><LocationFields control={control} register={register} setValue={setValue} errors={errors} labels={['Delivery state', 'Delivery city', 'Delivery PIN code']} /></div>
                  </div>
                )}
                {step === 2 && (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Full name" required error={errors.name?.message}>{(a) => <Input {...a} autoComplete="name" {...register('name')} />}</Field>
                    <Field label="Mobile number" required error={errors.phone?.message} hint="OTP verification will be added with accounts">{(a) => <Input {...a} inputMode="numeric" maxLength={10} autoComplete="tel-national" placeholder="10-digit mobile" {...register('phone')} />}</Field>
                    <Field label="Email" error={errors.email?.message} className="sm:col-span-2">{(a) => <Input {...a} type="email" autoComplete="email" {...register('email')} />}</Field>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
                  {step > 0 ? <Button variant="outline" onClick={() => setStep((s) => s - 1)}><ArrowLeft className="size-4" /> Back</Button> : <span />}
                  {step < STEPS.length - 1 ? (
                    <Button variant="navy" onClick={next}>Continue <ArrowRight className="size-4" /></Button>
                  ) : (
                    <Button type="submit" loading={isSubmitting}>Submit requirement</Button>
                  )}
                </div>
              </form>
            </>
          )}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-16 lg:self-start">
          <div className="card p-5">
            <h2 className="font-bold text-navy-800">Your requirement</h2>
            <dl className="mt-3 space-y-2 text-sm">
              {[['Product', values.title], ['Category', catName], ['Quantity', values.quantity && `${values.quantity} ${values.unit}`], ['Deliver to', [values.city, values.state, values.pincode].filter(Boolean).join(', ')], ['Contact', values.name]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="truncate text-right font-medium">{v || '—'}</dd></div>
              ))}
            </dl>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-navy-800 to-brand-blue p-5 text-white">
            <h2 className="font-bold">What happens next?</h2>
            <ol className="mt-3 space-y-2 text-sm text-white/85">
              <li>1. Our team reviews your requirement</li>
              <li>2. Matching suppliers are notified</li>
              <li>3. You receive and compare quotations</li>
            </ol>
          </div>
        </aside>
      </div>
    </>
  );
}
