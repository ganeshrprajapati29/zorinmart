import { Router } from 'express';
import { z } from 'zod';
import { can } from '../../middleware/adminAuth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, escapeRegex, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { Checkout, Order, ORDER_STATUSES } from '../../models/Order.js';
import { addDocket, approveCheckout, changeOrderStatus, checkoutView, docketInput, rejectCheckout, statusInput } from '../../services/orders.js';

/** Admin → Shop orders: verify order payments, follow every order, override status, settle refunds. */
export const adminShopOrdersRouter = Router();
const view = can('orders.manage', 'payments.manage');

adminShopOrdersRouter.get('/shop-orders/summary', view, asyncHandler(async (_req, res) => {
  const [byStatus, toVerify, refunds] = await Promise.all([
    Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 }, value: { $sum: '$totalMinor' } } }]),
    Checkout.countDocuments({ status: 'payment_submitted' }),
    Order.countDocuments({ 'refund.status': 'pending' }),
  ]);
  ok(res, { byStatus: Object.fromEntries(byStatus.map((s) => [s._id, { count: s.n, valueMinor: s.value }])), paymentsToVerify: toVerify, refundsPending: refunds });
}));

adminShopOrdersRouter.get('/shop-orders', view, validate(z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(100).optional(), status: z.enum(['', ...ORDER_STATUSES, 'refund_pending']).optional(), q: z.string().trim().max(80).optional() }), 'query'), asyncHandler(async (req, res) => {
  const { status, q } = req.validatedQuery;
  const p = parsePagination(req.validatedQuery);
  const filter = {};
  if (status === 'refund_pending') filter['refund.status'] = 'pending';
  else if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ orderNumber: rx }, { sellerName: rx }, { 'address.name': rx }, { 'address.phone': rx }, { 'items.title': rx }, { 'shipment.trackingNumber': rx }];
  }
  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('buyerId', 'name email phone').populate('checkoutId', 'reference status amountMinor payment').lean(),
    Order.countDocuments(filter),
  ]);
  ok(res, items, pageMeta(p, total));
}));

adminShopOrdersRouter.get('/shop-orders/payments', can('payments.manage'), validate(z.object({ status: z.enum(['', 'awaiting_payment', 'payment_submitted', 'paid', 'rejected', 'cancelled']).optional() }), 'query'), asyncHandler(async (req, res) => {
  const status = req.validatedQuery.status ?? 'payment_submitted';
  const list = await Checkout.find(status ? { status } : {}).sort({ updatedAt: -1 }).limit(100).populate('buyerId', 'name email phone').lean();
  ok(res, await Promise.all(list.map((c) => checkoutView(c))));
}));

adminShopOrdersRouter.post('/shop-orders/payments/:id/approve', can('payments.manage'), validate(z.object({ receivedAmount: z.coerce.number().positive().max(1e9), note: z.string().trim().max(1000).default('') }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await approveCheckout(req.params.id, req.admin.user._id, req.body));
}));
adminShopOrdersRouter.post('/shop-orders/payments/:id/reject', can('payments.manage'), validate(z.object({ reason: z.string().trim().min(3).max(1000) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await rejectCheckout(req.params.id, req.admin.user._id, req.body.reason));
}));

adminShopOrdersRouter.get('/shop-orders/:id', view, asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const o = await Order.findById(req.params.id).populate('buyerId', 'name email phone').populate('sellerId', 'publicName slug city state userId').populate('checkoutId').lean();
  if (!o) throw ApiError.notFound('Order not found');
  ok(res, o);
}));
adminShopOrdersRouter.post('/shop-orders/:id/status', can('orders.manage'), validate(statusInput), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const o = await Order.findById(req.params.id).lean();
  if (!o) throw ApiError.notFound('Order not found');
  ok(res, await changeOrderStatus(o, 'admin', req.body));
}));
adminShopOrdersRouter.post('/shop-orders/:id/docket', can('orders.manage'), validate(docketInput), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const o = await Order.findById(req.params.id).lean();
  if (!o) throw ApiError.notFound('Order not found');
  ok(res, await addDocket(o, 'admin', req.body));
}));
adminShopOrdersRouter.post('/shop-orders/:id/refund', can('refunds.manage', 'payments.manage'), validate(z.object({ reference: z.string().trim().min(3).max(80), amount: z.coerce.number().positive().max(1e9) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const doc = await Order.findOneAndUpdate({ _id: req.params.id, 'refund.status': 'pending' }, { $set: { 'refund.status': 'refunded', 'refund.reference': req.body.reference, 'refund.amountMinor': Math.round(req.body.amount * 100), 'refund.at': new Date() }, $push: { timeline: { status: 'refunded', at: new Date(), by: 'admin', note: `Refund ₹${req.body.amount} · ${req.body.reference}` } } }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('No refund is pending on this order');
  ok(res, doc);
}));
