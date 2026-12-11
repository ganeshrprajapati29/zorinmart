import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { api, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { Plan } from '../../src/models/Content.js';
import { Subscription } from '../../src/models/Subscription.js';
import { ManualPayment } from '../../src/models/ManualPayment.js';
import { BuyRequirement } from '../../src/models/BuyRequirement.js';
import { AdminSession } from '../../src/models/Admin.js';
import { signAdminAccess } from '../../src/middleware/adminAuth.js';
import { MANUAL_PAYMENT_DETAILS } from '../../src/services/manualPayments.js';

let admin; let auth; let user; let other; let token; let otherToken; let plan;
const accountToken = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });
beforeAll(async () => {
  await setupDb();
  admin = await User.create({ name: 'Payment Admin', email: 'payment-admin@t.invalid', roles: ['buyer'], staff: { roleKey: 'super_admin', status: 'active' } });
  const session = await AdminSession.create({ userId: admin._id, tokenHash: 'manual-payment-tests', family: 'manual-payment-family', expiresAt: new Date(Date.now() + 3600000) });
  auth = { authorization: `Bearer ${signAdminAccess(admin, session._id)}` };
});
afterAll(teardownDb);
beforeEach(async () => {
  await Promise.all([ManualPayment.deleteMany({}), Subscription.deleteMany({}), Plan.deleteMany({}), BuyRequirement.deleteMany({}), User.deleteMany({ _id: { $ne: admin._id } })]);
  user = await User.create({ name: 'Buyer', email: 'payment-buyer@t.invalid', roles: ['buyer'] });
  other = await User.create({ name: 'Other Buyer', email: 'payment-other@t.invalid', roles: ['buyer'] });
  token = accountToken(user); otherToken = accountToken(other);
  plan = await Plan.create({ name: 'Paid Lead Plan', slug: 'paid-lead-plan', audience: 'buyer', priceMinor: 99900, taxPercent: 18, durationDays: 30, leadQuota: { quantity: 3, period: 'month' }, freeLeads: 1 });
  await Plan.create({ name: 'Free', slug: 'free', audience: 'all', priceMinor: 0, isDefault: true, durationDays: 30, leadQuota: { quantity: 1, period: 'month' } });
  await BuyRequirement.create(Array.from({ length: 6 }, (_, i) => ({ title: `Lead ${i}`, quantity: 1, leadAudience: 'all', moderationStatus: 'approved', contact: { name: `Person ${i}`, phone: String(9000000000 + i) } })));
});
const order = (header = token, planId = plan.id) => api().post('/api/v1/payments/orders').set(header).send({ planId });
const submit = (id, body = {}, header = token) => api().post(`/api/v1/payments/orders/${id}/submit`).set(header).send({ utr: '123456789012', method: 'upi', ...body });
const approve = (id, body = {}) => api().post(`/api/v1/admin/payment-requests/${id}/approve`).set(auth).send({ receivedAmount: 1179, referenceVerified: true, ...body });
const reject = (id) => api().post(`/api/v1/admin/payment-requests/${id}/reject`).set(auth).send({ reason: 'Reference was not found in the bank statement' });
const memberLeads = () => api().get('/api/v1/leads').set(token);
const quota = async () => (await api().get('/api/v1/membership').set(token)).body.data.quota;

describe('manual payment orders, destination and ownership', () => {
  it('uses server-calculated GST and the exact supplied bank / UPI details', async () => {
    const q = await api().get(`/api/v1/payments/plans/${plan.id}`).set(token);
    expect(q.body.data.amountMinor).toBe(117900);
    expect(q.body.data.merchant).toEqual(MANUAL_PAYMENT_DETAILS);
    expect(q.body.data.merchant.accountNumber).toBe('1206102000025498');
    expect(q.body.data.merchant.ifsc).toBe('IBKL0001206');
    const created = await order(); expect(created.status).toBe(201);
    const details = await api().get(`/api/v1/payments/orders/${created.body.data._id}`).set(token);
    expect(details.status).toBe(200); expect(details.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,iVBOR/);
    const uri = new URL(details.body.data.upiUri);
    expect(uri.protocol).toBe('upi:'); expect(uri.searchParams.get('pa')).toBe('globalgroupofcompanies@idbi');
    expect(uri.searchParams.get('pn')).toBe('GLOBAL GROUP OF COMPANIES'); expect(uri.searchParams.get('am')).toBe("1179.00");
    expect(uri.searchParams.get('cu')).toBe('INR'); expect(uri.searchParams.get('tr')).toBe(created.body.data.reference);
  });
  it('rejects client price / user injection and free or incompatible plans', async () => {
    expect((await api().post('/api/v1/payments/orders').set(token).send({ planId: plan.id, amountMinor: 1 })).status).toBe(400);
    expect((await api().post('/api/v1/payments/orders').set(token).send({ planId: plan.id, userId: other.id })).status).toBe(400);
    const free = await Plan.findOne({ priceMinor: 0 }); expect((await order(token, free.id)).status).toBe(400);
    await Plan.updateOne({ _id: plan._id }, { audience: 'seller' }); expect((await order()).status).toBe(400);
  });
  it('keeps repeated / concurrent create requests on one open order', async () => {
    const requests = await Promise.all(Array.from({ length: 5 }, () => order()));
    requests.forEach((r) => expect(r.status, JSON.stringify(r.body)).toBe(201));
    expect(new Set(requests.map((r) => r.body.data._id)).size).toBe(1); expect(await ManualPayment.countDocuments()).toBe(1);
  });
  it('enforces ownership and separate customer/admin authorization', async () => {
    const created = await order(); const id = created.body.data._id;
    expect((await api().get(`/api/v1/payments/orders/${id}`).set(otherToken)).status).toBe(404);
    expect((await submit(id, {}, otherToken)).status).toBe(404);
    expect((await api().get('/api/v1/payments/orders')).status).toBe(401);
    expect((await api().get('/api/v1/admin/payment-requests').set(token)).status).toBe(401);
    expect((await api().post(`/api/v1/admin/payment-requests/${id}/approve`).set(token).send({ receivedAmount: 1179, referenceVerified: true })).status).toBe(401);
  });
  it('preserves quoted amounts and blocks deleting plans with payment history', async () => {
    const created = await order();
    await Plan.updateOne({ _id: plan._id }, { priceMinor: 200000, taxPercent: 5 });
    const repeated = await order(); expect(repeated.body.data.amountMinor).toBe(117900);
    expect((await api().delete(`/api/v1/admin/plans/${plan.id}`).set(auth)).status).toBe(409);
    expect((await submit(created.body.data._id)).status).toBe(200);
    expect((await approve(created.body.data._id)).status).toBe(200);
  });
});

describe('reference submission and manual approval', () => {
  it('does not unlock paid leads at order creation or submission; approval activates base + free leads', async () => {
    expect(await quota()).toBe(1);
    const created = await order(); const id = created.body.data._id;
    expect(await quota()).toBe(1);
    expect((await submit(id)).status).toBe(200);
    expect(await quota()).toBe(1);
    const approved = await approve(id); expect(approved.status, JSON.stringify(approved.body)).toBe(200);
    expect(approved.body.data.status).toBe('approved'); expect(await quota()).toBe(4);
    const subscription = await Subscription.findOne({ userId: user._id });
    expect(subscription.origin).toBe('payment'); expect(String(subscription.paymentId)).toBe(id);
  });
  it('requires an explicit reference verification and the exact credited amount', async () => {
    const created = await order(); const id = created.body.data._id;
    expect((await approve(id)).status).toBe(409);
    expect((await submit(id, { utr: '', transactionNumber: '' })).status).toBe(400);
    expect((await submit(id, { utr: 'bad!' })).status).toBe(400);
    await submit(id);
    expect((await approve(id, { referenceVerified: false })).status).toBe(400);
    expect((await approve(id, { receivedAmount: 999 })).status).toBe(400);
    expect((await ManualPayment.findById(id)).status).toBe('pending');
  });
  it('approves older paise orders when the bank shows the rounded rupee credit', async () => {
    const id = (await order()).body.data._id;
    await ManualPayment.collection.updateOne({ _id: new ManualPayment.base.Types.ObjectId(id) }, { $set: { amountMinor: 117882 } });
    await submit(id);
    expect((await approve(id, { receivedAmount: 1177 })).status).toBe(400);
    expect((await approve(id, { receivedAmount: 1179 })).status).toBe(200);
    expect((await ManualPayment.findById(id)).status).toBe('approved');
  });
  it('normalizes and reserves references globally, including the other reference field', async () => {
    const a = (await order()).body.data; const b = (await order(otherToken)).body.data;
    const result = await submit(a._id, { utr: 'idbi-AB12 3456' }); expect(result.status).toBe(200); expect(result.body.data.utr).toBe('IDBIAB123456');
    expect((await submit(b._id, { utr: '', transactionNumber: 'idbiab123456' }, otherToken)).status).toBe(409);
    expect((await ManualPayment.findById(b._id)).status).toBe('awaiting_payment');
  });
  it('allows rejected references to be corrected without paying again, retaining history', async () => {
    const id = (await order()).body.data._id; await submit(id); expect((await reject(id)).status).toBe(200);
    const corrected = await submit(id, { utr: '987654321098' }); expect(corrected.status).toBe(200);
    const saved = await ManualPayment.findById(id); expect(saved.submissions).toHaveLength(2); expect(saved.referenceKeys).toContain('123456789012');
    expect((await approve(id)).status).toBe(200);
  });
  it('accepts only one of two concurrent claims to the same bank transfer', async () => {
    const a = (await order()).body.data; const b = (await order(otherToken)).body.data;
    const results = await Promise.all([submit(a._id), submit(b._id, {}, otherToken)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await ManualPayment.countDocuments({ referenceKeys: '123456789012', status: 'pending' })).toBe(1);
  });
  it('hides expired QR instructions but accepts an already-made transfer for review', async () => {
    const id = (await order()).body.data._id;
    await ManualPayment.updateOne({ _id: id }, { quoteExpiresAt: new Date(Date.now() - 1000) });
    const detail = await api().get(`/api/v1/payments/orders/${id}`).set(token);
    expect(detail.body.data.status).toBe('expired'); expect(detail.body.data.qrDataUrl).toBeUndefined();
    expect((await submit(id)).status).toBe(200); expect((await approve(id)).status).toBe(200);
  });
  it('does not grant access when a plan is inactive or a payment is rejected', async () => {
    const id = (await order()).body.data._id; await submit(id);
    await Plan.updateOne({ _id: plan._id }, { isActive: false }); expect((await approve(id)).status).toBe(400);
    expect((await reject(id)).status).toBe(200); expect(await quota()).toBe(1);
  });
});

describe('exactly-once approval and crash recovery', () => {
  it('handles concurrent approvals and retries without resetting an already-used allowance', async () => {
    const id = (await order()).body.data._id; await submit(id);
    const results = await Promise.all(Array.from({ length: 6 }, () => approve(id)));
    results.forEach((r) => expect(r.status, JSON.stringify(r.body)).toBe(200));
    await memberLeads(); const before = await Subscription.findOne({ userId: user._id }).lean();
    expect(before.appliedPaymentIds).toHaveLength(1);
    await approve(id); const after = await Subscription.findOne({ userId: user._id }).lean();
    expect(after.leadIds).toEqual(before.leadIds); expect(after.startedAt).toEqual(before.startedAt); expect(after.expiresAt).toEqual(before.expiresAt);
  });
  it('resumes a claimed approval after interruption', async () => {
    const id = (await order()).body.data._id; await submit(id); const now = new Date();
    await ManualPayment.updateOne({ _id: id }, { status: 'approving', reviewedBy: admin._id, activationAt: now, activationExpiresAt: new Date(+now + 30 * 86400000) });
    expect((await approve(id)).status).toBe(200); expect(await quota()).toBe(4);
  });
  it('finishes the receipt after an applied approval without overwriting a later membership', async () => {
    const id = (await order()).body.data._id; await submit(id); await approve(id);
    const nextPlan = await Plan.create({ name: 'Later plan', slug: 'later-plan', audience: 'buyer', priceMinor: 100, durationDays: 30, leadQuota: { quantity: 2, period: 'month' } });
    await Subscription.updateOne({ userId: user._id }, { $set: { planId: nextPlan._id, origin: 'admin', leadIds: [], periodKey: null } });
    await memberLeads(); const before = await Subscription.findOne({ userId: user._id }).lean();
    await ManualPayment.updateOne({ _id: id }, { status: 'approving', isOpen: true });
    expect((await approve(id)).status).toBe(200);
    const after = await Subscription.findOne({ userId: user._id }).lean(); expect(after.planId).toEqual(before.planId); expect(after.leadIds).toEqual(before.leadIds);
  });
  it('allows only one outcome when approve and reject race', async () => {
    const id = (await order()).body.data._id; await submit(id);
    const outcomes = await Promise.all([approve(id), reject(id)]);
    expect(outcomes.map((r) => r.status).sort()).toEqual([200, 409]);
    const payment = await ManualPayment.findById(id); const membership = await Subscription.findOne({ userId: user._id });
    expect(payment.status === 'approved' ? membership?.origin === 'payment' : !membership?.appliedPaymentIds?.length).toBe(true);
  });
});
