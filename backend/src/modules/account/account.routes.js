import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { asyncHandler, assertObjectId, created, ok, pageMeta, parsePagination, slugify } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { BuyRequirement } from '../../models/BuyRequirement.js';
import { Enquiry } from '../../models/Enquiry.js';
import { Product } from '../../models/Product.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { Category } from '../../models/Category.js';
import { alertAdmins, notifyUsers } from '../../services/notify.js';
import { STOREFRONT_SECTIONS, storefrontEditable, storefrontSchema, storefrontSet, subscriptionStatus } from '../../services/storefront.js';
import { VENDOR_CATEGORIES } from '../../models/VendorApplication.js';
import { buildProductFields, productInput, productPatch, productRow, uniqueProductSlug } from '../../services/products.js';
import { sellerPartsRouter } from './partsBulk.routes.js';

export const accountRouter = Router();

/**
 * Records belonging to a buyer: those created while signed in, plus guest submissions
 * made with the same phone number — but only once that number is OTP-verified.
 */
function buyerOwnership(user) {
  const or = [{ buyerId: user._id }];
  if (user.phone && user.phoneVerifiedAt) or.push({ buyerId: null, 'contact.phone': user.phone });
  return { $or: or };
}

const pageQuery = z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().positive().max(50).optional(), status: z.string().max(20).optional() });

// ---------------- Buyer ----------------
const buyer = Router();
buyer.use(authenticate, authorize('buyer'));

buyer.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const own = buyerOwnership(req.user);
    const [requirements, openRequirements, enquiries, recentRequirements, recentEnquiries] = await Promise.all([
      BuyRequirement.countDocuments(own),
      BuyRequirement.countDocuments({ ...own, status: 'open' }),
      Enquiry.countDocuments(own),
      BuyRequirement.find(own).sort({ createdAt: -1 }).limit(5).populate('categoryId', 'name').lean(),
      Enquiry.find(own).sort({ createdAt: -1 }).limit(5).populate('productId', 'title slug images').populate('sellerId', 'publicName slug').lean(),
    ]);
    ok(res, {
      stats: { requirements, openRequirements, enquiries, quotations: 0 },
      recentRequirements,
      recentEnquiries,
      phoneVerified: !!req.user.phoneVerifiedAt,
    });
  }),
);

buyer.get(
  '/requirements',
  validate(pageQuery, 'query'),
  asyncHandler(async (req, res) => {
    const p = parsePagination(req.validatedQuery, { defaultLimit: 10 });
    const filter = buyerOwnership(req.user);
    if (req.validatedQuery.status) filter.status = req.validatedQuery.status;
    const [items, total] = await Promise.all([
      BuyRequirement.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('categoryId', 'name slug').lean(),
      BuyRequirement.countDocuments(filter),
    ]);
    ok(res, items, pageMeta(p, total));
  }),
);

buyer.patch(
  '/requirements/:id/close',
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await BuyRequirement.findOneAndUpdate({ _id: req.params.id, ...buyerOwnership(req.user), status: { $in: ['open', 'quoted'] } }, { status: 'closed' }, { returnDocument: 'after' });
    if (!doc) throw ApiError.notFound('Requirement not found');
    ok(res, doc);
  }),
);

buyer.get(
  '/enquiries',
  validate(pageQuery, 'query'),
  asyncHandler(async (req, res) => {
    const p = parsePagination(req.validatedQuery, { defaultLimit: 10 });
    const filter = buyerOwnership(req.user);
    const [items, total] = await Promise.all([
      Enquiry.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('productId', 'title slug images').populate('sellerId', 'publicName slug').lean(),
      Enquiry.countDocuments(filter),
    ]);
    ok(res, items, pageMeta(p, total));
  }),
);

// ---------------- Seller ----------------
const seller = Router();
seller.use(authenticate, authorize('seller'));
seller.use(sellerPartsRouter); // bulk spare parts (before /products/:id)

async function ownProfile(userId) {
  const profile = await SellerProfile.findOne({ userId }).lean();
  if (!profile) throw new ApiError(409, 'Complete your business profile first', 'ONBOARDING_REQUIRED');
  return profile;
}

const onboardingSchema = z.object({
  legalName: z.string().trim().min(2).max(160),
  publicName: z.string().trim().min(2).max(160),
  businessType: z.enum(['manufacturer', 'oem', 'distributor', 'dealer', 'importer', 'trader', 'service']),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(60),
  gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN').optional().or(z.literal('')),
  yearEstablished: z.coerce.number().int().min(1900).max(new Date().getFullYear()).optional(),
  about: z.string().trim().max(4000).optional(),
  categoryIds: z.array(z.string().refine((v) => mongoose.isValidObjectId(v))).max(8).default([]),
});

seller.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const profile = await SellerProfile.findOne({ userId: req.user._id }).select('+gstin').populate('categoryIds', 'name slug').lean();
    if (!profile) return ok(res, null);
    // The owner sees only a masked GSTIN so it never travels in full after submission.
    const { gstin, ...rest } = profile;
    ok(res, { ...rest, gstinMasked: gstin ? `${gstin.slice(0, 4)}•••••••${gstin.slice(-4)}` : null });
  }),
);

seller.post(
  '/onboarding',
  validate(onboardingSchema),
  asyncHandler(async (req, res) => {
    if (await SellerProfile.exists({ userId: req.user._id })) throw ApiError.conflict('Business profile already exists');
    const b = req.body;
    const cats = await Category.find({ _id: { $in: b.categoryIds }, parentId: null }).select('_id').lean();
    let slug = slugify(b.publicName);
    if (await SellerProfile.exists({ slug })) slug = `${slug}-${req.user._id.toString().slice(-5)}`;
    const profile = await SellerProfile.create({
      userId: req.user._id,
      legalName: b.legalName,
      publicName: b.publicName,
      slug,
      businessType: b.businessType,
      city: b.city,
      state: b.state,
      stateSlug: slugify(b.state),
      gstin: b.gstin || undefined,
      yearEstablished: b.yearEstablished,
      about: b.about,
      categoryIds: cats.map((c) => c._id),
      verificationStatus: b.gstin ? 'pending' : 'unsubmitted',
    });
    created(res, { id: profile._id, slug: profile.slug, verificationStatus: profile.verificationStatus });
  }),
);

seller.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const profile = await SellerProfile.findOne({ userId: req.user._id }).lean();
    if (!profile) return ok(res, { onboardingRequired: true });
    const [byStatus, enquiriesTotal, enquiriesNew, views, recentEnquiries, byCategory, topProducts] = await Promise.all([
      Product.aggregate([{ $match: { sellerId: profile._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      Enquiry.countDocuments({ sellerId: profile._id }),
      Enquiry.countDocuments({ sellerId: profile._id, status: 'new' }),
      Product.aggregate([{ $match: { sellerId: profile._id } }, { $group: { _id: null, v: { $sum: '$views' } } }]),
      Enquiry.find({ sellerId: profile._id }).sort({ createdAt: -1 }).limit(5).populate('productId', 'title slug').lean(),
      // Point 6 (client, Nov 2026): product views split by category / sub-category.
      Product.aggregate([
        { $match: { sellerId: profile._id, status: { $ne: 'archived' } } },
        { $group: { _id: { c: '$categoryId', s: '$subcategoryId' }, views: { $sum: { $ifNull: ['$views', 0] } }, products: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 50 },
      ]),
      Product.find({ sellerId: profile._id, status: { $ne: 'archived' } }).sort({ views: -1 }).limit(5).select('title slug views status').lean(),
    ]);
    const products = Object.fromEntries(byStatus.map((s) => [s._id, s.n]));
    const catIds = [...new Set(byCategory.flatMap((r) => [r._id.c, r._id.s]).filter(Boolean).map(String))];
    const names = new Map((await Category.find({ _id: { $in: catIds } }).select('name').lean()).map((c) => [String(c._id), c.name]));
    ok(res, {
      profile: { id: profile._id, publicName: profile.publicName, slug: profile.slug, verificationStatus: profile.verificationStatus },
      stats: { products: Object.values(products).reduce((a, b) => a + b, 0), published: products.published || 0, enquiries: enquiriesTotal, newEnquiries: enquiriesNew, views: views[0]?.v || 0 },
      viewsByCategory: byCategory.map((r) => ({ category: names.get(String(r._id.c)) || 'Uncategorised', subcategory: r._id.s ? names.get(String(r._id.s)) || '' : '', views: r.views, products: r.products })),
      topProducts: topProducts.map((p) => ({ id: p._id, title: p.title, slug: p.slug, views: p.views || 0, status: p.status })),
      recentEnquiries,
    });
  }),
);

seller.get(
  '/enquiries',
  validate(pageQuery, 'query'),
  asyncHandler(async (req, res) => {
    const profile = await ownProfile(req.user._id);
    const p = parsePagination(req.validatedQuery, { defaultLimit: 10 });
    const filter = { sellerId: profile._id };
    if (req.validatedQuery.status) filter.status = req.validatedQuery.status;
    const [items, total] = await Promise.all([
      Enquiry.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('productId', 'title slug images').select('-meta').lean(),
      Enquiry.countDocuments(filter),
    ]);
    ok(res, items, pageMeta(p, total));
  }),
);

seller.patch(
  '/enquiries/:id',
  validate(z.object({ status: z.enum(['read', 'replied', 'closed', 'spam']) })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const profile = await ownProfile(req.user._id);
    // Ownership enforced in the query: another seller's enquiry id returns 404.
    const doc = await Enquiry.findOneAndUpdate({ _id: req.params.id, sellerId: profile._id }, { status: req.body.status }, { returnDocument: 'after' }).select('-meta');
    if (!doc) throw ApiError.notFound('Enquiry not found');
    ok(res, doc);
    if (req.body.status === 'replied' && doc.buyerId) {
      notifyUsers({ userIds: [doc.buyerId], type: 'enquiry', link: '/buyer/enquiries', title: `${profile.publicName} replied to your enquiry`, body: 'Check your phone or email for their response.' });
    }
  }),
);

// ---------------- Seller profile editing ----------------
seller.patch(
  '/profile',
  validate(z.object({
    publicName: z.string().trim().min(2).max(160).optional(),
    about: z.string().trim().max(4000).optional(),
    logo: z.string().regex(/^\/uploads\/[\w\-/.]+\.webp$/).optional().or(z.literal('')),
    yearEstablished: z.coerce.number().int().min(1900).max(new Date().getFullYear()).optional(),
    employeeRange: z.enum(['1–10', '11–50', '51–100', '101–500', '500+']).optional(),
    gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN').optional(),
    categoryIds: z.array(z.string().refine((v) => mongoose.isValidObjectId(v))).max(8).optional(),
  })),
  asyncHandler(async (req, res) => {
    const profile = await ownProfile(req.user._id);
    const b = req.body;
    const set = {};
    for (const k of ['publicName', 'about', 'yearEstablished', 'employeeRange']) if (b[k] !== undefined) set[k] = b[k];
    if (b.logo !== undefined) set.logo = b.logo || undefined;
    if (b.categoryIds) set.categoryIds = (await Category.find({ _id: { $in: b.categoryIds }, parentId: null }).select('_id').lean()).map((c) => c._id);
    if (b.gstin) {
      set.gstin = b.gstin;
      // A new GSTIN restarts verification unless already verified.
      if (profile.verificationStatus !== 'verified') set.verificationStatus = 'pending';
    }
    await SellerProfile.updateOne({ _id: profile._id }, { $set: set });
    if (b.gstin && profile.verificationStatus !== 'verified') {
      alertAdmins({ subject: `Verification request: ${profile.publicName}`, heading: 'Seller submitted GSTIN for verification', rows: [['Business', profile.publicName], ['City', `${profile.city}, ${profile.state}`]], path: '/admin/sellers' });
    }
    ok(res, { updated: true });
  }),
);

// ---------------- Storefront (what dealers see on my supplier page) ----------------
seller.get(
  '/storefront',
  asyncHandler(async (req, res) => {
    const profile = await ownProfile(req.user._id);
    res.set('Cache-Control', 'private, no-store');
    ok(res, { ...storefrontEditable(profile), slug: profile.slug, status: await subscriptionStatus(profile), sections: STOREFRONT_SECTIONS, vendorCategoryLabels: VENDOR_CATEGORIES });
  }),
);

seller.patch(
  '/storefront',
  validate(storefrontSchema),
  asyncHandler(async (req, res) => {
    const profile = await ownProfile(req.user._id);
    const doc = await SellerProfile.findByIdAndUpdate(profile._id, { $set: storefrontSet(req.body) }, { returnDocument: 'after' }).lean();
    ok(res, storefrontEditable(doc));
  }),
);

// ---------------- Seller products ----------------
const sellerProductQuery = z.object({ page: z.coerce.number().int().positive().optional(), status: z.enum(['draft', 'submitted', 'published', 'rejected', 'archived']).optional() });

seller.get(
  '/products',
  validate(sellerProductQuery, 'query'),
  asyncHandler(async (req, res) => {
    const profile = await ownProfile(req.user._id);
    const p = parsePagination(req.validatedQuery, { defaultLimit: 20 });
    const filter = { sellerId: profile._id, status: req.validatedQuery.status || { $ne: 'archived' } };
    const [items, total] = await Promise.all([
      Product.find(filter).sort({ updatedAt: -1 }).skip(p.skip).limit(p.limit).populate('categoryId', 'name slug').lean(),
      Product.countDocuments(filter),
    ]);
    ok(res, items.map(productRow), pageMeta(p, total));
  }),
);

seller.get(
  '/products/:id',
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const profile = await ownProfile(req.user._id);
    const doc = await Product.findOne({ _id: req.params.id, sellerId: profile._id }).populate('categoryId', 'name slug').lean();
    if (!doc) throw ApiError.notFound('Product not found');
    ok(res, productRow(doc));
  }),
);

seller.post(
  '/products',
  validate(productInput),
  asyncHandler(async (req, res) => {
    const profile = await ownProfile(req.user._id);
    if (profile.status !== 'active') throw ApiError.forbidden('Your seller account is not active');
    const fields = await buildProductFields(req.body, profile);
    const doc = await Product.create({ ...fields, sellerId: profile._id, slug: await uniqueProductSlug(req.body.title), status: 'submitted' });
    created(res, productRow(doc.toObject()));
    alertAdmins({ subject: `Product awaiting approval: ${doc.title}`, heading: 'New product submitted', rows: [['Product', doc.title], ['Seller', profile.publicName]], path: '/admin/products?status=submitted' });
  }),
);

seller.patch(
  '/products/:id',
  validate(productPatch),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const profile = await ownProfile(req.user._id);
    const existing = await Product.findOne({ _id: req.params.id, sellerId: profile._id, status: { $ne: 'archived' } }).lean();
    if (!existing) throw ApiError.notFound('Product not found');
    const fields = await buildProductFields({ ...req.body, categoryId: req.body.categoryId ?? (req.body.subcategoryId !== undefined ? String(existing.categoryId) : undefined) }, profile);
    // Any edit goes back to review so the live listing always matches what was approved.
    const doc = await Product.findOneAndUpdate({ _id: existing._id }, { $set: { ...fields, status: 'submitted', moderationNote: undefined } }, { returnDocument: 'after' }).populate('categoryId', 'name slug').lean();
    ok(res, productRow(doc));
  }),
);

seller.delete(
  '/products/:id',
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const profile = await ownProfile(req.user._id);
    const doc = await Product.findOneAndUpdate({ _id: req.params.id, sellerId: profile._id }, { status: 'archived' });
    if (!doc) throw ApiError.notFound('Product not found');
    ok(res, { archived: true });
  }),
);

accountRouter.use('/buyer', buyer);
accountRouter.use('/seller', seller);

