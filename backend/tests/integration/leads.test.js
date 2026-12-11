import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { api, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { Plan } from '../../src/models/Content.js';
import { Subscription } from '../../src/models/Subscription.js';
import { BuyRequirement } from '../../src/models/BuyRequirement.js';
import { Category } from '../../src/models/Category.js';
import { AdminSession } from '../../src/models/Admin.js';
import { signAdminAccess } from '../../src/middleware/adminAuth.js';
import { leadPeriod, leadsFor, unlockLead } from '../../src/services/leadAccess.js';
import { LeadUnlock } from '../../src/models/LeadUnlock.js';
import { parseLeadCsv } from '../../src/services/leadImport.js';

let admin; let auth; let user; let token; let plan; let category;
const marketplace = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });
beforeAll(async () => {
  await setupDb();
  admin = await User.create({ name: 'Lead Admin', email: 'lead-admin@t.invalid', roles: ['buyer'], staff: { roleKey: 'super_admin', status: 'active' } });
  const session = await AdminSession.create({ userId: admin._id, tokenHash: 'lead-admin-token', family: 'lead-admin-family', expiresAt: new Date(Date.now() + 3600000) });
  auth = { authorization: `Bearer ${signAdminAccess(admin, session._id)}` };
});
afterAll(teardownDb);
beforeEach(async () => {
  await Promise.all([LeadUnlock.deleteMany({}), Plan.deleteMany({}), Subscription.deleteMany({}), BuyRequirement.deleteMany({}), Category.deleteMany({}), User.deleteMany({ _id: { $ne: admin._id } })]);
  user = await User.create({ name: 'Lead Member', email: 'lead-member@t.invalid', roles: ['buyer'] }); token = marketplace(user);
  category = await Category.create({ name: 'Battery', slug: 'battery', level: 0 });
  plan = await Plan.create({ name: 'Free Leads', slug: 'free-leads', audience: 'all', isDefault: true, priceMinor: 0, durationDays: 30, leadQuota: { quantity: 2, period: 'month' } });
  await BuyRequirement.create(Array.from({ length: 5 }, (_, i) => ({ title: `Lead ${i}`, contact: { name: `Customer ${i}`, phone: String(9000000000 + i) }, quantity: 1, city: 'Pune', state: 'Maharashtra', categoryId: category._id, leadAudience: 'all', moderationStatus: 'approved', status: 'open' })));
});
const list = (query) => api().get('/api/v1/leads').set(token).query(query || {});
const upload = (csv, mode = 'preview', extra = {}) => {
  let request = api().post('/api/v1/admin/leads/import').set(auth).field('mode', mode);
  for (const [key, value] of Object.entries(extra)) request = request.field(key, value);
  return request.attach('file', Buffer.from(csv), 'leads.csv');
};

const unlock = (id) => api().post(`/api/v1/leads/${id}/unlock`).set(token);
const status = async () => (await api().get('/api/v1/membership').set(token)).body.data;

describe('leads are browsed masked and bought one by one from the plan allowance', () => {
  it('lists every eligible lead with readable requirement but masked name and number', async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(5);
    const lead = res.body.data[0];
    expect(lead.unlocked).toBe(false);
    expect(lead.title).toMatch(/Lead/);
    expect(lead.contact.phone).toMatch(/^90\*+0\d$/);
    expect(lead.contact.name).toMatch(/^C\*+ \d$/);
    expect(res.body.meta.membership).toMatchObject({ quota: 2, allocated: 0, remaining: 2 });
    expect((await Subscription.findOne({ userId: user._id })).leadIds).toHaveLength(0); // nothing is spent by browsing
    expect((await api().get('/api/v1/leads')).status).toBe(401);
  });
  it('buying reveals the contact, uses one lead, and stops at the plan limit', async () => {
    const rows = (await list()).body.data;
    const bought = await unlock(rows[0]._id);
    expect(bought.status, JSON.stringify(bought.body)).toBe(200);
    expect(bought.body.data.lead.contact.phone).toMatch(/^9\d{9}$/);
    expect(bought.body.data.membership.remaining).toBe(1);
    expect((await unlock(rows[0]._id)).body.data.membership.remaining).toBe(1); // buying again is free
    expect((await unlock(rows[1]._id)).status).toBe(200);
    const blocked = await unlock(rows[2]._id);
    expect(blocked.status).toBe(402);
    expect(blocked.body.error.code).toBe('LEAD_LIMIT');
    const after = (await list()).body.data;
    expect(after.filter((l) => l.unlocked).map((l) => l._id).sort()).toEqual([rows[0]._id, rows[1]._id].sort());
    expect((await list({ view: 'unlocked' })).body.meta.total).toBe(2);
  });
  it('does not exceed the allowance under concurrent buys', async () => {
    const rows = (await list()).body.data;
    const results = await Promise.all(rows.map((r) => unlock(r._id)));
    expect(results.filter((r) => r.status === 200).length).toBeLessThanOrEqual(2);
    expect((await status()).allocated).toBeLessThanOrEqual(2);
  });
  it('applies quota increases and decreases immediately', async () => {
    expect((await status()).quota).toBe(2);
    expect((await api().patch(`/api/v1/admin/plans/${plan.id}`).set(auth).send({ leadQuota: { quantity: 4, period: 'month' } })).status).toBe(200);
    expect((await status()).remaining).toBe(4);
    await Plan.updateOne({ _id: plan._id }, { 'leadQuota.quantity': 0 });
    expect((await unlock((await list()).body.data[0]._id)).status).toBe(402);
  });
  it('does not list pending, closed, expired, other-audience or self-owned leads', async () => {
    await BuyRequirement.deleteMany({});
    await BuyRequirement.create([
      { title: 'Pending lead', quantity: 1, leadAudience: 'all', moderationStatus: 'pending' },
      { title: 'Closed lead', quantity: 1, leadAudience: 'all', moderationStatus: 'approved', status: 'closed' },
      { title: 'Expired lead', quantity: 1, leadAudience: 'all', moderationStatus: 'approved', expiresAt: new Date(Date.now() - 1000) },
      { title: 'Seller only', quantity: 1, leadAudience: 'seller', moderationStatus: 'approved' },
      { title: 'Own requirement', quantity: 1, leadAudience: 'all', moderationStatus: 'approved', buyerId: user._id },
    ]);
    expect((await list()).body.data).toHaveLength(0);
  });
  it('withdrawn leads disappear without giving the used lead back in that period', async () => {
    const rows = (await list()).body.data;
    await unlock(rows[0]._id);
    await BuyRequirement.updateOne({ _id: rows[0]._id }, { moderationStatus: 'rejected' });
    expect((await list({ view: 'unlocked' })).body.data).toHaveLength(0);
    expect((await status()).remaining).toBe(1);
  });
  it('honours manual assignments and falls back after expiry or cancellation', async () => {
    const paid = await Plan.create({ name: 'Paid', slug: 'paid', audience: 'buyer', priceMinor: 99900, durationDays: 30, leadQuota: { quantity: 4, period: 'term' } });
    const result = await api().post('/api/v1/admin/memberships').set(auth).send({ userId: user.id, planId: paid.id });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect((await status()).quota).toBe(4);
    await Subscription.updateOne({ userId: user._id }, { expiresAt: new Date(Date.now() - 1000) });
    expect((await list()).body.meta.membership.quota).toBe(2);
    await api().post('/api/v1/admin/memberships').set(auth).send({ userId: user.id, planId: paid.id });
    const sub = await Subscription.findOne({ userId: user._id });
    await api().delete(`/api/v1/admin/memberships/${sub.id}`).set(auth);
    expect((await list()).body.meta.membership.plan.name).toBe('Free Leads');
  });
  it('without an eligible plan leads stay masked and cannot be bought; future assignments are kept', async () => {
    await Plan.updateOne({ _id: plan._id }, { isActive: false });
    const rows = (await list()).body.data;
    expect(rows.every((r) => !r.unlocked)).toBe(true);
    expect((await unlock(rows[0]._id)).body.error.code).toBe('PLAN_REQUIRED');
    await Plan.updateOne({ _id: plan._id }, { isActive: true });
    await Subscription.create({ userId: user._id, planId: plan._id, origin: 'admin', startedAt: new Date(Date.now() + 86400000), expiresAt: new Date(Date.now() + 10 * 86400000) });
    await list();
    expect((await Subscription.findOne({ userId: user._id })).origin).toBe('admin');
  });
  it('starts a fresh allowance at a period boundary', async () => {
    await Plan.updateOne({ _id: plan._id }, { leadQuota: { quantity: 2, period: 'week' } });
    await Subscription.create({ userId: user._id, planId: plan._id, origin: 'admin', startedAt: new Date('2026-01-01T00:00:00Z') });
    const leads = await BuyRequirement.find({}).limit(3).lean();
    const day = (d) => new Date(`2026-01-${d}T00:00:00Z`);
    await unlockLead(user, leads[0]._id, day('02'));
    await unlockLead(user, leads[1]._id, day('02'));
    await expect(unlockLead(user, leads[2]._id, day('03'))).rejects.toMatchObject({ code: 'LEAD_LIMIT' });
    const next = await leadsFor(user, day('09'));
    expect(next.membership).toMatchObject({ quota: 2, allocated: 0, remaining: 2 });
    expect((await unlockLead(user, leads[2]._id, day('09'))).unlocked).toBe(true);
  });
  it('uses calendar month boundaries anchored to month-end signup dates', () => {
    const sub = { startedAt: new Date('2026-01-31T10:00:00Z') };
    const value = leadPeriod(sub, { leadQuota: { period: 'month' } }, new Date('2026-03-01T00:00:00Z'));
    expect(value.from.toISOString()).toBe('2026-02-28T10:00:00.000Z');
    expect(value.until.toISOString()).toBe('2026-03-31T10:00:00.000Z');
  });
  it('blocks writes from marketplace tokens and rejects incompatible plans and deletion of assigned plans', async () => {
    expect((await api().post('/api/v1/admin/memberships').set(token).send({ userId: user.id, planId: plan.id })).status).toBe(401);
    const wrong = await Plan.create({ name: 'Seller', slug: 'seller', audience: 'seller', priceMinor: 10, durationDays: 30 });
    expect((await api().post('/api/v1/admin/memberships').set(auth).send({ userId: user.id, planId: wrong.id })).status).toBe(400);
    await list();
    expect((await api().delete(`/api/v1/admin/plans/${plan.id}`).set(auth)).status).toBe(409);
  });
  it('shows the same plan quota through public pricing and member access', async () => {
    await Plan.updateOne({ _id: plan._id }, { freeLeads: 2 });
    const result = await api().get('/api/v1/plans').query({ audience: 'buyer' });
    expect(result.body.data[0].leadQuota.quantity).toBe(2);
    expect(result.body.data[0].leadAllowance).toBe(4);
    expect((await list()).body.meta.membership.quota).toBe(result.body.data[0].leadAllowance);
  });
});

describe('manual leads and CSV imports', () => {
  const header = 'title,name,phone,email,categorySlug,quantity,unit,city,state,message,leadAudience';
  const row = 'Battery needed,Customer,9888888888,test@t.invalid,battery,2,Piece,Pune,Maharashtra,"Hello, please call",all';
  it('creates and edits manual leads with validation and live visibility', async () => {
    const body = { title: 'Manual lead', name: 'New Customer', phone: '9777777777', city: 'Delhi', state: 'Delhi', leadAudience: 'buyer' };
    const added = await api().post('/api/v1/admin/leads').set(auth).send(body);
    expect(added.status).toBe(201);
    expect((await api().patch(`/api/v1/admin/leads/${added.body.data._id}`).set(auth).send({ ...body, title: 'Updated lead' })).status).toBe(200);
    expect((await list()).body.data.some((lead) => lead.title === 'Updated lead')).toBe(true);
    expect((await api().post('/api/v1/admin/leads').set(auth).send({ ...body, phone: 'bad' })).status).toBe(400);
  });
  it('previews without writes, imports valid CSV and skips duplicates on retry', async () => {
    const csv = `${header}\r\n${row}\r\n${row}\r\n`;
    const count = await BuyRequirement.countDocuments();
    const preview = await upload(csv);
    expect(preview.status, JSON.stringify(preview.body)).toBe(200);
    expect(preview.body.data.valid).toBe(1); expect(preview.body.data.duplicates).toBe(1);
    expect(await BuyRequirement.countDocuments()).toBe(count);
    expect((await upload(csv, 'commit')).body.data.inserted).toBe(1);
    const repeated = await upload(csv, 'commit');
    expect(repeated.body.data.inserted).toBe(0); expect(repeated.body.data.duplicates).toBe(2);
  });
  it('reports invalid rows and imports partial batches only with explicit opt-in', async () => {
    const csv = `${header}\n${row}\n${row.replace('9888888888', 'bad')}`;
    expect((await upload(csv)).body.data.errors[0].row).toBe(3);
    expect((await upload(csv, 'commit')).status).toBe(400);
    expect((await upload(csv, 'commit', { skipInvalid: 'true' })).body.data.inserted).toBe(1);
  });
  it('handles BOM, commas, multiline values and escaped quotes, and rejects malformed CSV', async () => {
    expect(parseLeadCsv('\uFEFFa,b\r\n"x,y","line 1\nline ""2"""')).toEqual([['a', 'b'], ['x,y', 'line 1\nline "2"']]);
    expect((await upload('title,title\na,b')).status).toBe(400);
    expect((await upload(`${header}\n"unclosed`)).status).toBe(400);
    expect((await upload(`${header}\n${row.replace('battery,', 'unknown,')}`)).body.data.invalid).toBe(1);
  });
  it('does not create duplicate rows during concurrent imports', async () => {
    const responses = await Promise.all([upload(`${header}\n${row}`, 'commit'), upload(`${header}\n${row}`, 'commit')]);
    responses.forEach((r) => expect(r.status).toBe(200));
    expect(await BuyRequirement.countDocuments({ 'contact.phone': '9888888888' })).toBe(1);
  });
});
