import { z } from 'zod';
import { Setting } from '../models/Content.js';

/**
 * Admin → Product form fields (client, Nov 2026): per listing form, hide built-in fields, change
 * which are required, and add extra fields. Values of extra fields are stored with the listing
 * (model specs, or CKD details) under their key, so nothing else changes when fields come and go.
 */
export const LISTING_FORMS = ['ev-2w', 'e-rickshaw', 'chargers-solar', 'ckd-container'];
const key = z.string().trim().regex(/^[a-zA-Z][\w]{0,39}$/);
const extraField = z.object({
  key: z.string().trim().regex(/^x_[a-z0-9_]{1,40}$/, 'Field key must look like x_name'),
  label: z.string().trim().min(2).max(60),
  type: z.enum(['text', 'number', 'select']).default('text'),
  options: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  unit: z.string().trim().max(15).default(''),
  required: z.boolean().default(false),
  hidden: z.boolean().default(false),
}).strict();
const formConfig = z.object({
  hidden: z.array(key).max(80).default([]),
  required: z.record(key, z.boolean()).default({}),
  extra: z.array(extraField).max(40).default([]),
}).strict();
export const listingFormsSchema = z.object({ forms: z.partialRecord(z.enum(LISTING_FORMS), formConfig).default({}) }).strict();

let cache = null; let cachedAt = 0;
export async function getListingForms() {
  if (cache && Date.now() - cachedAt < 30_000) return cache;
  const saved = (await Setting.findOne({ key: 'listingForms' }).lean())?.value;
  cache = saved?.forms ? saved : { forms: {} };
  cachedAt = Date.now();
  return cache;
}
export async function saveListingForms(value) {
  for (const [form, cfg] of Object.entries(value.forms)) {
    if (new Set(cfg.extra.map((f) => f.key)).size !== cfg.extra.length) throw Object.assign(new Error(`Two extra fields in ${form} share a key`), { status: 400 });
  }
  await Setting.updateOne({ key: 'listingForms' }, { $set: { value } }, { upsert: true });
  cache = null;
  return getListingForms();
}
/** Labels and units of extra fields of all forms, for the product page. */
export async function extraFieldLabels() {
  const { forms } = await getListingForms();
  const out = {};
  for (const cfg of Object.values(forms || {})) for (const f of cfg.extra || []) out[f.key] = { label: f.label, unit: f.unit || '' };
  return out;
}
