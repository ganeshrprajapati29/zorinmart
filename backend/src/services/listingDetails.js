import { z } from 'zod';
import { VENDOR_CATEGORIES } from '../models/VendorApplication.js';

const scalar = z.union([z.string().trim().max(500), z.number().finite(), z.boolean()]);
const number = z.preprocess((v) => v === '' || v == null ? undefined : v, z.coerce.number().min(0).max(1e10).optional());
/** Uploaded photo paths only (colour photos, CKD model photos). */
const uploadPath = z.string().trim().max(300).regex(/^\/(uploads|images)\/[\w\-/.]+\.(webp|png|jpe?g|svg)$/i, 'Upload the photo first');
/** Rows inside a model: colours (with photos), battery options, legacy price rows. */
const rowRecord = z.record(z.string().max(60), z.union([scalar, z.array(uploadPath).max(8)]));

export const listingDetailsInput = z.object({
  category: z.enum(['', ...Object.keys(VENDOR_CATEGORIES)]).default(''),
  products: z.array(z.record(z.string().max(60), z.union([scalar, z.array(rowRecord).max(40), z.record(z.string().max(60), scalar)]))).max(20).default([]),
  items: z.array(z.object({
    group: z.string().max(80).optional(), name: z.string().trim().min(1).max(160), moq: number, price: number, unit: z.string().max(30).optional(), note: z.string().max(200).optional(),
    // CKD packing list (container contents)
    sn: z.string().trim().max(30).optional(), cn: z.string().trim().max(120).optional(), boxes: number, perBox: number, qty: number,
  })).max(600).default([]),
  details: z.record(z.string().max(60), z.union([scalar, z.array(z.string().max(300)).max(60), z.array(z.record(z.string().max(40), scalar)).max(30)])).default({}),
  notes: z.string().trim().max(2000).default(''),
});

export const CURRENCIES = ['INR', 'CNY', 'USD', 'EUR', 'AED', 'GBP', 'JPY'];
