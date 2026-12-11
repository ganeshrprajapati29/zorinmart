import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { Setting } from '../models/Content.js';
import { LeadOrder } from '../models/LeadOrder.js';
import { BuyRequirement } from '../models/BuyRequirement.js';
import { Category } from '../models/Category.js';
import { ManualPayment } from '../models/ManualPayment.js';
import { ApiError } from '../utils/ApiError.js';
import { MANUAL_PAYMENT_DETAILS, amountMatches, normalizeTransferReference, paymentUpiUri } from './manualPayments.js';
import { alertAdmins, notifyUsers } from './notify.js';
import { SellerProfile } from '../models/SellerProfile.js';
import { scopeConditions, sellerLeadScope } from './leadAccess.js';

/**
 * "Buy Facebook leads": ZorinMart runs Facebook / Instagram lead ads and sells the leads to vendors
 * in packs. Admin → Facebook leads edits the price and packs (Setting "facebookLeads") and imports
 * the Lead Ads CSV; paid orders are filled automatically with matching leads.
 */
export const DEFAULT_FB_SETTINGS = {
  enabled: true,
  title: 'Buy Facebook leads',
  description: 'Fresh enquiries from our Facebook & Instagram lead ads — dealers, distributors and buyers looking for EV products. Choose your categories and states; leads arrive in your account as they come in.',
  pricePerLeadMinor: 2500, // ₹25 per lead (client sheet)
  taxPercent: 18,
  maxBuyersPerLead: 3, // one lead is shared with at most this many vendors
  packs: [
    { key: 'fb-25', name: 'Starter', leads: 25 },
    { key: 'fb-50', name: 'Growth', leads: 50 },
    { key: 'fb-100', name: 'Pro', leads: 100 },
  ],
};

export const fbSettingsSchema = z.object({
  enabled: z.boolean(),
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().max(600).default(''),
  pricePerLeadMinor: z.number().int().min(100).max(10000000),
  taxPercent: z.number().min(0).max(28),
  maxBuyersPerLead: z.number().int().min(1).max(20),
  packs: z.array(z.object({
    key: z.string().trim().regex(/^[a-z0-9-]{2,30}$/, 'Pack key: lowercase letters, digits and -'),
    name: z.string().trim().min(2).max(40),
    leads: z.number().int().min(1).max(10000),
    priceMinor: z.number().int().min(100).max(1000000000).optional(), // optional fixed price for the pack
  }).strict()).min(1).max(8),
}).strict();

export async function getFbSettings() {
  const saved = (await Setting.findOne({ key: 'facebookLeads' }).lean())?.value;
  return saved ? { ...DEFAULT_FB_SETTINGS, ...saved, packs: saved.packs?.length ? saved.packs : DEFAULT_FB_SETTINGS.packs } : DEFAULT_FB_SETTINGS;
}

export async function saveFbSettings(value) {
  if (new Set(value.packs.map((p) => p.key)).size !== value.packs.length) throw ApiError.badRequest('Each pack needs a different key');
  await Setting.updateOne({ key: 'facebookLeads' }, { $set: { value } }, { upsert: true });
  return getFbSettings();
}

const priced = (s) => s.packs.map((p) => {
  const priceMinor = p.priceMinor ?? p.leads * s.pricePerLeadMinor;
  // Whole rupees, so the screen, the UPI request and the admin check show the same amount.
  return { ...p, priceMinor, taxPercent: s.taxPercent, amountMinor: Math.round((priceMinor * (1 + s.taxPercent / 100)) / 100) * 100 };
});

/** What vendors see on the "Buy Facebook leads" page. */
export async function publicOffer() {
  const s = await getFbSettings();
  return { enabled: s.enabled, title: s.title, description: s.description, pricePerLeadMinor: s.pricePerLeadMinor, taxPercent: s.taxPercent, packs: priced(s) };
}

export const orderInput = z.object({
  packKey: z.string().trim().min(2).max(30),
  categoryIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(8).default([]),
  states: z.array(z.string().trim().min(2).max(60)).max(36).default([]),
  note: z.string().trim().max(1000).default(''),
}).strict();

export async function createLeadOrder(user, body) {
  const s = await getFbSettings();
  if (!s.enabled) throw ApiError.badRequest('Facebook lead packs are not available right now');
  const pack = priced(s).find((p) => p.key === body.packKey);
  if (!pack) throw ApiError.badRequest('Choose a lead pack');
  if (await LeadOrder.countDocuments({ userId: user._id, status: 'awaiting_payment' }) >= 3) throw ApiError.badRequest('You already have unpaid lead orders. Pay or cancel them first.');
  const cats = body.categoryIds.length ? await Category.find({ _id: { $in: body.categoryIds }, parentId: null }).select('_id').lean() : [];
  if (cats.length !== body.categoryIds.length) throw ApiError.badRequest('Choose valid categories');
  const order = await LeadOrder.create({
    reference: `GEV-FB-${randomBytes(5).toString('hex').toUpperCase()}`,
    userId: user._id, packKey: pack.key, packName: pack.name, quantity: pack.leads, priceMinor: pack.priceMinor, taxPercent: pack.taxPercent, amountMinor: pack.amountMinor,
    categoryIds: cats.map((c) => c._id), states: [...new Set(body.states)], note: body.note,
  });
  return order.toObject();
}

export async function orderView(order, { includeQr = false, withLeads = false } = {}) {
  const pay = { merchant: MANUAL_PAYMENT_DETAILS, amountMinor: order.amountMinor, reference: order.reference };
  const upiUri = paymentUpiUri(pay);
  const leads = withLeads && order.leadIds?.length
    ? await BuyRequirement.find({ _id: { $in: order.leadIds } }).select('title salutation contact categoryId categoryIds categoryOther leadFor leadSource pageLink pincode leadDate quantity unit city state message createdAt').populate('categoryId', 'name slug').populate('categoryIds', 'name slug').sort({ createdAt: -1 }).lean()
    : undefined;
  const { leadIds, ...rest } = order;
  return {
    ...rest, delivered: leadIds?.length || 0, merchant: MANUAL_PAYMENT_DETAILS, upiUri,
    ...(includeQr && order.status === 'awaiting_payment' ? { qrDataUrl: await QRCode.toDataURL(upiUri, { width: 320, margin: 4, errorCorrectionLevel: 'M' }) } : {}),
    ...(leads ? { leads } : {}),
  };
}

export const submitInput = z.object({
  method: z.enum(['upi', 'bank']),
  utr: z.string().trim().min(6, 'Enter the UTR / transaction reference').max(40),
  paidAt: z.string().datetime().optional(),
  payerName: z.string().trim().max(120).default(''),
}).strict();

export async function submitLeadPayment(userId, id, body) {
  const order = await LeadOrder.findOne({ _id: id, userId }).lean();
  if (!order) throw ApiError.notFound('Order not found');
  if (!['awaiting_payment', 'rejected'].includes(order.status)) throw ApiError.conflict('This order has already been paid or reviewed');
  const utr = normalizeTransferReference(body.utr);
  if (await ManualPayment.exists({ referenceKeys: utr })) throw ApiError.conflict('This UTR is already registered against another payment');
  try {
    const doc = await LeadOrder.findOneAndUpdate({ _id: id, userId, status: order.status }, { $set: { status: 'payment_submitted', reviewNote: '', payment: { method: body.method, utr, paidAt: body.paidAt ? new Date(body.paidAt) : new Date(), payerName: body.payerName, submittedAt: new Date() } } }, { returnDocument: 'after' }).lean();
    if (!doc) throw ApiError.conflict('This order changed. Refresh and try again.');
    alertAdmins({
      subject: `Facebook leads payment to verify: ${doc.reference}`,
      heading: 'Lead pack payment submitted',
      intro: 'Check the bank / UPI credit and approve the order to start delivering leads.',
      rows: [['Order', doc.reference], ['Pack', `${doc.packName} — ${doc.quantity} leads`], ['Amount', `₹${(doc.amountMinor / 100).toLocaleString('en-IN')}`], ['UTR', utr]],
      path: '/admin/facebook-leads',
    });
    return doc;
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('This UTR is already registered against another order');
    throw err;
  }
}

export async function cancelLeadOrder(userId, id) {
  const doc = await LeadOrder.findOneAndUpdate({ _id: id, userId, status: 'awaiting_payment' }, { $set: { status: 'cancelled' } }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('Only unpaid orders can be cancelled');
  return doc;
}

export async function approveLeadOrder(id, adminId, { receivedAmount, note = '' }) {
  const order = await LeadOrder.findById(id).lean();
  if (!order) throw ApiError.notFound('Order not found');
  if (order.status !== 'payment_submitted') throw ApiError.conflict('Only submitted payments can be approved');
  if (!amountMatches(receivedAmount, order.amountMinor)) throw ApiError.badRequest('The credited amount must match the order total including GST');
  const doc = await LeadOrder.findOneAndUpdate({ _id: id, status: 'payment_submitted' }, { $set: { status: 'active', reviewedBy: adminId, reviewNote: note, activatedAt: new Date() } }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('Another reviewer has already decided this order');
  const filled = await deliverLeads(doc);
  notifyUsers({
    userIds: [doc.userId], type: 'leads', link: '/seller/facebook-leads',
    title: 'Your Facebook lead pack is active',
    body: `${doc.quantity} leads (${doc.reference}). ${filled.leadIds.length} delivered so far — more arrive as new enquiries come in.`,
    mail: { subject: `Facebook lead pack activated (${doc.reference})`, rows: [['Pack', `${doc.packName} — ${doc.quantity} leads`], ['Delivered now', String(filled.leadIds.length)]] },
  });
  return filled;
}

export async function rejectLeadOrder(id, adminId, reason) {
  const doc = await LeadOrder.findOneAndUpdate({ _id: id, status: 'payment_submitted' }, { $set: { status: 'rejected', reviewedBy: adminId, reviewNote: reason } }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('Only submitted payments can be rejected');
  notifyUsers({ userIds: [doc.userId], type: 'leads', link: '/seller/facebook-leads', title: 'Lead pack payment not verified', body: `${doc.reference}: ${reason}. Submit the correct UTR to try again.` });
  return doc;
}

/**
 * Fills an active order with Facebook leads matching its categories / states. Each lead goes to at
 * most `maxBuyersPerLead` orders (soldCount), never twice to the same order, never past the quantity.
 */
export async function deliverLeads(order, settings) {
  const s = settings || await getFbSettings();
  let current = order;
  if (current.status !== 'active') return current;
  const cats = current.categoryIds?.length ? [...current.categoryIds, ...(await Category.find({ parentId: { $in: current.categoryIds } }).select('_id').lean()).map((c) => c._id)] : null;
  // No categories chosen on the order: a seller gets the leads of their own categories and Lead-for type.
  const profile = await SellerProfile.findOne({ userId: current.userId }).lean();
  const scoped = profile ? scopeConditions(await sellerLeadScope(profile)) : [];
  const scopeAnd = [...(cats ? [] : scoped.slice(0, 1)), ...scoped.slice(1)];
  for (let round = 0; round < 5 && current.leadIds.length < current.quantity; round += 1) {
    const need = current.quantity - current.leadIds.length;
    const candidates = await BuyRequirement.find({
      source: 'facebook', moderationStatus: 'approved', soldCount: { $lt: s.maxBuyersPerLead }, _id: { $nin: current.leadIds }, buyerId: { $ne: current.userId },
      ...(cats ? { $or: [{ categoryId: { $in: cats } }, { categoryIds: { $in: cats } }, { categoryId: null }] } : {}),
      crmStatus: { $nin: ['rejected', 'not_interested'] },
      ...(scopeAnd.length ? { $and: scopeAnd } : {}),
      ...(current.states?.length ? { state: { $in: current.states } } : {}),
    }).sort({ createdAt: -1 }).limit(need).select('_id').lean();
    if (!candidates.length) break;
    for (const lead of candidates) {
      const claimed = await BuyRequirement.updateOne({ _id: lead._id, soldCount: { $lt: s.maxBuyersPerLead } }, { $inc: { soldCount: 1 } });
      if (!claimed.modifiedCount) continue;
      const added = await LeadOrder.updateOne(
        { _id: current._id, status: 'active', leadIds: { $ne: lead._id }, [`leadIds.${current.quantity - 1}`]: { $exists: false } },
        { $push: { leadIds: lead._id } },
      );
      if (!added.modifiedCount) { await BuyRequirement.updateOne({ _id: lead._id, soldCount: { $gt: 0 } }, { $inc: { soldCount: -1 } }); }
    }
    current = await LeadOrder.findById(current._id).lean();
  }
  if (current.status === 'active' && current.leadIds.length >= current.quantity) {
    current = await LeadOrder.findOneAndUpdate({ _id: current._id, status: 'active' }, { $set: { status: 'completed', completedAt: new Date() } }, { returnDocument: 'after' }).lean() || current;
  }
  return current;
}

/** Delivers to every active order (after new Facebook leads are imported), oldest order first. */
export async function deliverPendingOrders() {
  const s = await getFbSettings();
  const orders = await LeadOrder.find({ status: 'active' }).sort({ activatedAt: 1 }).limit(500).lean();
  let delivered = 0;
  for (const o of orders) {
    const after = await deliverLeads(o, s);
    delivered += after.leadIds.length - o.leadIds.length;
  }
  return { orders: orders.length, delivered };
}
