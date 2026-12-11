import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { BuyRequirement } from '../../src/models/BuyRequirement.js';

let fx;
beforeAll(async () => {
  await setupDb();
  fx = await seedCatalogue();
});
afterAll(teardownDb);

describe('public catalogue', () => {
  it('reports health', async () => {
    const res = await api().get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.db).toBe('up');
  });

  it('returns the category tree with published counts only', async () => {
    const res = await api().get('/api/v1/categories');
    expect(res.body.data[0].slug).toBe('ev-batteries');
    expect(res.body.data[0].productCount).toBe(2); // draft excluded
    expect(res.body.data[0].children[0].slug).toBe('lfp-batteries');
  });

  it('lists products with pagination meta and never exposes drafts', async () => {
    const res = await api().get('/api/v1/products?limit=1');
    expect(res.status).toBe(200);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
    const all = await api().get('/api/v1/products');
    expect(all.body.data.map((p) => p.title)).not.toContain('Hidden draft');
  });

  it('filters by price and searches by keyword', async () => {
    const cheap = await api().get('/api/v1/products?maxPrice=30000');
    expect(cheap.body.data.map((p) => p.title)).toEqual(['Lithium Scooter Battery 60V']);
    const search = await api().get('/api/v1/search?q=lfp');
    expect(search.body.data.map((p) => p.slug)).toContain(fx.p1.slug);
  });

  it('lists photo credits and flags representative images on the product page', async () => {
    const { Product } = await import('../../src/models/Product.js');
    await Product.updateOne({ _id: fx.p1._id }, { $set: { representativeImages: true, images: [{ url: '/uploads/catalog/abc.webp', alt: 'x', credit: 'Jane Doe / Wikimedia Commons, CC BY-SA 4.0', creditUrl: 'https://commons.wikimedia.org/wiki/File:X.jpg' }] } });
    const credits = await api().get('/api/v1/photo-credits');
    expect(credits.status).toBe(200);
    expect(credits.body.data).toEqual([expect.objectContaining({ url: '/uploads/catalog/abc.webp', credit: 'Jane Doe / Wikimedia Commons, CC BY-SA 4.0' })]);
    const detail = await api().get(`/api/v1/products/${fx.p1.slug}`);
    expect(detail.body.data.product.representativeImages).toBe(true);
    expect(detail.body.data.product.images[0].credit).toMatch(/Wikimedia/);
    expect(JSON.stringify(detail.body)).not.toMatch(/isDemo/);
  });

  it('rejects invalid query params', async () => {
    const res = await api().get('/api/v1/products?sort=bogus');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('returns 404 envelopes for unknown and draft products', async () => {
    expect((await api().get('/api/v1/products/does-not-exist')).status).toBe(404);
    expect((await api().get('/api/v1/products/hidden-draft')).status).toBe(404);
  });

  it('returns product detail with seller and breadcrumbs', async () => {
    const res = await api().get(`/api/v1/products/${fx.p1.slug}`);
    expect(res.status).toBe(200);
    expect(res.body.data.seller.slug).toBe('seller-1');
    expect(res.body.data.breadcrumbs.at(-1).name).toBe('LFP Batteries');
  });
});

describe('public forms', () => {
  const rfq = { title: '50 LFP packs', name: 'Asha Buyer', phone: '9876543210', quantity: 50, state: 'Bihar', city: 'Patna' };

  it('validates RFQ input', async () => {
    const res = await api().post('/api/v1/requirements').send({ title: 'x', phone: '12345' });
    expect(res.status).toBe(400);
    const paths = res.body.error.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['title', 'phone', 'name', 'quantity']));
  });

  it('stores an RFQ as pending moderation and dedupes repeats', async () => {
    const first = await api().post('/api/v1/requirements').send(rfq);
    expect(first.status).toBe(201);
    expect(first.body.data.moderationStatus).toBe('pending');
    const again = await api().post('/api/v1/requirements').send(rfq);
    expect(again.status).toBe(200);
    expect(again.body.data.duplicate).toBe(true);
    expect(await BuyRequirement.countDocuments({ title: rfq.title })).toBe(1);
  });

  it('rejects honeypot submissions', async () => {
    const res = await api().post('/api/v1/requirements').send({ ...rfq, title: 'bot', website: 'http://spam' });
    expect(res.status).toBe(400);
  });

  it('accepts product enquiries and rejects unknown products', async () => {
    const ok = await api().post('/api/v1/enquiries').send({ productId: String(fx.p1._id), name: 'Ravi', phone: '9123456780', message: 'Please quote for 20 packs' });
    expect(ok.status).toBe(201);
    const bad = await api().post('/api/v1/enquiries').send({ productId: '64b000000000000000000000', name: 'Ravi', phone: '9123456780', message: 'Please quote for 20 packs' });
    expect(bad.status).toBe(404);
  });

  it('rejects malformed JSON with a 400 envelope', async () => {
    const res = await api().post('/api/v1/contact').set('content-type', 'application/json').send('{"name":');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
