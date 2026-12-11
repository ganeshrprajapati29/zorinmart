import { Router } from 'express';
import { z } from 'zod';
import { can } from '../../middleware/adminAuth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, escapeRegex, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { LeadOrder } from '../../models/LeadOrder.js';
import { BuyRequirement } from '../../models/BuyRequirement.js';
import { User } from '../../models/User.js';
import { approveLeadOrder, deliverPendingOrders, fbSettingsSchema, getFbSettings, orderView, publicOffer, rejectLeadOrder, saveFbSettings } from '../../services/facebookLeads.js';

/** Admin → Facebook leads: pack pricing, paid orders and delivery. Leads are imported from Admin → Leads. */
export const adminFacebookLeadsRouter = Router();

adminFacebookLeadsRouter.get('/facebook-leads/settings', can('leads.view', 'payments.manage'), asyncHandler(async (_req, res) => {
  const [settings, offer, total, unsold] = await Promise.all([
    getFbSettings(),
    publicOffer(),
    BuyRequirement.countDocuments({ source: 'facebook' }),
    BuyRequirement.countDocuments({ source: 'facebook', moderationStatus: 'approved', soldCount: 0 }),
  ]);
  ok(res, { settings, packs: offer.packs, stats: { facebookLeads: total, unsold } });
}));

adminFacebookLeadsRouter.put('/facebook-leads/settings', can('leads.moderate'), validate(fbSettingsSchema), asyncHandler(async (req, res) => {
  ok(res, await saveFbSettings(req.body));
}));

const listQuery = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(['awaiting_payment', 'payment_submitted', 'active', 'completed', 'rejected', 'cancelled']).or(z.literal('')).optional(),
  q: z.string().trim().max(100).optional(),
});

adminFacebookLeadsRouter.get('/facebook-leads/orders', can('leads.view', 'payments.manage'), validate(listQuery, 'query'), asyncHandler(async (req, res) => {
  const p = parsePagination(req.validatedQuery);
  const filter = {};
  if (req.validatedQuery.status) filter.status = req.validatedQuery.status;
  if (req.validatedQuery.q) {
    const rx = new RegExp(escapeRegex(req.validatedQuery.q), 'i');
    const users = await User.find({ $or: [{ name: rx }, { email: rx }, { phone: rx }] }).select('_id').limit(200).lean();
    filter.$or = [{ reference: rx }, { 'payment.utr': rx }, { userId: { $in: users.map((u) => u._id) } }];
  }
  const [rows, total, byStatus] = await Promise.all([
    LeadOrder.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('userId', 'name email phone').populate('categoryIds', 'name').lean(),
    LeadOrder.countDocuments(filter),
    LeadOrder.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  res.set('Cache-Control', 'private, no-store');
  ok(res, await Promise.all(rows.map((o) => orderView(o))), { ...pageMeta(p, total), counts: Object.fromEntries(byStatus.map((s) => [s._id, s.n])) });
}));

adminFacebookLeadsRouter.get('/facebook-leads/orders/:id', can('leads.view', 'payments.manage'), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const order = await LeadOrder.findById(req.params.id).populate('userId', 'name email phone').populate('categoryIds', 'name').lean();
  if (!order) throw ApiError.notFound('Order not found');
  ok(res, await orderView(order, { withLeads: true }));
}));

adminFacebookLeadsRouter.post('/facebook-leads/orders/:id/approve', can('payments.manage'), validate(z.object({ receivedAmount: z.coerce.number().positive().max(100000000), note: z.string().trim().max(1000).default('') }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await orderView(await approveLeadOrder(req.params.id, req.admin.user._id, req.body)));
}));

adminFacebookLeadsRouter.post('/facebook-leads/orders/:id/reject', can('payments.manage'), validate(z.object({ reason: z.string().trim().min(3).max(1000) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await orderView(await rejectLeadOrder(req.params.id, req.admin.user._id, req.body.reason)));
}));

adminFacebookLeadsRouter.post('/facebook-leads/deliver', can('leads.moderate'), asyncHandler(async (_req, res) => {
  ok(res, await deliverPendingOrders());
}));
