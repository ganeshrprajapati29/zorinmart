import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { Category } from '../models/Category.js';
import { LEAD_CRM_STATUSES, LEAD_FOR, LEAD_SOURCES } from '../models/BuyRequirement.js';
import { ApiError } from '../utils/ApiError.js';

const STATE_NAMES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
/** "+91 98765 43210", "098765 43210" and 9876543210 (Excel number) all become 9876543210. */
export const normalizePhone = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('91')) return d.slice(-10);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  return d;
};

export const leadInput = z.object({
  title: z.string().trim().max(160).default(''), // requirement title; generated from the message / category when empty
  salutation: z.string().trim().max(20).default(''), // Mr. / Ms. — the "Title" column of the client's Excel format
  name: z.string().trim().min(2).max(120),
  phone: z.preprocess(normalizePhone, z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number').or(z.literal(''))).default(''), // Facebook-format leads may have only a page link
  email: z.string().trim().toLowerCase().email().max(254).or(z.literal('')).default(''),
  categoryId: objectId.or(z.literal('')).default(''),
  categoryIds: z.array(objectId).max(12).default([]),
  categoryOther: z.string().trim().max(120).default(''),
  quantity: z.coerce.number().int().min(1).max(1000000).default(1), unit: z.string().trim().min(1).max(40).default('Piece'),
  city: z.string().trim().max(80).default(''), state: z.string().trim().max(60).default(''), message: z.string().trim().max(2000).default(''),
  leadFor: z.enum(LEAD_FOR).default(''),
  leadSource: z.enum(LEAD_SOURCES).default(''),
  pageLink: z.string().trim().max(500).refine((v) => !v || /^https?:\/\/\S+$/i.test(v), 'Paste the full link, starting with https://').default(''),
  crmStatus: z.enum(LEAD_CRM_STATUSES).default('new'),
  pincode: z.string().trim().regex(/^(\d{6})?$/, 'Pin code must be 6 digits').default(''),
  leadDate: z.union([z.literal(''), z.coerce.date()]).default(''),
  leadAudience: z.enum(['all', 'buyer', 'seller', 'logistics', 'provider']).default('all'),
  moderationStatus: z.enum(['pending', 'approved', 'rejected', 'spam']).default('approved'),
  status: z.enum(['open', 'quoted', 'closed', 'expired']).default('open'),
}).strict();

/** A lead needs a way to reach the customer: a mobile number or a Facebook / Instagram page link. */
export const contactMissing = (d) => !d.phone && !d.pageLink;

const categoryList = (body) => [...new Set([...(body.categoryIds || []), ...(body.categoryId ? [body.categoryId] : [])].map(String))];

/** A readable requirement title when the sheet has none: first line of the message, else the categories. */
export function leadTitle(body, categoryNames = []) {
  if (body.title && body.title.trim().length >= 3) return body.title.trim().slice(0, 160);
  const line = (body.message || '').split('\n').map((l) => l.trim()).find((l) => l.length >= 3);
  if (line) return line.slice(0, 160);
  const what = categoryNames.length ? categoryNames.join(', ') : body.categoryOther;
  return what ? `${what} enquiry`.slice(0, 160) : 'New lead';
}

export function leadFields(body, categoryNames = []) {
  const { name, phone, email, categoryId: _one, categoryIds: _many, title: _title, pageLink, salutation, categoryOther, pincode, leadDate, ...rest } = body;
  const ids = categoryList(body);
  return {
    ...rest,
    title: leadTitle(body, categoryNames),
    categoryId: ids[0] || undefined,
    categoryIds: ids,
    salutation: salutation || undefined,
    categoryOther: categoryOther || undefined,
    pageLink: pageLink || undefined,
    pincode: pincode || undefined,
    leadDate: leadDate || undefined,
    contact: { name, phone: phone || undefined, email: email || undefined },
    source: 'dashboard',
  };
}

export const leadFingerprint = (data) => createHash('sha256').update(JSON.stringify([
  normalizePhone(data.phone) || data.pageLink || '', leadTitle(data).toLowerCase(), (data.city || '').toLowerCase(), categoryList(data).sort().join('|') || null, data.leadAudience, data.leadFor || '',
])).digest('hex');

/** RFC 4180 CSV, including quoted commas, newlines, escaped quotes and UTF-8 BOM. */
export function parseLeadCsv(input) {
  const text = input.replace(/^\uFEFF/, '');
  const rows = [];
  let row = []; let cell = ''; let quoted = false; let closed = false;
  const pushCell = () => { row.push(cell); cell = ''; closed = false; };
  const pushRow = () => { pushCell(); if (row.some((c) => c.trim())) rows.push(row); row = []; if (rows.length > MAX_ROWS + 1) throw ApiError.badRequest(`Import at most ${MAX_ROWS.toLocaleString('en-IN')} leads per file`); };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') { quoted = false; closed = true; }
      else cell += ch;
    } else if (ch === '"') {
      if (cell || closed) throw ApiError.badRequest('Invalid CSV quoting');
      quoted = true;
    } else if (ch === ',') pushCell();
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i += 1; pushRow(); }
    else { if (closed && ch.trim()) throw ApiError.badRequest('Unexpected text after a quoted CSV field'); if (!closed) cell += ch; }
  }
  if (quoted) throw ApiError.badRequest('CSV has an unclosed quoted field');
  if (cell || row.length || closed) pushRow();
  if (rows.length < 2) throw ApiError.badRequest('Upload a header row and at least one lead');
  return rows;
}

export const MAX_ROWS = 2000;
const issues = (result) => result.error.issues.map((issue) => `${issue.path.join('.') || 'row'}: ${issue.message}`).join('; ');

// ------------------------------------------------------------------ original CSV template (title,name,phone,…,categorySlug)

const LEGACY_KEYS = new Set([...Object.keys(leadInput.shape), 'categorySlug']);
const LEGACY_ONLY = ['categorySlug', 'leadAudience', 'moderationStatus', 'categoryId'];

function prepareLegacyRows([rawHeaders, ...rows], categories) {
  const headers = rawHeaders.map((h) => h.trim());
  if (new Set(headers).size !== headers.length || headers.some((h) => !LEGACY_KEYS.has(h))) throw ApiError.badRequest('Unknown or duplicate CSV column. Use the downloadable template.');
  for (const key of ['title', 'name', 'phone', 'city', 'state']) if (!headers.includes(key)) throw ApiError.badRequest(`Missing CSV column: ${key}`);
  const slugs = new Map(categories.map((c) => [c.slug, String(c._id)]));
  const ids = new Set(categories.map((c) => String(c._id)));
  const valid = []; const errors = []; const seen = new Set(); let duplicates = 0;
  rows.forEach((cells, index) => {
    const rowNumber = index + 2;
    if (cells.length !== headers.length) { errors.push({ row: rowNumber, message: 'Column count does not match the header' }); return; }
    const body = Object.fromEntries(headers.map((key, i) => [key, String(cells[i] ?? '').trim()]));
    if (body.leadAudience === 'vendor') body.leadAudience = 'seller';
    if (body.categorySlug) {
      if (!slugs.has(body.categorySlug)) { errors.push({ row: rowNumber, message: `Unknown category slug: ${body.categorySlug}` }); return; }
      body.categoryId = slugs.get(body.categorySlug);
    }
    delete body.categorySlug;
    for (const key of Object.keys(body)) if (body[key] === '' && !['title', 'name', 'phone', 'city', 'state'].includes(key)) delete body[key];
    const result = leadInput.safeParse(body);
    if (!result.success) { errors.push({ row: rowNumber, message: issues(result) }); return; }
    if (contactMissing(result.data)) { errors.push({ row: rowNumber, message: 'phone: Enter a 10-digit Indian mobile number' }); return; }
    if (result.data.title.length < 3) { errors.push({ row: rowNumber, message: 'title: at least 3 characters' }); return; }
    if (result.data.city.length < 2 || result.data.state.length < 2) { errors.push({ row: rowNumber, message: 'city and state are required' }); return; }
    if (result.data.categoryId && !ids.has(result.data.categoryId)) { errors.push({ row: rowNumber, message: 'Unknown categoryId' }); return; }
    const importKey = leadFingerprint(result.data);
    if (seen.has(importKey)) { duplicates += 1; return; }
    seen.add(importKey); valid.push({ ...leadFields(result.data), importKey });
  });
  return { valid, errors, duplicates, total: rows.length };
}

/** Kept for callers that pass CSV text directly. */
export async function prepareLeadImport(csv) {
  return prepareLegacyRows(parseLeadCsv(csv), await Category.find({}).select('_id slug name').lean());
}

// ------------------------------------------------------------------ client Excel format (Title, Name, Phone, E-Mail, Category, …)

const norm = (h) => String(h ?? '').toLowerCase().replace(/[_*:]/g, ' ').replace(/e-mail/g, 'email').replace(/\s+/g, ' ').trim();
const HEADER_ALIASES = {
  salutation: ['title', 'salutation', 'mr/ms', 'prefix'],
  name: ['name', 'full name', 'contact name', 'customer name', 'client name'],
  phone: ['phone', 'phone no', 'phone no.', 'phone number', 'mobile', 'mobile no', 'mobile no.', 'mobile number', 'contact', 'contact no', 'contact no.', 'contact number', 'whatsapp', 'whatsapp number'],
  email: ['email', 'email id', 'email address', 'mail'],
  category: ['category', 'categories', 'product category', 'product', 'interested in'],
  city: ['city', 'town', 'district'],
  state: ['state', 'province'],
  message: ['message', 'requirement', 'remarks', 'remark', 'comment', 'comments', 'notes', 'enquiry', 'inquiry'],
  leadSource: ['source', 'lead source'],
  pageLink: ['page link', 'link', 'url', 'page url', 'facebook page link', 'facebook link', 'profile link'],
  crmStatus: ['status', 'lead status'],
  leadFor: ['lead for', 'for', 'lead type', 'manufacturer/dealer'],
  title: ['lead title', 'requirement title', 'subject'],
  quantity: ['quantity', 'qty'],
  unit: ['unit'],
  pincode: ['pin code', 'pincode', 'pin', 'zip', 'zip code', 'postal code'],
  leadDate: ['date', 'lead date', 'enquiry date', 'created'],
};
const SOURCE_WORDS = { facebook: 'facebook', fb: 'facebook', instagram: 'instagram', insta: 'instagram', ig: 'instagram', google: 'google', 'google ads': 'google', website: 'website', web: 'website', site: 'website', whatsapp: 'whatsapp', wa: 'whatsapp', indiamart: 'indiamart', 'india mart': 'indiamart', tradeindia: 'tradeindia', 'trade india': 'tradeindia', other: 'other', others: 'other' };
const STATUS_WORDS = { new: 'new', 'follow up': 'follow_up', followup: 'follow_up', 'follow-up': 'follow_up', 'in progress': 'in_progress', inprogress: 'in_progress', progress: 'in_progress', converted: 'converted', won: 'converted', 'not interested': 'not_interested', 'not-interested': 'not_interested', rejected: 'rejected', reject: 'rejected', spam: 'rejected' };
const LEAD_FOR_WORDS = { manufacturer: 'manufacturer', manufacture: 'manufacturer', oem: 'manufacturer', dealer: 'dealer', distributor: 'dealer' };
export const SOURCE_LABELS = { facebook: 'Facebook', instagram: 'Instagram', google: 'Google', website: 'Website', whatsapp: 'WhatsApp', indiamart: 'IndiaMART', tradeindia: 'TradeIndia', other: 'Other' };
export const STATUS_LABELS = { new: 'New', follow_up: 'Follow Up', in_progress: 'In Progress', converted: 'Converted', not_interested: 'Not Interested', rejected: 'Rejected' };
export const LEAD_FOR_LABELS = { manufacturer: 'Manufacturer', dealer: 'Dealer' };

// Category names in the client's sheets → catalogue slugs (first existing slug wins).
const CATEGORY_WORDS = [
  [['low speed', 'low speed scooter', 'low speed scooty'], ['low-speed-scooters']],
  [['high speed', 'high speed scooter', 'high speed scooty'], ['high-speed-scooters']],
  [['ev motorcycle', 'ev motorcycles', 'motorcycle', 'ev bike', 'electric bike', 'e bike', 'electric motorcycle'], ['electric-motorcycles']],
  [['ev cycle', 'electric cycle', 'e cycle', 'cycle'], ['electric-cycle']],
  [['ev scooter', 'ev scooty', 'electric scooter', 'electric scooty', 'scooter', 'scooty', 'e scooter'], ['electric-scooters']],
  [['ev e loader', 'e loader', 'loader', 'ev loader'], ['e-loaders', 'e-rickshaws']],
  [['ev e cart', 'e cart', 'ev cart', 'cart'], ['e-carts', 'e-rickshaws']],
  [['ev rikshaw', 'ev rickshaw', 'e rickshaw', 'erickshaw', 'e rikshaw', 'rickshaw', 'rikshaw', 'ev riksha'], ['e-rickshaws']],
  [['ev cargo vehicle', 'cargo vehicle', 'ev cargo', 'goods vehicle', 'ev goods vehicle', 'l5 cargo', 'cargo'], ['l5-cargo-vehicles']],
  [['ev battery', 'ev battery all', 'battery', 'batteries', 'ev batteries'], ['ev-batteries']],
  [['ev charger', 'ev charger all', 'charger', 'chargers', 'ev chargers'], ['ev-chargers']],
  [['ev parts accessories', 'ev parts and accessories', 'ev parts', 'spare parts', 'parts', 'ev spare parts'], ['ev-spare-parts']],
  [['accessories', 'auto accessories'], ['auto-accessories']],
  [['ckd skd kits', 'ckd skd', 'ckd', 'skd', 'ckd kits', 'skd kits', 'ckd skd kit'], ['oem-ckd-kits']],
];
const catKey = (s) => String(s).toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

export function categoryMatcher(categories) {
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const byName = new Map(categories.flatMap((c) => [[catKey(c.name), c], [catKey(c.slug), c]]));
  const words = new Map(CATEGORY_WORDS.flatMap(([names, slugs]) => names.map((n) => [n, slugs])));
  return (text) => {
    const found = []; const other = [];
    for (const part of String(text || '').split(/[,;/|\n]+/).map((p) => p.trim()).filter(Boolean)) {
      const k = catKey(part);
      const direct = byName.get(k);
      const viaWords = (words.get(k) || []).map((s) => bySlug.get(s)).find(Boolean);
      const c = direct || viaWords;
      if (c) { if (!found.some((f) => String(f._id) === String(c._id))) found.push(c); } else other.push(part.slice(0, 60));
    }
    return { categories: found, other: other.join(', ').slice(0, 120) };
  };
}

function prepareTemplateRows(rows, categories, { sell, defaults }) {
  const headers = rows[0].map(norm);
  const at = Object.fromEntries(Object.entries(HEADER_ALIASES).map(([field, names]) => [field, headers.findIndex((h) => names.includes(h))]));
  if (at.phone < 0 && at.pageLink < 0) throw ApiError.badRequest('The file needs a Phone or a Page Link column. Download the Excel template and keep its header row.');
  const match = categoryMatcher(categories);
  const nameOf = new Map(categories.map((c) => [String(c._id), c.name]));
  const valid = []; const errors = []; const seen = new Set(); let duplicates = 0;
  rows.slice(1).forEach((cells, index) => {
    const rowNumber = index + 2;
    const get = (f) => (at[f] >= 0 ? String(cells[at[f]] ?? '').trim() : '');
    const cat = match(get('category'));
    const categoryIds = cat.categories.length ? cat.categories.map((c) => String(c._id)) : defaults.categoryIds || [];
    let link = get('pageLink');
    if (link && !/^https?:\/\//i.test(link) && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(link)) link = `https://${link}`;
    const email = get('email').toLowerCase();
    const body = {
      title: get('title'),
      salutation: get('salutation').slice(0, 20),
      name: get('name').length >= 2 ? get('name').slice(0, 120) : 'Customer',
      phone: get('phone'),
      email: /^\S+@\S+\.\S+$/.test(email) ? email.slice(0, 254) : '',
      categoryIds,
      categoryOther: cat.other,
      city: get('city').slice(0, 80),
      state: get('state').slice(0, 60),
      message: get('message').slice(0, 2000),
      leadSource: SOURCE_WORDS[norm(get('leadSource'))] || (get('leadSource') ? 'other' : defaults.leadSource || (sell ? 'facebook' : '')),
      pageLink: /^https?:\/\/\S+$/i.test(link) ? link.slice(0, 500) : '',
      crmStatus: STATUS_WORDS[norm(get('crmStatus'))] || 'new',
      leadFor: LEAD_FOR_WORDS[norm(get('leadFor'))] || defaults.leadFor || '',
      pincode: /^\d{6}$/.test(get('pincode').replace(/\s/g, '')) ? get('pincode').replace(/\s/g, '') : '',
      leadDate: sheetDate(get('leadDate')),
      ...(get('quantity') && Number(get('quantity')) >= 1 ? { quantity: Math.floor(Number(get('quantity'))) } : {}),
      ...(get('unit') ? { unit: get('unit').slice(0, 40) } : {}),
      leadAudience: 'seller', moderationStatus: 'approved', status: 'open',
    };
    const result = leadInput.safeParse(body);
    if (!result.success) { errors.push({ row: rowNumber, message: issues(result) }); return; }
    if (contactMissing(result.data)) { errors.push({ row: rowNumber, message: 'Enter a phone number or a page link' }); return; }
    const importKey = leadFingerprint(result.data);
    if (seen.has(importKey)) { duplicates += 1; return; }
    seen.add(importKey);
    valid.push({ ...leadFields(result.data, result.data.categoryIds.map((id) => nameOf.get(id)).filter(Boolean)), ...(sell ? { source: 'facebook' } : {}), importKey });
  });
  return { valid, errors, duplicates, total: rows.length - 1 };
}

// ------------------------------------------------------------------ Meta (Facebook / Instagram) Lead Ads export

/** Decodes an uploaded lead file: Facebook "Download leads" files are often UTF-16 and tab-separated. */
export function decodeLeadFile(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.subarray(2).toString('utf16le');
  if (buffer[0] === 0xfe && buffer[1] === 0xff) return Buffer.from(buffer.subarray(2)).swap16().toString('utf16le');
  return buffer.toString('utf8');
}

const FB_IGNORED = new Set(['id', 'created_time', 'ad_id', 'ad_name', 'adset_id', 'adset_name', 'campaign_id', 'campaign_name', 'form_id', 'form_name', 'is_organic', 'platform', 'lead_status', 'full_name', 'first_name', 'last_name', 'name', 'phone_number', 'phone', 'mobile', 'email', 'city', 'state', 'province', 'category', 'categoryslug', 'inbox_url', 'post_code', 'zip_code', 'country']);
const FB_TITLE = /product|looking|interest|requirement|vehicle|need|want|buy/i;
const CONTACT_HEADER = /phone|mobile|whats ?app|contact|e-?mail|number|address|pin ?code|zip|landline/i;
const isMeta = (headers) => headers.some((h) => ['phone_number', 'ad_id', 'form_id', 'adset_id'].includes(h.toLowerCase()));

/**
 * Facebook / Instagram Lead Ads export (any extra custom-question columns). With `sell`, rows become
 * approved, open leads with source "facebook" that are sold through Facebook lead packs.
 */
function prepareMetaRows(rows, categories, { sell = true, defaults = {} } = {}) {
  if (rows.length < 2) throw ApiError.badRequest('Upload the Facebook leads file with a header and at least one lead');
  if (rows.length > MAX_ROWS + 1) throw ApiError.badRequest(`Import at most ${MAX_ROWS.toLocaleString('en-IN')} leads per file`);
  const headers = rows[0].map((h) => String(h ?? '').trim().replace(/^"|"$/g, ''));
  const key = headers.map((h) => h.toLowerCase());
  const col = (...names) => names.map((n) => key.indexOf(n)).find((i) => i >= 0) ?? -1;
  const at = { id: col('id'), name: col('full_name', 'name'), first: col('first_name'), last: col('last_name'), phone: col('phone_number', 'phone', 'mobile'), email: col('email'), city: col('city'), state: col('state', 'province'), form: col('form_name', 'campaign_name', 'ad_name'), category: col('categoryslug', 'category'), platform: col('platform') };
  if (at.phone < 0) throw ApiError.badRequest('The file has no phone_number column. Download the leads from Facebook Leads Center / Meta Business Suite.');
  const match = categoryMatcher(categories);
  const valid = []; const errors = []; const seen = new Set(); let duplicates = 0;
  rows.slice(1).forEach((raw, index) => {
    const rowNumber = index + 2;
    const cells = raw.map((c) => String(c ?? '').trim().replace(/^"|"$/g, ''));
    const get = (i) => (i >= 0 ? cells[i] || '' : '');
    const name = get(at.name) || [get(at.first), get(at.last)].filter(Boolean).join(' ');
    // Extra contact questions (WhatsApp, alternate number, e-mail, address) never go into the readable message.
    const answers = headers.map((h, i) => [h, cells[i] || '']).filter(([h, v]) => v && !FB_IGNORED.has(h.toLowerCase()) && !CONTACT_HEADER.test(h));
    const wanted = answers.find(([h]) => FB_TITLE.test(h))?.[1];
    const form = get(at.form);
    const cat = match(get(at.category));
    const body = {
      title: (wanted || `Facebook lead${form ? ` – ${form}` : ''}`).slice(0, 160),
      name: name.length >= 2 ? name.slice(0, 120) : 'Facebook lead',
      phone: get(at.phone),
      email: /^\S+@\S+\.\S+$/.test(get(at.email)) ? get(at.email).toLowerCase() : '',
      categoryIds: cat.categories.length ? cat.categories.map((c) => String(c._id)) : defaults.categoryIds || [],
      categoryOther: cat.other,
      city: get(at.city).length >= 2 ? get(at.city).slice(0, 80) : 'Not given',
      state: get(at.state).length >= 2 ? get(at.state).slice(0, 60) : 'India',
      message: [...answers.map(([h, v]) => `${h.replace(/_/g, ' ').replace(/\?$/, '')}: ${v}`), form && `Form: ${form}`].filter(Boolean).join('\n').slice(0, 2000),
      leadSource: /^(ig|instagram)$/i.test(get(at.platform)) ? 'instagram' : 'facebook',
      leadFor: defaults.leadFor || '',
      leadAudience: 'seller', moderationStatus: 'approved', status: 'open',
    };
    const result = leadInput.safeParse(body);
    if (!result.success) { errors.push({ row: rowNumber, message: issues(result) }); return; }
    const importKey = get(at.id) ? createHash('sha256').update(`fb:${get(at.id)}`).digest('hex') : leadFingerprint(result.data);
    if (seen.has(importKey)) { duplicates += 1; return; }
    seen.add(importKey);
    valid.push({ ...leadFields(result.data), ...(sell ? { source: 'facebook' } : {}), importKey });
  });
  return { valid, errors, duplicates, total: rows.length - 1 };
}

/** Kept for callers that pass Meta CSV / TSV text directly. */
export async function prepareFacebookImport(text) {
  return prepareMetaRows(textRows(text), await Category.find({}).select('_id slug name').lean(), { sell: true });
}

// ------------------------------------------------------------------ Excel reading / writing

function textRows(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0];
  if (firstLine.includes('\t') && !firstLine.includes(',')) {
    const rows = clean.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split('\t'));
    if (rows.length > MAX_ROWS + 1) throw ApiError.badRequest(`Import at most ${MAX_ROWS.toLocaleString('en-IN')} leads per file`);
    if (rows.length < 2) throw ApiError.badRequest('Upload a header row and at least one lead');
    return rows;
  }
  return parseLeadCsv(clean);
}

const cellText = (v) => {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
    if (v.text != null) return typeof v.text === 'string' ? v.text : cellText(v.text);
    if (v.result != null) return cellText(v.result);
    if (v.hyperlink) return String(v.hyperlink);
    if (v.error) return '';
    return '';
  }
  return String(v);
};

/** All non-empty rows of the first non-empty worksheet, as strings. */
export async function readSheetRows(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw ApiError.badRequest('This is not a valid Excel (.xlsx) file. In Excel use File → Save As → Excel Workbook (.xlsx).');
  }
  const ws = wb.worksheets.find((w) => w.actualRowCount > 0);
  if (!ws) throw ApiError.badRequest('The Excel file is empty');
  const width = Math.min(ws.columnCount, 60);
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const cells = Array.from({ length: width }, (_, i) => cellText(row.getCell(i + 1).value).trim());
    if (cells.some(Boolean)) rows.push(cells);
    if (rows.length > MAX_ROWS + 1) throw ApiError.badRequest(`Import at most ${MAX_ROWS.toLocaleString('en-IN')} leads per file`);
  });
  if (rows.length < 2) throw ApiError.badRequest('Upload a header row and at least one lead');
  return { rows, workbook: wb, worksheet: ws };
}

/**
 * Any supported lead file: the client's Excel format (.xlsx or CSV), the original CSV template, or a
 * Meta Lead Ads export. `sell` marks rows as Facebook pack leads; `defaults` fill empty Lead for /
 * Category / Source cells.
 */
export async function prepareImport({ buffer, originalname }, { sell = false, defaults = {} } = {}) {
  const rows = /\.xlsx$/i.test(originalname) ? (await readSheetRows(buffer)).rows : textRows(decodeLeadFile(buffer));
  const categories = await Category.find({}).select('_id slug name').lean();
  const headers = rows[0].map((h) => String(h ?? '').trim());
  if (isMeta(headers)) return prepareMetaRows(rows, categories, { sell, defaults });
  const legacy = headers.some((h) => LEGACY_ONLY.includes(h)) || (headers.every((h) => LEGACY_KEYS.has(h)) && headers.includes('title') && !/\.xlsx$/i.test(originalname));
  if (legacy) {
    const batch = prepareLegacyRows(rows, categories);
    if (sell) batch.valid = batch.valid.map((r) => ({ ...r, source: 'facebook' }));
    return batch;
  }
  return prepareTemplateRows(rows, categories, { sell, defaults });
}

/** Excel dates arrive as 2026-11-22; typed ones as 22/11/2026 or 22-11-2026. */
const sheetDate = (s) => {
  const t = String(s || '').trim();
  if (!t) return '';
  const dmy = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  const d = dmy ? new Date(Date.UTC(dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]))) : new Date(t);
  return Number.isNaN(d.getTime()) || d.getUTCFullYear() < 2000 || d > new Date(Date.now() + 86400000) ? '' : d.toISOString();
};

// Client formats (Nov 2026): "Mobile no. lead" and "Facebook lead" sheets.
const TEMPLATE_HEADERS = ['Lead For', 'Category', 'Date', 'Title', 'Name', 'Phone', 'E-Mail', 'City', 'State', 'Pin Code', 'Message', 'Source', 'Page Link', 'Status'];
const FACEBOOK_HEADERS = ['Title', 'Name', 'E-Mail', 'Category', 'City', 'State', 'Pin Code', 'Message', 'Source', 'Page Link', 'Status', 'Lead For', 'Date'];

/** The client's lead Excel format with sample rows and dropdowns for Source / Status / Lead For. */
export async function leadTemplateWorkbook(categoryNames = [], format = 'mobile') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ZorinMart';
  const ws = wb.addWorksheet('Leads');
  const headers = format === 'facebook' ? FACEBOOK_HEADERS : TEMPLATE_HEADERS;
  ws.columns = headers.map((h) => ({ header: h, key: h, width: { Message: 40, 'Page Link': 34, Category: 22, 'E-Mail': 26 }[h] || 14 }));
  const samples = format === 'facebook'
    ? [{ Title: 'Mr.', Name: 'Vijay Zambare', Category: 'EV Scooter', Message: 'Call me sir', Source: 'Facebook', 'Page Link': 'https://www.facebook.com/example', Status: 'New', 'Lead For': 'Dealer', Date: '22/11/2026' },
      { Title: 'Mr.', Name: 'Sahil Patel', Category: 'EV Scooter', City: 'Surat', State: 'Gujarat', 'Pin Code': '395003', Message: 'Want agency', Source: 'Facebook', 'Page Link': 'https://www.facebook.com/example2', Status: 'New', 'Lead For': 'Dealer', Date: '22/11/2026' }]
    : [{ 'Lead For': 'Manufacturer', Category: 'EV Scooter', Date: '22/11/2026', Title: 'Mr.', Name: 'Amit Gupta', Phone: '9876543210', 'E-Mail': 'amit@gmail.com', City: 'Gurugram', State: 'Haryana', 'Pin Code': '122001', Message: 'Need dealer price & catalogue', Source: 'Facebook', 'Page Link': 'https://facebook.com/example', Status: 'New' },
      { 'Lead For': 'Dealer', Category: 'EV Rikshaw', Date: '22/11/2026', Title: 'Ms.', Name: 'Priya Sharma', Phone: '9123456789', 'E-Mail': 'priya@outlook.com', City: 'Noida', State: 'Uttar Pradesh', 'Pin Code': '201301', Message: 'Interested in bulk order', Source: 'Instagram', Status: 'Follow Up' }];
  for (const s of samples) ws.addRow(headers.map((h) => s[h] ?? ''));
  const col = (h) => headers.indexOf(h) + 1;
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF08245A' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const list = (values) => ({ type: 'list', allowBlank: true, showErrorMessage: false, formulae: [`"${values.join(',')}"`] });
  for (let r = 2; r <= 501; r += 1) { // dropdowns on the first 500 rows keep the file small
    ws.getCell(r, col('Title')).dataValidation = list(['Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Other']);
    ws.getCell(r, col('Source')).dataValidation = list(Object.values(SOURCE_LABELS));
    ws.getCell(r, col('Status')).dataValidation = list(Object.values(STATUS_LABELS));
    ws.getCell(r, col('Lead For')).dataValidation = list(Object.values(LEAD_FOR_LABELS));
    ws.getCell(r, col('State')).dataValidation = list(STATE_NAMES);
  }
  const help = wb.addWorksheet('Help');
  help.columns = [{ width: 28 }, { width: 70 }];
  help.addRows([
    ['Column', 'What to enter'],
    ['Title', 'Mr. / Ms. / Mrs. / Dr. / Other'],
    ['Name', 'Contact name'],
    ['Phone', '10-digit Indian mobile number (+91 is removed automatically). Phone or Page Link is required.'],
    ['Pin Code', '6 digits (optional)'],
    ['Date', 'Enquiry date, e.g. 22/11/2026 (optional — empty = upload date)'],
    ['E-Mail', 'Optional'],
    ['Category', 'One or more, separated by commas — e.g. EV Scooter, EV Rikshaw, EV Battery, EV Charger, EV Parts & Accessories, CKD / SKD Kits. Anything else is kept as "Other".'],
    ['City / State', 'Optional'],
    ['Message', 'What the customer asked for'],
    ['Source', Object.values(SOURCE_LABELS).join(', ')],
    ['Page Link', 'Facebook / Instagram post or page link (optional)'],
    ['Status', Object.values(STATUS_LABELS).join(', ')],
    ['Lead For', 'Manufacturer or Dealer (empty = the choice made while uploading)'],
    [],
    ['Catalogue categories', categoryNames.join(', ')],
  ]);
  help.getRow(1).font = { bold: true };
  return wb.xlsx.writeBuffer();
}

/** Leads exported in the same columns as the template (plus created date) so they can be re-imported. */
export async function leadExportWorkbook(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Leads');
  ws.columns = [...TEMPLATE_HEADERS, 'Lead title'].map((h) => ({ header: h, key: h, width: { Message: 40, 'Page Link': 34, Category: 24, 'E-Mail': 26, 'Lead title': 34 }[h] || 14 }));
  for (const r of rows) {
    const cats = [...(r.categoryIds || []).map((c) => c?.name).filter(Boolean), r.categoryOther].filter(Boolean);
    const when = r.leadDate || r.createdAt;
    ws.addRow([LEAD_FOR_LABELS[r.leadFor] || '', [...new Set(cats.length ? cats : [r.categoryId?.name].filter(Boolean))].join(', '), when ? new Date(when).toISOString().slice(0, 10) : '', r.salutation || '', r.contact?.name || '', r.contact?.phone || '', r.contact?.email || '', r.city || '', r.state || '', r.pincode || '', r.message || '', SOURCE_LABELS[r.leadSource] || '', r.pageLink || '', STATUS_LABELS[r.crmStatus || 'new'], r.title || '']);
  }
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return wb.xlsx.writeBuffer();
}
