import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import jwt from 'jsonwebtoken';
import { api, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';
import { AdminSession } from '../../src/models/Admin.js';
import { Truck, TruckBooking } from '../../src/models/Truck.js';
import { signAdminAccess } from '../../src/middleware/adminAuth.js';
import { buyOptions } from '../../src/services/orders.js';
import { readPackingList } from '../../src/services/packingList.js';
import { tokenFor } from '../../src/modules/logistics/trucks.routes.js';

const tokenOf = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });
let transporter; let buyer; let admin;
beforeAll(async () => {
  await setupDb();
  const tUser = await User.create({ name: 'Truck Owner', email: 'truck-owner@t.invalid', phone: '9811111111', roles: ['buyer', 'seller'] });
  await SellerProfile.create({ userId: tUser._id, legalName: 'Fast EV Carriers', publicName: 'Fast EV Carriers', slug: 'fast-ev-carriers', city: 'Gurugram', state: 'Haryana', stateSlug: 'haryana' });
  transporter = tokenOf(tUser);
  buyer = tokenOf(await User.create({ name: 'OEM Buyer', email: 'oem-buyer@t.invalid', roles: ['buyer'] }));
  const a = await User.create({ name: 'Ops', email: 'truck-ops@t.invalid', roles: ['buyer'], staff: { roleKey: 'super_admin', status: 'active' } });
  const s = await AdminSession.create({ userId: a._id, tokenHash: 'truck-admin', family: 'truck-admin', expiresAt: new Date(Date.now() + 3600000) });
  admin = { authorization: `Bearer ${signAdminAccess(a, s._id)}` };
});
afterAll(teardownDb);
beforeEach(async () => { await Promise.all([Truck.deleteMany({}), TruckBooking.deleteMany({})]); });

describe('colour / warranty / battery price options', () => {
  const product = (extra = {}) => ({
    priceMinor: null, moq: 1, currency: 'INR',
    listingDetails: { products: [{
      brandName: 'Volt', modelName: 'X1', priceNoWarranty: 21500, priceWarranty: 22500,
      colorways: [{ name: 'Black', hex: '#000000', images: ['/uploads/2026/11/a.webp'] }, { name: 'Red', price: 21000 }],
      batteries: [{ label: 'Lead acid 48V 32Ah', price: 9000, warrantyPrice: 9500 }],
    }] },
    ...extra,
  });
  it('creates one option per colour × warranty × battery with the right price', () => {
    const opts = buyOptions(product());
    expect(opts).toHaveLength(8);
    const find = (c, w, b) => opts.find((o) => o.colour === c && o.warranty === w && o.batteryIndex === b);
    expect(find('Black', 'no', -1).priceMinor).toBe(2150000);
    expect(find('Black', 'yes', 0).priceMinor).toBe(3200000); // 22,500 + 9,500
    expect(find('Red', 'no', -1).priceMinor).toBe(2100000); // colour price overrides the base
    expect(find('Red', 'yes', 0).label).toBe('Volt X1 · Red · 1-year warranty · with Lead acid 48V 32Ah');
  });
  it('foreign-currency listings are enquiry only', () => {
    expect(buyOptions(product({ currency: 'CNY', priceMinor: 500000 }))).toEqual([]);
  });
});

describe('CKD packing list Excel', () => {
  it('reads the Chinese factory format, splitting multi-line cells and mapping units', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('PL');
    ws.addRow(['Model: SL-80 + ZL3-80']);
    ws.addRow(['ITEM', 'Accessory CN Name', 'Accessory EN Name', 'Box Qty', 'Qty/ Box', 'Unit', 'Total']);
    ws.addRow(['序号', '配件中文名称', '配件英文名称', '总箱', '装箱', '单', '总']);
    ws.addRow(['战狼三代80：']);
    ws.addRow(['1-4', '仪表罩', 'INSTRUMENT HOOD SWITCHES', 4, 20, '只', 80]);
    ws.addRow(['67', '平叉护板\n转向灯', 'FORK PROTECTIVE BOARD\nTURNING LIGHT', 1, '30\n5', '付\n付', '30\n5']);
    const rows = await readPackingList(Buffer.from(await wb.xlsx.writeBuffer()));
    expect(rows).toEqual([
      { group: 'Packing list', sn: '1-4', name: 'INSTRUMENT HOOD SWITCHES', cn: '仪表罩', boxes: 4, perBox: 20, qty: 80, unit: 'pcs' },
      { group: 'Packing list', sn: '67', name: 'FORK PROTECTIVE BOARD', cn: '平叉护板', boxes: 1, perBox: 30, qty: 30, unit: 'pair' },
      { group: 'Packing list', sn: '67', name: 'TURNING LIGHT', cn: '转向灯', perBox: 5, qty: 5, unit: 'pair' },
    ]);
  });
});

describe('truck listing and booking', () => {
  const truck = { service: 'EV Scooter Transporter', vehicleTypes: ['2-Wheeler'], truckNumber: 'HR26AB1234', capacity: 12, from: { state: 'Haryana', city: '' }, to: { state: 'Gujarat', city: '' }, availableDate: new Date(Date.now() + 86400000).toISOString(), rateType: 'up-down-per-km', rate: 18, gps: true, vehicleModel: 'Tata 1109', bodyType: 'Closed container', lengthFt: 32, driverName: 'Ramesh', driverPhone: '9833333333', address: { line: 'Transport Nagar', city: 'Gurugram', state: 'Haryana', pincode: '122001' } };

  it('token slab follows the client sheet', () => {
    expect(tokenFor(800000)).toBe(25000);
    expect(tokenFor(1800000)).toBe(50000);
    expect(tokenFor(4000000)).toBe(100000);
    expect(tokenFor(9000000)).toBe(200000);
  });

  it('runs search → book → token → verify → confirm → in transit → delivered', async () => {
    const t = await api().post('/api/v1/seller/trucks').set(transporter).send(truck);
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    const found = await api().get('/api/v1/trucks').query({ from: 'haryana', to: 'Gujarat', vehicleType: '2-Wheeler', capacity: 10 });
    expect(found.body.data.map((x) => x.id)).toEqual([t.body.data.id]);
    expect((await api().get('/api/v1/trucks').query({ capacity: 20 })).body.data).toHaveLength(0);
    const byPin = (await api().get('/api/v1/trucks').query({ from: '122001' })).body.data;
    expect(byPin).toHaveLength(1);
    expect(byPin[0]).toMatchObject({ vehicleModel: 'Tata 1109', address: { city: 'Gurugram' } });
    expect(byPin[0].driverPhone).toBeUndefined(); // driver number only after confirmation

    const pickupDate = new Date(Date.now() + 2 * 86400000).toISOString();
    const booking = await api().post('/api/v1/truck-bookings').set(buyer).send({ truckId: t.body.data.id, pickupDate, vehicleType: '2-Wheeler', quantity: 12, distanceKm: 1000, name: 'OEM Buyer', phone: '9822222222', pickupAddress: 'Plot 4, Sector 37, Gurugram' });
    expect(booking.status, JSON.stringify(booking.body)).toBe(201);
    expect(booking.body.data).toMatchObject({ estimateMinor: 1800000, tokenMinor: 50000, remainingMinor: 1750000, status: 'awaiting_token' });
    expect(booking.body.data.qrDataUrl).toMatch(/^data:image\/png/);
    const id = booking.body.data._id;
    expect((await api().get('/api/v1/seller/truck-bookings').set(transporter)).body.data).toHaveLength(0); // unpaid requests stay hidden

    expect((await api().post(`/api/v1/truck-bookings/${id}/token`).set(buyer).send({ method: 'upi', utr: 'UTR123456789' })).body.data.status).toBe('requested');
    const early = await api().post(`/api/v1/seller/truck-bookings/${id}/status`).set(transporter).send({ status: 'confirmed' });
    expect(early.status).toBe(409);
    expect((await api().post(`/api/v1/admin/truck-bookings/${id}/verify-token`).set(admin).send({ receivedAmount: 400 })).status).toBe(400);
    expect((await api().post(`/api/v1/admin/truck-bookings/${id}/verify-token`).set(admin).send({ receivedAmount: 500 })).body.data.payment.status).toBe('verified');
    for (const status of ['confirmed', 'in_transit', 'delivered']) {
      const r = await api().post(`/api/v1/seller/truck-bookings/${id}/status`).set(transporter).send({ status });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
    }
    const mine = await api().get(`/api/v1/truck-bookings/${id}`).set(buyer);
    expect(mine.body.data).toMatchObject({ status: 'delivered', pickupAddress: 'Plot 4, Sector 37, Gurugram', transporterContact: { name: 'Fast EV Carriers', phone: '9811111111', driverName: 'Ramesh', driverPhone: '9833333333' } });
    expect((await api().post(`/api/v1/seller/truck-bookings/${id}/status`).set(transporter).send({ status: 'in_transit' })).status).toBe(409);
  });

  it('validates the truck number and capacity, and blocks self-booking', async () => {
    expect((await api().post('/api/v1/seller/trucks').set(transporter).send({ ...truck, truckNumber: 'abc' })).status).toBe(400);
    const t = await api().post('/api/v1/seller/trucks').set(transporter).send(truck);
    const body = { truckId: t.body.data.id, pickupDate: new Date(Date.now() + 86400000).toISOString(), vehicleType: '2-Wheeler', quantity: 50, distanceKm: 100, name: 'X Y', phone: '9822222222', pickupAddress: 'Main road, Surat' };
    expect((await api().post('/api/v1/truck-bookings').set(buyer).send(body)).status).toBe(400);
    expect((await api().post('/api/v1/truck-bookings').set(transporter).send({ ...body, quantity: 2 })).status).toBe(400);
    expect((await api().post('/api/v1/truck-bookings').send({ ...body, quantity: 2 })).status).toBe(401);
  });
});
