import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { can, staffRoleOf } from '../../middleware/adminAuth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, created, ok, slugify } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../../models/User.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { Category } from '../../models/Category.js';
import { Product } from '../../models/Product.js';
import { Brand } from '../../models/Brand.js';
import { BuyRequirement } from '../../models/BuyRequirement.js';
import { Enquiry } from '../../models/Enquiry.js';
import { ContactRequest, Plan } from '../../models/Content.js';
import { LoanEnquiry, TransportRequest } from '../../models/Engagement.js';
import { RefreshSession } from '../../models/Auth.js';
import { AdminSession } from '../../models/Admin.js';
import { VendorApplication, VENDOR_CATEGORIES, VENDOR_PLANS } from '../../models/VendorApplication.js';
import { getFormOptions } from '../../services/formOptions.js';
import { Subscription } from '../../models/Subscription.js';
import { ManualPayment } from '../../models/ManualPayment.js';
import { purgeUser } from '../../services/accounts.js';

export const recordsRouter = Router();
const text = (max = 160) => z.string().trim().max(max);
const phone = z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
const email = z.string().trim().toLowerCase().email();
const id = z.string().refine((v) => /^[a-f\d]{24}$/i.test(v), 'Choose a valid record');
const optional = (schema) => schema.or(z.literal('')).optional();
const contact = { 'contact.name': text(120).min(2), 'contact.phone': phone, 'contact.email': optional(email) };
// Explicit allowlists: these forms cannot change staff grants, ownership, verification,
// credentials, moderation or workflow status. Those use the existing dedicated APIs.
const resources = {
  'vendor-applications': { model: VendorApplication, permission: 'sellers.manage', externalDelete: true, fields: {
    category: z.enum(Object.keys(VENDOR_CATEGORIES)), 'company.name': text().min(2), 'company.brandName': text(120),
    'company.profile': text(3000), 'contactPerson.name': text(120).min(2), 'contactPerson.email': email, 'contactPerson.mobile': phone,
    'headOffice.city': text(80), 'headOffice.state': text(60), 'headOffice.address': text(400),
    plan: z.enum(Object.keys(VENDOR_PLANS)), notes: text(2000),
  } },
  users: { model: User, permission: 'users.manage', fields: {
    name: text(120).min(2), email: optional(email), phone: optional(phone),
    password: z.string().min(8).max(128).regex(/[A-Za-z]/).regex(/\d/).optional(),
  } },
  requirements: { model: BuyRequirement, permission: 'leads.moderate', fields: {
    ...contact, title: text().min(3), categoryId: optional(id), quantity: z.number().int().min(1),
    unit: text(40).min(1), budgetMinor: z.number().int().min(0).nullable().optional(), city: text(80), state: text(60), message: text(2000),
  }, refs: { categoryId: Category } },
  enquiries: { model: Enquiry, permission: 'leads.moderate', fields: {
    ...contact, sellerId: id, productId: optional(id), quantity: z.number().min(1).nullable().optional(), message: text(2000).min(3),
  }, refs: { sellerId: SellerProfile, productId: Product } },
  loans: { model: LoanEnquiry, permission: 'loans.manage', fields: {
    ...contact, purpose: text(60).min(1), amountMinor: z.number().int().min(0).nullable().optional(), businessName: text(),
    businessType: text(60), city: text(80), state: text(60), message: text(2000),
  } },
  logistics: { model: TransportRequest, permission: 'logistics.manage', fields: {
    ...contact, 'pickup.city': text(80).min(2), 'pickup.state': text(60).min(2),
    'drop.city': text(80).min(2), 'drop.state': text(60).min(2), loadType: text(60).min(1),
    quantity: text(120), vehicleType: text(60), preferredDate: optional(z.string().date()), message: text(2000),
  } },
  contacts: { model: ContactRequest, permission: 'support.manage', fields: {
    name: text(120).min(2), email, phone: optional(phone), subject: text(),
    topic: z.enum(['general', 'advertise', 'logistics', 'loans', 'services', 'support']), message: text(3000).min(3),
  } },
  sellers: { model: SellerProfile, permission: 'sellers.manage', editOnly: true, fields: {
    publicName: text().min(2), legalName: text().min(2), about: text(4000), city: text(80).min(2), state: text(60).min(2),
    businessType: z.enum(['manufacturer', 'oem', 'distributor', 'dealer', 'importer', 'trader', 'service']),
    gstin: optional(z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/)),
    yearEstablished: z.number().int().min(1900).max(new Date().getFullYear()).nullable().optional(),
    categoryIds: z.array(id).max(8).optional(),
  } },
  staff: { model: User, permission: 'staff.manage', editOnly: true, fields: {
    name: text(120).min(2), email,
  } },
};

async function protectUser(doc, deleting = false) {
  if (doc.staff?.roleKey || doc.roles.some((r) => ['admin', 'superadmin'].includes(r))) {
    throw ApiError.forbidden('Manage admin accounts from Staff');
  }
  if (deleting && await SellerProfile.exists({ userId: doc._id })) {
    throw ApiError.conflict('Manage or remove the linked seller profile first');
  }
}

for (const [resource, config] of Object.entries(resources)) {
  const schema = z.object(config.fields).strict();
  async function save(req, res, isNew) {
    if (!isNew) assertObjectId(req.params.id);
    const doc = isNew ? new config.model() : await config.model.findById(req.params.id).select(resource === 'sellers' ? '+gstin' : '');
    if (!doc) throw ApiError.notFound('Record not found');
    if (resource === 'users' && !isNew) await protectUser(doc);
    if (resource === 'staff') {
      if (!doc.staff?.roleKey && !staffRoleOf(doc)) throw ApiError.notFound('Staff member not found');
      if ((doc.staff?.roleKey === 'super_admin' || doc.roles.includes('superadmin')) && req.admin.role !== 'super_admin') throw ApiError.forbidden('Only a super admin can edit super admins');
    }
    const body = { ...req.body };
    if (resource === 'vendor-applications' && isNew) doc.reference = `GEK-V-${randomBytes(6).toString('hex').toUpperCase()}`;
    if (resource === 'users') {
      if (isNew && !body.password) throw ApiError.badRequest('A password is required for a new user');
      if (!body.email && !body.phone) throw ApiError.badRequest('Enter an email or mobile number');
      if (body.password) {
        if (!isNew) throw ApiError.badRequest('Use the password reset flow to change an existing password');
        doc.passwordHash = await bcrypt.hash(body.password, 12);
      }
      delete body.password;
    }
    for (const [key, model] of Object.entries(config.refs || {})) {
      if (body[key] && !await model.exists({ _id: body[key] })) throw ApiError.badRequest(`Invalid ${key}`);
    }
    if (resource === 'enquiries' && body.productId) {
      if (!await Product.exists({ _id: body.productId, sellerId: body.sellerId })) throw ApiError.badRequest('The product must belong to the selected seller');
    }
    if (['loans', 'logistics'].includes(resource)) {
      const key = resource === 'loans' ? 'purpose' : 'loadType';
      const options = await getFormOptions();
      if ((isNew || body[key] !== doc.get(key)) && !options[resource === 'loans' ? 'loanPurposes' : 'loadTypes'].some((o) => o.key === body[key])) throw ApiError.badRequest(`Choose a valid ${key}`);
    }
    if (resource === 'sellers') {
      body.stateSlug = slugify(body.state);
      if ('gstin' in body && body.gstin !== (doc.gstin || '')) doc.verificationStatus = body.gstin ? 'pending' : 'unsubmitted';
      if (body.categoryIds && await Category.countDocuments({ _id: { $in: body.categoryIds }, parentId: null }) !== body.categoryIds.length) throw ApiError.badRequest('Choose valid top-level categories');
    }
    if (['users', 'staff'].includes(resource)) {
      for (const key of ['email', 'phone']) {
        if (body[key] && body[key] !== doc.get(key) && await User.exists({ [key]: body[key], _id: { $ne: doc._id } })) {
          throw ApiError.conflict(key === 'email' ? 'This email is already used by another account' : 'This mobile number is already used by another account');
        }
      }
    }
    const identityChanged = ['users', 'staff'].includes(resource) && !isNew && ['email', 'phone'].some((key) => key in body && body[key] !== (doc.get(key) || ''));
    if (identityChanged) {
      if ('email' in body && body.email !== doc.email) doc.emailVerifiedAt = undefined;
      if ('phone' in body && body.phone !== doc.phone) doc.phoneVerifiedAt = undefined;
    }
    for (const [key, value] of Object.entries(body)) {
      const path = config.model.schema.path(key);
      doc.set(key, value === null || (value === '' && (path?.instance === 'ObjectId' || path?.instance === 'Date' || (resource === 'users' && ['email', 'phone'].includes(key)))) ? undefined : value);
    }
    await doc.save();
    if (identityChanged) await RefreshSession.updateMany({ userId: doc._id, revokedAt: null }, { revokedAt: new Date() });
    if (resource === 'sellers') await Product.updateMany({ sellerId: doc._id }, { $set: { location: { city: doc.city, state: doc.state, stateSlug: doc.stateSlug } } });
    // Return only the identifier, never a User document containing staff/security data.
    (isNew ? created : ok)(res, { id: doc._id, saved: true });
  }
  if (!config.editOnly) recordsRouter.post(`/records/${resource}`, can(config.permission), validate(schema), asyncHandler((req, res) => save(req, res, true)));
  recordsRouter.patch(`/records/${resource}/:id`, can(config.permission), validate(schema), asyncHandler((req, res) => save(req, res, false)));
  if (!config.editOnly && !config.externalDelete) recordsRouter.delete(`/${resource}/:id`, can(config.permission), asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await config.model.findById(req.params.id);
    if (!doc) throw ApiError.notFound('Record not found');
    if (resource === 'users') {
      await protectUser(doc, true);
      // Permanent: the account and its data leave the database, so the email / mobile can register again.
      await purgeUser(doc);
    } else await doc.deleteOne();
    ok(res, { deleted: true });
  }));
}

recordsRouter.delete('/staff/:id', can('staff.manage'), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  if (String(req.admin.user._id) === req.params.id) throw ApiError.badRequest('You cannot remove your own staff access');
  const doc = await User.findById(req.params.id);
  if (!doc || (!doc.staff?.roleKey && !staffRoleOf(doc))) throw ApiError.notFound('Staff member not found');
  if (doc.staff?.roleKey === 'super_admin' || doc.roles.includes('superadmin')) {
    if (req.admin.role !== 'super_admin') throw ApiError.forbidden('Only a super admin can remove super admins');
    const others = await User.exists({ _id: { $ne: doc._id }, status: 'active', $or: [{ 'staff.roleKey': 'super_admin', 'staff.status': 'active' }, { roles: 'superadmin' }] });
    if (!others) throw ApiError.badRequest('Keep at least one active super admin');
  }
  doc.staff = undefined;
  doc.roles = doc.roles.filter((r) => !['admin', 'superadmin'].includes(r));
  if (!doc.roles.length) doc.roles = ['buyer'];
  await doc.save();
  await AdminSession.updateMany({ userId: doc._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: 'staff_removed' });
  await RefreshSession.updateMany({ userId: doc._id, revokedAt: null }, { revokedAt: new Date() });
  ok(res, { deleted: true });
}));

recordsRouter.patch('/enquiries/:id', can('leads.moderate'), validate(z.object({ status: z.enum(['new', 'read', 'replied', 'quoted', 'closed', 'spam']) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const doc = await Enquiry.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after', runValidators: true });
  if (!doc) throw ApiError.notFound('Enquiry not found');
  ok(res, { updated: true });
}));

for (const [resource, model, permission] of [['brands', Brand, 'catalog.manage'], ['plans', Plan, 'plans.manage']]) {
  recordsRouter.delete(`/${resource}/:id`, can(permission), asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    if (!await model.exists({ _id: req.params.id })) throw ApiError.notFound('Record not found');
    if (resource === 'plans' && await Subscription.exists({ planId: req.params.id })) throw ApiError.conflict('This plan has members. Hide it instead of deleting their plan history.');
    if (resource === 'plans' && await ManualPayment.exists({ planId: req.params.id })) throw ApiError.conflict('This plan has payment history. Hide it instead of deleting it.');
    if (resource === 'brands' && (await Product.exists({ brandId: req.params.id }) || await SellerProfile.exists({ brandIds: req.params.id }))) throw ApiError.conflict('Unlink this brand from products and sellers before deleting it');
    await model.deleteOne({ _id: req.params.id });
    ok(res, { deleted: true });
  }));
}
