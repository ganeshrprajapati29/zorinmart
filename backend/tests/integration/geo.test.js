import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, setupDb, teardownDb } from './helpers.js';
import { TransportRequest, LoanEnquiry } from '../../src/models/Engagement.js';

beforeAll(setupDb);
afterAll(teardownDb);

describe('all-India location data', () => {
  it('lists every state/UT and its cities with districts', async () => {
    const states = await api().get('/api/v1/geo/states');
    expect(states.status).toBe(200);
    expect(states.body.data).toContain('Ladakh');
    expect(states.body.data).toHaveLength(36);
    const delhi = await api().get('/api/v1/geo/cities').query({ state: 'delhi' });
    expect(delhi.body.data.state).toBe('Delhi');
    expect(delhi.body.data.cities[0]).toBe('New Delhi');
    expect(delhi.body.data.cities).toContain('South West Delhi');
    const up = await api().get('/api/v1/geo/cities').query({ state: 'Uttar Pradesh' });
    expect(up.body.data.cities.length).toBeGreaterThan(60);
    expect(up.body.data.cities).toContain('Bareilly');
    expect((await api().get('/api/v1/geo/cities').query({ state: 'Atlantis' })).status).toBe(400);
  });

  it('resolves a PIN code to state, city and areas', async () => {
    const hit = await api().get('/api/v1/geo/pincode/110020');
    expect(hit.status).toBe(200);
    expect(hit.body.data.state).toBe('Delhi');
    expect(hit.body.data.areas.length).toBeGreaterThan(0);
    expect((await api().get('/api/v1/geo/pincode/194101')).body.data.state).toBe('Ladakh');
    expect((await api().get('/api/v1/geo/pincode/12345')).status).toBe(400);
    expect((await api().get('/api/v1/geo/pincode/999999')).status).toBe(404);
  });

  it('searches localities and towns', async () => {
    const r = await api().get('/api/v1/geo/search').query({ q: 'okhla' });
    expect(r.status).toBe(200);
    expect(r.body.data.some((p) => p.state === 'Delhi' && p.pincode)).toBe(true);
    const scoped = await api().get('/api/v1/geo/search').query({ q: 'pune', state: 'Maharashtra' });
    expect(scoped.body.data[0].name).toBe('Pune');
  });
});

describe('forms accept any Indian city and validate PIN codes', () => {
  const truck = (extra) => api().post('/api/v1/logistics/requests').send({ name: 'Ravi Kumar', phone: '9876543210', pickupState: 'Delhi', pickupCity: 'South West Delhi', dropState: 'Uttar Pradesh', dropCity: 'Bareilly', loadType: 'scooters', quantity: '10 scooters', ...extra });

  it('stores pickup/drop PIN codes that belong to the chosen states', async () => {
    const ok = await truck({ pickupPincode: '110037', dropPincode: '243001' });
    expect(ok.status).toBe(201);
    const doc = await TransportRequest.findById(ok.body.data.id).lean();
    expect(doc.pickup).toMatchObject({ city: 'South West Delhi', pincode: '110037' });
    expect(doc.drop.pincode).toBe('243001');
  });

  it('rejects a PIN from another state or an unknown PIN', async () => {
    const wrong = await truck({ pickupPincode: '400001' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.message).toMatch(/Maharashtra/);
    expect((await truck({ dropPincode: '999999' })).status).toBe(400);
  });

  it('loan enquiry keeps the PIN code', async () => {
    const r = await api().post('/api/v1/loans/enquiries').send({ name: 'Asha Devi', phone: '9876543211', purpose: 'business-loan', state: 'Andaman and Nicobar Islands', city: 'Port Blair', pincode: '744101' });
    expect(r.status).toBe(201);
    expect((await LoanEnquiry.findById(r.body.data.id).lean()).pincode).toBe('744101');
  });
});
