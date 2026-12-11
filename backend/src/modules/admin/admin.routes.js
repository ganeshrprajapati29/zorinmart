import { Router } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { can } from '../../middleware/adminAuth.js';
import { asyncHandler, assertObjectId, created, escapeRegex, ok, pageMeta, parsePagination, slugify } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../../models/User.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { Product } from '../../models/Product.js';
import { BuyRequirement } from '../../models/BuyRequirement.js';
import { Enquiry } from '../../models/Enquiry.js';
import { Category } from '../../models/Category.js';
import { ContactRequest } from '../../models/Content.js';
import { DeviceToken, LoanEnquiry, TransportRequest } from '../../models/Engagement.js';
import { RefreshSession } from '../../models/Auth.js';
import { notifyUsers, pushToTokens, siteLink } from '../../services/notify.js';
import { buildProductFields, productInput, productPatch, productRow, uniqueProductSlug } from '../../services/products.js';
import { getFormOptions, optionLabel } from '../../services/formOptions.js';
import { pushConfigured } from '../../integrations/push.js';
import { env } from '../../config/env.js';

export const adminRouter = Router();
// Session + audit are applied once by adminRoot (index.js). Each route declares its permission.

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
const listQuery = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().max(30).optional(),
});
const qRegex = (q) => (q ? new RegExp(escapeRegex(q), 'i') : null);

async function paged(model, filter, req, { sort = { createdAt: -1 }, populate = [], select = '' } = {}) {
  const p = parsePagination(req.validatedQuery, { defaultLimit: 20 });
  let query = model.find(filter).sort(sort).skip(p.skip).limit(p.limit).select(select);
  for (const pop of populate) query = query.populate(...pop);
  const [items, total] = await Promise.all([query.lean(), model.countDocuments(filter)]);
  return { items, meta: pageMeta(p, total) };
}

// ---------------- Dashboard ----------------

adminRouter.get(
  '/dashboard',
  can('dashboard.view'),
  asyncHandler(async (_req, res) => {
    const since = new Date(Date.now() - 7 * 24 * 3600_000);
    const [users, sellers, sellersPending, products, productsPending, rfqPending, rfqWeek, enquiriesWeek, loansOpen, logisticsOpen, contactsNew, devices] = await Promise.all([
      User.countDocuments({ status: { $ne: 'deleted' } }),
      SellerProfile.countDocuments({ status: 'active' }),
      SellerProfile.countDocuments({ verificationStatus: 'pending' }),
      Product.countDocuments({ status: 'published' }),
      Product.countDocuments({ status: 'submitted' }),
      BuyRequirement.countDocuments({ moderationStatus: 'pending' }),
      BuyRequirement.countDocuments({ createdAt: { $gte: since } }),
      Enquiry.countDocuments({ createdAt: { $gte: since } }),
      LoanEnquiry.countDocuments({ status: 'submitted' }),
      TransportRequest.countDocuments({ status: 'requested' }),
      ContactRequest.countDocuments({ status: 'new' }),
      DeviceToken.countDocuments({}),
    ]);
    ok(res, {
      counts: { users, sellers, sellersPending, products, productsPending, rfqPending, rfqWeek, enquiriesWeek, loansOpen, logisticsOpen, contactsNew, devices },
      services: { sms: env.smsConfigured, email: env.emailConfigured, push: pushConfigured() },
    });
  }),
);

// ---------------- Users ----------------

adminRouter.get(
  '/users',
  can('users.view'),
  validate(listQuery.extend({ role: z.string().max(20).optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { q, role, status } = req.validatedQuery;
    const filter = { status: status || { $ne: 'deleted' } };
    if (role) filter.roles = role;
    const rx = qRegex(q);
    if (rx) filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    const { items, meta } = await paged(User, filter, req, { select: 'name email phone roles status phoneVerifiedAt lastLoginAt createdAt' });
    ok(res, items, meta);
  }),
);

adminRouter.patch(
  '/users/:id',
  can('users.manage'),
  validate(z.object({ status: z.enum(['active', 'suspended']) })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const target = await User.findById(req.params.id).lean();
    if (!target) throw ApiError.notFound('User not found');
    if (target.roles.includes('superadmin') || target.staff?.roleKey === 'super_admin') throw ApiError.forbidden('The super admin cannot be suspended');
    await User.updateOne({ _id: target._id }, { status: req.body.status });
    if (req.body.status === 'suspended') await RefreshSession.updateMany({ userId: target._id, revokedAt: null }, { revokedAt: new Date() });
    ok(res, { updated: true });
  }),
);

// ---------------- Sellers ----------------

adminRouter.get(
  '/sellers',
  can('sellers.view'),
  validate(listQuery.extend({ verification: z.enum(['unsubmitted', 'pending', 'verified', 'rejected']).optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { q, verification, status } = req.validatedQuery;
    const filter = {};
    if (verification) filter.verificationStatus = verification;
    if (status) filter.status = status;
    const rx = qRegex(q);
    if (rx) filter.$or = [{ publicName: rx }, { legalName: rx }, { city: rx }];
    const { items, meta } = await paged(SellerProfile, filter, req, { select: '+gstin', populate: [['userId', 'name email phone status'], ['categoryIds', 'name']] });
    const counts = await Product.aggregate([{ $match: { sellerId: { $in: items.map((s) => s._id) }, status: { $ne: 'archived' } } }, { $group: { _id: '$sellerId', n: { $sum: 1 } } }]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.n]));
    ok(res, items.map((s) => ({ ...s, productCount: countMap.get(String(s._id)) || 0 })), meta);
  }),
);

const sellerCreate = z.object({
  ownerName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  password: z.string().min(8).max(128).regex(/[A-Za-z]/).regex(/\d/),
  legalName: z.string().trim().min(2).max(160),
  publicName: z.string().trim().min(2).max(160),
  businessType: z.enum(['manufacturer', 'oem', 'distributor', 'dealer', 'importer', 'trader', 'service']),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(60),
  gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/).optional().or(z.literal('')),
  yearEstablished: z.coerce.number().int().min(1900).max(new Date().getFullYear()).optional(),
  about: z.string().trim().max(4000).optional(),
  categoryIds: z.array(objectId).max(8).default([]),
  verified: z.boolean().default(false),
});

/** Onboards a real business on its behalf (login account + seller profile). */
adminRouter.post(
  '/sellers',
  can('sellers.manage'),
  validate(sellerCreate),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const clash = await User.findOne({ $or: [{ email: b.email }, { phone: b.phone }] }).lean();
    if (clash) throw ApiError.conflict(clash.email === b.email ? 'An account with this email already exists' : 'An account with this mobile number already exists');
    const user = await User.create({ name: b.ownerName, email: b.email, phone: b.phone, roles: ['buyer', 'seller'], passwordHash: await bcrypt.hash(b.password, 12) });
    let slug = slugify(b.publicName);
    if (await SellerProfile.exists({ slug })) slug = `${slug}-${user._id.toString().slice(-5)}`;
    const cats = await Category.find({ _id: { $in: b.categoryIds }, parentId: null }).select('_id').lean();
    const profile = await SellerProfile.create({
      userId: user._id,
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
      verificationStatus: b.verified ? 'verified' : b.gstin ? 'pending' : 'unsubmitted',
    });
    created(res, { id: profile._id, slug: profile.slug, userId: user._id });
  }),
);

adminRouter.patch(
  '/sellers/:id',
  can('sellers.verify', 'sellers.manage'),
  validate(z.object({
    verificationStatus: z.enum(['unsubmitted', 'pending', 'verified', 'rejected']).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    note: z.string().trim().max(300).optional(),
  })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const { note, ...set } = req.body;
    // Verification reviewers can approve/reject but not suspend sellers.
    if (set.status && !req.admin.permissions.includes('sellers.manage')) throw new ApiError(403, 'Suspending sellers needs the sellers.manage permission', 'PERMISSION_DENIED');
    if (set.verificationStatus && !req.admin.permissions.includes('sellers.verify')) throw new ApiError(403, 'Verification needs the sellers.verify permission', 'PERMISSION_DENIED');
    const seller = await SellerProfile.findByIdAndUpdate(req.params.id, { $set: set }, { returnDocument: 'after' }).lean();
    if (!seller) throw ApiError.notFound('Seller not found');
    if (set.status === 'suspended') await Product.updateMany({ sellerId: seller._id, status: 'published' }, { status: 'archived' });
    ok(res, { updated: true });
    if (set.verificationStatus === 'verified' || set.verificationStatus === 'rejected') {
      const verified = set.verificationStatus === 'verified';
      notifyUsers({
        userIds: [seller.userId],
        type: 'verification',
        link: '/seller',
        title: verified ? 'Your business is verified ✅' : 'Verification needs attention',
        body: verified ? 'The Verified badge now shows on your storefront and products.' : note || 'Please check your GSTIN and business details, then resubmit.',
        mail: { subject: verified ? 'Your ZorinMart business is verified' : 'Action needed: business verification', cta: { label: 'Open seller hub', href: siteLink('/seller') } },
      });
    }
  }),
);

// ---------------- Products ----------------

adminRouter.get(
  '/products',
  can('catalog.view'),
  validate(listQuery.extend({ sellerId: objectId.optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { q, status, sellerId } = req.validatedQuery;
    const filter = { status: status || { $ne: 'archived' } };
    if (sellerId) filter.sellerId = sellerId;
    const rx = qRegex(q);
    if (rx) filter.title = rx;
    const { items, meta } = await paged(Product, filter, req, { sort: { updatedAt: -1 }, populate: [['categoryId', 'name slug'], ['sellerId', 'publicName slug']] });
    ok(res, items.map(productRow), meta);
  }),
);

adminRouter.get(
  '/products/:id',
  can('catalog.view'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await Product.findById(req.params.id).populate('categoryId', 'name slug').populate('sellerId', 'publicName slug').lean();
    if (!doc) throw ApiError.notFound('Product not found');
    ok(res, productRow(doc));
  }),
);

adminRouter.post(
  '/products',
  can('catalog.manage'),
  validate(productInput.extend({ sellerId: objectId, isFeatured: z.boolean().default(false) })),
  asyncHandler(async (req, res) => {
    const seller = await SellerProfile.findOne({ _id: req.body.sellerId, status: 'active' }).lean();
    if (!seller) throw ApiError.badRequest('Choose an active seller');
    const fields = await buildProductFields(req.body, seller);
    const doc = await Product.create({ ...fields, sellerId: seller._id, slug: await uniqueProductSlug(req.body.title), status: 'published', isFeatured: req.body.isFeatured });
    created(res, productRow(doc.toObject()));
  }),
);

adminRouter.patch(
  '/products/:id',
  can('catalog.moderate', 'catalog.manage'),
  validate(productPatch.extend({
    status: z.enum(['submitted', 'published', 'rejected', 'archived']).optional(),
    isFeatured: z.boolean().optional(),
    moderationNote: z.string().trim().max(500).optional(),
  })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const existing = await Product.findById(req.params.id).lean();
    if (!existing) throw ApiError.notFound('Product not found');
    const { status, isFeatured, moderationNote, ...rest } = req.body;
    const seller = await SellerProfile.findById(existing.sellerId).lean();
    const hasContent = Object.keys(rest).length > 0;
    // Moderators approve/reject; editing content or featuring needs catalog.manage.
    if ((hasContent || isFeatured !== undefined) && !req.admin.permissions.includes('catalog.manage')) throw new ApiError(403, 'Editing products needs the catalog.manage permission', 'PERMISSION_DENIED');
    const fields = hasContent ? await buildProductFields({ ...rest, categoryId: rest.categoryId ?? (rest.subcategoryId !== undefined ? String(existing.categoryId) : undefined) }, seller) : {};
    const set = { ...fields };
    if (status) set.status = status;
    if (isFeatured !== undefined) set.isFeatured = isFeatured;
    if (moderationNote !== undefined) set.moderationNote = moderationNote;
    const doc = await Product.findByIdAndUpdate(existing._id, { $set: set }, { returnDocument: 'after' }).populate('categoryId', 'name slug').populate('sellerId', 'publicName slug').lean();
    ok(res, productRow(doc));
    if (status && status !== existing.status && (status === 'published' || status === 'rejected') && seller) {
      notifyUsers({
        userIds: [seller.userId],
        type: 'product',
        link: '/seller/products',
        title: status === 'published' ? 'Product approved and live' : 'Product needs changes',
        body: status === 'published' ? `${doc.title} is now visible to buyers.` : `${doc.title}: ${moderationNote || 'please review and resubmit.'}`,
      });
    }
  }),
);

adminRouter.delete(
  '/products/:id',
  can('catalog.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await Product.findByIdAndUpdate(req.params.id, { status: 'archived' });
    if (!doc) throw ApiError.notFound('Product not found');
    ok(res, { archived: true });
  }),
);

// ---------------- Buy requirements (RFQ moderation + lead matching) ----------------

adminRouter.get(
  '/requirements',
  can('leads.view'),
  validate(listQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { q, status } = req.validatedQuery;
    const filter = {};
    if (status) filter.moderationStatus = status;
    const rx = qRegex(q);
    if (rx) filter.$or = [{ title: rx }, { 'contact.name': rx }, { 'contact.phone': rx }, { city: rx }];
    const { items, meta } = await paged(BuyRequirement, filter, req, { populate: [['categoryId', 'name']], select: '-meta' });
    ok(res, items, meta);
  }),
);

adminRouter.patch(
  '/requirements/:id',
  can('leads.moderate'),
  validate(z.object({ moderationStatus: z.enum(['approved', 'rejected', 'spam']).optional(), status: z.enum(['open', 'quoted', 'closed', 'expired']).optional() })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const before = await BuyRequirement.findById(req.params.id).lean();
    if (!before) throw ApiError.notFound('Requirement not found');
    const doc = await BuyRequirement.findByIdAndUpdate(before._id, { $set: req.body }, { returnDocument: 'after' }).populate('categoryId', 'name').lean();
    ok(res, doc);
    if (req.body.moderationStatus === 'approved' && before.moderationStatus !== 'approved') {
      if (doc.buyerId) notifyUsers({ userIds: [doc.buyerId], type: 'requirement', link: '/buyer/requirements', title: 'Your requirement is live', body: `"${doc.title}" has been shared with matching suppliers.` });
      // Lead matching: notify active sellers who deal in this category.
      if (doc.categoryId) {
        const sellers = await SellerProfile.find({ status: 'active', categoryIds: doc.categoryId._id }).select('userId').limit(500).lean();
        notifyUsers({
          userIds: sellers.map((s) => s.userId),
          type: 'lead',
          link: '/seller',
          title: `New buy lead: ${doc.title}`,
          body: `${doc.quantity} ${doc.unit} · ${doc.city}, ${doc.state}. Respond fast to win the deal.`,
        });
      }
    }
  }),
);

// ---------------- Enquiries ----------------

adminRouter.get(
  '/enquiries',
  can('leads.view'),
  validate(listQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { q, status } = req.validatedQuery;
    const filter = {};
    if (status) filter.status = status;
    const rx = qRegex(q);
    if (rx) filter.$or = [{ 'contact.name': rx }, { 'contact.phone': rx }, { message: rx }];
    const { items, meta } = await paged(Enquiry, filter, req, { populate: [['productId', 'title slug'], ['sellerId', 'publicName slug']], select: '-meta' });
    ok(res, items, meta);
  }),
);

// ---------------- Loans & logistics ----------------

const leadList = (model) => asyncHandler(async (req, res) => {
  const { q, status } = req.validatedQuery;
  const filter = {};
  if (status) filter.status = status;
  const rx = qRegex(q);
  if (rx) filter.$or = [{ 'contact.name': rx }, { 'contact.phone': rx }, { 'pickup.city': rx }, { 'drop.city': rx }, { city: rx }, { businessName: rx }];
  const { items, meta } = await paged(model, filter, req, { select: '-meta' });
  ok(res, items, meta);
});

adminRouter.get('/loans', can('loans.view'), validate(listQuery, 'query'), leadList(LoanEnquiry));
adminRouter.get('/logistics', can('logistics.view'), validate(listQuery, 'query'), leadList(TransportRequest));

adminRouter.patch(
  '/loans/:id',
  can('loans.manage'),
  validate(z.object({ status: z.enum(['submitted', 'contacted', 'referred', 'closed']).optional(), adminNote: z.string().trim().max(1000).optional() })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await LoanEnquiry.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('Loan enquiry not found');
    ok(res, doc);
    if (req.body.status && doc.userId) {
      const label = { contacted: 'Our finance desk has contacted you', referred: 'Referred to a partner lender', closed: 'Loan enquiry closed' }[req.body.status];
      if (label) notifyUsers({ userIds: [doc.userId], type: 'loan', link: '/account/loans', title: label, body: `${optionLabel(await getFormOptions(), 'loanPurposes', doc.purpose)}${req.body.adminNote ? ` — ${req.body.adminNote}` : ''}` });
    }
  }),
);

adminRouter.patch(
  '/logistics/:id',
  can('logistics.manage'),
  validate(z.object({
    status: z.enum(['requested', 'quoted', 'confirmed', 'in_transit', 'delivered', 'cancelled']).optional(),
    quote: z.coerce.number().min(1).max(100_000_000).optional(),
    adminNote: z.string().trim().max(1000).optional(),
  })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const { quote, ...set } = req.body;
    if (quote) set.quoteMinor = Math.round(quote * 100);
    const doc = await TransportRequest.findByIdAndUpdate(req.params.id, { $set: set }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('Request not found');
    ok(res, doc);
    if (req.body.status && doc.userId) {
      const route = `${doc.pickup.city} → ${doc.drop.city}`;
      const label = { quoted: `Quote ready${doc.quoteMinor ? `: ₹${(doc.quoteMinor / 100).toLocaleString('en-IN')}` : ''}`, confirmed: 'Truck booking confirmed', in_transit: 'Shipment in transit', delivered: 'Shipment delivered', cancelled: 'Booking request cancelled' }[req.body.status];
      if (label) notifyUsers({ userIds: [doc.userId], type: 'logistics', link: '/account/logistics', title: label, body: `${route} · ${optionLabel(await getFormOptions(), 'loadTypes', doc.loadType)}${req.body.adminNote ? ` — ${req.body.adminNote}` : ''}` });
    }
  }),
);

// ---------------- Contact requests ----------------

adminRouter.get(
  '/contacts',
  can('support.view'),
  validate(listQuery.extend({ topic: z.string().max(20).optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { q, status, topic } = req.validatedQuery;
    const filter = {};
    if (status) filter.status = status;
    if (topic) filter.topic = topic;
    const rx = qRegex(q);
    if (rx) filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { message: rx }];
    const { items, meta } = await paged(ContactRequest, filter, req, { select: '-meta' });
    ok(res, items, meta);
  }),
);

adminRouter.patch(
  '/contacts/:id',
  can('support.manage'),
  validate(z.object({ status: z.enum(['new', 'in_progress', 'resolved']) })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await ContactRequest.findByIdAndUpdate(req.params.id, { status: req.body.status }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('Request not found');
    ok(res, doc);
  }),
);

// ---------------- Broadcast push ----------------

adminRouter.post(
  '/notifications/broadcast',
  can('notifications.send'),
  validate(z.object({
    title: z.string().trim().min(3).max(80),
    body: z.string().trim().min(3).max(240),
    audience: z.enum(['all', 'buyers', 'sellers']).default('all'),
    link: z.string().trim().regex(/^\/[\w\-/?=&.]*$/).max(200).optional().or(z.literal('')),
  })),
  asyncHandler(async (req, res) => {
    const { title, body, audience, link } = req.body;
    const userFilter = { status: 'active', ...(audience === 'sellers' ? { roles: 'seller' } : audience === 'buyers' ? { roles: { $ne: 'seller' } } : {}) };
    const userIds = (await User.find(userFilter).select('_id').lean()).map((u) => u._id);
    // Signed-in users get an inbox entry + push; for "all", signed-out devices also get the push.
    await notifyUsers({ userIds, title, body, type: 'broadcast', link: link || undefined });
    let extra = 0;
    if (audience === 'all') {
      const anon = await DeviceToken.find({ userId: null }).select('token').lean();
      extra = await pushToTokens(anon.map((t) => t.token), { title, body, data: { type: 'broadcast', link: link || '' } });
    }
    ok(res, { users: userIds.length, anonymousDevicesReached: extra, push: pushConfigured() });
  }),
);
