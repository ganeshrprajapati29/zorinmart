import mongoose from 'mongoose';
import request from 'supertest';
import { connectDB } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';
import { Category } from '../../src/models/Category.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';
import { Product } from '../../src/models/Product.js';
import { User } from '../../src/models/User.js';

export const app = createApp();
export const api = () => request(app);

export async function setupDb() {
  if (!process.env.MONGODB_URI.includes('_test')) throw new Error('Refusing to run tests against a non-test database');
  await connectDB(process.env.MONGODB_URI);
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

export async function teardownDb() {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
}

/** Minimal published catalogue: one category, two sellers, one product each. */
export async function seedCatalogue() {
  const cat = await Category.create({ name: 'EV Batteries', slug: 'ev-batteries', level: 0 });
  const sub = await Category.create({ name: 'LFP Batteries', slug: 'lfp-batteries', parentId: cat._id, level: 1 });
  const makeSeller = async (n) => {
    const u = await User.create({ name: `Seller ${n}`, email: `s${n}@t.invalid`, roles: ['seller'] });
    return SellerProfile.create({ userId: u._id, legalName: `Seller ${n}`, publicName: `Seller ${n}`, slug: `seller-${n}`, city: 'Pune', state: 'Maharashtra', stateSlug: 'maharashtra' });
  };
  const [s1, s2] = [await makeSeller(1), await makeSeller(2)];
  const mk = (seller, title, priceMinor) =>
    Product.create({ sellerId: seller._id, categoryId: cat._id, subcategoryId: sub._id, title, slug: title.toLowerCase().replace(/\W+/g, '-'), priceMinor, moq: 5, status: 'published', location: { city: 'Pune', state: 'Maharashtra', stateSlug: 'maharashtra' } });
  const p1 = await mk(s1, 'LFP Pack 51V 105Ah', 6800000);
  const p2 = await mk(s2, 'Lithium Scooter Battery 60V', 2450000);
  await Product.create({ sellerId: s1._id, categoryId: cat._id, title: 'Hidden draft', slug: 'hidden-draft', status: 'draft' });
  return { cat, sub, s1, s2, p1, p2 };
}

export const cookieFrom = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('gek_rt='))?.split(';')[0];

/**
 * Full admin console sign-in: password → (MFA setup on first login) → TOTP.
 * Returns { authorization, cookie, body }.
 */
export async function adminLogin(email, password) {
  const { totpAt } = await import('../../src/utils/crypto.js');
  const step1 = await api().post('/api/v1/admin/auth/login').send({ email, password });
  if (step1.status !== 200) throw new Error(`admin login failed: ${step1.status} ${JSON.stringify(step1.body)}`);
  const { challenge, mfaSetupRequired } = step1.body.data;
  let secret = adminSecrets.get(email);
  if (mfaSetupRequired) {
    const setup = await api().post('/api/v1/admin/auth/mfa/setup').send({ challenge });
    secret = setup.body.data.secret;
    adminSecrets.set(email, secret);
  }
  // Use the next time step if the current one was already used (replay protection).
  const last = adminSteps.get(email) ?? -1;
  let step = Math.max(Math.floor(Date.now() / 30_000), last + 1);
  while (step > Math.floor(Date.now() / 30_000) + 1) await new Promise((r) => setTimeout(r, 1000));
  step = Math.max(Math.floor(Date.now() / 30_000) - 1, last + 1);
  adminSteps.set(email, step);
  const res = await api().post('/api/v1/admin/auth/mfa/verify').send({ challenge, code: totpAt(secret, step) });
  if (res.status !== 200) throw new Error(`mfa failed: ${res.status} ${JSON.stringify(res.body)}`);
  const cookie = (res.headers['set-cookie'] || []).find((c) => c.startsWith('gek_admin_rt='))?.split(';')[0];
  return { authorization: `Bearer ${res.body.data.accessToken}`, cookie, body: res.body.data, secret };
}
export const adminSecrets = new Map();
const adminSteps = new Map();
