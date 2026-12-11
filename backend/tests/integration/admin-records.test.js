import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { adminLogin, api, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { Product } from '../../src/models/Product.js';
import { BuyRequirement } from '../../src/models/BuyRequirement.js';
import { Enquiry } from '../../src/models/Enquiry.js';
import { LoanEnquiry, TransportRequest } from '../../src/models/Engagement.js';
import { ContactRequest, Plan } from '../../src/models/Content.js';
import { Brand } from '../../src/models/Brand.js';
import { AdminSession } from '../../src/models/Admin.js';
import { signAdminAccess } from '../../src/middleware/adminAuth.js';
import { VendorApplication } from '../../src/models/VendorApplication.js';
import { OperationsRecord } from '../../src/models/OperationsRecord.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';

let auth;
let fx;
let superUser;
beforeAll(async () => {
  await setupDb();
  fx = await seedCatalogue();
  superUser = await User.create({ name: 'Super', email: 'records-super@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('SuperPass#123', 4), staff: { roleKey: 'super_admin', status: 'active' } });
  auth = { authorization: (await adminLogin(superUser.email, 'SuperPass#123')).authorization };
});
afterAll(teardownDb);

const contact = { 'contact.name': 'Test Customer', 'contact.phone': '9876543210', 'contact.email': 'customer@t.invalid' };
const create = (resource, body) => api().post(`/api/v1/admin/records/${resource}`).set(auth).send(body);
const edit = (resource, id, body) => api().patch(`/api/v1/admin/records/${resource}/${id}`).set(auth).send(body);
const remove = (resource, id) => api().delete(`/api/v1/admin/${resource}/${id}`).set(auth);

describe('admin record editor CRUD', () => {
  const cases = [
    ['requirements', BuyRequirement, () => ({ ...contact, title: 'Battery requirement', categoryId: String(fx.cat._id), quantity: 2, unit: 'Piece', budgetMinor: 100000, city: 'Pune', state: 'Maharashtra', message: 'Need batteries' }), 'title', 'Updated requirement'],
    ['enquiries', Enquiry, () => ({ ...contact, sellerId: String(fx.s1._id), productId: String(fx.p1._id), quantity: 2, message: 'Send a quote please' }), 'message', 'Updated enquiry message'],
    ['loans', LoanEnquiry, () => ({ ...contact, purpose: 'business-loan', amountMinor: 100000, businessName: 'Test Business', businessType: 'dealer', city: 'Pune', state: 'Maharashtra', message: 'Finance request' }), 'city', 'Mumbai'],
    ['logistics', TransportRequest, () => ({ ...contact, 'pickup.city': 'Pune', 'pickup.state': 'Maharashtra', 'drop.city': 'Delhi', 'drop.state': 'Delhi', loadType: 'scooters', quantity: '2 scooters', vehicleType: 'Truck', preferredDate: '2026-12-01', message: 'Handle carefully' }), 'pickup.city', 'Mumbai'],
    ['contacts', ContactRequest, () => ({ name: 'Customer', email: 'contact@t.invalid', phone: '9876543210', subject: 'Support', topic: 'support', message: 'Please contact me' }), 'message', 'Updated support request'],
  ];
  it.each(cases)('creates, persists edits and deletes %s', async (resource, model, bodyFn, key, value) => {
    const body = bodyFn();
    const added = await create(resource, body);
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const id = added.body.data.id;
    const updated = await edit(resource, id, { ...body, [key]: value });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect((await model.findById(id)).get(key)).toBe(value);
    expect((await remove(resource, id)).status).toBe(200);
    expect(await model.exists({ _id: id })).toBeNull();
  });

  it('creates a buyer, hashes the password, edits identity and deactivates on delete', async () => {
    const body = { name: 'New Buyer', email: 'new-buyer@t.invalid', phone: '9888888888', password: 'BuyerPass123' };
    const added = await create('users', body);
    expect(added.status).toBe(201);
    const user = await User.findById(added.body.data.id).select('+passwordHash');
    expect(await bcrypt.compare(body.password, user.passwordHash)).toBe(true);
    expect(user.roles).toEqual(['buyer']);
    expect(added.body.data.passwordHash).toBeUndefined();
    const edited = await edit('users', user.id, { name: 'Edited Buyer', email: body.email, phone: '' });
    expect(edited.status).toBe(200);
    expect((await User.findById(user.id)).phone).toBeUndefined();
    expect(await create('requirements', { ...contact, 'contact.email': body.email, title: 'Linked requirement', quantity: 1, unit: 'Piece', city: 'Pune', state: 'Maharashtra', message: 'x' }).then((r) => r.status)).toBe(201);
    expect((await remove('users', user.id)).status).toBe(200);
    // Permanent delete: the record and anything carrying the email are gone; the email is free again.
    expect(await User.findById(user.id)).toBeNull();
    expect(await BuyRequirement.exists({ 'contact.email': body.email })).toBeNull();
    expect((await create('users', { name: 'Same Email', email: body.email, phone: '9888888888', password: 'BuyerPass123' })).status).toBe(201);
    const reg = await api().post('/api/v1/auth/register').send({ name: 'Taken', email: body.email, phone: '9777777777', password: 'BuyerPass123', role: 'buyer' });
    expect(reg.status).toBe(409);
  });

  it('deleting a seller removes the login, listings and application so the email can sign up again', async () => {
    const s = { ownerName: 'Gone Seller', email: 'gone-seller@t.invalid', phone: '9666666666', password: 'SellerPass123', legalName: 'Gone Pvt Ltd', publicName: 'Gone Motors', businessType: 'dealer', city: 'Pune', state: 'Maharashtra' };
    const made = await api().post('/api/v1/admin/sellers').set(auth).send(s);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const profile = await SellerProfile.findOne({ publicName: 'Gone Motors' }).lean();
    await VendorApplication.create({ reference: 'GEK-V-GONE', category: 'ev-2w', company: { name: 'Gone Pvt Ltd' }, contactPerson: { name: 'Gone Seller', email: s.email, mobile: s.phone }, sellerId: profile._id, userId: profile.userId });
    expect((await remove('sellers', String(profile._id))).status).toBe(200);
    expect(await User.exists({ email: s.email })).toBeNull();
    expect(await SellerProfile.exists({ _id: profile._id })).toBeNull();
    expect(await VendorApplication.exists({ 'contactPerson.email': s.email })).toBeNull();
    const again = await api().post('/api/v1/admin/sellers').set(auth).send(s);
    expect(again.status, JSON.stringify(again.body)).toBe(201);
  });

  it('edits that reuse another account\'s email get a clear message', async () => {
    const a = await create('users', { name: 'User A', email: 'dup-a@t.invalid', password: 'BuyerPass123' });
    await create('users', { name: 'User B', email: 'dup-b@t.invalid', password: 'BuyerPass123' });
    const res = await edit('users', a.body.data.id, { name: 'User A', email: 'dup-b@t.invalid' });
    expect(res.status).toBe(409);
    expect(res.body.message || res.body.error?.message).toMatch(/already used/);
  });

  it('rejects privilege injection, malformed ids and products belonging to another seller', async () => {
    expect((await create('users', { name: 'Injected User', email: 'inject@t.invalid', password: 'BuyerPass123', roles: ['superadmin'] })).status).toBe(400);
    expect((await remove('contacts', 'invalid-id')).status).toBe(400);
    expect((await create('enquiries', { ...contact, sellerId: String(fx.s1._id), productId: String(fx.p2._id), message: 'Invalid product owner' })).status).toBe(400);
    expect((await remove('users', superUser.id)).status).toBe(403);
    expect((await remove('users', String(fx.s1.userId))).status).toBe(409);
  });

  it('enforces permission checks on the new write routes', async () => {
    const user = await User.create({ name: 'Auditor', email: 'records-auditor@t.invalid', roles: ['buyer'], staff: { roleKey: 'auditor', status: 'active' } });
    const session = await AdminSession.create({ userId: user._id, tokenHash: 'records-test-session', family: 'records-family', expiresAt: new Date(Date.now() + 3600000) });
    const header = { authorization: `Bearer ${signAdminAccess(user, session._id)}` };
    expect((await api().post('/api/v1/admin/records/contacts').set(header).send({ name: 'Customer', email: 'x@t.invalid', topic: 'support', message: 'Help please' })).status).toBe(403);
    expect((await api().delete(`/api/v1/admin/plans/${fx.cat._id}`).set(header)).status).toBe(403);
    expect((await api().get('/api/v1/admin/operations/payments').set(header)).status).toBe(403);
    expect((await api().post('/api/v1/admin/records/contacts').send({})).status).toBe(401);
  });

  it('edits seller details and keeps product locations in sync', async () => {
    const result = await edit('sellers', String(fx.s1._id), { publicName: 'Updated Seller', legalName: 'Updated Legal Name', businessType: 'dealer', city: 'Jaipur', state: 'Rajasthan', about: 'Updated business profile', yearEstablished: null, categoryIds: [String(fx.cat._id)] });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect((await Product.findById(fx.p1._id)).location.stateSlug).toBe('rajasthan');
  });

  it('requires verification again when a seller GSTIN changes', async () => {
    await SellerProfile.updateOne({ _id: fx.s1._id }, { verificationStatus: 'verified' });
    const body = { publicName: 'Updated Seller', legalName: 'Updated Legal Name', businessType: 'dealer', city: 'Jaipur', state: 'Rajasthan', about: '', gstin: '27ABCDE1234F1Z5' };
    expect((await edit('sellers', String(fx.s1._id), body)).status).toBe(200);
    expect((await SellerProfile.findById(fx.s1._id)).verificationStatus).toBe('pending');
  });

  it('clears optional amounts and product links explicitly', async () => {
    const body = { ...contact, sellerId: String(fx.s1._id), productId: String(fx.p1._id), quantity: 2, message: 'Supplier enquiry' };
    const added = await create('enquiries', body);
    const result = await edit('enquiries', added.body.data.id, { ...body, productId: '', quantity: null });
    expect(result.status).toBe(200);
    const saved = await Enquiry.findById(added.body.data.id);
    expect(saved.productId).toBeUndefined();
    expect(saved.quantity).toBeUndefined();
  });

  it('deletes plans and blocks deletion of a brand in use', async () => {
    const plan = await Plan.create({ name: 'Test plan', slug: 'crud-plan', priceMinor: 0, durationDays: 30 });
    expect((await remove('plans', plan.id)).status).toBe(200);
    const brand = await Brand.create({ name: 'Test brand', slug: 'crud-brand' });
    await Product.updateOne({ _id: fx.p1._id }, { brandId: brand._id });
    expect((await remove('brands', brand.id)).status).toBe(409);
    await Product.updateOne({ _id: fx.p1._id }, { $unset: { brandId: 1 } });
    expect((await remove('brands', brand.id)).status).toBe(200);
  });

  it('creates a vendor application without fabricating KYC documents', async () => {
    const result = await create('vendor-applications', { category: 'ev-batteries', 'company.name': 'Battery Company', 'company.brandName': 'Battery Brand', 'company.profile': 'Battery manufacturer', 'contactPerson.name': 'Owner', 'contactPerson.email': 'owner@t.invalid', 'contactPerson.mobile': '9777777777', 'headOffice.city': 'Pune', 'headOffice.state': 'Maharashtra', 'headOffice.address': 'Test address', plan: 'vendor-monthly', notes: '' });
    expect(result.status, JSON.stringify(result.body)).toBe(201);
    const doc = await VendorApplication.findById(result.body.data.id);
    expect(doc.reference).toMatch(/^GEK-V-/);
    expect(doc.documents).toHaveLength(0);
    expect(doc.status).toBe('new');
    expect((await remove('vendor-applications', doc.id)).status).toBe(200);
  });

  it('edits staff identity and revokes console sessions when access is removed', async () => {
    const user = await User.create({ name: 'Temporary Staff', email: 'temporary-staff@t.invalid', roles: ['buyer', 'admin'], staff: { roleKey: 'support_agent', status: 'active' } });
    const session = await AdminSession.create({ userId: user._id, tokenHash: 'staff-session', family: 'staff-family', expiresAt: new Date(Date.now() + 3600000) });
    expect((await edit('staff', user.id, { name: 'Updated Staff', email: user.email })).status).toBe(200);
    expect((await remove('staff', user.id)).status).toBe(200);
    expect((await User.findById(user.id)).roles).toEqual(['buyer']);
    expect((await AdminSession.findById(session.id)).revokedAt).toBeTruthy();
    expect((await remove('staff', superUser.id)).status).toBe(400);
  });

  it('protects even disabled super admins from staff identity changes by other roles', async () => {
    const target = await User.create({ name: 'Disabled Super', email: 'disabled-super@t.invalid', roles: ['buyer'], staff: { roleKey: 'super_admin', status: 'disabled' } });
    const actor = await User.create({ name: 'Staff Manager', email: 'staff-manager@t.invalid', roles: ['buyer'], staff: { roleKey: 'operations_admin', status: 'active' } });
    // Exercise the route guard with staff.manage granted through a custom role.
    const { Role } = await import('../../src/models/Admin.js');
    await Role.create({ key: 'staff_identity_manager', name: 'Staff identity manager', permissions: ['staff.manage'] });
    actor.staff.roleKey = 'staff_identity_manager';
    await actor.save();
    const { invalidateRoleCache } = await import('../../src/middleware/adminAuth.js');
    invalidateRoleCache();
    const session = await AdminSession.create({ userId: actor._id, tokenHash: 'identity-session', family: 'identity-family', expiresAt: new Date(Date.now() + 3600000) });
    const result = await api().patch(`/api/v1/admin/records/staff/${target.id}`).set({ authorization: `Bearer ${signAdminAccess(actor, session._id)}` }).send({ name: 'Changed Super', email: 'changed@t.invalid' });
    expect(result.status).toBe(403);
  });
});

describe('manual business records', () => {
  it.each(['quotations', 'orders', 'payments', 'refunds', 'subscriptions', 'dealer-network', 'ads', 'disputes', 'campaigns'])('supports persisted CRUD and search for %s', async (module) => {
    const base = `/api/v1/admin/operations/${module}`;
    const empty = await api().get(base).set(auth);
    expect(empty.status).toBe(200);
    const { config } = empty.body.meta;
    const body = { title: `${module} record`, reference: `REF-${module}`, party: 'Customer', status: config.statuses[0], notes: 'Manual entry', details: Object.fromEntries(config.fields.map((key) => [key, 'Test detail'])), ...(config.money ? { amountMinor: 12345 } : {}) };
    const added = await api().post(base).set(auth).send(body);
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const id = added.body.data.id;
    expect((await api().patch(`${base}/${id}`).set(auth).send({ ...body, title: 'Edited entry', status: config.statuses[1] })).status).toBe(200);
    const found = await api().get(base).set(auth).query({ q: 'Edited entry' });
    expect(found.body.data.some((row) => row._id === id)).toBe(true);
    expect((await OperationsRecord.findById(id)).status).toBe(config.statuses[1]);
    expect((await api().delete(`${base}/${id}`).set(auth)).status).toBe(200);
    expect(await OperationsRecord.exists({ _id: id })).toBeNull();
  });

  it('rejects invalid statuses, injected fields and cross-module deletion', async () => {
    const body = { title: 'Order record', status: 'draft', details: { Items: 'Scooter', 'Delivery address': 'Pune', 'Tracking reference': '' } };
    expect((await api().post('/api/v1/admin/operations/orders').set(auth).send({ ...body, status: 'invalid' })).status).toBe(400);
    expect((await api().post('/api/v1/admin/operations/orders').set(auth).send({ ...body, module: 'payments' })).status).toBe(400);
    const added = await api().post('/api/v1/admin/operations/orders').set(auth).send(body);
    const id = added.body.data.id;
    expect((await api().delete(`/api/v1/admin/operations/payments/${id}`).set(auth)).status).toBe(404);
    expect(await OperationsRecord.exists({ _id: id })).toBeTruthy();
    expect((await api().get('/api/v1/admin/operations/orders')).status).toBe(401);
  });
});
