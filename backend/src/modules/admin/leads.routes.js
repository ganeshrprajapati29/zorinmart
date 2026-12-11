import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { audit, can } from '../../middleware/adminAuth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, created, escapeRegex, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { BuyRequirement, LEAD_CRM_STATUSES, LEAD_FOR, LEAD_SOURCES } from '../../models/BuyRequirement.js';
import { Category } from '../../models/Category.js';
import { User } from '../../models/User.js';
import { Plan } from '../../models/Content.js';
import { Subscription } from '../../models/Subscription.js';
import { contactMissing, leadExportWorkbook, leadFields, leadFingerprint, leadInput, leadTemplateWorkbook, prepareImport } from '../../services/leadImport.js';
import { deliverPendingOrders } from '../../services/facebookLeads.js';
import { leadAudienceFor } from '../../services/leadAccess.js';

export const adminLeadsRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 8 } });
const fileUpload = (req, res, next) => upload.single('file')(req, res, (err) => next(err instanceof multer.MulterError ? ApiError.badRequest('Upload one Excel or CSV file, up to 5 MB') : err));
const id24 = z.string().regex(/^[a-f\d]{24}$/i);
const listQuery = z.object({
  page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(100).optional(), q: z.string().trim().max(100).optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'spam']).or(z.literal('')).optional(),
  crmStatus: z.enum(LEAD_CRM_STATUSES).or(z.literal('')).optional(),
  leadSource: z.enum(LEAD_SOURCES).optional(),
  leadFor: z.enum(LEAD_FOR).optional(),
  categoryId: id24.or(z.literal('')).optional(),
  state: z.string().trim().max(60).optional(),
});
const sendXlsx = (res, name, buffer) => res.attachment(name).type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').set('Cache-Control', 'private, no-store').send(Buffer.from(buffer));

/** Filters shared by the list, the status summary and the Excel export. */
async function leadFilter(q, { withStatus = true } = {}) {
  const and = [];
  if (q.status) and.push({ moderationStatus: q.status });
  if (q.leadSource) and.push({ leadSource: q.leadSource });
  if (q.leadFor) and.push({ leadFor: q.leadFor });
  if (q.state) and.push({ state: new RegExp(`^${escapeRegex(q.state)}$`, 'i') });
  if (q.categoryId) {
    const ids = [q.categoryId, ...(await Category.find({ parentId: q.categoryId }).select('_id').lean()).map((c) => String(c._id))];
    and.push({ $or: [{ categoryId: { $in: ids } }, { categoryIds: { $in: ids } }] });
  }
  if (q.q) { const rx = new RegExp(escapeRegex(q.q), 'i'); and.push({ $or: [{ title: rx }, { 'contact.name': rx }, { 'contact.phone': rx }, { 'contact.email': rx }, { city: rx }, { message: rx }, { categoryOther: rx }] }); }
  if (withStatus && q.crmStatus) and.push(q.crmStatus === 'new' ? { crmStatus: { $in: ['new', null] } } : { crmStatus: q.crmStatus });
  return and.length ? { $and: and } : {};
}

/** Upload defaults: lead for, categories and source applied to rows that leave them empty. */
async function importDefaults(body) {
  const leadFor = LEAD_FOR.includes(body.leadFor) ? body.leadFor : '';
  const leadSource = LEAD_SOURCES.includes(body.leadSource) ? body.leadSource : '';
  const ids = String(body.categoryIds || '').split(',').map((s) => s.trim()).filter((s) => /^[a-f\d]{24}$/i.test(s)).slice(0, 12);
  const found = ids.length ? await Category.find({ _id: { $in: ids } }).select('_id').lean() : [];
  if (found.length !== ids.length) throw ApiError.badRequest('Choose valid categories');
  return { leadFor, leadSource, categoryIds: found.map((c) => String(c._id)) };
}

adminLeadsRouter.get('/leads/import-template', can('leads.moderate'), asyncHandler(async (req, res) => {
  if (req.query.format === 'csv') return res.attachment('lead-import-template.csv').type('text/csv').send('title,name,phone,email,categorySlug,quantity,unit,city,state,message,leadAudience,moderationStatus,status\r\n');
  const names = (await Category.find({ parentId: null, isActive: { $ne: false } }).sort({ sortOrder: 1, name: 1 }).select('name').lean()).map((c) => c.name);
  const facebook = req.query.format === 'facebook';
  sendXlsx(res, facebook ? 'zorinmart-facebook-lead-template.xlsx' : 'zorinmart-lead-template.xlsx', await leadTemplateWorkbook(names, facebook ? 'facebook' : 'mobile'));
}));

adminLeadsRouter.post('/leads/import', can('leads.moderate'), fileUpload, asyncHandler(async (req, res) => {
  const facebook = req.body.source === 'facebook';
  if (!req.file || !/\.(xlsx|csv|tsv|txt)$/i.test(req.file.originalname)) throw ApiError.badRequest('Upload an Excel (.xlsx) or CSV file, up to 5 MB. Old .xls files: open in Excel and Save As .xlsx.');
  if (!['preview', 'commit'].includes(req.body.mode)) throw ApiError.badRequest('Choose preview or commit');
  const batch = await prepareImport(req.file, { sell: facebook, defaults: await importDefaults(req.body) });
  const existing = await BuyRequirement.find({ importKey: { $in: batch.valid.map((row) => row.importKey) } }).select('importKey').lean();
  const known = new Set(existing.map((row) => row.importKey));
  const fresh = batch.valid.filter((row) => !known.has(row.importKey));
  const summary = { total: batch.total, valid: fresh.length, duplicates: batch.duplicates + known.size, invalid: batch.errors.length, errors: batch.errors.slice(0, 200), preview: fresh.slice(0, 10).map(({ importKey: _key, ...row }) => row) };
  if (req.body.mode === 'preview') return ok(res, summary);
  if (batch.errors.length && req.body.skipInvalid !== 'true') throw ApiError.badRequest('Fix invalid rows or explicitly choose to skip them', batch.errors.slice(0, 200));
  let inserted = 0;
  // Each upsert is idempotent and never overwrites an existing lead. The unique importKey
  // index also protects against two administrators importing the same file concurrently.
  for (const row of fresh) {
    try { const result = await BuyRequirement.updateOne({ importKey: row.importKey }, { $setOnInsert: row }, { upsert: true, runValidators: true }); inserted += result.upsertedCount; }
    catch (err) { if (err.code !== 11000) throw err; }
  }
  // New Facebook leads go straight to vendors with active lead packs.
  const delivery = facebook && inserted ? await deliverPendingOrders() : undefined;
  ok(res, { ...summary, inserted, duplicates: summary.duplicates + fresh.length - inserted, ...(delivery ? { delivery } : {}) });
}));

const populateLead = (q) => q.populate('categoryId', 'name slug').populate('categoryIds', 'name slug');

adminLeadsRouter.get('/leads', can('leads.view'), validate(listQuery, 'query'), asyncHandler(async (req, res) => {
  const q = req.validatedQuery;
  const p = parsePagination(q);
  const [filter, base] = await Promise.all([leadFilter(q), leadFilter(q, { withStatus: false })]);
  const [rows, total, byStatus] = await Promise.all([
    populateLead(BuyRequirement.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).select('-meta -importKey')).lean(),
    BuyRequirement.countDocuments(filter),
    BuyRequirement.aggregate([{ $match: base }, { $group: { _id: { $ifNull: ['$crmStatus', 'new'] }, n: { $sum: 1 } } }]),
  ]);
  res.set('Cache-Control', 'private, no-store');
  ok(res, rows, { ...pageMeta(p, total), counts: Object.fromEntries(LEAD_CRM_STATUSES.map((s) => [s, byStatus.find((b) => b._id === s)?.n || 0])) });
}));

adminLeadsRouter.get('/leads/export', can('leads.moderate'), validate(listQuery, 'query'), asyncHandler(async (req, res) => {
  const rows = await populateLead(BuyRequirement.find(await leadFilter(req.validatedQuery)).sort({ createdAt: -1 }).limit(10000).select('-meta -importKey')).lean();
  await audit(req, 'leads.export', { entity: 'lead', summary: `${rows.length} leads` });
  sendXlsx(res, `zorinmart-leads-${new Date().toISOString().slice(0, 10)}.xlsx`, await leadExportWorkbook(rows));
}));

async function saveLead(req, res) {
  if (contactMissing(req.body)) throw ApiError.badRequest('Enter a phone number or a page link');
  const ids = [...new Set([...(req.body.categoryIds || []), ...(req.body.categoryId ? [req.body.categoryId] : [])])];
  const cats = ids.length ? await Category.find({ _id: { $in: ids } }).select('name').lean() : [];
  if (cats.length !== ids.length) throw ApiError.badRequest('Choose a valid category');
  const names = ids.map((id) => cats.find((c) => String(c._id) === String(id))?.name).filter(Boolean);
  if (!req.params.id) return created(res, await BuyRequirement.create({ ...leadFields(req.body, names), importKey: leadFingerprint(req.body) }));
  assertObjectId(req.params.id);
  const fields = leadFields(req.body, names);
  const doc = await BuyRequirement.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Lead not found');
  if (doc.source === 'facebook') fields.source = 'facebook'; // editing keeps a Facebook-pack lead in its packs
  doc.set(fields); await doc.save(); ok(res, { id: doc._id });
}
adminLeadsRouter.post('/leads', can('leads.moderate'), validate(leadInput), asyncHandler(saveLead));
adminLeadsRouter.post('/leads/bulk', can('leads.moderate'), validate(z.object({ ids: z.array(id24).min(1).max(500), action: z.enum(['status', 'delete']), crmStatus: z.enum(LEAD_CRM_STATUSES).optional() }).strict()), asyncHandler(async (req, res) => {
  const { ids, action, crmStatus } = req.body;
  if (action === 'delete') return ok(res, { deleted: (await BuyRequirement.deleteMany({ _id: { $in: ids } })).deletedCount });
  if (!crmStatus) throw ApiError.badRequest('Choose a status');
  ok(res, { updated: (await BuyRequirement.updateMany({ _id: { $in: ids } }, { $set: { crmStatus } })).modifiedCount });
}));
adminLeadsRouter.patch('/leads/:id', can('leads.moderate'), validate(leadInput), asyncHandler(saveLead));
adminLeadsRouter.patch('/leads/:id/status', can('leads.moderate'), validate(z.object({ crmStatus: z.enum(LEAD_CRM_STATUSES) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const doc = await BuyRequirement.findByIdAndUpdate(req.params.id, { $set: { crmStatus: req.body.crmStatus } }, { returnDocument: 'after' }).select('_id crmStatus').lean();
  if (!doc) throw ApiError.notFound('Lead not found');
  ok(res, doc);
}));
adminLeadsRouter.delete('/leads/:id', can('leads.moderate'), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  if (!(await BuyRequirement.deleteOne({ _id: req.params.id })).deletedCount) throw ApiError.notFound('Lead not found');
  ok(res, { deleted: true });
}));

adminLeadsRouter.get('/memberships', can('subscriptions.manage'), validate(listQuery.omit({ status: true }), 'query'), asyncHandler(async (req, res) => {
  const p = parsePagination(req.validatedQuery);
  const filter = {};
  if (req.validatedQuery.q) { const rx = new RegExp(escapeRegex(req.validatedQuery.q), 'i'); filter.userId = { $in: (await User.find({ $or: [{ name: rx }, { email: rx }, { phone: rx }] }).select('_id').lean()).map((user) => user._id) }; }
  const [items, total] = await Promise.all([Subscription.find(filter).sort({ updatedAt: -1 }).skip(p.skip).limit(p.limit).select('-leadIds').populate('userId', 'name email phone roles').populate('planId', 'name audience leadQuota freeLeads isActive').lean(), Subscription.countDocuments(filter)]);
  ok(res, items, pageMeta(p, total));
}));
adminLeadsRouter.get('/membership-users', can('subscriptions.manage'), validate(listQuery.omit({ status: true }), 'query'), asyncHandler(async (req, res) => {
  const filter = { status: 'active' };
  if (req.validatedQuery.q) { const rx = new RegExp(escapeRegex(req.validatedQuery.q), 'i'); filter.$or = [{ name: rx }, { email: rx }, { phone: rx }]; }
  ok(res, await User.find(filter).select('name email phone roles').sort({ name: 1 }).limit(100).lean());
}));
adminLeadsRouter.post('/memberships', can('subscriptions.manage'), validate(z.object({ userId: z.string().regex(/^[a-f\d]{24}$/i), planId: z.string().regex(/^[a-f\d]{24}$/i), startedAt: z.string().datetime().optional(), expiresAt: z.string().datetime().optional(), note: z.string().trim().max(1000).default('') }).strict()), asyncHandler(async (req, res) => {
  const [user, plan] = await Promise.all([User.findOne({ _id: req.body.userId, status: 'active' }).lean(), Plan.findOne({ _id: req.body.planId, isActive: true }).lean()]);
  if (!user || !plan) throw ApiError.badRequest('Choose an active user and plan');
  if (plan.audience !== 'all' && plan.audience !== leadAudienceFor(user)) throw ApiError.badRequest('This plan does not match the member audience');
  const startedAt = req.body.startedAt ? new Date(req.body.startedAt) : new Date();
  const expiresAt = req.body.expiresAt ? new Date(req.body.expiresAt) : new Date(+startedAt + plan.durationDays * 86400000);
  if (expiresAt <= startedAt) throw ApiError.badRequest('Expiry must be after the start date');
  // Reassigning or renewing is an explicit administrator action and starts a new allowance.
  const result = await Subscription.findOneAndUpdate({ userId: user._id }, { $set: { planId: plan._id, origin: 'admin', status: 'active', startedAt, expiresAt, assignedBy: req.admin.user._id, note: req.body.note, periodKey: null, leadIds: [] }, $inc: { revision: 1 } }, { upsert: true, returnDocument: 'after', runValidators: true });
  ok(res, { id: result._id });
}));
adminLeadsRouter.delete('/memberships/:id', can('subscriptions.manage'), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const doc = await Subscription.findByIdAndUpdate(req.params.id, { $set: { status: 'cancelled' }, $inc: { revision: 1 } });
  if (!doc) throw ApiError.notFound('Membership not found');
  ok(res, { cancelled: true });
}));
