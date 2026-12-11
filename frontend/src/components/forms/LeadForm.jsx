import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import { Field, Honeypot, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { formsService } from '@/services/catalog';
import { emailSchema, nameSchema, phoneSchema } from '@/lib/validators';

const TOPICS = { general: 'General enquiry', advertise: 'Advertising', logistics: 'Logistics / transport', loans: 'EV loan assistance', services: 'Business services', support: 'Account support' };

/**
 * Contact-style lead form posting to /contact with a topic.
 * `consent` adds a mandatory consent checkbox (used for finance enquiries).
 */
export function LeadForm({ topic = 'general', subject = '', lockTopic, consent, submitLabel = 'Send message', messagePlaceholder }) {
  const [done, setDone] = useState(false);
  const schema = z.object({
    name: nameSchema,
    email: emailSchema,
    phone: z.union([z.literal(''), phoneSchema]).optional(),
    topic: z.enum(Object.keys(TOPICS)),
    subject: z.string().trim().max(160).optional(),
    message: z.string().trim().min(10, 'Please write at least 10 characters').max(3000),
    consent: consent ? z.literal(true, { message: 'Consent is required to proceed' }) : z.any().optional(),
    website: z.string().optional(),
  });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { topic, subject, phone: '', consent: false } });

  const onSubmit = async ({ consent: _c, ...values }) => {
    try {
      await formsService.contact(values);
      setDone(true);
      reset({ topic, subject, phone: '', consent: false });
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (done) {
    return (
      <div className="py-8 text-center" role="status">
        <CheckCircle2 className="mx-auto size-14 text-green-600" aria-hidden />
        <p className="mt-4 text-lg font-bold text-navy-800">Thanks — we've received your message</p>
        <p className="mt-1 text-sm text-muted">Our team will get back to you within one business day.</p>
        <Button variant="outline" className="mt-5" onClick={() => setDone(false)}>Send another</Button>
      </div>
    );
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="relative grid gap-4 sm:grid-cols-2">
      <Honeypot register={register} />
      <Field label="Full name" required error={errors.name?.message}>{(a) => <Input {...a} autoComplete="name" {...register('name')} />}</Field>
      <Field label="Email" required error={errors.email?.message}>{(a) => <Input {...a} type="email" autoComplete="email" {...register('email')} />}</Field>
      <Field label="Mobile number" error={errors.phone?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} placeholder="10-digit mobile" {...register('phone')} />}</Field>
      <Field label="Topic">
        {(a) => <Select {...a} className={lockTopic ? 'pointer-events-none bg-gray-50' : undefined} tabIndex={lockTopic ? -1 : undefined} aria-readonly={lockTopic || undefined} {...register('topic')}>{Object.entries(TOPICS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}
      </Field>
      <Field label="Subject" className="sm:col-span-2">{(a) => <Input {...a} {...register('subject')} />}</Field>
      <Field label="Message" required error={errors.message?.message} className="sm:col-span-2">{(a) => <Textarea {...a} rows={5} placeholder={messagePlaceholder} {...register('message')} />}</Field>
      {consent && (
        <div className="sm:col-span-2">
          <label className="flex items-start gap-3 text-sm text-gray-700">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-navy-800)]" {...register('consent')} />
            <span>{consent}</span>
          </label>
          {errors.consent && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{errors.consent.message}</p>}
        </div>
      )}
      <div className="sm:col-span-2"><Button type="submit" size="lg" loading={isSubmitting} className="w-full sm:w-auto">{submitLabel}</Button></div>
    </form>
  );
}
