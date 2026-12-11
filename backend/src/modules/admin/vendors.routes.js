import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { can } from '../../middleware/adminAuth.js';
import { asyncHandler, assertObjectId, created, escapeRegex, ok, pageMeta, parsePagination, slugify } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { VENDOR_CATEGORIES, VENDOR_STATUSES, VendorApplication } from '../../models/VendorApplication.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { Product } from '../../models/Product.js';
import { Brand } from '../../models/Brand.js';
import { Category } from '../../models/Category.js';
import { User } from '../../models/User.js';
import { RefreshSession } from '../../models/Auth.js';
import { Enquiry } from '../../models/Enquiry.js';
import { purgeUser } from '../../services/accounts.js';
import { STOREFRONT_SECTIONS, normalizeDisplay, storefrontEditable, storefrontSchema, storefrontSet, subscriptionStatus } from '../../services/storefront.js';
import { deleteFiles, streamFile } from '../../services/privateFiles.js';
import { email as mailer, emailLayout } from '../../integrations/messaging.js';
import { env } from '../../config/env.js';

export const vendorsAdminRouter = Router();
const keysFor = (a) => [...new Set([...(a.categories || []), a.category].filter(Boolean))];
const labelsFor = (a) => keysFor(a).map((k) => VENDOR_CATEGORIES[k] || k).join(', ');

const listQuery = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  status: z.enum(VENDOR_STATUSES).optional(),
  category: z.enum(Object.keys(VENDOR_CATEGORIES)).optional(),
});

vendorsAdminRouter.get(
  '/vendor-applications',
  can('sellers.view'),
  validate(listQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { q, status, category } = req.validatedQuery;
    const filter = {};
    if (status) filter.status = status;
    if (category) filter.$or = [{ category }, { categories: category }];
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$and = [{ $or: [{ reference: rx }, { 'company.name': rx }, { 'company.brandName': rx }, { 'contactPerson.name': rx }, { 'contactPerson.email': rx }, { 'contactPerson.mobile': rx }, { 'headOffice.city': rx }] }];
    }
    const p = parsePagination(req.validatedQuery, { defaultLimit: 20 });
    const [items, total, byStatus] = await Promise.all([
      VendorApplication.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit)
        .select('reference category categories subCategories company.name company.brandName contactPerson headOffice.city headOffice.state status plan createdAt documents.type sellerId').lean(),
      VendorApplication.countDocuments(filter),
      VendorApplication.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ]);
    ok(res, items.map((a) => ({ ...a, categoryLabel: labelsFor(a),  documentCount: a.documents?.length || 0, documents: undefined })), {
      ...pageMeta(p, total),
      counts: Object.fromEntries(byStatus.map((s) => [s._id, s.n])),
      categories: VENDOR_CATEGORIES,
    });
  }),
);

vendorsAdminRouter.get(
  '/vendor-applications/:id',
  can('sellers.view'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await VendorApplication.findById(req.params.id).populate('reviewedBy', 'name email').populate('sellerId', 'publicName slug').lean();
    if (!doc) throw ApiError.notFound('Application not found');
    ok(res, { ...doc, categoryLabel: labelsFor(doc), profileDisplay: normalizeDisplay(doc.profileDisplay) });
  }),
);

vendorsAdminRouter.get(
  '/vendor-applications/:id/files/:fileId',
  can('sellers.view'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await VendorApplication.findById(req.params.id).select('documents').lean();
    if (!doc?.documents?.some((d) => d.fileId === req.params.fileId)) throw ApiError.notFound('File not found');
    await streamFile(req.params.fileId, res);
  }),
);

const s = (max) => z.string().trim().max(max).optional();
vendorsAdminRouter.patch(
  '/vendor-applications/:id',
  can('sellers.manage'),
  validate(z.object({
    status: z.enum(VENDOR_STATUSES).optional(),
    adminNote: s(2000),
    company: z.object({ name: z.string().trim().min(2).max(160).optional(), brandName: s(120), website: s(300), gstNumber: s(15), profile: s(3000) }).optional(),
    contactPerson: z.object({ name: z.string().trim().min(2).max(120).optional(), mobile: z.string().trim().regex(/^[6-9]\d{9}$/).optional(), email: z.string().trim().toLowerCase().email().optional(), designation: s(80) }).optional(),
    headOffice: z.object({ state: s(60), city: s(80), address: s(400) }).optional(),
    notes: s(2000),
  })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const set = {};
    for (const [k, v] of Object.entries(req.body)) {
      if (v && typeof v === 'object') for (const [k2, v2] of Object.entries(v)) { if (v2 !== undefined) set[`${k}.${k2}`] = v2; }
      else if (v !== undefined) set[k] = v;
    }
    if (set.status) Object.assign(set, { reviewedBy: req.admin.user._id, reviewedAt: new Date() });
    const doc = await VendorApplication.findByIdAndUpdate(req.params.id, { $set: set }, { returnDocument: 'after', runValidators: true }).lean();
    if (!doc) throw ApiError.notFound('Application not found');
    ok(res, doc);
  }),
);

vendorsAdminRouter.delete(
  '/vendor-applications/:id',
  can('sellers.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await VendorApplication.findById(req.params.id).select('documents').lean();
    if (!doc) throw ApiError.notFound('Application not found');
    await deleteFiles((doc.documents || []).map((d) => d.fileId));
    await VendorApplication.deleteOne({ _id: doc._id });
    ok(res, { deleted: true });
  }),
);

// Marketplace categories and business type implied by each vendor category.
const MARKET_CATEGORIES = {
  'ev-2w': ['electric-scooters'], 'ev-batteries': ['ev-batteries'], 'spare-parts': ['ev-spare-parts'], 'e-rickshaw': ['e-rickshaws', 'l5-cargo-vehicles'],
  'ckd-container': ['oem-ckd-kits', 'electric-scooters'], 'chargers-solar': ['ev-chargers'], accessories: ['ev-accessories'], 'dealer-network': ['electric-scooters'],
};
const BUSINESS_TYPE = { 'ev-2w': 'oem', 'ev-batteries': 'manufacturer', 'spare-parts': 'distributor', 'e-rickshaw': 'manufacturer', 'ckd-container': 'importer', 'chargers-solar': 'manufacturer', accessories: 'trader', 'dealer-network': 'dealer' };

/** Approves an application by creating (or upgrading) the login account and the seller profile. */
vendorsAdminRouter.post(
  '/vendor-applications/:id/create-seller',
  can('sellers.manage'),
  validate(z.object({ password: z.string().min(8, 'At least 8 characters').max(128).regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number'), verified: z.boolean().default(false) })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const app = await VendorApplication.findById(req.params.id);
    if (!app) throw ApiError.notFound('Application not found');
    if (app.sellerId && (await SellerProfile.exists({ _id: app.sellerId }))) throw ApiError.conflict('A seller account was already created for this application');
    const cp = app.contactPerson;
    let user = await User.findOne({ $or: [{ email: cp.email }, { phone: cp.mobile }] });
    if (user?.staff?.roleKey) throw ApiError.conflict('This email belongs to an admin team member');
    if (user && (await SellerProfile.exists({ userId: user._id }))) throw ApiError.conflict('This person already has a seller account');
    const existingUser = !!user;
    if (user) {
      if (!user.roles.includes('seller')) user.roles.push('seller');
      await user.save();
    } else {
      user = await User.create({ name: cp.name, email: cp.email, phone: cp.mobile, roles: ['buyer', 'seller'], passwordHash: await bcrypt.hash(req.body.password, 12) });
    }
    const publicName = app.company.brandName || app.company.name;
    let slug = slugify(publicName);
    if (await SellerProfile.exists({ slug })) slug = `${slug}-${user._id.toString().slice(-5)}`;
    const a = app.toObject();
    const vendorKeys = keysFor(a);
    const cats = await Category.find({ slug: { $in: vendorKeys.flatMap((k) => MARKET_CATEGORIES[k] || []) }, parentId: null }).select('_id').lean();
    const state = a.headOffice?.state || a.factory?.state || '';
    const profile = await SellerProfile.create({
      userId: user._id, legalName: a.company.name, publicName, slug, businessType: a.businessType || BUSINESS_TYPE[vendorKeys[0]] || 'service',
      about: a.company.profile, city: a.headOffice?.city || a.factory?.city, state, stateSlug: slugify(state),
      gstin: a.company.gstNumber || undefined, yearEstablished: a.company.establishedYear, categoryIds: cats.map((c) => c._id),
      verificationStatus: req.body.verified ? 'verified' : a.company.gstNumber ? 'pending' : 'unsubmitted',
      // Storefront: what the vendor registered and chose to show to dealers.
      vendorCategories: vendorKeys,
      offerings: [...new Set([...(a.subCategories || []), a.otherCategory].filter(Boolean))],
      origin: a.origin || undefined,
      contact: { phone: cp.mobile, whatsapp: cp.whatsapp || cp.mobile, email: cp.email, website: a.company.website || undefined },
      address: { line: a.headOffice?.address || undefined, mapLink: a.headOffice?.mapLink || undefined },
      factory: a.factory, serviceArea: a.serviceArea, serviceStates: a.serviceStates, team: a.team,
      display: normalizeDisplay(a.profileDisplay),
    });
    Object.assign(app, { sellerId: profile._id, userId: user._id, status: 'approved', reviewedBy: req.admin.user._id, reviewedAt: new Date() });
    await app.save();
    created(res, { sellerId: profile._id, slug: profile.slug, existingUser });
    mailer.send({
      to: cp.email,
      subject: 'Your ZorinMart vendor account is active',
      html: emailLayout({
        heading: `Welcome aboard, ${cp.name}!`,
        intro: 'Your vendor application is approved and your seller account is ready. Sign in to add products and start receiving enquiries. Your 15-day free trial starts today.',
        rows: [['Login', `${env.PUBLIC_SITE_URL}/login`], ['Email', cp.email], ['Business', publicName]],
        cta: { label: 'Sign in to Seller Hub', href: `${env.PUBLIC_SITE_URL}/login` },
        footer: existingUser ? 'Sign in with your existing ZorinMart password.' : 'For security, your password is shared separately by the ZorinMart team. Change it after your first sign-in.',
      }),
    }).catch(() => {});
  }),
);

// ---------------- Storefront (what dealers see on the supplier page) ----------------

vendorsAdminRouter.get(
  '/sellers/:id/storefront',
  can('sellers.view'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const seller = await SellerProfile.findById(req.params.id).lean();
    if (!seller) throw ApiError.notFound('Seller not found');
    ok(res, { ...storefrontEditable(seller), status: await subscriptionStatus(seller), sections: STOREFRONT_SECTIONS, vendorCategoryLabels: VENDOR_CATEGORIES });
  }),
);

vendorsAdminRouter.patch(
  '/sellers/:id/storefront',
  can('sellers.manage'),
  validate(storefrontSchema.extend({ vendorCategories: z.array(z.enum(Object.keys(VENDOR_CATEGORIES))).max(12).optional() })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const { vendorCategories, ...rest } = req.body;
    const set = storefrontSet(rest);
    if (vendorCategories) set.vendorCategories = vendorCategories;
    const doc = await SellerProfile.findByIdAndUpdate(req.params.id, { $set: set }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('Seller not found');
    ok(res, storefrontEditable(doc));
  }),
);

// ---------------- Permanent vendor (seller) delete ----------------

vendorsAdminRouter.delete(
  '/sellers/:id',
  can('sellers.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const seller = await SellerProfile.findById(req.params.id).lean();
    if (!seller) throw ApiError.notFound('Seller not found');
    const [products, brands] = await Promise.all([Product.countDocuments({ sellerId: seller._id }), Brand.countDocuments({ sellerId: seller._id })]);
    const user = await User.findById(seller.userId);
    if (user && !user.staff?.roleKey && !user.roles.some((r) => ['admin', 'superadmin'].includes(r))) {
      // Permanent: the login account, listings, applications and leads go too, so the email / mobile
      // can register or apply again as new.
      await purgeUser(user);
    } else {
      // Admin team member (or orphaned profile): remove only the seller side.
      await Promise.all([Product.deleteMany({ sellerId: seller._id }), Brand.deleteMany({ sellerId: seller._id }), Enquiry.deleteMany({ sellerId: seller._id })]);
      await SellerProfile.deleteOne({ _id: seller._id });
      await VendorApplication.updateMany({ sellerId: seller._id }, { $unset: { sellerId: 1 } });
      if (user) {
        user.roles = user.roles.filter((r) => r !== 'seller');
        if (!user.roles.length) user.roles = ['buyer'];
        await user.save();
        await RefreshSession.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
      }
    }
    ok(res, { deleted: true, products, brands });
  }),
);
