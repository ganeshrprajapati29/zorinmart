import { z } from 'zod';

// Shared client-side rules — mirrored by server Zod schemas (server remains the authority).
export const nameSchema = z.string().trim().min(2, 'Enter your full name').max(120);
export const phoneSchema = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
export const emailSchema = z.string().trim().email('Enter a valid email address');
export const emailOptional = z.union([z.literal(''), emailSchema]).optional();

export const rfqSchema = z.object({
  title: z.string().trim().min(3, 'Tell us what product or service you need').max(160),
  categoryId: z.string().optional(),
  name: nameSchema,
  phone: phoneSchema,
  email: emailOptional,
  quantity: z.coerce.number({ message: 'Enter quantity' }).int('Whole numbers only').min(1, 'Minimum 1').max(1_000_000),
  unit: z.string().min(1),
  state: z.string().min(1, 'Select a state'),
  city: z.string().trim().min(2, 'Select or type a city').max(80),
  pincode: z.union([z.literal(''), z.string().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code')]).optional(),
  message: z.string().trim().max(2000).optional(),
  website: z.string().optional(),
});

export const rfqDefaults = { title: '', categoryId: '', name: '', phone: '', email: '', quantity: 1, unit: 'Unit', state: '', city: '', pincode: '', message: '', website: '' };
