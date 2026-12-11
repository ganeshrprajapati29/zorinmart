import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { api, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';
import { Category } from '../../src/models/Category.js';
import { Product } from '../../src/models/Product.js';
import { Enquiry } from '../../src/models/Enquiry.js';
import { buyOptions } from '../../src/services/orders.js';

const tokenOf = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });
let buyer; let sellerToken; let transporterToken; let product; let onRequest;
beforeAll(async () => {
  await setupDb();
  const sUser = await User.create({ name: 'OEM Owner', email: 'oem-owner@t.invalid', phone: '9811100000', roles: ['buyer', 'seller'] });
  const seller = await SellerProfile.create({ userId: sUser._id, legalName: 'Volt Motors Pvt Ltd', publicName: 'Volt Motors', slug: 'volt-motors', city: 'Delhi', state: 'Delhi', stateSlug: 'delhi', contact: { phone: '9811122222', email: 'sales@volt.invalid' }, address: { line: 'Plot 5, Okhla' } });
  sellerToken = tokenOf(sUser);
  const tUser = await User.create({ name: 'Carrier', email: 'carrier@t.invalid', roles: ['buyer', 'seller'] });
  await SellerProfile.create({ userId: tUser._id, legalName: 'Carrier', publicName: 'Carrier', slug: 'carrier', city: 'Delhi', state: 'Delhi', stateSlug: 'delhi', vendorCategories: ['logistics'] });
  transporterToken = tokenOf(tUser);
  buyer = tokenOf(await User.create({ name: 'Dealer', email: 'dealer-po@t.invalid', roles: ['buyer'] }));
  const cat = await Category.create({ name: 'Scooters PO', slug: 'scooters-po', level: 0 });
  const base = { sellerId: seller._id, categoryId: cat._id, images: [{ url: '/images/x.svg' }], status: 'published', moq: 1 };
  product = await Product.create({ ...base, title: 'Volt X1 scooter', slug: 'volt-x1-po', priceMinor: 2150000, variants: [{ name: 'Red', priceMinor: 2200000, warranty: '1 year', images: ['/uploads/2026/11/red.webp'] }] });
  onRequest = await Product.create({ ...base, title: 'Custom e-loader', slug: 'custom-loader-po' }); // no price
});
afterAll(teardownDb);

describe('place order', () => {
  it('sends an order request and returns the seller company details', async () => {
    const res = await api().post('/api/v1/order-requests').set(buyer).send({ productId: String(product._id), optionKey: 'variant:Red', quantity: 2, name: 'Dealer', phone: '9822200000', address: 'Shop 1, MG Road, Pune 411001' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({ quantity: 2, optionLabel: 'Red · 1 year', unitPriceMinor: 2200000, company: { name: 'Volt Motors', phone: '9811122222', email: 'sales@volt.invalid' } });
    const e = await Enquiry.findById(res.body.data.id).lean();
    expect(e).toMatchObject({ kind: 'order', quantity: 2, order: { optionLabel: 'Red · 1 year', address: 'Shop 1, MG Road, Pune 411001' } });
    expect((await api().get('/api/v1/seller/enquiries').set(sellerToken)).body.data[0].kind).toBe('order');
  });
  it('works for products without a price and needs sign-in', async () => {
    const body = { productId: String(onRequest._id), quantity: 5, name: 'Dealer', phone: '9822200000', address: 'Shop 1, MG Road, Pune' };
    const res = await api().post('/api/v1/order-requests').set(buyer).send(body);
    expect(res.status).toBe(201);
    expect(res.body.data.unitPriceMinor).toBeNull();
    expect((await api().post('/api/v1/order-requests').send(body)).status).toBe(401);
    expect((await api().post('/api/v1/order-requests').set(sellerToken).send(body)).status).toBe(400); // own product
  });
  it('variant photos and warranty reach the cart option', () => {
    const opt = buyOptions(product.toObject()).find((o) => o.key === 'variant:Red');
    expect(opt).toMatchObject({ label: 'Red · 1 year', images: ['/uploads/2026/11/red.webp'] });
  });
});

describe('battery variants of EV models', () => {
  it('adds the battery variant price to the colour price', () => {
    const opts = buyOptions({ moq: 1, currency: 'INR', listingDetails: { products: [{ modelName: 'X1', priceNoWarranty: 20000, colorways: [{ name: 'Black' }], batteryVariants: [{ chemistry: 'LFP', voltage: 48, capacity: 30, warranty: '1 + 2', price: 15000, remarks: 'with charger' }, { chemistry: 'Lead acid', voltage: 48, capacity: 32 }] }] } });
    expect(opts.map((o) => [o.label, o.priceMinor])).toEqual([
      ['X1 · Black · Without warranty · without battery', 2000000],
      ['X1 · Black · Without warranty · with LFP 48V 30Ah · warranty 1 + 2', 3500000],
    ]); // a variant without a price is not sold
  });
});

describe('seller panel sections', () => {
  it('shows truck listing only to transporters', async () => {
    expect((await api().get('/api/v1/seller/capabilities').set(sellerToken)).body.data.transporter).toBe(false);
    expect((await api().get('/api/v1/seller/capabilities').set(transporterToken)).body.data.transporter).toBe(true);
  });
});
