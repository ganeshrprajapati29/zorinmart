import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, created, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { Address } from '../../models/Address.js';
import { Checkout, Order } from '../../models/Order.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { companyDetails } from './orderRequests.routes.js';
import {
  addDocket, docketInput, addToCart, cancelCheckout, cartAddInput, cartView, changeOrderStatus, checkoutInput, checkoutView, createCheckout,
  paymentInput, removeCartLine, statusInput, submitCheckoutPayment, updateCartLine,
} from '../../services/orders.js';

/** Buyer cart / checkout / orders and the seller's order desk. */
export const ordersRouter = Router();
ordersRouter.use(['/cart', '/checkouts', '/orders', '/seller/orders', '/addresses'], authenticate, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const pageQ = z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(50).optional(), status: z.string().max(30).optional() });

// ---------------- saved delivery addresses (C-11)
const addressInput = checkoutInput.shape.address.extend({ label: z.string().trim().max(40).optional(), isDefault: z.boolean().optional() });
const MAX_ADDRESSES = 20;
const addressView = (a) => ({ id: a._id, label: a.label, name: a.name, phone: a.phone, businessName: a.businessName, gstin: a.gstin, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, state: a.state, pincode: a.pincode, isDefault: a.isDefault });

ordersRouter.get('/addresses', asyncHandler(async (req, res) => {
  const rows = await Address.find({ userId: req.user._id }).sort({ isDefault: -1, updatedAt: -1 }).lean();
  ok(res, rows.map(addressView));
}));
ordersRouter.post('/addresses', validate(addressInput), asyncHandler(async (req, res) => {
  const count = await Address.countDocuments({ userId: req.user._id });
  if (count >= MAX_ADDRESSES) throw new ApiError(400, `You can save up to ${MAX_ADDRESSES} addresses. Delete one to add another.`);
  const isDefault = req.body.isDefault === true || count === 0;
  if (isDefault) await Address.updateMany({ userId: req.user._id }, { isDefault: false });
  const a = await Address.create({ ...req.body, userId: req.user._id, isDefault });
  created(res, addressView(a));
}));
ordersRouter.patch('/addresses/:id', validate(addressInput.partial()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const a = await Address.findOne({ _id: req.params.id, userId: req.user._id });
  if (!a) throw new ApiError(404, 'Address not found');
  if (req.body.isDefault === true) await Address.updateMany({ userId: req.user._id, _id: { $ne: a._id } }, { isDefault: false });
  Object.assign(a, req.body);
  await a.save();
  ok(res, addressView(a));
}));
ordersRouter.delete('/addresses/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const a = await Address.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  if (!a) throw new ApiError(404, 'Address not found');
  if (a.isDefault) {
    const next = await Address.findOne({ userId: req.user._id }).sort({ updatedAt: -1 });
    if (next) await Address.updateOne({ _id: next._id }, { isDefault: true });
  }
  ok(res, { deleted: true });
}));

// ---------------- cart
ordersRouter.get('/cart', asyncHandler(async (req, res) => ok(res, await cartView(req.user._id))));
ordersRouter.post('/cart/items', validate(cartAddInput), asyncHandler(async (req, res) => ok(res, await addToCart(req.user, req.body))));
ordersRouter.patch('/cart/items/:lineId', validate(z.object({ quantity: z.coerce.number().int().min(1).max(100000) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.lineId);
  ok(res, await updateCartLine(req.user._id, req.params.lineId, req.body.quantity));
}));
ordersRouter.delete('/cart/items/:lineId', asyncHandler(async (req, res) => {
  assertObjectId(req.params.lineId);
  ok(res, await removeCartLine(req.user._id, req.params.lineId));
}));

// ---------------- checkout + payment
ordersRouter.post('/checkouts', validate(checkoutInput), asyncHandler(async (req, res) => created(res, await createCheckout(req.user, req.body))));
ordersRouter.get('/checkouts/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const c = await Checkout.findOne({ _id: req.params.id, buyerId: req.user._id }).lean();
  if (!c) throw ApiError.notFound('Order not found');
  ok(res, await checkoutView(c, { includeQr: true }));
}));
ordersRouter.post('/checkouts/:id/payment', validate(paymentInput), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await checkoutView(await submitCheckoutPayment(req.user._id, req.params.id, req.body)));
}));
ordersRouter.post('/checkouts/:id/cancel', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await checkoutView(await cancelCheckout(req.user._id, req.params.id)));
}));

// ---------------- buyer orders
ordersRouter.get('/orders', validate(pageQ, 'query'), asyncHandler(async (req, res) => {
  const p = parsePagination(req.validatedQuery, { defaultLimit: 20 });
  const filter = { buyerId: req.user._id, ...(req.validatedQuery.status ? { status: req.validatedQuery.status } : {}) };
  const [items, total] = await Promise.all([Order.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('checkoutId', 'reference status amountMinor').lean(), Order.countDocuments(filter)]);
  ok(res, items, pageMeta(p, total));
}));
const buyerOrder = async (req) => {
  assertObjectId(req.params.id);
  const o = await Order.findOne({ _id: req.params.id, buyerId: req.user._id }).populate('checkoutId', 'reference status amountMinor payment reviewNote').populate('sellerId', 'publicName slug city state phone').lean();
  if (!o) throw ApiError.notFound('Order not found');
  return o;
};
// The buyer sees the seller's company details with every order (client, Nov 2026).
ordersRouter.get('/orders/:id', asyncHandler(async (req, res) => {
  const o = await buyerOrder(req);
  const seller = o.sellerId?._id ? await SellerProfile.findById(o.sellerId._id).lean() : null;
  ok(res, { ...o, company: seller ? await companyDetails(seller) : null });
}));
ordersRouter.post('/orders/:id/status', validate(statusInput.pick({ status: true, note: true })), asyncHandler(async (req, res) => {
  const o = await buyerOrder(req);
  ok(res, await changeOrderStatus({ ...o, sellerId: o.sellerId._id }, 'buyer', req.body));
}));

// ---------------- seller order desk
const sellerOf = async (req) => {
  const s = await SellerProfile.findOne({ userId: req.user._id }).select('_id').lean();
  if (!s) throw ApiError.forbidden('Seller account required');
  return s;
};
const SELLER_VISIBLE = ['confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
ordersRouter.get('/seller/orders', validate(pageQ, 'query'), asyncHandler(async (req, res) => {
  const s = await sellerOf(req);
  const p = parsePagination(req.validatedQuery, { defaultLimit: 20 });
  const st = req.validatedQuery.status;
  const filter = { sellerId: s._id, status: st && SELLER_VISIBLE.includes(st) ? st : { $in: SELLER_VISIBLE } };
  const [items, total, counts] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    Order.countDocuments(filter),
    Order.aggregate([{ $match: { sellerId: s._id, status: { $in: SELLER_VISIBLE } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  ok(res, items, { ...pageMeta(p, total), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}));
const sellerOrder = async (req) => {
  assertObjectId(req.params.id);
  const s = await sellerOf(req);
  const o = await Order.findOne({ _id: req.params.id, sellerId: s._id, status: { $in: SELLER_VISIBLE } }).populate('buyerId', 'name email phone').lean();
  if (!o) throw ApiError.notFound('Order not found');
  return o;
};
ordersRouter.get('/seller/orders/:id', asyncHandler(async (req, res) => ok(res, await sellerOrder(req))));
ordersRouter.post('/seller/orders/:id/status', validate(statusInput), asyncHandler(async (req, res) => {
  const o = await sellerOrder(req);
  ok(res, await changeOrderStatus({ ...o, buyerId: o.buyerId._id }, 'seller', req.body));
}));
ordersRouter.post('/seller/orders/:id/docket', validate(docketInput), asyncHandler(async (req, res) => {
  const o = await sellerOrder(req);
  ok(res, await addDocket({ ...o, buyerId: o.buyerId._id }, 'seller', req.body));
}));
