import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { ManualPayment } from '../models/ManualPayment.js';
import { Subscription } from '../models/Subscription.js';
import { Plan } from '../models/Content.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { leadAudienceFor } from './leadAccess.js';

// Merchant-supplied settlement details: shared by the website, Android app and receipts.
export const MANUAL_PAYMENT_DETAILS = Object.freeze({
  accountNumber: '1206102000025498', bankName: 'IDBI Bank', accountHolder: 'GLOBAL GROUP OF COMPANIES',
  ifsc: 'IBKL0001206', vpa: 'globalgroupofcompanies@idbi', mmid: '9259588',
});
export const normalizeTransferReference = (value = '') => value.replace(/[\s-]/g, '').toUpperCase();

export async function purchaseQuote(user, planId) {
  const plan = await Plan.findOne({ _id: planId, isActive: true }).lean();
  if (!plan) throw ApiError.notFound('This plan is unavailable');
  if (plan.audience !== 'all' && plan.audience !== leadAudienceFor(user)) throw ApiError.badRequest('Choose a plan matching your account audience');
  if (plan.priceMinor <= 0) throw ApiError.badRequest('Free plans do not require payment. Open My leads to use your configured free plan.');
  if (plan.currency && plan.currency !== 'INR') throw ApiError.badRequest('Manual transfers support INR plans only');
  // Whole rupees, so the screen, the UPI request and the bank credit all show the same figure (₹999 + 18% = ₹1,179).
  const amountMinor = Math.round((plan.priceMinor * (1 + (plan.taxPercent || 0) / 100)) / 100) * 100;
  return { planId: plan._id, plan: { name: plan.name, audience: plan.audience, priceMinor: plan.priceMinor, taxPercent: plan.taxPercent || 0, durationDays: plan.durationDays, leadQuota: plan.leadQuota, freeLeads: plan.freeLeads || 0 }, amountMinor, currency: 'INR', merchant: MANUAL_PAYMENT_DETAILS };
}

export async function createPaymentOrder(user, planId, now = new Date()) {
  const quote = await purchaseQuote(user, planId);
  await ManualPayment.updateMany({ userId: user._id, planId, status: 'awaiting_payment', isOpen: true, quoteExpiresAt: { $lte: now } }, { $set: { status: 'expired', isOpen: false } });
  const existing = await ManualPayment.findOne({ userId: user._id, planId, isOpen: true }).lean();
  if (existing) return existing;
  try {
    return (await ManualPayment.create({ ...quote, userId: user._id, reference: `GEV-P-${randomBytes(8).toString('hex').toUpperCase()}`, quoteExpiresAt: new Date(+now + 86400000) })).toObject();
  } catch (err) {
    if (err.code !== 11000) throw err;
    const concurrent = await ManualPayment.findOne({ userId: user._id, planId, isOpen: true }).lean();
    if (!concurrent) throw err;
    return concurrent;
  }
}

export function paymentUpiUri(payment) {
  const params = new URLSearchParams({ pa: payment.merchant.vpa, pn: payment.merchant.accountHolder, am: (payment.amountMinor / 100).toFixed(2), cu: 'INR', tr: payment.reference, tn: `ZorinMart ${payment.reference}` });
  return `upi://pay?${params.toString().replaceAll('+', '%20')}`;
}

export async function paymentView(payment, { includeQr = false } = {}) {
  const { referenceKeys: _keys, __v: _version, ...data } = payment;
  if (data.status === 'awaiting_payment' && data.quoteExpiresAt <= new Date()) data.status = 'expired';
  const upiUri = paymentUpiUri(payment);
  return { ...data, upiUri, ...(includeQr && data.status === 'awaiting_payment' ? { qrDataUrl: await QRCode.toDataURL(upiUri, { width: 320, margin: 4, errorCorrectionLevel: 'M' }) } : {}) };
}

export async function submitPayment(userId, id, body, now = new Date()) {
  const payment = await ManualPayment.findOne({ _id: id, userId }).lean();
  if (!payment) throw ApiError.notFound('Payment order not found');
  if (!['awaiting_payment', 'rejected', 'expired'].includes(payment.status)) {
    if (payment.status === 'pending' && payment.utr === (body.utr || '') && payment.transactionNumber === (body.transactionNumber || '')) return payment;
    throw ApiError.conflict('This payment has already been submitted or reviewed');
  }
  // An already-made transfer can still be submitted after the QR expires; the admin
  // verifies the actual bank credit against the original quoted amount.
  if (payment.submissionVersion >= 5) throw ApiError.badRequest('Contact support to review this transfer; the correction limit has been reached');
  if (body.paidAt && new Date(body.paidAt) > new Date(+now + 300000)) throw ApiError.badRequest('Payment time cannot be in the future');
  const keys = [...new Set([body.utr, body.transactionNumber].filter(Boolean))];
  const submission = { ...body, utr: body.utr || '', transactionNumber: body.transactionNumber || '', submittedAt: now };
  try {
    const result = await ManualPayment.findOneAndUpdate({ _id: id, userId, status: payment.status, submissionVersion: payment.submissionVersion }, { $set: { ...submission, status: 'pending', reviewNote: '' }, $inc: { submissionVersion: 1 }, $addToSet: { referenceKeys: { $each: keys } }, $push: { submissions: submission } }, { returnDocument: 'after', runValidators: true }).lean();
    if (!result) throw ApiError.conflict('This submission changed. Refresh and try again.');
    return result;
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('This UTR or transaction number is already registered against another payment order');
    throw err;
  }
}

/** Durable, retryable approval: the subscription remembers every applied payment id.
 * This works on standalone MongoDB and survives a crash between the two writes. */
/** Bank statements show whole rupees for older orders with paise (₹1,178.82 credited as ₹1,179) — accept a difference below ₹1. */
export const amountMatches = (receivedRupees, amountMinor) => Number.isFinite(receivedRupees) && Math.abs(Math.round(receivedRupees * 100) - amountMinor) < 100;

export async function approvePayment(id, adminId, body, now = new Date()) {
  let payment = await ManualPayment.findById(id).lean();
  if (!payment) throw ApiError.notFound('Payment order not found');
  if (payment.status === 'approved') return payment;
  if (!['pending', 'approving'].includes(payment.status)) throw ApiError.conflict('Only submitted payments can be approved');
  if (!amountMatches(body.receivedAmount, payment.amountMinor)) throw ApiError.badRequest('The verified credited amount must match the order total including GST');
  const [user, plan] = await Promise.all([User.findOne({ _id: payment.userId, status: 'active' }).lean(), Plan.findOne({ _id: payment.planId, isActive: true }).lean()]);
  if (!user || !plan) throw ApiError.badRequest('The member and plan must be active before approval');
  if (plan.audience !== 'all' && plan.audience !== leadAudienceFor(user)) throw ApiError.badRequest('The plan no longer matches this member');
  if (payment.status === 'pending') {
    const claimed = await ManualPayment.findOneAndUpdate({ _id: id, status: 'pending' }, { $set: { status: 'approving', reviewedBy: adminId, reviewNote: body.note || '', activationAt: now, activationExpiresAt: new Date(+now + payment.plan.durationDays * 86400000) } }, { returnDocument: 'after' }).lean();
    payment = claimed || await ManualPayment.findById(id).lean();
    if (payment.status === 'approved') return payment;
    if (payment.status !== 'approving') throw ApiError.conflict('Another reviewer has already decided this payment');
  }
  try {
    await Subscription.findOneAndUpdate({ userId: payment.userId, appliedPaymentIds: { $ne: payment._id } }, {
      $set: { planId: payment.planId, origin: 'payment', paymentId: payment._id, status: 'active', startedAt: payment.activationAt, expiresAt: payment.activationExpiresAt, assignedBy: payment.reviewedBy, note: `Manual payment ${payment.reference}`, periodKey: null, leadIds: [] },
      $inc: { revision: 1 }, $addToSet: { appliedPaymentIds: payment._id },
    }, { upsert: true, returnDocument: 'after', runValidators: true });
  } catch (err) {
    if (err.code !== 11000 || !await Subscription.exists({ userId: payment.userId, appliedPaymentIds: payment._id })) throw err;
  }
  const approved = await ManualPayment.findOneAndUpdate({ _id: id, status: 'approving' }, { $set: { status: 'approved', isOpen: false, approvedAt: payment.activationAt }, $push: { reviews: { action: 'approved', actorId: payment.reviewedBy, note: payment.reviewNote, at: now } } }, { returnDocument: 'after' }).lean();
  return approved || await ManualPayment.findById(id).lean();
}
