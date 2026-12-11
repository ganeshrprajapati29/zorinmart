import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, setupDb, teardownDb } from './helpers.js';

beforeAll(setupDb);
afterAll(teardownDb);

const MOBILE = { 'x-client-platform': 'mobile' };
const user = { name: 'App User', email: 'app@test.invalid', phone: '9000000077', password: 'secret123' };

describe('native app sessions', () => {
  let refreshToken;

  it('returns the refresh token in the body and sets no cookie', async () => {
    const res = await api().post('/api/v1/auth/register').set(MOBILE).send(user);
    expect(res.status).toBe(201);
    expect(res.headers['set-cookie']).toBeUndefined();
    refreshToken = res.body.data.refreshToken;
    expect(refreshToken).toMatch(/^[\w-]{40,}$/);
  });

  it('rotates a body refresh token and detects reuse', async () => {
    const first = await api().post('/api/v1/auth/refresh').set(MOBILE).send({ refreshToken });
    expect(first.status).toBe(200);
    expect(first.body.data.accessToken).toBeTruthy();
    const next = first.body.data.refreshToken;
    expect(next).not.toBe(refreshToken);
    expect((await api().post('/api/v1/auth/refresh').set(MOBILE).send({ refreshToken })).status).toBe(401);
    // Reuse revoked the whole family, including the newest token.
    expect((await api().post('/api/v1/auth/refresh').set(MOBILE).send({ refreshToken: next })).status).toBe(401);
  });

  it('never reads the browser cookie in native mode', async () => {
    const web = await api().post('/api/v1/auth/login').send({ identifier: user.email, password: user.password });
    const cookie = web.headers['set-cookie'][0].split(';')[0];
    const res = await api().post('/api/v1/auth/refresh').set(MOBILE).set('cookie', cookie).send({});
    expect(res.status).toBe(200);
    expect(res.body.data).toBeNull();
  });

  it('logs out by revoking the body token', async () => {
    const login = await api().post('/api/v1/auth/login').set(MOBILE).send({ identifier: user.phone, password: user.password });
    const token = login.body.data.refreshToken;
    expect((await api().post('/api/v1/auth/logout').set(MOBILE).send({ refreshToken: token })).status).toBe(200);
    expect((await api().post('/api/v1/auth/refresh').set(MOBILE).send({ refreshToken: token })).status).toBe(401);
  });
});

describe('seller profile privacy', () => {
  it('returns only a masked GSTIN to the owner', async () => {
    const reg = await api().post('/api/v1/auth/register').set(MOBILE).send({ name: 'GST Seller', email: 'gst@test.invalid', phone: '9000000078', password: 'secret123', role: 'seller' });
    const auth = { authorization: `Bearer ${reg.body.data.accessToken}` };
    const onboard = await api().post('/api/v1/seller/onboarding').set(MOBILE).set(auth).send({ legalName: 'GST Co', publicName: 'GST Co', businessType: 'manufacturer', city: 'Pune', state: 'Maharashtra', gstin: '27ABCDE1234F1Z5' });
    expect(onboard.status).toBe(201);
    const res = await api().get('/api/v1/seller/profile').set(auth);
    expect(res.body.data.gstinMasked).toBe('27AB•••••••F1Z5');
    expect(JSON.stringify(res.body)).not.toContain('27ABCDE1234F1Z5');
  });
});
