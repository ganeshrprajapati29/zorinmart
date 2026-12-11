import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { AdminSession } from '../../src/models/Admin.js';
import { Setting } from '../../src/models/Content.js';
import { signAdminAccess } from '../../src/middleware/adminAuth.js';
import { specList } from '../../src/services/orders.js';

let admin;
beforeAll(async () => {
  await setupDb();
  await Setting.deleteMany({ key: 'listingForms' });
  const a = await User.create({ name: 'Form Admin', email: 'form-admin@t.invalid', roles: ['buyer'], staff: { roleKey: 'super_admin', status: 'active' } });
  const s = await AdminSession.create({ userId: a._id, tokenHash: 'form-admin', family: 'form-admin', expiresAt: new Date(Date.now() + 3600000) });
  admin = { authorization: `Bearer ${signAdminAccess(a, s._id)}` };
});
afterAll(teardownDb);

describe('admin-managed product form fields', () => {
  it('saves hidden / required / extra fields and serves them to sellers', async () => {
    const body = { forms: { 'chargers-solar': { hidden: ['plusWarrantyYears'], required: { stockQty: true }, extra: [{ key: 'x_ip_rating', label: 'IP rating', type: 'select', options: ['IP54', 'IP65'], unit: '', required: true, hidden: false }] } } };
    const saved = await api().put('/api/v1/admin/listing-form-config').set(admin).send(body);
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    const pub = await api().get('/api/v1/listing-form-config');
    expect(pub.body.data.forms['chargers-solar']).toMatchObject({ hidden: ['plusWarrantyYears'], required: { stockQty: true } });
    expect(pub.body.data.forms['chargers-solar'].extra[0].label).toBe('IP rating');
  });
  it('rejects bad keys and unknown forms, and needs admin rights', async () => {
    expect((await api().put('/api/v1/admin/listing-form-config').set(admin).send({ forms: { 'chargers-solar': { extra: [{ key: 'ip rating', label: 'IP' }] } } })).status).toBe(400);
    expect((await api().put('/api/v1/admin/listing-form-config').set(admin).send({ forms: { nope: {} } })).status).toBe(400);
    expect((await api().put('/api/v1/admin/listing-form-config').send({ forms: {} })).status).toBe(401);
  });
  it('labels extra values and charger units on the product page', () => {
    expect(specList({ x_ip_rating: 'IP65', cutOff: '58', outputVoltage: 60 }, { x_ip_rating: { label: 'IP rating', unit: '' } })).toEqual([
      { label: 'IP rating', value: 'IP65' }, { label: 'Cut-off voltage', value: '58 V' }, { label: 'Output voltage', value: '60 V' },
    ]);
  });
});
