import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { adminLogin, api, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { SellerProfile } from '../../src/models/SellerProfile.js';
import { BuyRequirement } from '../../src/models/BuyRequirement.js';
import { LeadOrder } from '../../src/models/LeadOrder.js';

let admin;
let fx;
beforeAll(async () => {
  await setupDb();
  fx = await seedCatalogue();
  await User.create({ name: 'Ops', email: 'sf-ops@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('OpsPass#1234', 4), staff: { roleKey: 'super_admin', status: 'active' } });
  admin = { authorization: (await adminLogin('sf-ops@t.invalid', 'OpsPass#1234')).authorization };
});
afterAll(teardownDb);

const login = async (identifier, password) => ({ authorization: `Bearer ${(await api().post('/api/v1/auth/login').send({ identifier, password })).body.data.accessToken}` });

describe('vendor storefront', () => {
  let slug;
  it('registers with several categories and chosen profile sections, carried to the seller profile', async () => {
    const res = await api().post('/api/v1/vendor-applications').send({
      categories: ['ev-2w', 'ev-batteries'],
      subCategories: ['Electric Scooty Low Speed', 'LFP Cell'],
      company: { name: 'Multi Cat Motors Pvt Ltd', brandName: 'MultiCat', website: 'https://multicat.example' },
      contactPerson: { name: 'Neha Jain', mobile: '9811112222', email: 'neha@multicat.invalid', whatsapp: '9811113333' },
      headOffice: { state: 'Delhi', city: 'New Delhi', address: 'Okhla', mapLink: 'https://maps.google.com/?q=okhla' },
      profileDisplay: { phone: false, email: true, gst: false },
      plan: 'vendor-monthly', acceptTerms: true,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const list = await api().get('/api/v1/admin/vendor-applications?category=ev-batteries').set(admin);
    expect(list.body.data[0].categories).toEqual(['ev-2w', 'ev-batteries']);
    expect(list.body.data[0].categoryLabel).toMatch(/EV Batteries/);
    const made = await api().post(`/api/v1/admin/vendor-applications/${res.body.data.id}/create-seller`).set(admin).send({ password: 'Vendor#2026' });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    slug = made.body.data.slug;
    const profile = await SellerProfile.findOne({ slug }).lean();
    expect(profile.vendorCategories).toEqual(['ev-2w', 'ev-batteries']);
    expect(profile.offerings).toContain('LFP Cell');
    expect(profile.contact.whatsapp).toBe('9811113333');
  });

  it('shows only the chosen sections; direct contacts only while subscribed (trial)', async () => {
    const page = (await api().get(`/api/v1/suppliers/${slug}`)).body.data.supplier.storefront;
    expect(page.subscriber).toBe(true);
    expect(page.membership).toBe('trial');
    expect(page.phone).toBeNull(); // vendor switched "Call" off
    expect(page.whatsapp).toBe('9811113333');
    expect(page.email).toBe('neha@multicat.invalid');
    expect(page.vendorCategories.map((c) => c.key)).toEqual(['ev-2w', 'ev-batteries']);
    expect(page.address.mapLink).toMatch(/maps\.google/);
    // Trial over and no paid membership → enquiry form only.
    await SellerProfile.collection.updateOne({ slug }, { $set: { createdAt: new Date(Date.now() - 40 * 86400000) } });
    const later = (await api().get(`/api/v1/suppliers/${slug}`)).body.data.supplier.storefront;
    expect(later.subscriber).toBe(false);
    expect(later.whatsapp).toBeNull();
    expect(later.email).toBeNull();
  });

  it('seller edits the storefront; admin can override', async () => {
    const seller = await login('neha@multicat.invalid', 'Vendor#2026');
    const bad = await api().patch('/api/v1/seller/storefront').set(seller).send({ videos: ['https://vimeo.com/123'] });
    expect(bad.status).toBe(400);
    const okRes = await api().patch('/api/v1/seller/storefront').set(seller).send({ display: { phone: true, videos: true }, videos: ['https://youtu.be/dQw4w9WgXcQ'], contact: { phone: '9811114444' } });
    expect(okRes.status, JSON.stringify(okRes.body)).toBe(200);
    expect(okRes.body.data.display.phone).toBe(true);
    const profile = await SellerProfile.findOne({ slug }).lean();
    const adminRes = await api().patch(`/api/v1/admin/sellers/${profile._id}/storefront`).set(admin).send({ display: { videos: false } });
    expect(adminRes.body.data.display.videos).toBe(false);
    const own = await api().get('/api/v1/seller/storefront').set(seller);
    expect(own.body.data.contact.phone).toBe('9811114444');
    expect(own.body.data.sections.phone.label).toMatch(/Call/);
  });
});

describe('Facebook lead packs', () => {
  let seller;
  let orderId;
  const fbCsv = [
    'id,created_time,ad_name,form_name,full_name,phone_number,email,city,state,what_product_are_you_looking_for?',
    'l:1001,2026-11-01,EV ad,Dealer form,Raj Patel,p:+919800000001,raj@x.invalid,Surat,Gujarat,LFP battery 60V',
    'l:1002,2026-11-01,EV ad,Dealer form,Amit Roy,p:+919800000002,,Kolkata,West Bengal,E-rickshaw dealership',
    'l:1001,2026-11-01,EV ad,Dealer form,Raj Patel,p:+919800000001,raj@x.invalid,Surat,Gujarat,LFP battery 60V',
  ].join('\n');

  it('admin imports the Facebook Lead Ads export (dedupes by lead id)', async () => {
    const res = await api().post('/api/v1/admin/leads/import').set(admin).field('mode', 'commit').field('source', 'facebook').attach('file', Buffer.from(fbCsv), { filename: 'leads.csv', contentType: 'text/csv' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.inserted).toBe(2);
    const raj = await BuyRequirement.findOne({ 'contact.phone': '9800000001' }).lean();
    expect(raj).toMatchObject({ source: 'facebook', title: 'LFP battery 60V', city: 'Surat', moderationStatus: 'approved' });
  });

  it('Facebook leads are not handed out through the free plan quota', async () => {
    const u = await User.create({ name: 'Plain', email: 'plain-seller@t.invalid', roles: ['seller'], passwordHash: await bcrypt.hash('SellerPass#1', 4) });
    await SellerProfile.create({ userId: u._id, legalName: 'Plain', publicName: 'Plain', slug: 'plain-seller', city: 'Pune', state: 'Maharashtra' });
    seller = await login('plain-seller@t.invalid', 'SellerPass#1');
    const leads = await api().get('/api/v1/leads').set(seller);
    expect(leads.body.data.every((l) => !String(l.contact?.phone).startsWith('98000000'))).toBe(true);
  });

  it('vendor buys a pack, pays, admin approves, matching leads are delivered once', async () => {
    const offer = await api().get('/api/v1/lead-packs').set(seller);
    expect(offer.body.data.packs[0]).toMatchObject({ key: 'fb-25', leads: 25, priceMinor: 62500, amountMinor: 73800 });
    const order = await api().post('/api/v1/lead-orders').set(seller).send({ packKey: 'fb-25', states: ['Gujarat', 'West Bengal'] });
    expect(order.status, JSON.stringify(order.body)).toBe(201);
    expect(order.body.data.upiUri).toMatch(/^upi:\/\/pay\?/);
    expect(order.body.data.qrDataUrl).toMatch(/^data:image\/png/);
    orderId = order.body.data._id;
    const sub = await api().post(`/api/v1/lead-orders/${orderId}/submit`).set(seller).send({ method: 'upi', utr: '512345678901' });
    expect(sub.body.data.status).toBe('payment_submitted');
    expect((await api().post(`/api/v1/admin/facebook-leads/orders/${orderId}/approve`).set(admin).send({ receivedAmount: 700 })).status).toBe(400);
    const ok = await api().post(`/api/v1/admin/facebook-leads/orders/${orderId}/approve`).set(admin).send({ receivedAmount: 738 });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data.delivered).toBe(2);
    const mine = await api().get(`/api/v1/lead-orders/${orderId}`).set(seller);
    expect(mine.body.data.leads.map((l) => l.contact.phone).sort()).toEqual(['9800000001', '9800000002']);
    // Re-reading never delivers the same lead twice.
    await api().get('/api/v1/lead-orders').set(seller);
    expect((await LeadOrder.findById(orderId).lean()).leadIds).toHaveLength(2);
    expect((await BuyRequirement.findOne({ 'contact.phone': '9800000001' }).lean()).soldCount).toBe(1);
  });

  it('a UTR cannot pay two orders; buyers cannot purchase', async () => {
    const second = await api().post('/api/v1/lead-orders').set(seller).send({ packKey: 'fb-50' });
    const dup = await api().post(`/api/v1/lead-orders/${second.body.data._id}/submit`).set(seller).send({ method: 'upi', utr: '512345678901' });
    expect(dup.status).toBe(409);
    await User.create({ name: 'Buyer', email: 'fb-buyer@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('BuyerPass#1', 4) });
    const buyer = await login('fb-buyer@t.invalid', 'BuyerPass#1');
    expect((await api().post('/api/v1/lead-orders').set(buyer).send({ packKey: 'fb-25' })).status).toBe(403);
    expect(fx.cat).toBeTruthy();
  });
});
