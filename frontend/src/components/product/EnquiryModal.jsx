import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Field, Honeypot, Input, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { SmartImage } from '@/components/ui/SmartImage';
import { useUiStore } from '@/store/uiStore';
import { formsService } from '@/services/catalog';
import { formatPrice } from '@/lib/formatters';
import { phoneSchema, emailOptional, nameSchema } from '@/lib/validators';

const schema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  email: emailOptional,
  quantity: z.coerce.number({ message: 'Enter quantity' }).int().min(1, 'Minimum 1'),
  message: z.string().trim().min(10, 'Please describe your requirement (min 10 characters)').max(2000),
  website: z.string().optional(),
});

/** Global product enquiry dialog, opened from any ProductCard via the UI store. */
export function EnquiryModal() {
  const { enquiryProduct: product, closeEnquiry: closeStore } = useUiStore();
  const [sentId, setSentId] = useState(null);
  const closeEnquiry = () => {
    setSentId(null);
    closeStore();
  };
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (product) {
      reset({ name: '', phone: '', email: '', quantity: product.moq || 1, message: `Hi, I am interested in "${product.title}". Please share your best price, delivery time.`, website: '' });
    }
  }, [product, reset]);

  const onSubmit = async (values) => {
    try {
      const res = await formsService.sendEnquiry({ ...values, productId: product.id });
      setSentId(res.id);
      toast.success('Enquiry sent to the supplier');
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <Modal open={!!product} onClose={closeEnquiry} title={sentId ? 'Enquiry sent' : 'Send Enquiry'} description={sentId ? undefined : 'The supplier will contact you with a quotation.'}>
      {product && sentId ? (
        <div className="py-4 text-center">
          <CheckCircle2 className="mx-auto size-14 text-green-600" aria-hidden />
          <p className="mt-4 font-semibold text-ink">Your enquiry has been sent to {product.seller?.name || 'the supplier'}.</p>
          <p className="mt-1 text-sm text-muted">Reference: <span className="font-mono">{sentId.slice(-8).toUpperCase()}</span></p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="outline" onClick={closeEnquiry}>Continue browsing</Button>
            <Button to="/post-requirement" onClick={closeEnquiry}>Post another requirement</Button>
          </div>
        </div>
      ) : product ? (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div className="flex gap-3 rounded-xl border border-line bg-gray-50 p-3">
            <SmartImage src={product.image?.url} alt="" className="size-16 rounded-lg border border-line object-cover" />
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm font-semibold text-ink">{product.title}</p>
              <p className="mt-1 text-sm font-bold text-navy-800">{formatPrice(product.priceMinor) ? `${formatPrice(product.priceMinor)} / ${product.priceUnit}` : 'Price on request'}</p>
              {product.seller && <p className="truncate text-xs text-muted">{product.seller.name}</p>}
            </div>
          </div>
          <Honeypot register={register} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required error={errors.name?.message}>{(a) => <Input {...a} autoComplete="name" {...register('name')} />}</Field>
            <Field label="Mobile number" required error={errors.phone?.message}>
              {(a) => (
                <div className="flex">
                  <span className="grid place-items-center rounded-l-lg border border-r-0 border-line bg-gray-50 px-3 text-sm text-muted">+91</span>
                  <Input {...a} inputMode="numeric" maxLength={10} autoComplete="tel-national" className="rounded-l-none" {...register('phone')} />
                </div>
              )}
            </Field>
            <Field label="Email" error={errors.email?.message}>{(a) => <Input {...a} type="email" autoComplete="email" {...register('email')} />}</Field>
            <Field label={`Quantity (${product.moqUnit || 'Units'})`} required error={errors.quantity?.message}>{(a) => <Input {...a} type="number" min={1} {...register('quantity')} />}</Field>
          </div>
          <Field label="Requirement details" required error={errors.message?.message}>{(a) => <Textarea {...a} rows={4} {...register('message')} />}</Field>
          <p className="text-xs text-muted">By sending, you agree to share these details with this supplier. OTP verification will be required once accounts launch.</p>
          <Button type="submit" loading={isSubmitting} className="w-full">Send Enquiry</Button>
        </form>
      ) : null}
    </Modal>
  );
}
