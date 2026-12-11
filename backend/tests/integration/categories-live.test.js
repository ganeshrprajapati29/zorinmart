import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { adminLogin, api, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { Setting } from '../../src/models/Content.js';

let h;
beforeAll(async () => {
  await setupDb();
  await User.create({ name: 'Boss', email: 'cats@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('BossPass#1234', 4), staff: { roleKey: 'super_admin', status: 'active' } });
  h = { authorization: (await adminLogin('cats@t.invalid', 'BossPass#1234')).authorization };
});
afterAll(teardownDb);

describe('admin-created categories reach the website and app', () => {
  it('new category + sub-category appear in /categories, by slug, and on the home showcase', async () => {
    // Home layout already configured with fixed sections (as on production).
    await Setting.updateOne({ key: 'home' }, { $set: { value: { showcaseSections: [{ title: 'Vehicles', categorySlugs: ['does-not-exist'] }] } } }, { upsert: true });

    const top = await api().post('/api/v1/admin/categories').set(h).send({ name: 'Hydrogen Kits', showcase: true });
    expect(top.status).toBe(201);
    const sub = await api().post('/api/v1/admin/categories').set(h).send({ name: 'Fuel Cells', parentId: top.body.data._id });
    expect(sub.status).toBe(201);

    const tree = (await api().get('/api/v1/categories')).body.data;
    const found = tree.find((c) => c.slug === 'hydrogen-kits');
    expect(found.children.map((c) => c.slug)).toContain('fuel-cells');

    expect((await api().get('/api/v1/categories/hydrogen-kits/fuel-cells')).body.data.category.name).toBe('Fuel Cells');
    // Bare sub-category slug (app deep links, /category/<sub>) resolves under its parent.
    const bare = (await api().get('/api/v1/categories/fuel-cells')).body.data;
    expect(bare.category.slug).toBe('fuel-cells');
    expect(bare.parent.slug).toBe('hydrogen-kits');

    const home = (await api().get('/api/v1/home')).body.data;
    expect(home.showcase.flatMap((s) => s.categories.map((c) => c.slug))).toContain('hydrogen-kits');
    // One homepage section per category, its sub-categories as cards.
    const section = home.categorySections.find((s) => s.slug === 'hydrogen-kits');
    expect(section.name).toBe('Hydrogen Kits');
    expect(section.cards.map((c) => [c.slug, c.href])).toEqual([['fuel-cells', '/category/hydrogen-kits/fuel-cells']]);

    // Hidden categories disappear everywhere.
    await api().patch(`/api/v1/admin/categories/${top.body.data._id}`).set(h).send({ isActive: false });
    expect((await api().get('/api/v1/categories')).body.data.some((c) => c.slug === 'hydrogen-kits')).toBe(false);
    expect((await api().get('/api/v1/categories/fuel-cells')).status).toBe(404);
  });
});
