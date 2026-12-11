/**
 * Marketplace buying: cart → checkout (one order per seller) → UPI / bank payment verified by admin →
 * seller packs and dispatches → delivered. Prices are always re-read from the live listing.
 */
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { Cart, Checkout, Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { SellerProfile } from '../models/SellerProfile.js';
import { ManualPayment } from '../models/ManualPayment.js';
import { LeadOrder } from '../models/LeadOrder.js';
import { ApiError } from '../utils/ApiError.js';
import { MANUAL_PAYMENT_DETAILS, amountMatches, normalizeTransferReference, paymentUpiUri } from './manualPayments.js';
import { alertAdmins, notifyUsers } from './notify.js';
import { checkPincode } from './geo.js';

/** Labels for listing spec keys (new front/rear keys + older single keys). */
export const SPEC_LABELS = {
  motorPower: 'Motor power', motorCompany: 'Motor company (OEM)', controller: 'Controller voltage', controllerCurrent: 'Controller current',
  batteryType: 'Battery type', batteryVoltage: 'Battery voltage', batteryCapacity: 'Battery capacity', chargingTime: 'Charging time',
  topSpeed: 'Top speed', range: 'Range', frontBrake: 'Front brake', rearBrake: 'Rear brake', brakeType: 'Brake type',
  frontSuspension: 'Front suspension', rearSuspension: 'Rear suspension', suspension: 'Suspension',
  frontTyre: 'Front tyre size', rearTyre: 'Rear tyre size', tyreSize: 'Tyre size',
  chassisWeight: 'Chassis weight', loadCapacity: 'Load capacity', bodyMaterial: 'Body material',
  vehicleType: 'Vehicle type', vehicleCategory: 'Vehicle category', modelType: 'Model type', seats: 'No. of seats', seatingCapacity: 'Seating capacity',
  usageType: 'Usage type', roofType: 'Roof type', bodyType: 'Body type', batteryIncluded: 'Battery included', batteryCondition: 'Battery condition', batteryChemistry: 'Battery chemistry',
  // charger form
  madeIn: 'Made in', chargerType: 'Charger type', chargerCategory: 'Charger category', compatibleVehicle: 'Compatible vehicle', compatibleBattery: 'Compatible battery', connectorType: 'Connector type',
  inputVoltage: 'Input voltage', outputVoltage: 'Output voltage', outputCurrent: 'Output current', chargingPower: 'Charging power', batteryCapacitySupport: 'Battery capacity support', cutOff: 'Cut-off voltage',
  chargingMode: 'Charging mode', coolingType: 'Cooling type', autoCutOff: 'Auto cut-off', overVoltageProtection: 'Over voltage protection', overCurrentProtection: 'Over current protection',
  shortCircuitProtection: 'Short circuit protection', reversePolarityProtection: 'Reverse polarity protection', bmsCommunication: 'BMS communication', warrantyYears: 'Warranty', plusWarrantyYears: 'Plus warranty', stockQty: 'Available quantity',
};
/** Units added when a spec was entered as a plain number. */
export const SPEC_UNITS = { topSpeed: 'km/h', range: 'km', chassisWeight: 'kg', loadCapacity: 'kg', batteryVoltage: 'V', batteryCapacity: 'Ah', outputVoltage: 'V', outputCurrent: 'A', batteryCapacitySupport: 'Ah', cutOff: 'V' };
const withUnit = (unit, v) => (unit && /^\d+(\.\d+)?$/.test(String(v).trim()) ? `${String(v).trim()} ${unit}` : String(v));
/** `extra`: labels / units of admin-added fields (services/listingForms.js). */
export const specList = (specs = {}, extra = {}) => Object.entries(specs || {})
  .filter(([, v]) => v !== '' && v != null)
  .map(([k, v]) => ({ label: SPEC_LABELS[k] || extra[k]?.label || k, value: withUnit(SPEC_UNITS[k] || extra[k]?.unit, v) }));

const rupees = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

/** The two "without battery" price rows of the older vehicle form (now the model's two base prices). */
export const WARRANTY_LABELS = ['Without battery — no warranty', 'Without battery — 1-year warranty (motor, controller, wiring harness, chassis)'];
const list = (v) => (Array.isArray(v) ? v : []);
export const modelName = (m, i, count) => [m.brandName, m.modelName, m.variant].filter(Boolean).join(' ') || (count > 1 ? `Model ${i + 1}` : '');

/**
 * Configurable model (Nov 2026): base prices without / with warranty, colours (each with photos and
 * optional own prices) and battery options (added to the vehicle price). Every combination is one
 * cart option, so website, app and checkout keep using plain option keys.
 */
/** "LFP 48V 30Ah · Fresh cell · warranty 1 + 2" for one battery variant of the EV form. */
export const batteryVariantLabel = (v) => {
  const name = [v.chemistry || v.type, v.voltage && `${v.voltage}V`, v.capacity && `${v.capacity}Ah`].filter(Boolean).join(' ');
  return [name || 'Battery', v.condition, v.warranty && `warranty ${v.warranty}`].filter(Boolean).join(' · ').slice(0, 120);
};

export function modelConfig(m) {
  const base = { no: rupees(m.priceNoWarranty), yes: rupees(m.priceWarranty) };
  const colours = list(m.colorways).filter((c) => c && c.name).slice(0, 12);
  // Battery variants (Nov 2026 form) replace the older "battery options" rows; each price is added to the vehicle price.
  const variants = list(m.batteryVariants).filter((v) => v && rupees(v.price)).slice(0, 10);
  const batteries = variants.length
    ? variants.map((v) => ({ label: batteryVariantLabel(v), price: v.price, warrantyPrice: v.price, variant: v }))
    : list(m.batteries).filter((b) => b && b.label && (rupees(b.price) || rupees(b.warrantyPrice))).slice(0, 10);
  const configurable = base.no || base.yes || colours.some((c) => rupees(c.price) || rupees(c.warrantyPrice));
  return { base, colours, batteries, configurable };
}

/** Everything a buyer can put in the cart for one listing: listed price + seller's colour / battery / warranty / item prices. */
export function buyOptions(p) {
  if (p.currency && p.currency !== 'INR') return []; // foreign-currency listings: enquiry / quotation only
  const out = [];
  const add = (key, label, priceMinor, moq, modelIndex, extra = {}) => {
    if (priceMinor && !out.some((o) => o.key === key)) out.push({ key: key.slice(0, 300), label, priceMinor, moq: Math.max(1, Number(moq) || 1, p.moq || 1), modelIndex, ...extra });
  };
  const ld = p.listingDetails || {};
  const models = list(ld.products);
  if (p.priceMinor) add('standard', `Listed price${p.priceUnit ? ` (per ${p.priceUnit})` : ''}`, p.priceMinor, p.moq, models.length ? 0 : null);
  models.forEach((m, i) => {
    const name = modelName(m, i, models.length);
    const prefix = name ? `${name} — ` : '';
    const cfg = modelConfig(m);
    if (cfg.configurable) {
      const colours = cfg.colours.length ? cfg.colours.map((c, ci) => ({ ...c, ci })) : [{ ci: -1 }];
      for (const c of colours) {
        for (const [w, wLabel] of [['no', 'Without warranty'], ['yes', '1-year warranty']]) {
          const colourPrice = w === 'yes' ? rupees(c.warrantyPrice) || cfg.base.yes : rupees(c.price) || cfg.base.no;
          if (!colourPrice) continue;
          [{ bi: -1 }, ...cfg.batteries.map((b, bi) => ({ ...b, bi }))].forEach((b) => {
            const batteryPrice = b.bi < 0 ? 0 : (w === 'yes' ? rupees(b.warrantyPrice) || rupees(b.price) : rupees(b.price) || rupees(b.warrantyPrice));
            const label = [name, c.ci >= 0 && c.name, wLabel, b.bi < 0 ? (cfg.batteries.length ? 'without battery' : '') : `with ${b.label}`].filter(Boolean).join(' · ');
            add(`cfg:${i}:${c.ci}:${w}:${b.bi}`, label, colourPrice + batteryPrice, p.moq, i, { colour: c.ci >= 0 ? c.name : null, colourIndex: c.ci, warranty: w, batteryIndex: b.bi });
          });
        }
      }
    }
    // Charger form: one price per charger model.
    if (rupees(m.price)) add(`model:${i}`, name || 'Price', rupees(m.price), p.moq, i);
    const rows = list(m.pricing).filter((r) => !(cfg.configurable && WARRANTY_LABELS.includes(r.label)));
    for (const r of rows) add(`${prefix}${r.label}`, `${prefix}${r.label}`, rupees(r.price), p.moq, i);
    if (!cfg.configurable && !rupees(m.price) && !rows.some((r) => rupees(r.price))) add(`${prefix}Dealer price`, `${prefix}Dealer price`, rupees(m.dealerPrice), p.moq, i);
  });
  for (const v of Array.isArray(p.variants) ? p.variants : []) add(`variant:${v.name}`, v.warranty ? `${v.name} · ${v.warranty}` : v.name, v.priceMinor, v.moq || p.moq, null, { images: (v.images || []).filter((u) => typeof u === 'string' && u.startsWith('/uploads/')).slice(0, 6) });
  for (const it of Array.isArray(ld.items) ? ld.items : []) add(`item:${it.group || ''}:${it.name}`, it.group ? `${it.group}: ${it.name}` : it.name, rupees(it.price), it.moq, null);
  return out;
}

/** First photo of the colour chosen in a configurable option. */
const colourPhoto = (p, opt) => {
  if (opt?.images?.length) return opt.images[0]; // colour / variant photos of other products
  if (!p || !opt || opt.colourIndex == null || opt.colourIndex < 0) return null;
  const c = p.listingDetails?.products?.[opt.modelIndex]?.colorways?.[opt.colourIndex];
  const url = Array.isArray(c?.images) ? c.images[0] : null;
  return typeof url === 'string' && url.startsWith('/uploads/') ? url : null;
};

const optionSpecs = (p, opt) => {
  const models = p.listingDetails?.products;
  return opt?.modelIndex != null && Array.isArray(models) && models[opt.modelIndex] ? specList(models[opt.modelIndex].specs) : [];
};

const ref = (prefix, bytes = 5) => `${prefix}-${randomBytes(bytes).toString('hex').toUpperCase()}`;

// ---------------------------------------------------------------- cart

export const cartAddInput = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product'),
  optionKey: z.string().trim().min(1).max(300).default('standard'),
  quantity: z.coerce.number().int().min(1).max(100000).optional(),
}).strict();

async function liveProducts(ids) {
  const products = await Product.find({ _id: { $in: ids } }).select('title slug images priceMinor priceUnit currency moq moqUnit status sellerId listingDetails variants').lean();
  const sellers = await SellerProfile.find({ _id: { $in: [...new Set(products.map((p) => String(p.sellerId)))] } }).select('publicName slug status userId city state').lean();
  const sellerById = new Map(sellers.map((s) => [String(s._id), s]));
  return new Map(products.map((p) => [String(p._id), { ...p, seller: sellerById.get(String(p.sellerId)) }]));
}

/** Cart lines with live price and availability; unavailable lines stay visible so the buyer can remove them. */
export async function cartView(userId) {
  const cart = await Cart.findOne({ userId }).lean();
  const items = cart?.items || [];
  const products = await liveProducts(items.map((i) => i.productId));
  const lines = items.map((i) => {
    const p = products.get(String(i.productId));
    const opt = p ? buyOptions(p).find((o) => o.key === i.optionKey) : null;
    let problem = '';
    if (!p || p.status !== 'published') problem = 'This listing is no longer available';
    else if (!p.seller || p.seller.status !== 'active') problem = 'The seller is not accepting orders right now';
    else if (!opt) problem = 'This price option was changed by the seller — remove it and add again';
    const moq = opt?.moq || p?.moq || 1;
    if (!problem && i.quantity < moq) problem = `Minimum order is ${moq}`;
    return {
      id: i._id, productId: i.productId, optionKey: i.optionKey, quantity: i.quantity,
      title: p?.title || 'Removed listing', slug: p?.slug, image: colourPhoto(p, opt) || p?.images?.[0]?.url || null,
      optionLabel: opt?.label || i.optionKey, unitPriceMinor: opt?.priceMinor ?? null, unit: p?.priceUnit || 'Piece', moq,
      lineTotalMinor: opt ? opt.priceMinor * i.quantity : 0,
      seller: p?.seller ? { id: p.seller._id, name: p.seller.publicName, slug: p.seller.slug, city: p.seller.city } : null,
      available: !problem, problem,
    };
  });
  const ok = lines.filter((l) => l.available);
  return { items: lines, count: lines.reduce((n, l) => n + l.quantity, 0), totalMinor: ok.reduce((n, l) => n + l.lineTotalMinor, 0), sellers: new Set(ok.map((l) => String(l.seller?.id))).size, checkoutReady: ok.length > 0 && ok.length === lines.length };
}

export async function addToCart(user, body) {
  const p = (await liveProducts([body.productId])).get(body.productId);
  if (!p || p.status !== 'published') throw ApiError.notFound('This listing is not available');
  if (!p.seller || p.seller.status !== 'active') throw ApiError.badRequest('The seller is not accepting orders right now');
  if (String(p.seller.userId) === String(user._id)) throw ApiError.badRequest('You cannot buy your own listing');
  const opt = buyOptions(p).find((o) => o.key === body.optionKey);
  if (!opt) throw ApiError.badRequest('Price is on request for this option — send an enquiry instead');
  const qty = Math.max(body.quantity || opt.moq, opt.moq);
  const cart = await Cart.findOneAndUpdate({ userId: user._id }, { $setOnInsert: { userId: user._id, items: [] } }, { upsert: true, returnDocument: 'after' });
  const line = cart.items.find((i) => String(i.productId) === body.productId && i.optionKey === opt.key);
  if (line) line.quantity = Math.min(100000, body.quantity ? Math.max(body.quantity, opt.moq) : line.quantity + qty);
  else {
    if (cart.items.length >= 50) throw ApiError.badRequest('Your cart is full (50 lines). Check out or remove items first.');
    cart.items.push({ productId: p._id, optionKey: opt.key, quantity: qty });
  }
  await cart.save();
  return cartView(user._id);
}

export async function updateCartLine(userId, lineId, quantity) {
  const res = await Cart.updateOne({ userId, 'items._id': lineId }, { $set: { 'items.$.quantity': quantity } });
  if (!res.matchedCount) throw ApiError.notFound('Cart item not found');
  return cartView(userId);
}

export async function removeCartLine(userId, lineId) {
  await Cart.updateOne({ userId }, { $pull: { items: { _id: lineId } } });
  return cartView(userId);
}

// ---------------------------------------------------------------- checkout

const text = (max) => z.string().trim().max(max);
export const checkoutInput = z.object({
  address: z.object({
    name: text(120).min(2, 'Enter the receiver name'),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
    businessName: text(160).optional().default(''),
    gstin: z.string().trim().toUpperCase().regex(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid GSTIN').optional().default(''),
    line1: text(200).min(5, 'Enter the delivery address'),
    line2: text(200).optional().default(''),
    landmark: text(120).optional().default(''),
    city: text(80).min(2, 'Enter the city'),
    state: text(60).min(2, 'Select the state'),
    pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code'),
  }).strict(),
  note: text(1000).optional().default(''),
}).strict();

export async function createCheckout(user, body) {
  checkPincode(body.address.pincode, body.address.state, 'Delivery');
  const view = await cartView(user._id);
  if (!view.items.length) throw ApiError.badRequest('Your cart is empty');
  const bad = view.items.find((l) => !l.available);
  if (bad) throw ApiError.badRequest(`${bad.title}: ${bad.problem}`);
  if (await Checkout.countDocuments({ buyerId: user._id, status: 'awaiting_payment' }) >= 5) throw ApiError.badRequest('You have unpaid orders. Pay or cancel them before placing more.');
  const products = await liveProducts(view.items.map((l) => l.productId));
  const bySeller = new Map();
  for (const l of view.items) {
    const key = String(l.seller.id);
    if (!bySeller.has(key)) bySeller.set(key, []);
    const p = products.get(String(l.productId));
    const opt = buyOptions(p).find((o) => o.key === l.optionKey);
    bySeller.get(key).push({ productId: l.productId, title: l.title, slug: l.slug, image: l.image, optionKey: l.optionKey, optionLabel: l.optionLabel, unitPriceMinor: l.unitPriceMinor, quantity: l.quantity, unit: l.unit, lineTotalMinor: l.lineTotalMinor, specs: optionSpecs(p, opt), sellerName: l.seller.name });
  }
  const total = view.totalMinor;
  const checkout = await Checkout.create({ reference: ref('GEV-C'), buyerId: user._id, amountMinor: Math.round(total / 100) * 100 || total, address: body.address });
  const now = new Date();
  const orders = await Order.insertMany([...bySeller.entries()].map(([sellerId, items]) => ({
    orderNumber: ref('GEV-O', 4), checkoutId: checkout._id, buyerId: user._id, sellerId, sellerName: items[0].sellerName,
    items: items.map(({ sellerName: _s, ...i }) => i), totalMinor: items.reduce((n, i) => n + i.lineTotalMinor, 0),
    address: body.address, note: body.note, status: 'pending_payment', timeline: [{ status: 'pending_payment', at: now, by: 'buyer', note: 'Order placed' }],
  })));
  await Checkout.updateOne({ _id: checkout._id }, { $set: { orderIds: orders.map((o) => o._id) } });
  await Cart.updateOne({ userId: user._id }, { $set: { items: [] } });
  return checkoutView(await Checkout.findById(checkout._id).lean(), { includeQr: true });
}

export async function checkoutView(c, { includeQr = false } = {}) {
  const upiUri = paymentUpiUri({ merchant: MANUAL_PAYMENT_DETAILS, amountMinor: c.amountMinor, reference: c.reference });
  const orders = await Order.find({ checkoutId: c._id }).select('orderNumber sellerName items totalMinor status').lean();
  return {
    ...c, orders, merchant: MANUAL_PAYMENT_DETAILS, upiUri,
    ...(includeQr && ['awaiting_payment', 'rejected'].includes(c.status) ? { qrDataUrl: await QRCode.toDataURL(upiUri, { width: 320, margin: 4, errorCorrectionLevel: 'M' }) } : {}),
  };
}

export const paymentInput = z.object({
  method: z.enum(['upi', 'bank']),
  utr: z.string().trim().min(6, 'Enter the UTR / transaction reference').max(40),
  payerName: z.string().trim().max(120).default(''),
  paidAt: z.string().datetime().optional(),
}).strict();

const event = (status, by, note = '') => ({ status, at: new Date(), by, note });
/** Docket / LR photos uploaded through /uploads/images first. */
const docketImage = z.string().regex(/^\/uploads\/[\w\-/.]+\.(webp|png|jpe?g)$/i, 'Upload the docket photo first');

export async function submitCheckoutPayment(userId, id, body) {
  const c = await Checkout.findOne({ _id: id, buyerId: userId }).lean();
  if (!c) throw ApiError.notFound('Order not found');
  if (!['awaiting_payment', 'rejected'].includes(c.status)) throw ApiError.conflict('This payment has already been submitted');
  const utr = normalizeTransferReference(body.utr);
  if (await ManualPayment.exists({ referenceKeys: utr }) || await LeadOrder.exists({ 'payment.utr': utr })) throw ApiError.conflict('This UTR is already registered against another payment');
  try {
    const doc = await Checkout.findOneAndUpdate({ _id: id, buyerId: userId, status: c.status }, { $set: { status: 'payment_submitted', reviewNote: '', payment: { method: body.method, utr, payerName: body.payerName, paidAt: body.paidAt ? new Date(body.paidAt) : new Date(), submittedAt: new Date() } } }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.conflict('This order changed. Refresh and try again.');
    await Order.updateMany({ checkoutId: doc._id, status: 'pending_payment' }, { $set: { status: 'payment_review' }, $push: { timeline: event('payment_review', 'buyer', `Payment submitted (UTR ${utr})`) } });
    alertAdmins({
      subject: `Order payment to verify: ${doc.reference}`, heading: 'Order payment submitted',
      intro: 'Match the UTR and amount with the bank / UPI statement, then approve to send the orders to the sellers.',
      rows: [['Checkout', doc.reference], ['Amount', `₹${(doc.amountMinor / 100).toLocaleString('en-IN')}`], ['UTR', utr], ['Method', body.method]],
      path: '/admin/shop-orders',
    });
    return doc;
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('This UTR is already registered against another order');
    throw err;
  }
}

export async function cancelCheckout(userId, id) {
  const c = await Checkout.findOneAndUpdate({ _id: id, buyerId: userId, status: { $in: ['awaiting_payment', 'rejected'] } }, { $set: { status: 'cancelled' } }, { returnDocument: 'after' }).lean();
  if (!c) throw ApiError.conflict('Only unpaid orders can be cancelled here');
  await Order.updateMany({ checkoutId: c._id }, { $set: { status: 'cancelled', cancel: { by: 'buyer', reason: 'Cancelled before payment', at: new Date() } }, $push: { timeline: event('cancelled', 'buyer', 'Cancelled before payment') } });
  return c;
}

async function sellerUserIds(orders) {
  const sellers = await SellerProfile.find({ _id: { $in: orders.map((o) => o.sellerId) } }).select('userId').lean();
  return new Map(sellers.map((s) => [String(s._id), s.userId]));
}

export async function approveCheckout(id, adminId, { receivedAmount, note = '' }) {
  const c = await Checkout.findById(id).lean();
  if (!c) throw ApiError.notFound('Checkout not found');
  if (c.status !== 'payment_submitted') throw ApiError.conflict('Only submitted payments can be approved');
  if (!amountMatches(receivedAmount, c.amountMinor)) throw ApiError.badRequest('The credited amount must match the order total');
  const doc = await Checkout.findOneAndUpdate({ _id: id, status: 'payment_submitted' }, { $set: { status: 'paid', paidAt: new Date(), reviewedBy: adminId, reviewNote: note } }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('Another reviewer has already decided this payment');
  await Order.updateMany({ checkoutId: doc._id, status: { $in: ['pending_payment', 'payment_review'] } }, { $set: { status: 'confirmed' }, $push: { timeline: event('confirmed', 'admin', 'Payment verified — order sent to the seller') } });
  const orders = await Order.find({ checkoutId: doc._id, status: 'confirmed' }).lean();
  const sellerUsers = await sellerUserIds(orders);
  notifyUsers({ userIds: [doc.buyerId], type: 'order', link: '/account/orders', title: 'Payment verified — order confirmed', body: `${doc.reference}: ${orders.length} order(s) sent to the seller for packing.`, mail: { subject: `Order confirmed (${doc.reference})`, rows: orders.map((o) => [o.orderNumber, `${o.sellerName} · ₹${(o.totalMinor / 100).toLocaleString('en-IN')}`]) } });
  for (const o of orders) {
    const uid = sellerUsers.get(String(o.sellerId));
    if (uid) notifyUsers({ userIds: [uid], type: 'order', link: `/seller/orders/${o._id}`, title: `New paid order ${o.orderNumber}`, body: `${o.items.length} item(s), ₹${(o.totalMinor / 100).toLocaleString('en-IN')}. Pack and dispatch it to ${o.address.city}.`, mail: { subject: `New paid order ${o.orderNumber}`, rows: [...o.items.map((i) => [i.title, `${i.quantity} × ${i.optionLabel}`]), ['Deliver to', `${o.address.name}, ${o.address.city}, ${o.address.state} ${o.address.pincode}`]] } });
  }
  return doc;
}

export async function rejectCheckout(id, adminId, reason) {
  const doc = await Checkout.findOneAndUpdate({ _id: id, status: 'payment_submitted' }, { $set: { status: 'rejected', reviewedBy: adminId, reviewNote: reason } }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('Only submitted payments can be rejected');
  await Order.updateMany({ checkoutId: doc._id, status: 'payment_review' }, { $set: { status: 'pending_payment' }, $push: { timeline: event('pending_payment', 'admin', `Payment not verified: ${reason}`) } });
  notifyUsers({ userIds: [doc.buyerId], type: 'order', link: `/checkout/${doc._id}`, title: 'Payment could not be verified', body: `${doc.reference}: ${reason}. Check the UTR and submit again.` });
  return doc;
}

// ---------------------------------------------------------------- order status

/** Who may move an order where. Shipping needs carrier + tracking/LR number. */
const FLOW = {
  seller: { confirmed: ['packed', 'cancelled'], packed: ['shipped', 'cancelled'], shipped: ['delivered'] },
  buyer: { confirmed: ['cancelled'], packed: ['cancelled'], shipped: ['delivered'] },
  admin: { pending_payment: ['cancelled'], payment_review: ['cancelled'], confirmed: ['packed', 'shipped', 'cancelled'], packed: ['shipped', 'cancelled'], shipped: ['delivered', 'cancelled'], delivered: [] },
};

export const statusInput = z.object({
  status: z.enum(['packed', 'shipped', 'delivered', 'cancelled']),
  note: z.string().trim().max(500).default(''),
  carrier: z.string().trim().max(120).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  trackingUrl: z.string().trim().url().max(500).optional().or(z.literal('')),
  vehicleNumber: z.string().trim().max(40).optional(),
  docketImages: z.array(docketImage).max(6).optional(),
  ewayBill: z.string().trim().max(40).optional(),
  invoiceNumber: z.string().trim().max(60).optional(),
  expectedDelivery: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional().or(z.literal('')),
}).strict();

export const docketInput = z.object({
  docketImages: z.array(docketImage).min(1).max(6),
  trackingNumber: z.string().trim().max(120).optional(),
  ewayBill: z.string().trim().max(40).optional(),
  invoiceNumber: z.string().trim().max(60).optional(),
}).strict();

/** Adds docket / LR photos and paperwork numbers to a shipped order (seller or admin). */
export async function addDocket(order, actor, body) {
  if (!['shipped', 'delivered'].includes(order.status)) throw ApiError.conflict('Ship the order first, then upload the docket');
  const set = { 'shipment.docketImages': [...new Set([...(order.shipment?.docketImages || []), ...body.docketImages])].slice(0, 12) };
  for (const k of ['trackingNumber', 'ewayBill', 'invoiceNumber']) if (body[k]) set[`shipment.${k}`] = body[k];
  const doc = await Order.findOneAndUpdate({ _id: order._id }, { $set: set, $push: { timeline: event(order.status, actor, `Docket uploaded (${body.docketImages.length} file${body.docketImages.length > 1 ? 's' : ''})`) } }, { returnDocument: 'after' }).lean();
  notifyUsers({ userIds: [doc.buyerId], type: 'order', link: `/orders/${doc._id}`, title: `Docket for ${doc.orderNumber}`, body: 'The seller uploaded the dispatch docket — open the order to view it.' });
  return doc;
}

export const STATUS_TEXT = { pending_payment: 'Awaiting payment', payment_review: 'Payment under review', confirmed: 'Confirmed', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };

export async function changeOrderStatus(order, actor, body) {
  const allowed = FLOW[actor][order.status] || [];
  if (!allowed.includes(body.status)) throw ApiError.conflict(`An order that is "${STATUS_TEXT[order.status]}" cannot be marked "${STATUS_TEXT[body.status]}"`);
  const set = { status: body.status };
  if (body.status === 'shipped') {
    if (!body.carrier || !body.trackingNumber) throw ApiError.badRequest('Enter the courier / transporter and the tracking or LR number');
    set.shipment = { ...(order.shipment || {}), carrier: body.carrier, trackingNumber: body.trackingNumber, trackingUrl: body.trackingUrl || undefined, vehicleNumber: body.vehicleNumber || undefined, docketImages: body.docketImages || [], ewayBill: body.ewayBill || undefined, invoiceNumber: body.invoiceNumber || undefined, expectedDelivery: body.expectedDelivery ? new Date(body.expectedDelivery) : undefined, shippedAt: new Date() };
  }
  if (body.status === 'delivered') set['shipment.deliveredAt'] = new Date();
  if (body.status === 'cancelled') {
    if (actor !== 'buyer' && body.note.length < 3) throw ApiError.badRequest('Give a reason for cancelling');
    set.cancel = { by: actor, reason: body.note || 'Cancelled by buyer', at: new Date() };
    const paid = ['confirmed', 'packed', 'shipped'].includes(order.status);
    if (paid) set.refund = { status: 'pending', amountMinor: order.totalMinor };
  }
  const note = body.status === 'shipped' ? `${body.carrier} · ${body.trackingNumber}${body.note ? ` · ${body.note}` : ''}` : body.note;
  const doc = await Order.findOneAndUpdate({ _id: order._id, status: order.status }, { $set: set, $push: { timeline: event(body.status, actor, note) } }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('This order changed. Refresh and try again.');
  const sellerUid = (await sellerUserIds([doc])).get(String(doc.sellerId));
  const msg = `${doc.orderNumber}: ${STATUS_TEXT[doc.status]}${note ? ` — ${note}` : ''}`;
  if (actor !== 'buyer') notifyUsers({ userIds: [doc.buyerId], type: 'order', link: `/account/orders/${doc._id}`, title: `Order ${STATUS_TEXT[doc.status].toLowerCase()}`, body: msg, mail: { subject: `Your order ${doc.orderNumber} is ${STATUS_TEXT[doc.status].toLowerCase()}`, rows: [['Order', doc.orderNumber], ['Seller', doc.sellerName], ['Status', STATUS_TEXT[doc.status]], ...(doc.status === 'shipped' ? [['Courier', doc.shipment.carrier], ['Tracking / LR', doc.shipment.trackingNumber]] : [])] } });
  if (actor !== 'seller' && sellerUid) notifyUsers({ userIds: [sellerUid], type: 'order', link: `/seller/orders/${doc._id}`, title: `Order ${doc.orderNumber} ${STATUS_TEXT[doc.status].toLowerCase()}`, body: msg });
  if (doc.refund?.status === 'pending' && body.status === 'cancelled') alertAdmins({ subject: `Refund due: ${doc.orderNumber}`, heading: 'Paid order cancelled — refund due', intro: 'Refund the buyer and mark the refund done in Admin → Shop orders.', rows: [['Order', doc.orderNumber], ['Cancelled by', actor], ['Reason', doc.cancel.reason], ['Amount', `₹${(doc.totalMinor / 100).toLocaleString('en-IN')}`]], path: '/admin/shop-orders' });
  return doc;
}
