import { z } from 'zod';
import { Subscription } from '../models/Subscription.js';
import { VENDOR_CATEGORIES } from '../models/VendorApplication.js';

/**
 * What a vendor can show on its public storefront (IndiaMART-style supplier page). The vendor picks
 * these while registering and can change them later in Seller Hub; admins can override them.
 */
export const STOREFRONT_SECTIONS = {
  products: { label: 'Products', hint: 'Your product catalogue with prices', default: true },
  categories: { label: 'Categories & what you offer', hint: 'Business categories and the items you deal in', default: true },
  about: { label: 'About / company profile', hint: 'Company description', default: true },
  photos: { label: 'Photos', hint: 'Factory, showroom and product photos', default: true },
  videos: { label: 'Videos', hint: 'YouTube videos of your products or factory', default: true },
  phone: { label: 'Call button (mobile number)', hint: 'Dealers can call you directly', default: true },
  whatsapp: { label: 'WhatsApp button', hint: 'Dealers can message you on WhatsApp', default: true },
  email: { label: 'Email address', hint: 'Your business email', default: false },
  website: { label: 'Website link', hint: 'Your company website', default: true },
  address: { label: 'Office address & map', hint: 'Head office address and Google Maps link', default: true },
  established: { label: 'Year established & team size', hint: 'Business experience', default: true },
  gst: { label: 'GST number', hint: 'Show your GSTIN (the Verified badge shows either way)', default: false },
  factory: { label: 'Factory & production capacity', hint: 'Factory / warehouse location and capacity', default: true },
  serviceArea: { label: 'Service area', hint: 'Cities / states you serve', default: true },
  team: { label: 'Team contacts', hint: 'MD, sales and service contacts', default: false },
  brands: { label: 'Brands', hint: 'EV brands you make or sell', default: true },
};
export const DISPLAY_KEYS = Object.keys(STOREFRONT_SECTIONS);
export const TRIAL_DAYS = 15;

export const displaySchema = z.object(Object.fromEntries(DISPLAY_KEYS.map((k) => [k, z.boolean().optional()]))).strict();
export const normalizeDisplay = (input = {}) => Object.fromEntries(DISPLAY_KEYS.map((k) => [k, typeof input?.[k] === 'boolean' ? input[k] : STOREFRONT_SECTIONS[k].default]));

const mobile = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
const opt = (schema) => schema.optional().or(z.literal(''));
const text = (max) => z.string().trim().max(max);
const person = z.object({ name: opt(text(120)), mobile: opt(mobile), email: opt(z.string().trim().toLowerCase().email().max(254)) }).strict();
export const YOUTUBE = /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{6,}/;
const imageUrl = z.string().regex(/^\/uploads\/[\w\-/.]+\.(webp|png|jpe?g)$/, 'Upload images through the uploader');

/** Fields a seller (Seller Hub / app) or admin may edit on the storefront. */
export const storefrontSchema = z.object({
  display: displaySchema.optional(),
  contact: z.object({ phone: opt(mobile), whatsapp: opt(mobile), email: opt(z.string().trim().toLowerCase().email().max(254)), website: opt(z.string().trim().url('Enter a full link, e.g. https://example.com').max(300)) }).strict().optional(),
  address: z.object({ line: opt(text(400)), mapLink: opt(z.string().trim().url('Paste the full Google Maps link').max(500)) }).strict().optional(),
  factory: z.object({ city: opt(text(80)), state: opt(text(60)), address: opt(text(400)), capacity: opt(text(80)) }).strict().optional(),
  team: z.object({ md: person.optional(), sales: person.optional(), service: person.optional() }).strict().optional(),
  offerings: z.array(text(120).min(1)).max(80).optional(),
  serviceArea: opt(text(300)),
  serviceStates: z.array(text(60)).max(40).optional(),
  gallery: z.array(imageUrl).max(16).optional(),
  videos: z.array(z.string().trim().regex(YOUTUBE, 'Add YouTube links only (youtube.com or youtu.be)').max(300)).max(8).optional(),
}).strict();

/** Converts a validated storefront body into a $set for SellerProfile. */
export function storefrontSet(body) {
  const set = {};
  if (body.display) for (const [k, v] of Object.entries(body.display)) if (v !== undefined) set[`display.${k}`] = v;
  for (const group of ['contact', 'address', 'factory']) {
    if (body[group]) for (const [k, v] of Object.entries(body[group])) if (v !== undefined) set[`${group}.${k}`] = v || undefined;
  }
  if (body.team) for (const [role, p] of Object.entries(body.team)) if (p) for (const [k, v] of Object.entries(p)) if (v !== undefined) set[`team.${role}.${k}`] = v || undefined;
  for (const k of ['offerings', 'serviceStates', 'gallery', 'videos']) if (body[k]) set[k] = [...new Set(body[k])];
  if (body.serviceArea !== undefined) set.serviceArea = body.serviceArea;
  return set;
}

/** Storefront fields as the edit forms (Seller Hub, app, admin) need them. */
export function storefrontEditable(seller) {
  const person = (p) => ({ name: p?.name || '', mobile: p?.mobile || '', email: p?.email || '' });
  return {
    display: normalizeDisplay(seller.display),
    vendorCategories: seller.vendorCategories || [],
    offerings: seller.offerings || [],
    origin: seller.origin || '',
    contact: { phone: seller.contact?.phone || '', whatsapp: seller.contact?.whatsapp || '', email: seller.contact?.email || '', website: seller.contact?.website || '' },
    address: { line: seller.address?.line || '', mapLink: seller.address?.mapLink || '' },
    factory: { city: seller.factory?.city || '', state: seller.factory?.state || '', address: seller.factory?.address || '', capacity: seller.factory?.capacity || '' },
    team: { md: person(seller.team?.md), sales: person(seller.team?.sales), service: person(seller.team?.service) },
    serviceArea: seller.serviceArea || '',
    serviceStates: seller.serviceStates || [],
    gallery: seller.gallery || [],
    videos: seller.videos || [],
  };
}

/**
 * Subscribers get the full storefront with direct Call / WhatsApp buttons: an active paid or
 * admin-assigned membership, or a new vendor inside the free trial.
 */
export async function subscriptionStatus(seller, now = new Date()) {
  const sub = await Subscription.findOne({ userId: seller.userId }).select('status origin startedAt expiresAt').lean();
  if (sub?.status === 'active' && sub.origin !== 'default' && sub.startedAt <= now && (!sub.expiresAt || sub.expiresAt > now)) return { subscriber: true, kind: 'member', until: sub.expiresAt || null };
  const trialEnds = new Date(+new Date(seller.createdAt || now) + TRIAL_DAYS * 86400000);
  if (trialEnds > now) return { subscriber: true, kind: 'trial', until: trialEnds };
  return { subscriber: false, kind: 'none', until: null };
}

const clean = (o) => (o && Object.values(o).some(Boolean) ? o : undefined);
const youtubeId = (url) => url.match(/(?:v=|shorts\/|embed\/|youtu\.be\/)([\w-]{6,})/)?.[1];

/** Public storefront data: only sections the vendor chose; direct contacts only for subscribers. */
export function publicStorefront(seller, status, gstin) {
  const d = normalizeDisplay(seller.display);
  const direct = status.subscriber;
  const team = d.team && direct ? Object.fromEntries(Object.entries(seller.team || {}).map(([k, p]) => [k, clean({ name: p?.name, mobile: p?.mobile, email: p?.email })]).filter(([, p]) => p)) : undefined;
  return {
    subscriber: status.subscriber,
    membership: status.kind,
    display: d,
    sections: DISPLAY_KEYS.filter((k) => d[k]),
    vendorCategories: d.categories ? (seller.vendorCategories || []).map((key) => ({ key, label: VENDOR_CATEGORIES[key] || key })) : [],
    offerings: d.categories ? seller.offerings || [] : [],
    origin: d.categories ? seller.origin || null : null,
    phone: direct && d.phone ? seller.contact?.phone || null : null,
    whatsapp: direct && d.whatsapp ? seller.contact?.whatsapp || seller.contact?.phone || null : null,
    email: direct && d.email ? seller.contact?.email || null : null,
    website: d.website ? seller.contact?.website || null : null,
    address: d.address ? clean({ line: seller.address?.line, mapLink: seller.address?.mapLink, city: seller.city, state: seller.state }) || null : null,
    gstin: d.gst && gstin ? gstin : null,
    factory: d.factory ? clean(seller.factory) || null : null,
    serviceArea: d.serviceArea ? seller.serviceArea || null : null,
    serviceStates: d.serviceArea ? seller.serviceStates || [] : [],
    team: team && Object.keys(team).length ? team : null,
    gallery: d.photos ? seller.gallery || [] : [],
    videos: d.videos ? (seller.videos || []).map((url) => ({ url, id: youtubeId(url) })).filter((v) => v.id) : [],
  };
}
