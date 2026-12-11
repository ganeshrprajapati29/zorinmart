import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { api, setupDb, teardownDb } from './helpers.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/models/User.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';
import { Category } from '../../src/models/Category.js';
import { Product } from '../../src/models/Product.js';
import { BuyRequirement } from '../../src/models/BuyRequirement.js';
import { Plan } from '../../src/models/Content.js';
import { redactContact } from '../../src/services/leadAccess.js';

const tokenOf = (u) => ({ authorization: `Bearer ${jwt.sign({ sub: String(u._id), roles: u.roles }, env.JWT_ACCESS_SECRET, { issuer: 'zorinmart', expiresIn: '1h' })}` });
let scooterOem; let batteryDealer; let productOnly;
beforeAll(async () => {
  await setupDb();
  await Promise.all([BuyRequirement.deleteMany({}), Plan.deleteMany({}), Category.deleteMany({}), Product.deleteMany({})]);
  await Plan.create({ name: 'Free', slug: 'free-scope', audience: 'all', isDefault: true, priceMinor: 0, durationDays: 30, leadQuota: { quantity: 5, period: 'month' } });
  const [scooter, battery] = await Category.create([{ name: 'Electric Scooters', slug: 'electric-scooters', level: 0 }, { name: 'EV Batteries', slug: 'ev-batteries', level: 0 }]);
  const lowSpeed = await Category.create({ name: 'Low Speed', slug: 'low-speed', level: 1, parentId: scooter._id });
  const mk = async (email, extra) => {
    const u = await User.create({ name: email, email, roles: ['buyer', 'seller'] });
    const s = await SellerProfile.create({ userId: u._id, legalName: email, publicName: email, slug: email.split('@')[0], city: 'Delhi', state: 'Delhi', stateSlug: 'delhi', ...extra });
    return { u, s, token: tokenOf(u) };
  };
  scooterOem = await mk('oem@t.invalid', { businessType: 'manufacturer', categoryIds: [scooter._id] });
  batteryDealer = await mk('dealer@t.invalid', { businessType: 'dealer', categoryIds: [battery._id] });
  productOnly = await mk('vendor@t.invalid', { businessType: 'oem', categoryIds: [] });
  await Product.create({ sellerId: productOnly.s._id, title: 'Vendor scooter', slug: 'vendor-scooter', categoryId: scooter._id, subcategoryId: lowSpeed._id, images: [{ url: '/images/x.svg' }], status: 'published' });
  const lead = (title, extra) => ({ title, contact: { name: 'Buyer', phone: '9000000001' }, quantity: 1, city: 'Pune', state: 'MH', moderationStatus: 'approved', status: 'open', leadAudience: 'seller', ...extra });
  await BuyRequirement.create([
    lead('Scooter OEM lead', { categoryId: lowSpeed._id, categoryIds: [lowSpeed._id], leadFor: 'manufacturer', message: 'Call me on 98765 43210 or a@b.com' }),
    lead('Battery dealer lead', { categoryId: battery._id, categoryIds: [battery._id], leadFor: 'dealer' }),
    lead('Battery manufacturer lead', { categoryId: battery._id, categoryIds: [battery._id], leadFor: 'manufacturer' }),
    lead('General lead', {}),
  ]);
});
afterAll(teardownDb);

const titles = async (t) => (await api().get('/api/v1/leads').set(t.token)).body.data.map((l) => l.title).sort();

describe('category-wise and manufacturer / dealer-wise lead visibility', () => {
  it('shows each seller only the leads of their categories and type', async () => {
    expect(await titles(scooterOem)).toEqual(['General lead', 'Scooter OEM lead']);
    expect(await titles(batteryDealer)).toEqual(['Battery dealer lead', 'General lead']);
  });
  it('uses the categories of a vendor\'s own listings when the profile has none', async () => {
    expect(await titles(productOnly)).toEqual(['General lead', 'Scooter OEM lead']);
  });
  it('hides numbers and e-mails in the message until the lead is bought', async () => {
    const lead = (await api().get('/api/v1/leads').set(scooterOem.token)).body.data.find((l) => l.title === 'Scooter OEM lead');
    expect(lead.message).not.toMatch(/98765|a@b\.com/);
    expect(redactContact('WhatsApp +91 98765-43210')).toBe('WhatsApp ••••••••••');
  });
  it('does not let a seller buy a lead outside their categories', async () => {
    const other = await BuyRequirement.findOne({ title: 'Battery dealer lead' }).lean();
    expect((await api().post(`/api/v1/leads/${other._id}/unlock`).set(scooterOem.token)).status).toBe(404);
  });
});
