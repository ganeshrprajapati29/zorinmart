import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { adminLogin, api, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';

let h;
beforeAll(async () => {
  await setupDb();
  await User.create({ name: 'Boss', email: 'boss@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('BossPass#1234', 4), staff: { roleKey: 'super_admin', status: 'active' } });
  h = { authorization: (await adminLogin('boss@t.invalid', 'BossPass#1234')).authorization };
});
afterAll(teardownDb);

describe('logo & branding', () => {
  it('uploads a logo and icon, exposes them publicly, and resets to default', async () => {
    const png = await sharp({ create: { width: 800, height: 200, channels: 4, background: { r: 4, g: 43, b: 120, alpha: 1 } } }).png().toBuffer();
    const logo = await api().post('/api/v1/admin/branding/logo').set(h).attach('images', png, { filename: 'logo.png', contentType: 'image/png' });
    expect(logo.status).toBe(200);
    expect(logo.body.data.logo).toMatch(/^\/uploads\/branding\/.+\.webp$/);
    expect(logo.body.data.logoPng).toMatch(/\.png$/);
    const icon = await api().post('/api/v1/admin/branding/icon').set(h).attach('images', png, { filename: 'icon.png', contentType: 'image/png' });
    expect(icon.body.data.favicon).toMatch(/\.png$/);
    const pub = await api().get('/api/v1/settings/site');
    expect(pub.body.data.branding.logo).toBe(logo.body.data.logo);
    expect(pub.body.data.branding.icon).toBe(icon.body.data.icon);
    expect((await api().post('/api/v1/admin/branding/logo').attach('images', png, { filename: 'l.png', contentType: 'image/png' })).status).toBe(401);
    await api().delete('/api/v1/admin/branding/logo').set(h);
    expect((await api().get('/api/v1/settings/site')).body.data.branding.logo).toBe('');
  });
});
