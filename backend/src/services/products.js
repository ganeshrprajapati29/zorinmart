import mongoose from 'mongoose';
import { z } from 'zod';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { Brand } from '../models/Brand.js';
import { ApiError } from '../utils/ApiError.js';
import { slugify } from '../utils/http.js';
import { randomBytes } from 'node:crypto';
import { CURRENCIES, listingDetailsInput } from './listingDetails.js';

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
/** Images must be files uploaded through /uploads/images (or bundled site artwork). */
const imagePath = z.string().trim().regex(/^\/(uploads|images)\/[\w\-/.]+\.(webp|png|jpe?g|svg)$/i, 'Upload the image first');

export const productInput = z.object({
  listingDetails: listingDetailsInput.optional(),
  title: z.string().trim().min(5, 'Title is too short').max(160),
  categoryId: objectId,
  subcategoryId: objectId.optional().or(z.literal('')),
  childCategoryId: objectId.optional().or(z.literal('')),
  brandId: objectId.optional().or(z.literal('')),
  productType: z.string().trim().max(80).optional().or(z.literal('')),
  variants: z.array(z.object({
    name: z.string().trim().min(1, 'Variant name').max(120),
    sku: z.string().trim().max(60).optional().or(z.literal('')),
    price: z.coerce.number().min(1, 'Variant price').max(100_000_000),
    moq: z.coerce.number().int().min(1).max(1_000_000).optional().or(z.literal('').transform(() => undefined)),
    warranty: z.string().trim().max(120).optional().or(z.literal('')), // warranty terms of this colour / variant
    images: z.array(imagePath).max(6).optional(), // photos of this colour / variant
  })).max(30).optional(),
  shortDescription: z.string().trim().max(300).optional().or(z.literal('')),
  description: z.string().trim().max(8000).optional().or(z.literal('')),
  specifications: z.array(z.object({ label: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(160) })).max(30).default([]),
  images: z.array(z.object({ url: imagePath, alt: z.string().trim().max(160).optional() })).min(1, 'Add at least one product photo').max(8),
  /** Rupees; omit for "price on request". */
  price: z.coerce.number().min(1).max(100_000_000).optional().or(z.literal('').transform(() => undefined)),
  priceUnit: z.string().trim().max(30).default('Piece'),
  /** Foreign vendors (e.g. China) show prices in their currency; such listings are enquiry-only. */
  currency: z.enum(CURRENCIES).default('INR'),
  moq: z.coerce.number().int().min(1).max(1_000_000).default(1),
  moqUnit: z.string().trim().max(30).default('Piece'),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
});

export const productPatch = productInput.partial();

/** Validates category ownership and turns API input into Product fields. */
export async function buildProductFields(input, seller) {
  const out = {};
  if (input.categoryId !== undefined || input.subcategoryId !== undefined) {
    const category = await Category.findOne({ _id: input.categoryId, parentId: null, isActive: { $ne: false } }).select('_id').lean();
    if (!category) throw ApiError.badRequest('Choose a valid category');
    out.categoryId = category._id;
    if (input.subcategoryId) {
      const sub = await Category.findOne({ _id: input.subcategoryId, parentId: category._id }).select('_id').lean();
      if (!sub) throw ApiError.badRequest('Sub-category does not belong to this category');
      out.subcategoryId = sub._id;
    } else {
      out.subcategoryId = undefined;
    }
  }
  if (input.childCategoryId !== undefined || input.subcategoryId !== undefined) {
    const subId = out.subcategoryId ?? input.subcategoryId;
    if (input.childCategoryId) {
      const child = subId ? await Category.findOne({ _id: input.childCategoryId, parentId: subId }).select('_id').lean() : null;
      if (!child) throw ApiError.badRequest('Child category does not belong to this sub-category');
      out.childCategoryId = child._id;
    } else out.childCategoryId = undefined;
  }
  if (input.brandId !== undefined) {
    if (input.brandId) {
      const brand = await Brand.findOne({ _id: input.brandId }).select('_id').lean();
      if (!brand) throw ApiError.badRequest('Choose a valid brand');
      out.brandId = brand._id;
    } else out.brandId = undefined;
  }
  if (input.productType !== undefined) out.productType = input.productType || undefined;
  if (input.variants !== undefined) out.variants = input.variants.map((v) => ({ name: v.name, sku: v.sku || undefined, priceMinor: Math.round(v.price * 100), moq: v.moq || undefined, warranty: v.warranty || undefined, images: v.images?.length ? v.images : undefined }));
  for (const k of ['title', 'shortDescription', 'description', 'specifications', 'priceUnit', 'currency', 'moq', 'moqUnit', 'tags', 'listingDetails']) {
    if (input[k] !== undefined) out[k] = input[k] === '' ? undefined : input[k];
  }
  if (input.images !== undefined) out.images = input.images.map((i) => ({ url: i.url, alt: i.alt || input.title || '' }));
  if ('price' in input) out.priceMinor = input.price ? Math.round(input.price * 100) : undefined;
  if (seller) out.location = { city: seller.city, state: seller.state, stateSlug: seller.stateSlug };
  return out;
}

export async function uniqueProductSlug(title) {
  const base = slugify(title) || 'product';
  for (let i = 0; i < 5; i += 1) {
    const slug = i === 0 ? base : `${base}-${randomBytes(2).toString('hex')}`;
    if (!(await Product.exists({ slug }))) return slug;
  }
  return `${base}-${randomBytes(4).toString('hex')}`;
}

/** Owner/admin view of a product (includes status and moderation note). */
export function productRow(p) {
  return {
    id: p._id,
    title: p.title,
    slug: p.slug,
    status: p.status,
    moderationNote: p.moderationNote || null,
    images: p.images || [],
    priceMinor: p.priceMinor ?? null,
    priceUnit: p.priceUnit,
    currency: p.currency || 'INR',
    moq: p.moq,
    moqUnit: p.moqUnit,
    shortDescription: p.shortDescription || '',
    description: p.description || '',
    specifications: p.specifications || [],
    listingDetails: p.listingDetails || null,
    tags: p.tags || [],
    category: p.categoryId?.name ? { id: p.categoryId._id, name: p.categoryId.name, slug: p.categoryId.slug } : null,
    categoryId: p.categoryId?._id || p.categoryId,
    subcategoryId: p.subcategoryId?._id || p.subcategoryId || null,
    childCategoryId: p.childCategoryId?._id || p.childCategoryId || null,
    brandId: p.brandId?._id || p.brandId || null,
    productType: p.productType || '',
    variants: (p.variants || []).map((v) => ({ name: v.name, sku: v.sku || '', price: v.priceMinor / 100, moq: v.moq || '', warranty: v.warranty || '', images: v.images || [] })),
    seller: p.sellerId?.publicName ? { id: p.sellerId._id, name: p.sellerId.publicName, slug: p.sellerId.slug } : undefined,
    isFeatured: !!p.isFeatured,
    views: p.views || 0,
    updatedAt: p.updatedAt,
    createdAt: p.createdAt,
  };
}
