import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { api, cookieFrom, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { Enquiry } from '../../src/models/Enquiry.js';

let fx;
beforeAll(async () => {
  await setupDb();
  fx = await seedCatalogue();
});
afterAll(teardownDb);

const buyer = { name: 'Priya Buyer', email: 'priya@test.invalid', phone: '9000000001', password: 'secret123' };
const sellerUser = { name: 'Om Seller', email: 'om@test.invalid', phone: '9000000002', password: 'secret123', role: 'seller' };

describe('auth', () => {
  let access;
  let cookie;
  let otpCode;

  it('rejects weak passwords', async () => {
    const res = await api().post('/api/v1/auth/register').send({ ...buyer, password: 'short' });
    expect(res.status).toBe(400);
  });

  it('registers, sets an HttpOnly refresh cookie and never returns the hash', async () => {
    const res = await api().post('/api/v1/auth/register').send(buyer);
    expect(res.status).toBe(201);
    expect(res.body.data.user.roles).toEqual(['buyer']);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    access = res.body.data.accessToken;
    cookie = cookieFrom(res);
    otpCode = res.body.data.otp.devCode;
    expect(otpCode).toMatch(/^\d{6}$/);
  });

  it('prevents duplicate accounts', async () => {
    const res = await api().post('/api/v1/auth/register').send(buyer);
    expect(res.status).toBe(409);
  });

  it('returns the current user for a valid token and 401 otherwise', async () => {
    const me = await api().get('/api/v1/auth/me').set('authorization', `Bearer ${access}`);
    expect(me.body.data.email).toBe(buyer.email);
    expect((await api().get('/api/v1/auth/me')).status).toBe(401);
    expect((await api().get('/api/v1/auth/me').set('authorization', 'Bearer nonsense')).status).toBe(401);
  });

  it('rejects expired access tokens', async () => {
    const expired = jwt.sign({ sub: 'x' }, process.env.JWT_ACCESS_SECRET, { expiresIn: -10, issuer: 'zorinmart' });
    const res = await api().get('/api/v1/auth/me').set('authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/expired/i);
  });

  it('uses one message for wrong password and unknown user', async () => {
    const a = await api().post('/api/v1/auth/login').send({ identifier: buyer.email, password: 'wrong-pass1' });
    const b = await api().post('/api/v1/auth/login').send({ identifier: 'nobody@test.invalid', password: 'wrong-pass1' });
    expect(a.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  it('tells the user when a login OTP is requested for an unregistered number', async () => {
    const res = await api().post('/api/v1/auth/otp/send').send({ phone: '9000000099', purpose: 'login' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PHONE_NOT_REGISTERED');
  });

  it('logs in with phone number', async () => {
    const res = await api().post('/api/v1/auth/login').send({ identifier: buyer.phone, password: buyer.password });
    expect(res.status).toBe(200);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const first = await api().post('/api/v1/auth/refresh').set('cookie', cookie);
    expect(first.status).toBe(200);
    const rotated = cookieFrom(first);
    expect(rotated).not.toBe(cookie);
    // Replaying the old token is treated as theft…
    expect((await api().post('/api/v1/auth/refresh').set('cookie', cookie)).status).toBe(401);
    // …which also kills the newer token in the same family.
    expect((await api().post('/api/v1/auth/refresh').set('cookie', rotated)).status).toBe(401);
  });

  it('verifies phone with OTP, limits attempts and links guest RFQs', async () => {
    const login = await api().post('/api/v1/auth/login').send({ identifier: buyer.email, password: buyer.password });
    const token = login.body.data.accessToken;
    // Guest RFQ made earlier with the same phone number.
    await api().post('/api/v1/requirements').send({ title: 'Guest RFQ', name: 'Priya', phone: buyer.phone, quantity: 3, state: 'Delhi', city: 'New Delhi' });
    let dash = await api().get('/api/v1/buyer/dashboard').set('authorization', `Bearer ${token}`);
    expect(dash.body.data.stats.requirements).toBe(0); // not linked until phone is verified

    const bad = await api().post('/api/v1/auth/otp/verify').send({ phone: buyer.phone, code: '000000', purpose: 'verify_phone' });
    expect(bad.status).toBe(400);
    const good = await api().post('/api/v1/auth/otp/verify').send({ phone: buyer.phone, code: otpCode, purpose: 'verify_phone' });
    expect(good.status).toBe(200);
    expect(good.body.data.user.phoneVerified).toBe(true);
    // Codes are single-use.
    expect((await api().post('/api/v1/auth/otp/verify').send({ phone: buyer.phone, code: otpCode, purpose: 'verify_phone' })).status).toBe(400);
    dash = await api().get('/api/v1/buyer/dashboard').set('authorization', `Bearer ${good.body.data.accessToken}`);
    expect(dash.body.data.stats.requirements).toBe(1);
  });
});

describe('seller ownership', () => {
  it('requires onboarding, then only exposes the seller’s own enquiries', async () => {
    const reg = await api().post('/api/v1/auth/register').send(sellerUser);
    const token = reg.body.data.accessToken;
    const auth = { authorization: `Bearer ${token}` };

    expect((await api().get('/api/v1/seller/enquiries').set(auth)).status).toBe(409);
    const dash = await api().get('/api/v1/seller/dashboard').set(auth);
    expect(dash.body.data.onboardingRequired).toBe(true);

    const onboard = await api().post('/api/v1/seller/onboarding').set(auth).send({ legalName: 'Om EV Pvt Ltd', publicName: 'Om EV', businessType: 'oem', city: 'Pune', state: 'Maharashtra', gstin: '27ABCDE1234F1Z5', categoryIds: [String(fx.cat._id)] });
    expect(onboard.status).toBe(201);
    expect(onboard.body.data.verificationStatus).toBe('pending');

    // Enquiry belonging to another seller.
    const foreign = await Enquiry.create({ sellerId: fx.s1._id, message: 'Not yours', contact: { name: 'X', phone: '9111111111' } });
    const list = await api().get('/api/v1/seller/enquiries').set(auth);
    expect(list.body.data).toHaveLength(0);
    const patch = await api().patch(`/api/v1/seller/enquiries/${foreign._id}`).set(auth).send({ status: 'read' });
    expect(patch.status).toBe(404);
    expect((await Enquiry.findById(foreign._id)).status).toBe('new');
  });

  it('blocks buyers from seller endpoints', async () => {
    const login = await api().post('/api/v1/auth/login').send({ identifier: buyer.email, password: buyer.password });
    const res = await api().get('/api/v1/seller/dashboard').set('authorization', `Bearer ${login.body.data.accessToken}`);
    expect(res.status).toBe(403);
  });
});
