import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { adminLogin, api, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { Brand } from '../../src/models/Brand.js';
import { Category } from '../../src/models/Category.js';
import { Order } from '../../src/models/Order.js';

let fx; let admin; let seller; let child; let brand;
const tokenFor = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });

beforeAll(async () => {
  await setupDb();
  fx = await seedCatalogue();
  await User.create({ name: 'Root', email: 'levels-root@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('RootPass#1234', 4), staff: { roleKey: 'super_admin', status: 'active' } });
  admin = { authorization: (await adminLogin('levels-root@t.invalid', 'RootPass#1234')).authorization };
  seller = tokenFor(await User.findById(fx.s1.userId));
  brand = await Brand.create({ name: 'Voltline', slug: 'voltline', status: 'active' });
});
afterAll(teardownDb);

describe('main → sub → child categories, product type, brand and variants', () => {
  it('admin adds a child category under a sub-category but not a fourth level', async () => {
    const res = await api().post('/api/v1/admin/categories').set(admin).send({ name: 'Wall-mount LFP', parentId: String(fx.sub._id) });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data.level).toBe(2);
    child = res.body.data;
    expect((await api().post('/api/v1/admin/categories').set(admin).send({ name: 'Too deep', parentId: child._id })).status).toBe(400);
    const tree = (await api().get('/api/v1/admin/categories').set(admin)).body.data;
    expect(tree.find((c) => c.slug === 'ev-batteries').children[0].children[0].name).toBe('Wall-mount LFP');
  });

  it('seller lists a product with child category, brand, type and variants; buyers filter and buy a variant', async () => {
    const body = {
      title: 'Voltline Wall LFP 51V 100Ah', categoryId: String(fx.cat._id), subcategoryId: String(fx.sub._id), childCategoryId: child._id,
      brandId: String(brand._id), productType: 'Lithium-ion', price: 45000, moq: 2,
      variants: [{ name: 'With BMS display', price: 47000 }, { name: 'Without display', price: 44000, moq: 3 }],
      images: [{ url: '/uploads/products/a.webp' }],
    };
    const wrongChild = await api().post('/api/v1/seller/products').set(seller).send({ ...body, subcategoryId: '', childCategoryId: child._id });
    expect(wrongChild.status).toBe(400);
    const created = await api().post('/api/v1/seller/products').set(seller).send(body);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.data.id;
    const { Product } = await import('../../src/models/Product.js');
    await Product.updateOne({ _id: id }, { status: 'published' });
    const slug = (await Product.findById(id).lean()).slug;

    const list = await api().get('/api/v1/products').query({ category: 'ev-batteries', sub: 'lfp-batteries', child: child.slug });
    expect(list.body.data.map((p) => p.title)).toEqual(['Voltline Wall LFP 51V 100Ah']);
    expect((await api().get('/api/v1/products').query({ category: 'ev-batteries', type: 'lithium-ion' })).body.data).toHaveLength(1);
    expect((await api().get('/api/v1/products').query({ category: 'ev-batteries', brand: 'voltline' })).body.data).toHaveLength(1);
    const facets = (await api().get('/api/v1/products/facets').query({ category: 'ev-batteries' })).body.data;
    expect(facets.brands).toEqual([{ name: 'Voltline', slug: 'voltline', count: 1 }]);
    expect(facets.productTypes).toEqual([{ name: 'Lithium-ion', count: 1 }]);

    const cat = (await api().get('/api/v1/categories/ev-batteries/lfp-batteries')).body.data;
    expect(cat.childCategories[0]).toMatchObject({ slug: child.slug, productCount: 1 });
    const top = (await api().get('/api/v1/categories/ev-batteries')).body.data;
    expect(top.children[0].children[0].slug).toBe(child.slug);

    const page = (await api().get(`/api/v1/products/${slug}`)).body.data;
    expect(page.product).toMatchObject({ productType: 'Lithium-ion', childCategory: { slug: child.slug } });
    expect(page.product.buyOptions.map((o) => [o.label, o.priceMinor, o.moq])).toEqual([['Listed price (per Piece)', 4500000, 2], ['With BMS display', 4700000, 2], ['Without display', 4400000, 3]]);
    expect(page.breadcrumbs.at(-1).name).toBe('Wall-mount LFP');
    await Category.deleteOne({ _id: child._id }).catch(() => {});
  });
});

describe('dispatch docket', () => {
  it('seller ships with docket photos and can add more afterwards; buyer sees them', async () => {
    const buyer = tokenFor(await User.create({ name: 'Docket Buyer', email: 'docket-buyer@t.invalid', roles: ['buyer'] }));
    await api().post('/api/v1/cart/items').set(buyer).send({ productId: String(fx.p1._id) });
    const c = (await api().post('/api/v1/checkouts').set(buyer).send({ address: { name: 'Docket Buyer', phone: '9876500099', line1: 'Plot 7, Industrial Area', city: 'Pune', state: 'Maharashtra', pincode: '411001' } })).body.data;
    await api().post(`/api/v1/checkouts/${c._id}/payment`).set(buyer).send({ method: 'upi', utr: '512233445566' });
    expect((await api().post(`/api/v1/admin/shop-orders/payments/${c._id}/approve`).set(admin).send({ receivedAmount: c.amountMinor / 100 })).status).toBe(200);
    const order = await Order.findOne({ checkoutId: c._id }).lean();
    const s = (path, b) => api().post(`/api/v1/seller/orders/${order._id}/${path}`).set(seller).send(b);
    expect((await s('docket', { docketImages: ['/uploads/products/d.webp'] })).status).toBe(409); // not shipped yet
    await s('status', { status: 'packed' });
    const shipped = await s('status', { status: 'shipped', carrier: 'Gati', trackingNumber: 'DKT-1', invoiceNumber: 'INV-77', ewayBill: '331000112233', docketImages: ['/uploads/products/d1.webp'] });
    expect(shipped.body.data.shipment).toMatchObject({ invoiceNumber: 'INV-77', ewayBill: '331000112233', docketImages: ['/uploads/products/d1.webp'] });
    expect((await s('docket', { docketImages: ['https://evil.example/x.png'] })).status).toBe(400);
    const more = await s('docket', { docketImages: ['/uploads/products/d2.webp'] });
    expect(more.body.data.shipment.docketImages).toEqual(['/uploads/products/d1.webp', '/uploads/products/d2.webp']);
    expect((await api().get(`/api/v1/orders/${order._id}`).set(buyer)).body.data.shipment.docketImages).toHaveLength(2);
  });
});

describe('super admin sets a member password', () => {
  it('generates a password the member can sign in with; old sessions are revoked', async () => {
    const member = await User.create({ name: 'Forgetful Dealer', email: 'forgetful@t.invalid', phone: '9811100022', roles: ['buyer'], passwordHash: await bcrypt.hash('OldPass#123', 4) });
    const res = await api().post(`/api/v1/admin/users/${member._id}/set-password`).set(admin).send({ notify: false });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.password).toMatch(/^.{10}#\d\d$/);
    expect((await api().post('/api/v1/auth/login').send({ identifier: 'forgetful@t.invalid', password: res.body.data.password })).status).toBe(200);
    expect((await api().post('/api/v1/auth/login').send({ identifier: 'forgetful@t.invalid', password: 'OldPass#123' })).status).toBe(401);
    const custom = await api().post(`/api/v1/admin/users/${member._id}/set-password`).set(admin).send({ password: 'Dealer#2026x', notify: false });
    expect(custom.body.data.password).toBe('Dealer#2026x');
    expect((await api().post(`/api/v1/admin/users/${member._id}/set-password`).set(admin).send({ password: 'short' })).status).toBe(400);
  });

  it('is refused for non-super-admin staff', async () => {
    await User.create({ name: 'Ops', email: 'levels-ops@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('OpsPass#1234', 4), staff: { roleKey: 'operations_admin', status: 'active' } });
    const ops = { authorization: (await adminLogin('levels-ops@t.invalid', 'OpsPass#1234')).authorization };
    const member = await User.findOne({ email: 'forgetful@t.invalid' });
    const res = await api().post(`/api/v1/admin/users/${member._id}/set-password`).set(ops).send({});
    expect([403]).toContain(res.status);
  });
});
