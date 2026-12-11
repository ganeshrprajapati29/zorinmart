import { statfs } from 'node:fs/promises';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { validate } from '../../middleware/validate.js';
import { audit, can, invalidateRoleCache, permissionsFor, staffRoleOf } from '../../middleware/adminAuth.js';
import { DEFAULT_MOBILE_CONFIG } from '../../services/mobileConfig.js';
import { asyncHandler, assertObjectId, created, escapeRegex, ok, pageMeta, parsePagination, slugify } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../../models/User.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { Product } from '../../models/Product.js';
import { Category } from '../../models/Category.js';
import { Brand } from '../../models/Brand.js';
import { Banner, BANNER_PLACEMENTS } from '../../models/Banner.js';
import { BuyRequirement } from '../../models/BuyRequirement.js';
import { Enquiry } from '../../models/Enquiry.js';
import { CmsPage, ContactRequest, Faq, Plan, Setting } from '../../models/Content.js';
import { DeviceToken, LoanEnquiry, TransportRequest } from '../../models/Engagement.js';
import { AdminSession, AuditLog, CmsRevision, MediaAsset, Role } from '../../models/Admin.js';
import { email as mailer, emailLayout } from '../../integrations/messaging.js';
import { pushConfigured } from '../../integrations/push.js';
import { imageUpload, storeImage, uploadRoot } from '../../services/uploads.js';
import { ALL_PERMISSIONS, PERMISSIONS, SYSTEM_ROLES } from './permissions.js';
import { getFormOptions } from '../../services/formOptions.js';
import { brandingCache, resetBranding, uploadBranding } from '../../services/branding.js';

export const platformRouter = Router();

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
const pageQ = z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().positive().max(100).optional(), q: z.string().trim().max(100).optional() });
/** Internal path (/category/x) or https URL; blocks javascript: and other schemes. */
const linkField = z.string().trim().max(300).refine((v) => v === '' || /^\/(?!\/)[\w\-/?=&.#%]*$/.test(v) || /^https:\/\/[^\s<>"]+$/.test(v), 'Use a site path like /category/ev-batteries or an https:// link');
const imageField = z.string().trim().max(300).refine((v) => v === '' || /^\/(uploads|images)\/[\w\-/.]+\.(webp|png|jpe?g|svg)$/i.test(v), 'Upload the image through the media library');
const text = (max) => z.string().trim().max(max);

async function getSetting(key, fallback = {}) {
  return (await Setting.findOne({ key }).lean())?.value ?? fallback;
}

/** Saves a setting and keeps a numbered revision for rollback. */
async function saveVersioned(req, key, value, note) {
  const last = await CmsRevision.findOne({ docType: 'setting', docKey: key }).sort({ version: -1 }).lean();
  const version = (last?.version || 0) + 1;
  await CmsRevision.create({ docType: 'setting', docKey: key, version, data: value, note, authorId: req.admin.user._id, authorEmail: req.admin.user.email });
  await Setting.updateOne({ key }, { $set: { value } }, { upsert: true });
  return version;
}

// =============================================================== Dashboard trends

platformRouter.get(
  '/dashboard/trends',
  can('dashboard.view'),
  validate(z.object({ days: z.coerce.number().int().min(7).max(180).default(30) }), 'query'),
  asyncHandler(async (req, res) => {
    const { days } = req.validatedQuery;
    const since = new Date(Date.now() - days * 24 * 3600_000);
    const daily = (model, match = {}) =>
      model.aggregate([{ $match: { createdAt: { $gte: since }, ...match } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, n: { $sum: 1 } } }]);
    const [users, rfqs, enquiries, products, loans, logistics, byCategory, byState, funnel] = await Promise.all([
      daily(User, { status: { $ne: 'deleted' } }),
      daily(BuyRequirement),
      daily(Enquiry),
      daily(Product),
      daily(LoanEnquiry),
      daily(TransportRequest),
      Product.aggregate([{ $match: { status: 'published' } }, { $group: { _id: '$categoryId', n: { $sum: 1 } } }, { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'c' } }, { $project: { n: 1, name: { $first: '$c.name' } } }, { $sort: { n: -1 } }]),
      BuyRequirement.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$state', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 10 }]),
      BuyRequirement.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$moderationStatus', n: { $sum: 1 } } }]),
    ]);
    const keys = Array.from({ length: days }, (_, i) => new Date(Date.now() - (days - 1 - i) * 24 * 3600_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
    const series = keys.map((date) => {
      const pick = (arr) => arr.find((x) => x._id === date)?.n || 0;
      return { date, users: pick(users), rfqs: pick(rfqs), enquiries: pick(enquiries), products: pick(products), loans: pick(loans), logistics: pick(logistics) };
    });
    ok(res, {
      days,
      generatedAt: new Date(),
      series,
      byCategory: byCategory.map((c) => ({ name: c.name || 'Uncategorised', products: c.n })),
      byState: byState.map((s) => ({ state: s._id || 'Unknown', requirements: s.n })),
      rfqFunnel: Object.fromEntries(funnel.map((f) => [f._id, f.n])),
    });
  }),
);

// =============================================================== User detail

platformRouter.get(
  '/users/:id',
  can('users.view'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const user = await User.findById(req.params.id).select('name email phone roles status phoneVerifiedAt emailVerifiedAt lastLoginAt createdAt staff.roleKey').lean();
    if (!user) throw ApiError.notFound('User not found');
    const own = { $or: [{ buyerId: user._id }, ...(user.phone ? [{ 'contact.phone': user.phone }] : [])] };
    const [seller, requirements, enquiries, loans, logistics, devices, activity] = await Promise.all([
      SellerProfile.findOne({ userId: user._id }).select('publicName slug verificationStatus status city state').lean(),
      BuyRequirement.find(own).sort({ createdAt: -1 }).limit(10).select('title quantity unit status moderationStatus createdAt').lean(),
      Enquiry.find({ buyerId: user._id }).sort({ createdAt: -1 }).limit(10).populate('sellerId', 'publicName').populate('productId', 'title').select('status createdAt sellerId productId').lean(),
      LoanEnquiry.find({ userId: user._id }).sort({ createdAt: -1 }).limit(5).select('purpose status createdAt').lean(),
      TransportRequest.find({ userId: user._id }).sort({ createdAt: -1 }).limit(5).select('pickup drop status createdAt').lean(),
      DeviceToken.countDocuments({ userId: user._id }),
      AuditLog.find({ entityId: String(user._id) }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    ok(res, { user, seller, requirements, enquiries, loans, logistics, devices, activity });
  }),
);

platformRouter.get(
  '/sellers/:id',
  can('sellers.view'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const seller = await SellerProfile.findById(req.params.id).select('+gstin').populate('userId', 'name email phone status phoneVerifiedAt createdAt').populate('categoryIds', 'name').lean();
    if (!seller) throw ApiError.notFound('Seller not found');
    const [products, enquiries, byStatus, activity] = await Promise.all([
      Product.find({ sellerId: seller._id, status: { $ne: 'archived' } }).sort({ updatedAt: -1 }).limit(20).select('title slug status priceMinor priceUnit images updatedAt').lean(),
      Enquiry.find({ sellerId: seller._id }).sort({ createdAt: -1 }).limit(10).populate('productId', 'title').select('contact.name status createdAt productId').lean(),
      Product.aggregate([{ $match: { sellerId: seller._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      AuditLog.find({ entityId: String(seller._id) }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    ok(res, { seller, products, enquiries, productCounts: Object.fromEntries(byStatus.map((b) => [b._id, b.n])), activity });
  }),
);

// =============================================================== Staff & roles

const isStaffFilter = { $or: [{ 'staff.roleKey': { $exists: true, $ne: null } }, { roles: { $in: ['admin', 'superadmin'] } }] };

platformRouter.get(
  '/staff',
  can('staff.manage', 'audit.view'),
  asyncHandler(async (_req, res) => {
    const staff = await User.find(isStaffFilter).select('name email status staff.roleKey staff.status staff.lastLoginAt staff.mfa.enabledAt staff.mustChangePassword staff.lockedUntil roles createdAt').sort({ createdAt: 1 }).lean();
    const sessions = await AdminSession.aggregate([{ $match: { revokedAt: null, expiresAt: { $gt: new Date() } } }, { $group: { _id: '$userId', n: { $sum: 1 } } }]);
    const sMap = new Map(sessions.map((s) => [String(s._id), s.n]));
    ok(res, staff.map((u) => ({ id: u._id, name: u.name, email: u.email, role: staffRoleOf(u), status: u.staff?.status || 'active', mfaEnabled: !!u.staff?.mfa?.enabledAt, mustChangePassword: !!u.staff?.mustChangePassword, locked: !!(u.staff?.lockedUntil && u.staff.lockedUntil > new Date()), lastLoginAt: u.staff?.lastLoginAt, activeSessions: sMap.get(String(u._id)) || 0, createdAt: u.createdAt })));
  }),
);

async function assertRole(key) {
  if (SYSTEM_ROLES.some((r) => r.key === key) || (await Role.exists({ key }))) return;
  throw ApiError.badRequest('Unknown role');
}

platformRouter.post(
  '/staff',
  can('staff.manage'),
  validate(z.object({ name: z.string().trim().min(2).max(120), email: z.string().trim().toLowerCase().email(), roleKey: z.string().trim().min(3).max(40) })),
  asyncHandler(async (req, res) => {
    const { name, email, roleKey } = req.body;
    await assertRole(roleKey);
    if (roleKey === 'super_admin' && req.admin.role !== 'super_admin') throw ApiError.forbidden('Only a super admin can grant super admin');
    const tempPassword = `Gek-${randomBytes(9).toString('base64url')}7!`;
    let user = await User.findOne({ email });
    if (user && staffRoleOf(user)) throw ApiError.conflict('This person already has admin access');
    const staff = { roleKey, status: 'active', mustChangePassword: true, invitedBy: req.admin.user._id, failedLogins: 0 };
    if (user) {
      // Existing marketplace account: grant console access explicitly with a fresh console password.
      user.staff = staff;
      user.passwordHash = await bcrypt.hash(tempPassword, 12);
      await user.save();
    } else {
      user = await User.create({ name, email, roles: ['buyer'], passwordHash: await bcrypt.hash(tempPassword, 12), staff });
    }
    const loginUrl = `${env.PUBLIC_SITE_URL}/admin/login`;
    const emailed = await mailer.send({
      to: email,
      subject: 'You have been invited to ZorinMart Admin',
      text: `Sign in at ${loginUrl} with ${email} and temporary password ${tempPassword}. You will set a new password on first sign-in${env.ADMIN_MFA_REQUIRED ? ' and set up two-factor authentication' : ''}.`,
      html: emailLayout({ heading: 'Admin console invitation', intro: `${req.admin.user.name} invited you as ${roleKey.replace(/_/g, ' ')}. On first sign-in you will choose a new password${env.ADMIN_MFA_REQUIRED ? ' and set up two-factor authentication' : ''}.`, rows: [['Login', loginUrl], ['Email', email], ['Temporary password', tempPassword]], cta: { label: 'Open admin login', href: loginUrl } }),
    });
    await audit(req, 'staff.invite', { entity: 'user', entityId: user._id, summary: `${email} as ${roleKey}` });
    created(res, { id: user._id, email, roleKey, emailed, tempPassword, loginUrl });
  }),
);

platformRouter.patch(
  '/staff/:id',
  can('staff.manage'),
  validate(z.object({ roleKey: z.string().trim().min(3).max(40).optional(), status: z.enum(['active', 'disabled']).optional() })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    if (String(req.params.id) === String(req.admin.user._id)) throw ApiError.badRequest('You cannot change your own role or status');
    const target = await User.findById(req.params.id);
    if (!target || !staffRoleOf(target)) throw ApiError.notFound('Staff member not found');
    const targetRole = staffRoleOf(target);
    if ((targetRole === 'super_admin' || req.body.roleKey === 'super_admin') && req.admin.role !== 'super_admin') throw ApiError.forbidden('Only a super admin can change super admins');
    if (req.body.roleKey) await assertRole(req.body.roleKey);
    // Never remove the last active super admin.
    if (targetRole === 'super_admin' && (req.body.status === 'disabled' || (req.body.roleKey && req.body.roleKey !== 'super_admin'))) {
      const supers = await User.countDocuments({ 'staff.roleKey': 'super_admin', 'staff.status': { $ne: 'disabled' }, _id: { $ne: target._id } });
      if (!supers) throw ApiError.badRequest('Keep at least one active super admin');
    }
    target.staff = { ...(target.staff?.toObject?.() || target.staff || {}), roleKey: req.body.roleKey || targetRole, status: req.body.status || target.staff?.status || 'active' };
    await target.save();
    if (req.body.status === 'disabled') await AdminSession.updateMany({ userId: target._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: 'staff_disabled' });
    ok(res, { updated: true });
  }),
);

platformRouter.post(
  '/staff/:id/reset-mfa',
  can('staff.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    if (req.admin.role !== 'super_admin') throw ApiError.forbidden('Only a super admin can reset two-factor authentication');
    await User.updateOne({ _id: req.params.id }, { $unset: { 'staff.mfa.secretEnc': 1, 'staff.mfa.enabledAt': 1, 'staff.mfa.recoveryCodeHashes': 1, 'staff.mfa.pendingSecretEnc': 1 }, $set: { 'staff.mfa.lastStep': -1 } });
    await AdminSession.updateMany({ userId: req.params.id, revokedAt: null }, { revokedAt: new Date(), revokedReason: 'mfa_reset' });
    await audit(req, 'staff.mfa.reset', { entity: 'user', entityId: req.params.id });
    ok(res, { reset: true });
  }),
);

platformRouter.post(
  '/staff/:id/revoke-sessions',
  can('staff.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const r = await AdminSession.updateMany({ userId: req.params.id, revokedAt: null }, { revokedAt: new Date(), revokedReason: 'revoked_by_admin' });
    ok(res, { revoked: r.modifiedCount });
  }),
);

platformRouter.post(
  '/staff/:id/unlock',
  can('staff.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    await User.updateOne({ _id: req.params.id }, { $set: { 'staff.failedLogins': 0 }, $unset: { 'staff.lockedUntil': 1 } });
    ok(res, { unlocked: true });
  }),
);

platformRouter.get(
  '/roles',
  can('roles.manage', 'staff.manage', 'audit.view'),
  asyncHandler(async (_req, res) => {
    const custom = await Role.find({}).lean();
    const overrides = new Map(custom.map((r) => [r.key, r]));
    const counts = await User.aggregate([{ $match: { 'staff.roleKey': { $exists: true } } }, { $group: { _id: '$staff.roleKey', n: { $sum: 1 } } }]);
    const cMap = new Map(counts.map((c) => [c._id, c.n]));
    const roles = [
      ...SYSTEM_ROLES.map((r) => ({ ...r, ...(overrides.get(r.key) && r.key !== 'super_admin' ? { permissions: overrides.get(r.key).permissions } : {}), system: true })),
      ...custom.filter((r) => !SYSTEM_ROLES.some((s) => s.key === r.key)).map((r) => ({ key: r.key, name: r.name, description: r.description, permissions: r.permissions, system: false })),
    ].map((r) => ({ ...r, members: cMap.get(r.key) || 0 }));
    ok(res, { roles, permissions: PERMISSIONS });
  }),
);

const roleBody = z.object({ name: z.string().trim().min(3).max(60), description: z.string().trim().max(200).optional(), permissions: z.array(z.enum(ALL_PERMISSIONS)).max(ALL_PERMISSIONS.length) });

platformRouter.post(
  '/roles',
  can('roles.manage'),
  validate(roleBody.extend({ key: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{2,40}$/, 'Lowercase letters, digits and _ only') })),
  asyncHandler(async (req, res) => {
    if (SYSTEM_ROLES.some((r) => r.key === req.body.key) || (await Role.exists({ key: req.body.key }))) throw ApiError.conflict('A role with this key exists');
    await Role.create({ ...req.body, system: false });
    invalidateRoleCache();
    created(res, { key: req.body.key });
  }),
);

platformRouter.patch(
  '/roles/:key',
  can('roles.manage'),
  validate(roleBody.partial()),
  asyncHandler(async (req, res) => {
    const { key } = req.params;
    if (key === 'super_admin') throw ApiError.badRequest('The super admin role always has every permission');
    const sys = SYSTEM_ROLES.find((r) => r.key === key);
    if (!sys && !(await Role.exists({ key }))) throw ApiError.notFound('Role not found');
    await Role.updateOne({ key }, { $set: { ...req.body, ...(sys ? { name: sys.name, system: true } : {}) }, $setOnInsert: { key } }, { upsert: true });
    invalidateRoleCache();
    ok(res, { updated: true, permissions: await permissionsFor(key) });
  }),
);

platformRouter.delete(
  '/roles/:key',
  can('roles.manage'),
  asyncHandler(async (req, res) => {
    const { key } = req.params;
    if (SYSTEM_ROLES.some((r) => r.key === key)) throw ApiError.badRequest('System roles cannot be deleted');
    if (await User.exists({ 'staff.roleKey': key })) throw ApiError.badRequest('Reassign staff using this role first');
    await Role.deleteOne({ key });
    invalidateRoleCache();
    ok(res, { deleted: true });
  }),
);

// =============================================================== Audit logs

platformRouter.get(
  '/audit-logs',
  can('audit.view'),
  validate(pageQ.extend({ action: z.string().max(80).optional(), entity: z.string().max(40).optional(), outcome: z.enum(['success', 'failure']).optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { q, action, entity, outcome, from, to } = req.validatedQuery;
    const p = parsePagination(req.validatedQuery, { defaultLimit: 50 });
    const filter = {};
    if (action) filter.action = new RegExp(`^${escapeRegex(action)}`);
    if (entity) filter.entity = entity;
    if (outcome) filter.outcome = outcome;
    if (from || to) filter.createdAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
    if (q) filter.$or = [{ actorEmail: new RegExp(escapeRegex(q), 'i') }, { summary: new RegExp(escapeRegex(q), 'i') }, { entityId: q }];
    const [items, total] = await Promise.all([AuditLog.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(), AuditLog.countDocuments(filter)]);
    ok(res, items, pageMeta(p, total));
  }),
);

// =============================================================== Categories & brands

platformRouter.get(
  '/categories',
  can('catalog.view'),
  asyncHandler(async (_req, res) => {
    const [cats, counts, subCounts] = await Promise.all([
      Category.find({}).sort({ level: 1, sortOrder: 1, name: 1 }).lean(),
      Product.aggregate([{ $match: { status: { $ne: 'archived' } } }, { $group: { _id: '$categoryId', n: { $sum: 1 } } }]),
      Product.aggregate([{ $match: { status: { $ne: 'archived' }, subcategoryId: { $ne: null } } }, { $group: { _id: '$subcategoryId', n: { $sum: 1 } } }]),
    ]);
    const childCounts = await Product.aggregate([{ $match: { status: { $ne: 'archived' }, childCategoryId: { $ne: null } } }, { $group: { _id: '$childCategoryId', n: { $sum: 1 } } }]);
    const cMap = new Map([...counts, ...subCounts, ...childCounts].map((c) => [String(c._id), c.n]));
    const node = (c) => ({ ...c, productCount: cMap.get(String(c._id)) || 0, children: cats.filter((x) => String(x.parentId) === String(c._id)).map(node) });
    const tops = cats.filter((c) => !c.parentId).map(node);
    ok(res, tops);
  }),
);

const categoryBody = z.object({
  name: text(80).min(2),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,90}$/, 'Lowercase letters, digits and - only').optional(),
  parentId: objectId.nullable().optional(),
  description: text(400).optional(),
  image: imageField.optional(),
  icon: text(40).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
  showInNav: z.boolean().optional(),
  showcase: z.boolean().optional(),
});

async function uniqueCategorySlug(slug, excludeId) {
  if (await Category.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) throw ApiError.conflict(`The slug "${slug}" is already used`);
}

platformRouter.post(
  '/categories',
  can('catalog.manage'),
  validate(categoryBody),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const slug = b.slug || slugify(b.name);
    await uniqueCategorySlug(slug);
    let level = 0;
    if (b.parentId) {
      const parent = await Category.findById(b.parentId).lean();
      if (!parent || (parent.level ?? (parent.parentId ? 1 : 0)) >= 2) throw ApiError.badRequest('Categories go three levels deep: main → sub → child');
      level = (parent.level ?? (parent.parentId ? 1 : 0)) + 1;
    }
    const doc = await Category.create({ ...b, slug, level, parentId: b.parentId || null });
    created(res, doc);
  }),
);

platformRouter.patch(
  '/categories/:id',
  can('catalog.manage'),
  validate(categoryBody.partial().omit({ parentId: true })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    if (req.body.slug) await uniqueCategorySlug(req.body.slug, req.params.id);
    const doc = await Category.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('Category not found');
    ok(res, doc);
  }),
);

platformRouter.post(
  '/categories/reorder',
  can('catalog.manage'),
  validate(z.object({ order: z.array(z.object({ id: objectId, sortOrder: z.number().int().min(0).max(999) })).max(200) })),
  asyncHandler(async (req, res) => {
    await Category.bulkWrite(req.body.order.map((o) => ({ updateOne: { filter: { _id: o.id }, update: { $set: { sortOrder: o.sortOrder } } } })));
    ok(res, { reordered: req.body.order.length });
  }),
);

platformRouter.delete(
  '/categories/:id',
  can('catalog.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const [children, products] = await Promise.all([Category.countDocuments({ parentId: req.params.id }), Product.countDocuments({ $or: [{ categoryId: req.params.id }, { subcategoryId: req.params.id }, { childCategoryId: req.params.id }], status: { $ne: 'archived' } })]);
    if (children || products) throw ApiError.badRequest(`Cannot delete: ${products} products and ${children} sub-categories use it. Hide it instead.`);
    await Category.deleteOne({ _id: req.params.id });
    ok(res, { deleted: true });
  }),
);

platformRouter.get(
  '/brands',
  can('catalog.view'),
  validate(pageQ, 'query'),
  asyncHandler(async (req, res) => {
    const filter = req.validatedQuery.q ? { name: new RegExp(escapeRegex(req.validatedQuery.q), 'i') } : {};
    const brands = await Brand.find(filter).sort({ name: 1 }).populate('sellerId', 'publicName').lean();
    ok(res, brands);
  }),
);

const brandBody = z.object({ name: text(120).min(2), sellerId: objectId.nullable().optional(), logo: imageField.optional(), description: text(2000).optional(), accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), isFeatured: z.boolean().optional(), status: z.enum(['active', 'hidden']).optional() });

platformRouter.post(
  '/brands',
  can('catalog.manage'),
  validate(brandBody),
  asyncHandler(async (req, res) => {
    const slug = slugify(req.body.name);
    if (await Brand.exists({ slug })) throw ApiError.conflict('A brand with this name exists');
    created(res, await Brand.create({ ...req.body, slug }));
  }),
);

platformRouter.patch(
  '/brands/:id',
  can('catalog.manage'),
  validate(brandBody.partial()),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await Brand.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('Brand not found');
    ok(res, doc);
  }),
);

// =============================================================== Plans

const planBody = z.object({
  name: text(60).min(2),
  audience: z.enum(['all', 'buyer', 'seller', 'logistics', 'provider']).default('seller'),
  isDefault: z.boolean().default(false),
  tagline: text(120).optional(),
  price: z.coerce.number().min(0).max(10_000_000),
  taxPercent: z.coerce.number().min(0).max(28).default(18),
  durationDays: z.coerce.number().int().min(1).max(1825),
  trialDays: z.coerce.number().int().min(0).max(90).default(0),
  leadQuota: z.object({ quantity: z.coerce.number().int().min(0).max(100_000), period: z.enum(['week', 'month', 'term']) }).optional(),
  freeLeads: z.coerce.number().int().min(0).max(100000).default(0),
  listingLimit: z.coerce.number().int().min(0).max(100_000).optional(),
  features: z.array(text(120).min(1)).max(20).default([]),
  highlighted: z.boolean().default(false),
  isProvisional: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(99).default(0),
  isActive: z.boolean().default(true),
});

const toPlan = ({ price, ...b }) => ({ ...b, ...(price !== undefined ? { priceMinor: Math.round(price * 100) } : {}) });
// PATCH must preserve omitted values. Zod defaults inside partial objects still apply.
const planPatchBody = z.object(Object.fromEntries(Object.entries(planBody.shape).map(([key, field]) => [key, (field instanceof z.ZodDefault ? field.removeDefault() : field).optional()]))).strict();

platformRouter.get('/plans', can('plans.view', 'plans.manage'), asyncHandler(async (_req, res) => ok(res, await Plan.find({}).sort({ audience: 1, sortOrder: 1 }).lean())));

platformRouter.post(
  '/plans',
  can('plans.manage'),
  validate(planBody),
  asyncHandler(async (req, res) => {
    const slug = slugify(req.body.name);
    if (await Plan.exists({ slug })) throw ApiError.conflict('A plan with this name exists');
    if (req.body.isDefault && req.body.price > 0) throw ApiError.badRequest('Only a free plan can be the automatic default');
    if ((req.body.leadQuota?.quantity || 0) + req.body.freeLeads > 100000) throw ApiError.badRequest('Total lead allowance cannot exceed 100,000');
    if (req.body.isDefault && req.body.isActive) await Plan.updateMany({ audience: req.body.audience, isDefault: true }, { isDefault: false });
    created(res, await Plan.create({ ...toPlan(req.body), slug }));
  }),
);

platformRouter.patch(
  '/plans/:id',
  can('plans.manage'),
  validate(planPatchBody),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const existing = await Plan.findById(req.params.id).lean();
    if (!existing) throw ApiError.notFound('Plan not found');
    const combined = { ...existing, ...toPlan(req.body) };
    if ((combined.leadQuota?.quantity || 0) + (combined.freeLeads || 0) > 100000) throw ApiError.badRequest('Total lead allowance cannot exceed 100,000');
    if (combined.isDefault && combined.priceMinor > 0) throw ApiError.badRequest('Only a free plan can be the automatic default');
    if (combined.isDefault && combined.isActive) await Plan.updateMany({ _id: { $ne: existing._id }, audience: combined.audience, isDefault: true }, { isDefault: false });
    const doc = await Plan.findByIdAndUpdate(req.params.id, { $set: toPlan(req.body) }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('Plan not found');
    ok(res, doc);
  }),
);

// =============================================================== CMS: homepage (draft → publish), site, pages, FAQs

const iconText = z.object({ icon: text(40).optional(), title: text(80).optional(), text: text(200).optional() });
const homeBody = z.object({
  intro: z.object({ title: text(120), highlight: text(60).optional(), subtitle: text(300).optional() }),
  trust: z.array(iconText).max(8).default([]),
  showcaseSections: z.array(z.object({ title: text(100), subtitle: text(200).optional(), categorySlugs: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(12) })).max(6).default([]),
  regions: z.object({ title: text(100), subtitle: text(200).optional() }).optional(),
  steps: z.object({ title: text(100), subtitle: text(200).optional(), items: z.array(iconText).max(6) }).optional(),
  rfq: z.object({ titleLines: z.array(text(80)).max(3), benefits: z.array(iconText).max(6) }).optional(),
});

platformRouter.get(
  '/cms/homepage',
  can('cms.manage'),
  asyncHandler(async (_req, res) => {
    const [published, draft, revisions] = await Promise.all([getSetting('home'), getSetting('home.draft', null), CmsRevision.find({ docType: 'setting', docKey: 'home' }).sort({ version: -1 }).limit(20).select('version note authorEmail createdAt').lean()]);
    ok(res, { published, draft, revisions });
  }),
);

platformRouter.put(
  '/cms/homepage/draft',
  can('cms.manage'),
  validate(homeBody),
  asyncHandler(async (req, res) => {
    await Setting.updateOne({ key: 'home.draft' }, { $set: { value: req.body } }, { upsert: true });
    ok(res, { saved: true });
  }),
);

platformRouter.post(
  '/cms/homepage/publish',
  can('cms.manage'),
  validate(z.object({ note: text(200).optional() })),
  asyncHandler(async (req, res) => {
    const draft = await getSetting('home.draft', null);
    if (!draft) throw ApiError.badRequest('Nothing to publish — save a draft first');
    const version = await saveVersioned(req, 'home', homeBody.parse(draft), req.body.note || 'Published homepage');
    await Setting.deleteOne({ key: 'home.draft' });
    ok(res, { published: true, version });
  }),
);

platformRouter.post(
  '/cms/revisions/:id/restore',
  can('cms.manage', 'mobile.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const rev = await CmsRevision.findById(req.params.id).lean();
    if (!rev) throw ApiError.notFound('Revision not found');
    if (rev.docKey === 'mobile' && !req.admin.permissions.includes('mobile.manage')) throw ApiError.forbidden();
    if (rev.docKey !== 'mobile' && !req.admin.permissions.includes('cms.manage')) throw ApiError.forbidden();
    const version = await saveVersioned(req, rev.docKey, rev.data, `Restored version ${rev.version}`);
    ok(res, { restored: true, version });
  }),
);

const siteBody = z.object({
  name: text(60),
  tagline: text(120).optional(),
  about: text(600).optional(),
  contact: z.object({ email: z.union([z.literal(''), z.string().email()]).optional(), phone: text(20).optional(), whatsapp: text(20).optional(), hours: text(80).optional(), address: text(300).optional() }),
  social: z.object({ facebook: linkField.optional(), instagram: linkField.optional(), linkedin: linkField.optional(), youtube: linkField.optional(), x: linkField.optional() }).optional(),
  footerLinks: z.record(z.string(), z.array(z.object({ label: text(60), href: linkField }))).optional(),
  announcement: z.object({ enabled: z.boolean(), text: text(200), link: linkField.optional() }).optional(),
});

platformRouter.get('/cms/site', can('cms.manage'), asyncHandler(async (_req, res) => ok(res, await getSetting('site'))));
platformRouter.put(
  '/cms/site',
  can('cms.manage'),
  validate(siteBody),
  asyncHandler(async (req, res) => ok(res, { version: await saveVersioned(req, 'site', req.body, 'Site settings') })),
);

const pageBody = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,60}$/),
  title: text(120).min(2),
  summary: text(300).optional(),
  sections: z.array(z.object({ heading: text(120).optional(), body: text(8000) })).max(40),
  seo: z.object({ title: text(70).optional(), description: text(160).optional() }).optional(),
  isPublished: z.boolean().default(true),
});

platformRouter.get('/cms/pages', can('cms.manage'), asyncHandler(async (_req, res) => ok(res, await CmsPage.find({}).sort({ slug: 1 }).lean())));
platformRouter.post(
  '/cms/pages',
  can('cms.manage'),
  validate(pageBody),
  asyncHandler(async (req, res) => {
    if (await CmsPage.exists({ slug: req.body.slug })) throw ApiError.conflict('A page with this slug exists');
    created(res, await CmsPage.create(req.body));
  }),
);
platformRouter.patch(
  '/cms/pages/:id',
  can('cms.manage'),
  validate(pageBody.partial()),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const before = await CmsPage.findById(req.params.id).lean();
    if (!before) throw ApiError.notFound('Page not found');
    const last = await CmsRevision.findOne({ docType: 'page', docKey: before.slug }).sort({ version: -1 }).lean();
    await CmsRevision.create({ docType: 'page', docKey: before.slug, version: (last?.version || 0) + 1, data: before, note: 'Before edit', authorId: req.admin.user._id, authorEmail: req.admin.user.email });
    ok(res, await CmsPage.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean());
  }),
);
platformRouter.delete(
  '/cms/pages/:id',
  can('cms.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const page = await CmsPage.findById(req.params.id).lean();
    if (['privacy', 'terms'].includes(page?.slug)) throw ApiError.badRequest('Privacy and terms pages are required for the app stores; unpublish edits instead');
    await CmsPage.deleteOne({ _id: req.params.id });
    ok(res, { deleted: true });
  }),
);

const faqBody = z.object({ question: text(300).min(5), answer: text(3000).min(5), group: text(40).default('General'), sortOrder: z.coerce.number().int().min(0).max(999).default(0), isActive: z.boolean().default(true) });
platformRouter.get('/cms/faqs', can('cms.manage'), asyncHandler(async (_req, res) => ok(res, await Faq.find({}).sort({ group: 1, sortOrder: 1 }).lean())));
platformRouter.post('/cms/faqs', can('cms.manage'), validate(faqBody), asyncHandler(async (req, res) => created(res, await Faq.create(req.body))));
platformRouter.patch(
  '/cms/faqs/:id',
  can('cms.manage'),
  validate(faqBody.partial()),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await Faq.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('FAQ not found');
    ok(res, doc);
  }),
);
platformRouter.delete('/cms/faqs/:id', can('cms.manage'), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  await Faq.deleteOne({ _id: req.params.id });
  ok(res, { deleted: true });
}));

// =============================================================== Banners

const bannerBody = z.object({
  placement: z.enum(BANNER_PLACEMENTS),
  eyebrow: text(60).optional(),
  title: text(140).min(2),
  subtitle: text(240).optional(),
  ctaLabel: text(40).optional(),
  ctaHref: linkField.optional(),
  image: imageField.optional(),
  imageAlt: text(160).optional(),
  poster: z.boolean().optional(),
  theme: z.enum(['navy', 'orange', 'cream', 'blue', 'green', 'dark']).default('navy'),
  metrics: z.array(z.object({ value: text(20), label: text(40) })).max(4).default([]),
  sortOrder: z.coerce.number().int().min(0).max(99).default(0),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  /** false = draft (not shown on web/app). */
  isActive: z.boolean().default(false),
});

platformRouter.get('/banners', can('banners.manage'), asyncHandler(async (_req, res) => ok(res, await Banner.find({}).sort({ placement: 1, sortOrder: 1, updatedAt: -1 }).lean())));
platformRouter.post('/banners', can('banners.manage'), validate(bannerBody), asyncHandler(async (req, res) => created(res, await Banner.create(req.body))));
platformRouter.patch(
  '/banners/:id',
  can('banners.manage'),
  validate(bannerBody.partial()),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await Banner.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.notFound('Banner not found');
    ok(res, doc);
  }),
);
platformRouter.delete('/banners/:id', can('banners.manage'), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  await Banner.deleteOne({ _id: req.params.id });
  ok(res, { deleted: true });
}));

// =============================================================== Media library

platformRouter.get(
  '/media',
  can('media.manage', 'banners.manage', 'cms.manage', 'catalog.manage'),
  validate(pageQ, 'query'),
  asyncHandler(async (req, res) => {
    const p = parsePagination(req.validatedQuery, { defaultLimit: 40 });
    const filter = req.validatedQuery.q ? { $or: [{ alt: new RegExp(escapeRegex(req.validatedQuery.q), 'i') }, { tags: req.validatedQuery.q }] } : {};
    const [items, total] = await Promise.all([MediaAsset.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(), MediaAsset.countDocuments(filter)]);
    ok(res, items, pageMeta(p, total));
  }),
);

platformRouter.post(
  '/media',
  can('media.manage', 'banners.manage', 'cms.manage', 'catalog.manage'),
  imageUpload.array('images', 6),
  asyncHandler(async (req, res) => {
    if (!req.files?.length) throw ApiError.badRequest('Attach at least one image');
    const assets = [];
    for (const f of req.files) {
      const url = await storeImage(f.buffer, { maxSize: 2400 });
      assets.push(await MediaAsset.create({ url, alt: String(req.body.alt || '').slice(0, 200), bytes: f.size, uploadedBy: req.admin.user._id, tags: String(req.body.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10) }));
    }
    created(res, assets);
  }),
);

platformRouter.patch(
  '/media/:id',
  can('media.manage', 'banners.manage', 'cms.manage'),
  validate(z.object({ alt: text(200).optional(), tags: z.array(text(40)).max(10).optional() })),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    ok(res, await MediaAsset.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean());
  }),
);

platformRouter.delete(
  '/media/:id',
  can('media.manage'),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const asset = await MediaAsset.findById(req.params.id).lean();
    if (!asset) throw ApiError.notFound('File not found');
    const inUse = (await Banner.exists({ image: asset.url })) || (await Product.exists({ 'images.url': asset.url })) || (await Category.exists({ image: asset.url }));
    if (inUse) throw ApiError.badRequest('This image is used by a banner, product or category. Replace it there first.');
    await MediaAsset.deleteOne({ _id: asset._id });
    if (asset.url.startsWith('/uploads/')) await unlink(join(uploadRoot, asset.url.replace('/uploads/', ''))).catch(() => {});
    ok(res, { deleted: true });
  }),
);

// =============================================================== Mobile app control centre

const versionRe = /^\d+\.\d+\.\d+$/;
const platformCfg = z.object({
  minVersion: z.string().regex(versionRe, 'Use x.y.z'),
  latestVersion: z.string().regex(versionRe, 'Use x.y.z'),
  storeUrl: z.union([z.literal(''), z.string().url().startsWith('https://')]),
  releaseNotes: text(600).optional(),
});
export const mobileConfigSchema = z.object({
  android: platformCfg,
  ios: platformCfg,
  maintenance: z.object({ enabled: z.boolean(), message: text(300) }),
  announcement: z.object({ enabled: z.boolean(), text: text(200), link: linkField.optional() }),
  featureFlags: z.record(z.string().regex(/^[a-z][a-zA-Z0-9_]{1,40}$/), z.boolean()).default({}),
  supportPhone: text(20).optional(),
  supportEmail: z.union([z.literal(''), z.string().email()]).optional(),
});


platformRouter.get(
  '/mobile/config',
  can('mobile.manage'),
  asyncHandler(async (_req, res) => {
    const [config, revisions, devices] = await Promise.all([
      getSetting('mobile', DEFAULT_MOBILE_CONFIG),
      CmsRevision.find({ docType: 'setting', docKey: 'mobile' }).sort({ version: -1 }).limit(15).select('version note authorEmail createdAt').lean(),
      DeviceToken.aggregate([{ $group: { _id: '$platform', n: { $sum: 1 } } }]),
    ]);
    ok(res, { config: { ...DEFAULT_MOBILE_CONFIG, ...config }, revisions, devices: Object.fromEntries(devices.map((d) => [d._id, d.n])) });
  }),
);

platformRouter.put(
  '/mobile/config',
  can('mobile.manage'),
  validate(mobileConfigSchema.extend({ note: text(200).optional() })),
  asyncHandler(async (req, res) => {
    const { note, ...config } = req.body;
    const cmp = (a, b) => a.split('.').map(Number).reduce((r, n, i) => r || n - b.split('.').map(Number)[i], 0);
    for (const p of ['android', 'ios']) if (cmp(config[p].minVersion, config[p].latestVersion) > 0) throw ApiError.badRequest(`${p}: minimum version cannot be higher than the latest version`);
    ok(res, { version: await saveVersioned(req, 'mobile', config, note || 'Mobile config') });
  }),
);

// =============================================================== Logo & branding

platformRouter.get('/branding', can('cms.manage'), asyncHandler(async (_req, res) => ok(res, brandingCache())));

platformRouter.post(
  '/branding/:kind',
  can('cms.manage'),
  imageUpload.array('images', 1),
  asyncHandler(async (req, res) => {
    if (!['logo', 'icon'].includes(req.params.kind)) throw ApiError.notFound('Unknown asset');
    if (!req.files?.length) throw ApiError.badRequest('Choose an image to upload');
    ok(res, await uploadBranding(req.params.kind, req.files[0].buffer));
  }),
);

platformRouter.delete(
  '/branding/:kind',
  can('cms.manage'),
  asyncHandler(async (req, res) => {
    if (!['logo', 'icon'].includes(req.params.kind)) throw ApiError.notFound('Unknown asset');
    ok(res, await resetBranding(req.params.kind));
  }),
);

// =============================================================== Form options (loan purposes, truck load types)

const formOption = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,60}$/, 'Key: 2–60 lowercase letters, numbers or dashes'),
  label: text(80).min(2, 'Enter a label'),
  link: z.string().trim().url('Enter a full link, e.g. https://partner.com').max(300).optional().or(z.literal('')),
});
const optionList = z.array(formOption).min(1, 'Keep at least one option').max(30).refine((l) => new Set(l.map((o) => o.key)).size === l.length, 'Each option needs a unique key');

platformRouter.get('/form-options', can('settings.manage'), asyncHandler(async (_req, res) => ok(res, await getFormOptions())));

platformRouter.put(
  '/form-options',
  can('settings.manage'),
  validate(z.object({ loanPurposes: optionList, loadTypes: optionList })),
  asyncHandler(async (req, res) => {
    const clean = (l) => l.map(({ key, label, link }) => ({ key, label, ...(link ? { link } : {}) }));
    const value = { loanPurposes: clean(req.body.loanPurposes), loadTypes: clean(req.body.loadTypes) };
    ok(res, { version: await saveVersioned(req, 'formOptions', value, 'Form options'), ...value });
  }),
);

// =============================================================== Reports & export

const DATASETS = {
  users: { model: User, filter: { status: { $ne: 'deleted' } }, fields: ['name', 'email', 'phone', 'roles', 'status', 'createdAt'] },
  sellers: { model: SellerProfile, fields: ['publicName', 'legalName', 'businessType', 'city', 'state', 'verificationStatus', 'status', 'createdAt'] },
  products: { model: Product, fields: ['title', 'status', 'priceMinor', 'priceUnit', 'moq', 'moqUnit', 'location.city', 'location.state', 'views', 'createdAt'] },
  requirements: { model: BuyRequirement, fields: ['title', 'quantity', 'unit', 'city', 'state', 'contact.name', 'contact.phone', 'moderationStatus', 'status', 'createdAt'] },
  enquiries: { model: Enquiry, fields: ['contact.name', 'contact.phone', 'contact.email', 'quantity', 'status', 'message', 'createdAt'] },
  loans: { model: LoanEnquiry, fields: ['contact.name', 'contact.phone', 'purpose', 'amountMinor', 'city', 'state', 'status', 'createdAt'] },
  logistics: { model: TransportRequest, fields: ['contact.name', 'contact.phone', 'pickup.city', 'drop.city', 'loadType', 'quantity', 'status', 'quoteMinor', 'createdAt'] },
  contacts: { model: ContactRequest, fields: ['name', 'email', 'phone', 'topic', 'subject', 'status', 'createdAt'] },
};

platformRouter.get(
  '/reports/summary',
  can('reports.view'),
  validate(z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const { from, to } = req.validatedQuery;
    const range = from || to ? { createdAt: { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } } : {};
    const byStatus = (model, field = 'status') => model.aggregate([{ $match: range }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
    const [users, sellers, products, requirements, enquiries, loans, logistics, contacts] = await Promise.all([
      byStatus(User), byStatus(SellerProfile, 'verificationStatus'), byStatus(Product), byStatus(BuyRequirement, 'moderationStatus'), byStatus(Enquiry), byStatus(LoanEnquiry), byStatus(TransportRequest), byStatus(ContactRequest, 'topic'),
    ]);
    const shape = (arr) => Object.fromEntries(arr.map((x) => [x._id ?? 'unknown', x.n]));
    ok(res, { range: { from: from || null, to: to || null }, users: shape(users), sellers: shape(sellers), products: shape(products), requirements: shape(requirements), enquiries: shape(enquiries), loans: shape(loans), logistics: shape(logistics), contacts: shape(contacts) });
  }),
);

const csvCell = (v) => {
  if (v == null) return '';
  let s = Array.isArray(v) ? v.join('|') : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // spreadsheet formula injection guard
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const BOM = String.fromCharCode(0xfeff); // lets Excel detect UTF-8
const pick = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);

platformRouter.get(
  '/reports/export/:dataset',
  can('reports.export'),
  validate(z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() }), 'query'),
  asyncHandler(async (req, res) => {
    const ds = DATASETS[req.params.dataset];
    if (!ds) throw ApiError.notFound('Unknown dataset');
    const { from, to } = req.validatedQuery;
    const filter = { ...(ds.filter || {}), ...(from || to ? { createdAt: { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } } : {}) };
    const rows = await ds.model.find(filter).sort({ createdAt: -1 }).limit(50_000).lean();
    await audit(req, 'report.export', { entity: 'report', entityId: req.params.dataset, summary: `${rows.length} rows${from ? ` from ${from.toISOString().slice(0, 10)}` : ''}${to ? ` to ${to.toISOString().slice(0, 10)}` : ''}` });
    const lines = [ds.fields.join(','), ...rows.map((r) => ds.fields.map((f) => csvCell(pick(r, f))).join(','))];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="zorinmart-${req.params.dataset}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(BOM + lines.join('\n'));
  }),
);

// =============================================================== System health & policy

platformRouter.get(
  '/system/health',
  can('system.view'),
  asyncHandler(async (_req, res) => {
    const started = Date.now();
    await mongoose.connection.db.admin().ping();
    const dbLatencyMs = Date.now() - started;
    let disk;
    try {
      const s = await statfs(uploadRoot);
      disk = { freeGb: +((s.bavail * s.bsize) / 1e9).toFixed(1), totalGb: +((s.blocks * s.bsize) / 1e9).toFixed(1) };
    } catch {
      // statfs unavailable on this platform
    }
    const [mediaCount, auditFailures24h, activeAdminSessions] = await Promise.all([
      MediaAsset.countDocuments(),
      AuditLog.countDocuments({ outcome: 'failure', createdAt: { $gte: new Date(Date.now() - 24 * 3600_000) } }),
      AdminSession.countDocuments({ revokedAt: null, expiresAt: { $gt: new Date() } }),
    ]);
    const mem = process.memoryUsage();
    ok(res, {
      api: { status: 'ok', uptimeSeconds: Math.floor(process.uptime()), node: process.version, env: env.NODE_ENV, memoryMb: Math.round(mem.rss / 1e6) },
      database: { status: 'ok', latencyMs: dbLatencyMs, name: mongoose.connection.name },
      storage: { uploads: uploadRoot, disk, mediaCount },
      services: { sms: env.smsConfigured, email: env.emailConfigured, push: pushConfigured(), redis: env.REDIS_URL ? 'provisioned (not used by the app yet)' : 'not configured', payments: 'not integrated' },
      security: { activeAdminSessions, failedEvents24h: auditFailures24h, idleTimeoutMinutes: env.ADMIN_SESSION_IDLE_MINUTES, maxSessionHours: env.ADMIN_SESSION_MAX_HOURS, mfaRequired: env.ADMIN_MFA_REQUIRED },
      checkedAt: new Date(),
    });
  }),
);
