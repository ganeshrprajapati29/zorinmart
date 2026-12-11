import { Router } from 'express';
import { z } from 'zod';
import { OperationsRecord } from '../../models/OperationsRecord.js';
import { can } from '../../middleware/adminAuth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, created, escapeRegex, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';

export const operationsRouter = Router();
const modules = {
  quotations: { title: 'Quotations', permission: 'quotations.manage', statuses: ['draft', 'sent', 'accepted', 'rejected', 'expired'], money: true, fields: ['Items', 'Valid until', 'Seller reference'], description: 'Create and maintain quotations, item details and agreed amounts.' },
  orders: { title: 'Orders', permission: 'orders.manage', statuses: ['draft', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'], money: true, fields: ['Items', 'Delivery address', 'Tracking reference'], description: 'Manage orders entered by your team and track fulfilment.' },
  payments: { title: 'Payment records', permission: 'payments.manage', statuses: ['pending', 'received', 'failed', 'refunded'], money: true, fields: ['Order reference', 'Payment method', 'Transaction reference'], description: 'Record and reconcile payments received outside this console. Saving an entry does not collect or refund money.' },
  refunds: { title: 'Refund records', permission: 'refunds.manage', statuses: ['requested', 'approved', 'rejected', 'processed'], money: true, fields: ['Payment reference', 'Reason', 'Transaction reference'], description: 'Track refund requests and record refunds processed outside this console.' },
  subscriptions: { title: 'Subscriptions', permission: 'subscriptions.manage', statuses: ['trial', 'active', 'expired', 'cancelled'], money: true, fields: ['Plan reference', 'Start date', 'End date'], description: 'Maintain manually assigned subscription records and renewal dates.' },
  'dealer-network': { title: 'Dealer network', permission: 'network.manage', statuses: ['prospect', 'active', 'suspended', 'closed'], fields: ['OEM / seller reference', 'Territory', 'Contact phone'], description: 'Maintain dealer relationships, territories and contact details.' },
  ads: { title: 'Ads & promotions', permission: 'promotions.manage', statuses: ['draft', 'scheduled', 'active', 'paused', 'completed'], money: true, fields: ['Placement', 'Start date', 'End date', 'Destination URL'], description: 'Manage promotion bookings and budgets. Publish website artwork from Banners.' },
  disputes: { title: 'Disputes', permission: 'disputes.manage', statuses: ['open', 'investigating', 'resolved', 'closed'], fields: ['Related record reference', 'Assigned to', 'Resolution'], description: 'Track complaints, investigations and resolutions.' },
  campaigns: { title: 'Campaigns', permission: 'notifications.send', statuses: ['draft', 'planned', 'completed', 'cancelled'], fields: ['Audience', 'Planned date', 'Message'], description: 'Plan and manage campaigns. Send messages from Push notifications.' },
};
const short = z.string().trim().max(160);
const query = z.object({ q: z.string().trim().max(100).optional(), status: z.string().max(40).optional(), page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(100).optional() });

for (const [module, config] of Object.entries(modules)) {
  const body = z.object({
    title: short.min(2), reference: short.max(120).default(''), party: short.default(''),
    status: z.enum(config.statuses), amountMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
    notes: z.string().trim().max(4000).default(''),
    details: z.object(Object.fromEntries(config.fields.map((key) => [key, z.string().trim().max(2000).default('')]))).strict(),
  }).strict();
  const base = `/operations/${module}`;
  operationsRouter.get(base, can(config.permission), validate(query, 'query'), asyncHandler(async (req, res) => {
    const { q, status } = req.validatedQuery;
    if (status && !config.statuses.includes(status)) throw ApiError.badRequest('Invalid status');
    const filter = { module, ...(status ? { status } : {}) };
    if (q) { const rx = new RegExp(escapeRegex(q), 'i'); filter.$or = [{ title: rx }, { reference: rx }, { party: rx }, { notes: rx }]; }
    const p = parsePagination(req.validatedQuery);
    const [rows, total] = await Promise.all([OperationsRecord.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(), OperationsRecord.countDocuments(filter)]);
    ok(res, rows, { ...pageMeta(p, total), config });
  }));
  operationsRouter.post(base, can(config.permission), validate(body), asyncHandler(async (req, res) => {
    const doc = await OperationsRecord.create({ ...req.body, amountMinor: config.money ? req.body.amountMinor : undefined, module, createdBy: req.admin.user._id });
    created(res, { id: doc._id });
  }));
  operationsRouter.patch(`${base}/:id`, can(config.permission), validate(body), asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    const doc = await OperationsRecord.findOneAndUpdate({ _id: req.params.id, module }, { $set: { ...req.body, amountMinor: config.money ? req.body.amountMinor : null } }, { returnDocument: 'after', runValidators: true });
    if (!doc) throw ApiError.notFound('Record not found');
    ok(res, { id: doc._id });
  }));
  operationsRouter.delete(`${base}/:id`, can(config.permission), asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    if (!(await OperationsRecord.deleteOne({ _id: req.params.id, module })).deletedCount) throw ApiError.notFound('Record not found');
    ok(res, { deleted: true });
  }));
}
