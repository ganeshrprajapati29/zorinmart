import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { api, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';
import { Truck } from '../../src/models/Truck.js';
import { setGeocoder } from '../../src/services/geocode.js';

const tokenOf = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });
// Fake OpenStreetMap: a few known places, everything else unknown.
const PLACES = {
  'transport nagar, gurugram, haryana, 122001': { lat: 28.4595, lng: 77.0266 },
  '385565, gujarat': { lat: 24.3966, lng: 71.6267 },
  'pune, maharashtra': { lat: 18.5204, lng: 73.8567 },
  'mumbai': { lat: 19.076, lng: 72.8777 },
};
const searched = [];
let transporter;
beforeAll(async () => {
  await setupDb();
  setGeocoder({
    search: async (q) => { searched.push(q); const p = PLACES[q.toLowerCase()]; return p ? [{ label: q, ...p, city: '', state: '', pincode: '' }] : []; },
    reverse: async () => ({ label: 'Okhla Phase 2, New Delhi', line: 'Okhla Phase 2', city: 'New Delhi', state: 'Delhi', pincode: '110020' }),
  });
  const u = await User.create({ name: 'Map Carrier', email: 'map-carrier@t.invalid', phone: '9811100001', roles: ['buyer', 'seller'] });
  await SellerProfile.create({ userId: u._id, legalName: 'Map Carriers', publicName: 'Map Carriers', slug: 'map-carriers', city: 'Gurugram', state: 'Haryana', stateSlug: 'haryana', vendorCategories: ['logistics'] });
  transporter = tokenOf(u);
});
afterAll(async () => { setGeocoder(null); await teardownDb(); });
beforeEach(async () => { await Truck.deleteMany({}); searched.length = 0; });

const body = (extra = {}) => ({ service: 'EV Scooter Transporter', vehicleTypes: ['2-Wheeler'], truckNumber: 'HR26AB1234', capacity: 12, from: { state: 'Haryana', city: '' }, to: { state: 'Gujarat', city: '' }, availableDate: new Date(Date.now() + 86400000).toISOString(), rateType: 'fixed', rate: 15000, address: { line: '', city: '', state: '', pincode: '' }, ...extra });
const add = (extra) => api().post('/api/v1/seller/trucks').set(transporter).send(body(extra));

describe('trucks on OpenStreetMap', () => {
  it('saves the seller map pin as the truck location', async () => {
    const res = await add({ location: { lat: 28.5355, lng: 77.391 } });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data.location).toEqual({ lat: 28.5355, lng: 77.391, source: 'pin' });
    const doc = await Truck.findById(res.body.data.id).lean();
    expect(doc.location).toEqual({ type: 'Point', coordinates: [77.391, 28.5355] });
    expect(searched).toEqual([]); // a pin needs no geocoding
  });

  it('places a truck without a pin from its address, then pincode, then route start', async () => {
    const full = await add({ address: { line: 'Transport Nagar', city: 'Gurugram', state: 'Haryana', pincode: '122001' } });
    expect(full.body.data.location).toMatchObject({ lat: 28.4595, lng: 77.0266, source: 'address' });
    const pin = await add({ truckNumber: 'GJ08AB1234', address: { line: '', city: 'Tharadh', state: 'Gujarat', pincode: '385565' } });
    expect(pin.body.data.location).toMatchObject({ lat: 24.3966, lng: 71.6267 }); // "Tharadh, Gujarat, 385565" unknown → pincode
    const route = await add({ truckNumber: 'MH12AB1234', from: { state: 'Maharashtra', city: 'Pune' } });
    expect(route.body.data.location).toMatchObject({ lat: 18.5204, lng: 73.8567 });
    const none = await add({ truckNumber: 'KA01AB1234', from: { state: 'PAN India', city: '' } });
    expect(none.status).toBe(201);
    expect(none.body.data.location).toBeNull(); // nothing to place: listed, just not on the map
  });

  it('moves the truck when the seller edits the pin and rejects points outside India', async () => {
    const t = (await add({ location: { lat: 28.5, lng: 77.3 } })).body.data;
    const moved = await api().patch(`/api/v1/seller/trucks/${t.id}`).set(transporter).send(body({ location: { lat: 19.07, lng: 72.88 } }));
    expect(moved.body.data.location).toMatchObject({ lat: 19.07, lng: 72.88, source: 'pin' });
    expect((await add({ location: { lat: 51.5, lng: -0.12 } })).status).toBe(400); // London
  });

  it('finds trucks near a point, nearest first, and lists map points', async () => {
    await add({ truckNumber: 'DL01AB1111', location: { lat: 28.61, lng: 77.21 } }); // Delhi
    await add({ truckNumber: 'HR26AB2222', location: { lat: 28.46, lng: 77.03 } }); // Gurugram
    await add({ truckNumber: 'MH01AB3333', location: { lat: 19.07, lng: 72.88 } }); // Mumbai
    const near = await api().get('/api/v1/trucks').query({ lat: 28.5, lng: 77.1, radiusKm: 100 });
    expect(near.body.data.map((t) => t.truckNumber)).toEqual(['HR26AB2222', 'DL01AB1111']);
    expect(near.body.data[0].distanceKm).toBeLessThan(20);
    expect(near.body.meta.total).toBe(2);
    const all = await api().get('/api/v1/trucks/map');
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(3);
    expect(all.body.data.every((t) => t.location && !t.driverPhone)).toBe(true);
    const filtered = await api().get('/api/v1/trucks/map').query({ from: 'Haryana', lat: 28.5, lng: 77.1, radiusKm: 50 });
    expect(filtered.body.data.map((t) => t.truckNumber).sort()).toEqual(['DL01AB1111', 'HR26AB2222']);
  });

  it('searches places and reverse-geocodes a pin through the API', async () => {
    const s = await api().get('/api/v1/geo/places').query({ q: 'Mumbai' });
    expect(s.body.data[0]).toMatchObject({ lat: 19.076, lng: 72.8777 });
    expect((await api().get('/api/v1/geo/places').query({ q: 'ab' })).status).toBe(400);
    const r = await api().get('/api/v1/geo/reverse').query({ lat: 28.53, lng: 77.27 });
    expect(r.body.data).toMatchObject({ city: 'New Delhi', pincode: '110020' });
    expect((await api().get('/api/v1/geo/reverse').query({ lat: 40, lng: -74 })).status).toBe(400);
  });
});
