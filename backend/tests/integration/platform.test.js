import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { adminLogin, api, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { Notification, DeviceToken } from '../../src/models/Engagement.js';
import { Product } from '../../src/models/Product.js';

let fx;
let adminAuth;
let sellerAuth;
let buyerAuth;

beforeAll(async () => {
  await setupDb();
  fx = await seedCatalogue();
  await User.create({ name: 'Admin', email: 'admin@t.invalid', roles: ['superadmin', 'admin'], passwordHash: await bcrypt.hash('AdminPass123', 4) });
  adminAuth = { authorization: (await adminLogin('admin@t.invalid', 'AdminPass123')).authorization };
  const reg = await api().post('/api/v1/auth/register').set('x-client-platform', 'mobile').send({ name: 'Real Seller', email: 'rs@t.invalid', phone: '9111111111', password: 'secret123', role: 'seller' });
  sellerAuth = { authorization: `Bearer ${reg.body.data.accessToken}` };
  await api().post('/api/v1/seller/onboarding').set(sellerAuth).send({ legalName: 'Real EV Pvt Ltd', publicName: 'Real EV', businessType: 'manufacturer', city: 'Pune', state: 'Maharashtra', categoryIds: [String(fx.cat._id)] });
  const b = await api().post('/api/v1/auth/register').set('x-client-platform', 'mobile').send({ name: 'Buyer', email: 'b@t.invalid', phone: '9222222222', password: 'secret123' });
  buyerAuth = { authorization: `Bearer ${b.body.data.accessToken}` };
});
afterAll(teardownDb);

describe('admin access', () => {
  it('blocks non-admins', async () => {
    // Marketplace tokens are not admin tokens at all.
    expect((await api().get('/api/v1/admin/dashboard').set(buyerAuth)).status).toBe(401);
    expect((await api().get('/api/v1/admin/dashboard')).status).toBe(401);
  });
  it('returns dashboard counts and service status', async () => {
    const res = await api().get('/api/v1/admin/dashboard').set(adminAuth);
    expect(res.status).toBe(200);
    expect(res.body.data.counts.products).toBe(2);
    expect(res.body.data.services).toHaveProperty('sms');
  });
});

describe('uploads and seller products', () => {
  let url;
  let productId;

  it('re-encodes uploaded photos to webp', async () => {
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#0a8' } }).png().toBuffer();
    const res = await api().post('/api/v1/uploads/images').set(sellerAuth).attach('images', png, { filename: 'p.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    url = res.body.data.urls[0];
    expect(url).toMatch(/^\/uploads\/\d{4}\/\d{2}\/[a-f0-9]{24}\.webp$/);
    expect((await api().get(url)).status).toBe(200);
  });

  it('rejects non-images', async () => {
    const res = await api().post('/api/v1/uploads/images').set(sellerAuth).attach('images', Buffer.from('not an image'), { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
  });

  it('seller products go to review, not straight to the public catalogue', async () => {
    const listingDetails = { category: 'ev-batteries', products: [], items: [{ group: 'Battery prices', name: 'LI battery 48V-30Ah', note: '1-year warranty', price: 19000 }], details: { bms: 'Smart BMS' }, notes: 'Dealer delivery available' };
    const res = await api().post('/api/v1/seller/products').set(sellerAuth).send({ title: 'Real LFP Battery 48V 100Ah', categoryId: String(fx.cat._id), images: [{ url }], price: 52000, moq: 2, listingDetails });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('submitted');
    productId = res.body.data.id;
    expect(res.body.data.listingDetails).toEqual(listingDetails);
    const saved = await api().get(`/api/v1/seller/products/${productId}`).set(sellerAuth);
    expect(saved.body.data.listingDetails).toEqual(listingDetails);
    const pub = await api().get('/api/v1/products').query({ q: 'Real LFP' });
    expect(pub.body.data).toHaveLength(0);
  });

  it('serves the shared category-specific upload fields and validates listing input', async () => {
    const config = await api().get('/api/v1/listing-fields');
    expect(config.status).toBe(200);
    expect(config.body.data.categories.find((c) => c.key === 'ev-batteries').fields[0][0]).toBe('bms');
    expect(config.body.data.categories.find((c) => c.key === 'digital-marketing').services).toHaveProperty('Digital Marketing');
    const bad = await api().patch(`/api/v1/seller/products/${productId}`).set(sellerAuth).send({ listingDetails: { category: 'unknown', items: [] } });
    expect(bad.status).toBe(400);
    const negative = await api().patch(`/api/v1/seller/products/${productId}`).set(sellerAuth).send({ listingDetails: { category: 'ev-batteries', items: [{ name: 'Battery', price: -1 }] } });
    expect(negative.status).toBe(400);
  });

  it('requires a photo', async () => {
    const res = await api().post('/api/v1/seller/products').set(sellerAuth).send({ title: 'No photo product', categoryId: String(fx.cat._id), images: [] });
    expect(res.status).toBe(400);
  });

  it('admin approval publishes it and notifies the seller', async () => {
    const res = await api().patch(`/api/v1/admin/products/${productId}`).set(adminAuth).send({ status: 'published' });
    expect(res.status).toBe(200);
    expect(res.body.data.listingDetails.details.bms).toBe('Smart BMS');
    const pub = await api().get('/api/v1/products').query({ q: 'Real LFP' });
    expect(pub.body.data).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 100));
    const seller = await User.findOne({ email: 'rs@t.invalid' });
    expect(await Notification.countDocuments({ userId: seller._id, type: 'product' })).toBe(1);
  });

  it("other sellers cannot edit someone else's product", async () => {
    const other = await api().patch(`/api/v1/seller/products/${fx.p1._id}`).set(sellerAuth).send({ title: 'Hijacked title here' });
    expect(other.status).toBe(404);
  });

  it('editing sends a product back to review', async () => {
    const res = await api().patch(`/api/v1/seller/products/${productId}`).set(sellerAuth).send({ price: 50000 });
    expect(res.body.data.status).toBe('submitted');
    expect(res.body.data.priceMinor).toBe(5000000);
  });
});

describe('enquiry notifications', () => {
  it('notifies the seller when a buyer enquires', async () => {
    const product = await Product.findOne({ title: 'Real LFP Battery 48V 100Ah' });
    await Product.updateOne({ _id: product._id }, { status: 'published' });
    const res = await api().post('/api/v1/enquiries').set(buyerAuth).send({ productId: String(product._id), name: 'Buyer', phone: '9222222222', message: 'Need 20 units for my dealership' });
    expect(res.status).toBe(201);
    await new Promise((r) => setTimeout(r, 150));
    const seller = await User.findOne({ email: 'rs@t.invalid' });
    const n = await Notification.findOne({ userId: seller._id, type: 'enquiry' });
    expect(n.title).toBe('New enquiry received');
  });
});

describe('loans and logistics', () => {
  it('stores a loan enquiry and lists it for the owner and admin', async () => {
    const res = await api().post('/api/v1/loans/enquiries').set(buyerAuth).send({ name: 'Buyer', phone: '9222222222', purpose: 'business-loan', amount: 1500000, city: 'Indore', state: 'Madhya Pradesh' });
    expect(res.status).toBe(201);
    const mine = await api().get('/api/v1/loans/my-enquiries').set(buyerAuth);
    expect(mine.body.data[0].amountMinor).toBe(150000000);
    const admin = await api().get('/api/v1/admin/loans').set(adminAuth);
    expect(admin.body.meta.total).toBe(1);
    const upd = await api().patch(`/api/v1/admin/loans/${admin.body.data[0]._id}`).set(adminAuth).send({ status: 'contacted' });
    expect(upd.body.data.status).toBe('contacted');
  });

  it('loan purposes come from the admin-editable list', async () => {
    const pub = await api().get('/api/v1/form-options');
    expect(pub.body.data.loanPurposes.map((o) => o.label)).toEqual(['Business Loan', 'Personal Loan', 'OD Limit', 'EV 2-Wheeler Loan Support', 'E-Rickshaw & L5', 'Other']);
    const unknown = await api().post('/api/v1/loans/enquiries').send({ name: 'Asha', phone: '9222222223', purpose: 'gold-loan', city: 'Pune', state: 'Maharashtra' });
    expect(unknown.status).toBe(400);
    const put = await api().put('/api/v1/admin/form-options').set(adminAuth).send({ loanPurposes: [...pub.body.data.loanPurposes, { key: 'gold-loan', label: 'Gold Loan', link: 'https://partner.example.com' }], loadTypes: pub.body.data.loadTypes });
    expect(put.status).toBe(200);
    const ok = await api().post('/api/v1/loans/enquiries').send({ name: 'Asha', phone: '9222222223', purpose: 'gold-loan', city: 'Pune', state: 'Maharashtra' });
    expect(ok.status).toBe(201);
    expect((await api().put('/api/v1/admin/form-options').set(adminAuth).send({ loanPurposes: [], loadTypes: pub.body.data.loadTypes })).status).toBe(400);
  });

  it('validates and stores a truck booking request', async () => {
    const bad = await api().post('/api/v1/logistics/requests').send({ name: 'X', phone: '123' });
    expect(bad.status).toBe(400);
    const res = await api().post('/api/v1/logistics/requests').send({ name: 'Ravi', phone: '9333333333', pickupCity: 'Ludhiana', pickupState: 'Punjab', dropCity: 'Patna', dropState: 'Bihar', loadType: 'scooters', quantity: '40 scooters' });
    expect(res.status).toBe(201);
    const admin = await api().get('/api/v1/admin/logistics').set(adminAuth);
    const upd = await api().patch(`/api/v1/admin/logistics/${admin.body.data[0]._id}`).set(adminAuth).send({ status: 'quoted', quote: 42000 });
    expect(upd.body.data.quoteMinor).toBe(4200000);
  });
});

describe('RFQ moderation and lead matching', () => {
  it('notifies sellers in the category when an RFQ is approved', async () => {
    const r = await api().post('/api/v1/requirements').set(buyerAuth).send({ title: 'Need 100 LFP batteries', categoryId: String(fx.cat._id), name: 'Buyer', phone: '9222222222', quantity: 100, unit: 'Piece', state: 'Bihar', city: 'Patna' });
    expect(r.status).toBe(201);
    const upd = await api().patch(`/api/v1/admin/requirements/${r.body.data.id}`).set(adminAuth).send({ moderationStatus: 'approved' });
    expect(upd.status).toBe(200);
    await new Promise((res) => setTimeout(res, 150));
    const seller = await User.findOne({ email: 'rs@t.invalid' });
    expect(await Notification.countDocuments({ userId: seller._id, type: 'lead' })).toBe(1);
  });
});

describe('notifications, devices and account deletion', () => {
  it('lists notifications with an unread count and marks all read', async () => {
    const list = await api().get('/api/v1/notifications').set(sellerAuth);
    expect(list.body.meta.unread).toBeGreaterThan(0);
    await api().post('/api/v1/notifications/read-all').set(sellerAuth);
    expect((await api().get('/api/v1/notifications/unread-count').set(sellerAuth)).body.data.unread).toBe(0);
  });

  it('registers guest and user push tokens', async () => {
    await api().post('/api/v1/devices/push-token').send({ token: 'guest-token-0123456789-abcdef' });
    await api().post('/api/v1/devices/push-token').set(buyerAuth).send({ token: 'buyer-token-0123456789-abcdef' });
    expect(await DeviceToken.countDocuments()).toBe(2);
  });

  it('deletes the account, revoking access and personal data', async () => {
    expect((await api().delete('/api/v1/account').set(buyerAuth).send({ confirm: 'nope' })).status).toBe(400);
    const res = await api().delete('/api/v1/account').set(buyerAuth).send({ confirm: 'DELETE' });
    expect(res.status).toBe(200);
    const u = await User.findOne({ name: 'Deleted user' }).lean();
    expect(u.email).toBeUndefined();
    expect(u.phone).toBeUndefined();
    expect((await api().get('/api/v1/auth/me').set(buyerAuth)).status).toBe(401);
    expect(await DeviceToken.countDocuments({ token: 'buyer-token-0123456789-abcdef' })).toBe(0);
  });

  it('admin can broadcast', async () => {
    const res = await api().post('/api/v1/admin/notifications/broadcast').set(adminAuth).send({ title: 'Festive offer', body: 'Zero listing fee this week', audience: 'sellers' });
    expect(res.status).toBe(200);
    expect(res.body.data.users).toBeGreaterThan(0);
  });
});
