import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { adminLogin, api, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';
import { Product } from '../../src/models/Product.js';
import { VendorApplication } from '../../src/models/VendorApplication.js';

let auth;
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

beforeAll(async () => {
  await setupDb();
  await seedCatalogue();
  await User.create({ name: 'Ops', email: 'ops@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('OpsPass#1234', 4), staff: { roleKey: 'super_admin', status: 'active' } });
  auth = await adminLogin('ops@t.invalid', 'OpsPass#1234');
});
afterAll(teardownDb);

const application = (documents) => ({
  category: 'ev-2w',
  subCategories: ['Electric Scooty Low Speed'],
  origin: 'indian',
  company: { name: 'Shree Test Motors Pvt Ltd', brandName: 'TestRide', establishedYear: 2015, gstNumber: '07AAACT1234M1Z5' },
  contactPerson: { name: 'Ravi Kumar', mobile: '9811111111', email: 'ravi@testride.invalid' },
  team: { md: { name: 'A Sharma', mobile: '9822222222', email: 'md@testride.invalid' } },
  headOffice: { state: 'Delhi', city: 'New Delhi', address: 'Okhla Phase 2' },
  documents,
  products: [{ brandName: 'TestRide', modelName: 'Single Light', exFactoryPrice: 19000, specs: { motorPower: '1000W' } }],
  plan: 'vendor-monthly',
  acceptTerms: true,
});

describe('become a vendor', () => {
  let fileId;
  let appId;

  it('accepts PDFs and rejects disguised files', async () => {
    const bad = await api().post('/api/v1/vendor-applications/files').attach('file', Buffer.from('not a pdf'), { filename: 'gst.pdf', contentType: 'application/pdf' });
    expect(bad.status).toBe(400);
    const res = await api().post('/api/v1/vendor-applications/files').attach('file', pdf, { filename: 'gst.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(201);
    fileId = res.body.data.fileId;
  });

  it('validates and stores an application without any founder fields', async () => {
    const invalid = await api().post('/api/v1/vendor-applications').send({ ...application([]), acceptTerms: false });
    expect(invalid.status).toBe(400);
    const res = await api().post('/api/v1/vendor-applications').send({ ...application([{ type: 'gst', label: 'GST Certificate', fileId, name: 'gst.pdf' }]), team: { founder: { name: 'X' } } });
    expect(res.status).toBe(201);
    expect(res.body.data.reference).toMatch(/^GEK-V-/);
    appId = res.body.data.id;
  });

  it('documents are private: not public, downloadable by admins only', async () => {
    expect((await api().get(`/api/v1/admin/vendor-applications/${appId}/files/${fileId}`)).status).toBe(401);
    const dl = await api().get(`/api/v1/admin/vendor-applications/${appId}/files/${fileId}`).set(auth.authorization ? { authorization: auth.authorization } : {});
    expect(dl.status).toBe(200);
    expect(dl.headers['content-type']).toBe('application/pdf');
  });

  it('admin lists, reads and updates applications', async () => {
    const h = { authorization: auth.authorization };
    const list = await api().get('/api/v1/admin/vendor-applications?status=new').set(h);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.counts.new).toBe(1);
    const one = await api().get(`/api/v1/admin/vendor-applications/${appId}`).set(h);
    expect(one.body.data.company.name).toBe('Shree Test Motors Pvt Ltd');
    // Old clients can register, but catalogue data now belongs only to uploads.
    expect(one.body.data.products).toEqual([]);
    expect(one.body.data.items).toEqual([]);
    expect(JSON.stringify(one.body.data)).not.toMatch(/founder/i);
    const upd = await api().patch(`/api/v1/admin/vendor-applications/${appId}`).set(h).send({ status: 'in_review', adminNote: 'Called, documents OK' });
    expect(upd.body.data.status).toBe('in_review');
  });

  it('creates the seller account from an application, then deletes the vendor permanently', async () => {
    const h = { authorization: auth.authorization };
    const made = await api().post(`/api/v1/admin/vendor-applications/${appId}/create-seller`).set(h).send({ password: 'Vendor#2026' });
    expect(made.status).toBe(201);
    const seller = await SellerProfile.findById(made.body.data.sellerId).lean();
    expect(seller.publicName).toBe('TestRide');
    expect((await api().post(`/api/v1/admin/vendor-applications/${appId}/create-seller`).set(h).send({ password: 'Vendor#2026' })).status).toBe(409);
    const login = await api().post('/api/v1/auth/login').send({ identifier: 'ravi@testride.invalid', password: 'Vendor#2026' });
    expect(login.body.data.user.roles).toContain('seller');

    await Product.create({ sellerId: seller._id, categoryId: seller.categoryIds[0] || seller._id, title: 'X', slug: 'x-del', status: 'published' });
    const del = await api().delete(`/api/v1/admin/sellers/${seller._id}`).set(h);
    expect(del.body.data).toMatchObject({ deleted: true, products: 1 });
    expect(await SellerProfile.exists({ _id: seller._id })).toBeNull();
    // Permanent: login account and application are removed, so the email can apply / register again.
    expect(await User.exists({ email: 'ravi@testride.invalid' })).toBeNull();
    expect(await VendorApplication.exists({ _id: appId })).toBeNull();
  });

  it('deletes an application together with its private files', async () => {
    const h = { authorization: auth.authorization };
    appId = String((await VendorApplication.create({ reference: 'GEK-V-DEL2', category: 'ev-2w', company: { name: 'Second Co' }, contactPerson: { name: 'Second', email: 'second@t.invalid', mobile: '9555555555' } }))._id);
    expect((await api().delete(`/api/v1/admin/vendor-applications/${appId}`).set(h)).body.data.deleted).toBe(true);
    expect((await api().get(`/api/v1/admin/vendor-applications/${appId}`).set(h)).status).toBe(404);
  });
});
