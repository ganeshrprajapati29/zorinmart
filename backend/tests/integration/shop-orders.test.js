import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { adminLogin, api, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { Product } from '../../src/models/Product.js';
import { Checkout, Order } from '../../src/models/Order.js';

let fx; let admin; let buyer; let seller1; let seller2;
const tokenFor = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });
const address = { name: 'Ravi Dealer', phone: '9876500011', line1: 'Shop 4, Main Market', city: 'Bareilly', state: 'Uttar Pradesh', pincode: '243001' };

beforeAll(async () => {
  await setupDb();
  fx = await seedCatalogue();
  await Product.updateOne({ _id: fx.p1._id }, { $set: { listingDetails: { category: 'ev-2w', products: [{ brandName: 'Volt', modelName: 'X1', specs: { frontBrake: 'Disc', rearBrake: 'Drum', frontTyre: '10 inch', rearTyre: '12 inch', frontSuspension: 'Telescopic' }, pricing: [{ label: 'Lead-acid 60V-32Ah + charger', price: 52000 }] }] } } });
  await User.create({ name: 'Ops', email: 'shop-ops@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('OpsPass#1234', 4), staff: { roleKey: 'super_admin', status: 'active' } });
  admin = { authorization: (await adminLogin('shop-ops@t.invalid', 'OpsPass#1234')).authorization };
  buyer = tokenFor(await User.create({ name: 'Ravi Dealer', email: 'ravi-dealer@t.invalid', roles: ['buyer'] }));
  seller1 = tokenFor(await User.findById(fx.s1.userId));
  seller2 = tokenFor(await User.findById(fx.s2.userId));
});
afterAll(teardownDb);

describe('product page for buyers', () => {
  it('shows the seller listing specs (front / rear) and the buy options', async () => {
    const p = (await api().get(`/api/v1/products/${fx.p1.slug}`)).body.data.product;
    expect(p.listing.models[0].specs).toEqual(expect.arrayContaining([{ label: 'Front brake', value: 'Disc' }, { label: 'Rear brake', value: 'Drum' }, { label: 'Rear tyre size', value: '12 inch' }]));
    expect(p.buyOptions.map((o) => o.label)).toEqual(['Listed price (per Piece)', 'Volt X1 — Lead-acid 60V-32Ah + charger']);
    expect(p.buyOptions[1]).toMatchObject({ priceMinor: 5200000, moq: 5 });
  });
});

describe('cart → checkout → payment → dispatch', () => {
  let checkoutId; let order1; let order2;

  it('adds to cart with MOQ, merges lines and blocks own listings', async () => {
    expect((await api().get('/api/v1/cart')).status).toBe(401);
    const a = await api().post('/api/v1/cart/items').set(buyer).send({ productId: String(fx.p1._id), optionKey: 'Volt X1 — Lead-acid 60V-32Ah + charger', quantity: 2 });
    expect(a.status).toBe(200);
    expect(a.body.data.items[0]).toMatchObject({ quantity: 5, unitPriceMinor: 5200000 }); // raised to MOQ
    await api().post('/api/v1/cart/items').set(buyer).send({ productId: String(fx.p2._id) });
    const c = await api().post('/api/v1/cart/items').set(buyer).send({ productId: String(fx.p1._id), optionKey: 'Volt X1 — Lead-acid 60V-32Ah + charger', quantity: 6 });
    expect(c.body.data.items).toHaveLength(2);
    expect(c.body.data.totalMinor).toBe(6 * 5200000 + 5 * 2450000);
    expect((await api().post('/api/v1/cart/items').set(buyer).send({ productId: String(fx.p1._id), optionKey: 'made-up' })).status).toBe(400);
    expect((await api().post('/api/v1/cart/items').set(seller1).send({ productId: String(fx.p1._id) })).status).toBe(400);
    const line = c.body.data.items[1];
    expect((await api().patch(`/api/v1/cart/items/${line.id}`).set(buyer).send({ quantity: 7 })).body.data.items[1].quantity).toBe(7);
  });

  it('checks out into one order per seller with a single payment', async () => {
    expect((await api().post('/api/v1/checkouts').set(buyer).send({ address: { ...address, pincode: '400001' } })).status).toBe(400);
    const res = await api().post('/api/v1/checkouts').set(buyer).send({ address, note: 'Call before delivery' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    checkoutId = res.body.data._id;
    expect(res.body.data.orders).toHaveLength(2);
    expect(res.body.data.amountMinor).toBe(6 * 5200000 + 7 * 2450000);
    expect(res.body.data.qrDataUrl).toMatch(/^data:image\/png/);
    expect((await api().get('/api/v1/cart').set(buyer)).body.data.items).toHaveLength(0);
    const orders = await Order.find({ checkoutId }).lean();
    order1 = orders.find((o) => String(o.sellerId) === String(fx.s1._id));
    order2 = orders.find((o) => String(o.sellerId) === String(fx.s2._id));
    expect(order1.items[0].specs).toEqual(expect.arrayContaining([{ label: 'Front brake', value: 'Disc' }]));
    expect((await api().get('/api/v1/seller/orders').set(seller1)).body.data).toHaveLength(0); // unpaid orders stay hidden from sellers
  });

  it('admin verifies the payment, then the seller packs, ships and delivers', async () => {
    expect((await api().post(`/api/v1/checkouts/${checkoutId}/payment`).set(buyer).send({ method: 'upi', utr: '412233445566' })).status).toBe(200);
    expect((await Order.findById(order1._id)).status).toBe('payment_review');
    expect((await api().post(`/api/v1/admin/shop-orders/payments/${checkoutId}/approve`).set(admin).send({ receivedAmount: 1000 })).status).toBe(400);
    const ok = await api().post(`/api/v1/admin/shop-orders/payments/${checkoutId}/approve`).set(admin).send({ receivedAmount: (6 * 5200000 + 7 * 2450000) / 100 });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await Checkout.findById(checkoutId)).status).toBe('paid');

    const desk = await api().get('/api/v1/seller/orders').set(seller1);
    expect(desk.body.data.map((o) => o.orderNumber)).toEqual([order1.orderNumber]);
    expect((await api().get(`/api/v1/seller/orders/${order2._id}`).set(seller1)).status).toBe(404);
    const s = (body) => api().post(`/api/v1/seller/orders/${order1._id}/status`).set(seller1).send(body);
    expect((await s({ status: 'shipped', carrier: 'VRL' })).status).toBe(409); // must pack first
    expect((await s({ status: 'packed' })).body.data.status).toBe('packed');
    expect((await s({ status: 'shipped', carrier: 'VRL Logistics' })).status).toBe(400); // needs LR / tracking
    const shipped = await s({ status: 'shipped', carrier: 'VRL Logistics', trackingNumber: 'LR-99812', vehicleNumber: 'UP25 AB 1234' });
    expect(shipped.body.data.shipment).toMatchObject({ carrier: 'VRL Logistics', trackingNumber: 'LR-99812' });
    const mine = await api().get(`/api/v1/orders/${order1._id}`).set(buyer);
    expect(mine.body.data.status).toBe('shipped');
    expect(mine.body.data.timeline.map((t) => t.status)).toEqual(['pending_payment', 'payment_review', 'confirmed', 'packed', 'shipped']);
    expect((await api().post(`/api/v1/orders/${order1._id}/status`).set(buyer).send({ status: 'delivered' })).body.data.status).toBe('delivered');
  });

  it('buyer cancels a paid order before dispatch and admin settles the refund', async () => {
    const c = await api().post(`/api/v1/orders/${order2._id}/status`).set(buyer).send({ status: 'cancelled', note: 'Ordered by mistake' });
    expect(c.body.data).toMatchObject({ status: 'cancelled', refund: { status: 'pending' } });
    const list = await api().get('/api/v1/admin/shop-orders?status=refund_pending').set(admin);
    expect(list.body.data.map((o) => o.orderNumber)).toEqual([order2.orderNumber]);
    expect((await api().post(`/api/v1/admin/shop-orders/${order2._id}/refund`).set(admin).send({ reference: 'NEFT-REF-1', amount: 171500 })).body.data.refund.status).toBe('refunded');
    expect((await api().post(`/api/v1/orders/${order1._id}/status`).set(buyer).send({ status: 'cancelled' })).status).toBe(409); // delivered
  });

  it('unpaid checkouts can be cancelled by the buyer; UTRs cannot be reused', async () => {
    await api().post('/api/v1/cart/items').set(buyer).send({ productId: String(fx.p2._id) });
    const c2 = (await api().post('/api/v1/checkouts').set(buyer).send({ address })).body.data;
    expect((await api().post(`/api/v1/checkouts/${c2._id}/payment`).set(buyer).send({ method: 'upi', utr: '412233445566' })).status).toBe(409);
    expect((await api().post(`/api/v1/checkouts/${c2._id}/cancel`).set(buyer)).body.data.status).toBe('cancelled');
    expect((await Order.find({ checkoutId: c2._id })).every((o) => o.status === 'cancelled')).toBe(true);
    expect((await api().get(`/api/v1/checkouts/${c2._id}`).set(seller2)).status).toBe(404);
  });
});
