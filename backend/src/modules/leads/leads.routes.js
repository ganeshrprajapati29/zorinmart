import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, created, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { LeadOrder } from '../../models/LeadOrder.js';
import { cancelLeadOrder, createLeadOrder, deliverLeads, getFbSettings, orderInput, orderView, publicOffer, submitInput, submitLeadPayment } from '../../services/facebookLeads.js';
import { leadAudienceFor, leadsFor, membershipStatus, unlockLead } from '../../services/leadAccess.js';

export const leadsRouter = Router();
leadsRouter.use(['/leads', '/membership'], authenticate);
leadsRouter.get('/membership', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  ok(res, await membershipStatus(req.user));
}));
leadsRouter.get('/leads', validate(z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(50).optional(), view: z.enum(['all', 'unlocked']).optional(), categoryId: z.string().regex(/^[a-f\d]{24}$/i).optional() }), 'query'), asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const pagination = parsePagination(req.validatedQuery);
  const result = await leadsFor(req.user, new Date(), pagination, req.validatedQuery.view || 'all', req.validatedQuery.categoryId || '');
  ok(res, result.items, { ...pageMeta(pagination, result.total), membership: result.membership });
}));
/** Buy one lead: reveals the customer's name and number, uses 1 lead from the plan allowance. */
leadsRouter.post('/leads/:id/unlock', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  res.set('Cache-Control', 'private, no-store');
  const lead = await unlockLead(req.user, req.params.id);
  ok(res, { lead, membership: await membershipStatus(req.user) });
}));

// ---------------- Buy Facebook leads (vendors) ----------------
leadsRouter.use(['/lead-packs', '/lead-orders'], authenticate);
const vendorOnly = (req) => {
  if (leadAudienceFor(req.user) === 'buyer') throw ApiError.forbidden('Register as a vendor to buy Facebook leads');
};
leadsRouter.get('/lead-packs', asyncHandler(async (_req, res) => ok(res, await publicOffer())));
leadsRouter.get('/lead-orders', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const orders = await LeadOrder.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  const settings = await getFbSettings();
  const fresh = await Promise.all(orders.map((o) => (o.status === 'active' ? deliverLeads(o, settings) : o)));
  ok(res, await Promise.all(fresh.map((o) => orderView(o))));
}));
leadsRouter.post('/lead-orders', validate(orderInput), asyncHandler(async (req, res) => {
  vendorOnly(req);
  created(res, await orderView(await createLeadOrder(req.user, req.body), { includeQr: true }));
}));
leadsRouter.get('/lead-orders/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  res.set('Cache-Control', 'private, no-store');
  let order = await LeadOrder.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!order) throw ApiError.notFound('Order not found');
  if (order.status === 'active') order = await deliverLeads(order);
  ok(res, await orderView(order, { includeQr: true, withLeads: true }));
}));
leadsRouter.post('/lead-orders/:id/submit', validate(submitInput), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await orderView(await submitLeadPayment(req.user._id, req.params.id, req.body)));
}));
leadsRouter.post('/lead-orders/:id/cancel', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await orderView(await cancelLeadOrder(req.user._id, req.params.id)));
}));
