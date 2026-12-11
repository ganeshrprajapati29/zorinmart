import { Router } from 'express';
import { z } from 'zod';
import { can } from '../../middleware/adminAuth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, escapeRegex, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { ManualPayment } from '../../models/ManualPayment.js';
import { approvePayment, paymentView } from '../../services/manualPayments.js';

export const adminPaymentsRouter = Router();
adminPaymentsRouter.get('/payment-requests', can('payments.manage'), validate(z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(100).optional(), status: z.enum(['awaiting_payment', 'pending', 'approving', 'approved', 'rejected', 'expired']).or(z.literal('')).optional(), q: z.string().trim().max(100).optional() }), 'query'), asyncHandler(async (req, res) => {
  const p = parsePagination(req.validatedQuery); const filter = {};
  if (req.validatedQuery.status) filter.status = req.validatedQuery.status;
  if (req.validatedQuery.q) { const rx = new RegExp(escapeRegex(req.validatedQuery.q), 'i'); filter.$or = [{ reference: rx }, { utr: rx }, { transactionNumber: rx }, { 'plan.name': rx }, { payerName: rx }]; }
  const [rows, total] = await Promise.all([ManualPayment.find(filter).sort({ submittedAt: -1, createdAt: -1 }).skip(p.skip).limit(p.limit).select('-referenceKeys').populate('userId', 'name email phone').populate('reviewedBy', 'name email').lean(), ManualPayment.countDocuments(filter)]);
  res.set('Cache-Control', 'private, no-store'); ok(res, rows, pageMeta(p, total));
}));
adminPaymentsRouter.post('/payment-requests/:id/approve', can('payments.manage'), validate(z.object({ receivedAmount: z.coerce.number().positive().max(100000000), referenceVerified: z.literal(true), note: z.string().trim().max(1000).default('') }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id); ok(res, await paymentView(await approvePayment(req.params.id, req.admin.user._id, req.body)));
}));
adminPaymentsRouter.post('/payment-requests/:id/reject', can('payments.manage'), validate(z.object({ reason: z.string().trim().min(3).max(1000) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const payment = await ManualPayment.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status: 'rejected', reviewNote: req.body.reason, reviewedBy: req.admin.user._id }, $push: { reviews: { action: 'rejected', actorId: req.admin.user._id, note: req.body.reason, at: new Date() } } }, { returnDocument: 'after' }).lean();
  if (!payment) throw ApiError.conflict('Only pending payments can be rejected. Refresh to see the current decision.');
  ok(res, await paymentView(payment));
}));
