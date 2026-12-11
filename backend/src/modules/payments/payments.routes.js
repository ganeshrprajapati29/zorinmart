import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, created, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { ManualPayment } from '../../models/ManualPayment.js';
import { createPaymentOrder, normalizeTransferReference, paymentView, purchaseQuote, submitPayment } from '../../services/manualPayments.js';

export const paymentsRouter = Router();
paymentsRouter.use('/payments', authenticate, (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
paymentsRouter.get('/payments/plans/:id', asyncHandler(async (req, res) => { assertObjectId(req.params.id); ok(res, await purchaseQuote(req.user, req.params.id)); }));
paymentsRouter.post('/payments/orders', validate(z.object({ planId: z.string().regex(/^[a-f\d]{24}$/i) }).strict()), asyncHandler(async (req, res) => {
  created(res, await paymentView(await createPaymentOrder(req.user, req.body.planId)));
}));
paymentsRouter.get('/payments/orders', validate(z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(50).optional() }), 'query'), asyncHandler(async (req, res) => {
  const p = parsePagination(req.validatedQuery);
  const [rows, total] = await Promise.all([ManualPayment.find({ userId: req.user._id }).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).select('-referenceKeys -submissions -reviews').lean(), ManualPayment.countDocuments({ userId: req.user._id })]);
  ok(res, await Promise.all(rows.map((row) => paymentView(row))), pageMeta(p, total));
}));
paymentsRouter.get('/payments/orders/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const payment = await ManualPayment.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!payment) throw ApiError.notFound('Payment order not found');
  ok(res, await paymentView(payment, { includeQr: ['awaiting_payment', 'rejected'].includes(payment.status) }));
}));
const reference = z.string().trim().max(80).transform(normalizeTransferReference).pipe(z.string().regex(/^[A-Z0-9]{6,40}$/, 'Enter a valid UTR / transaction number (6–40 letters or digits)').or(z.literal(''))).default('');
paymentsRouter.post('/payments/orders/:id/submit', validate(z.object({ utr: reference, transactionNumber: reference, method: z.enum(['upi', 'bank']), paidAt: z.string().datetime().optional(), payerName: z.string().trim().max(120).default(''), note: z.string().trim().max(1000).default('') }).strict().refine((body) => body.utr || body.transactionNumber, 'Enter a UTR or transaction number')), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await paymentView(await submitPayment(req.user._id, req.params.id, req.body)));
}));
