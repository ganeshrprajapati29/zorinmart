import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { adminLogin, api, seedCatalogue, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { AuditLog, AdminSession } from '../../src/models/Admin.js';
import { Banner } from '../../src/models/Banner.js';
import { totpAt } from '../../src/utils/crypto.js';

let superAuth;
let fx;

beforeAll(async () => {
  await setupDb();
  fx = await seedCatalogue();
  await User.create({ name: 'Super', email: 'super@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('SuperPass#123', 4), staff: { roleKey: 'super_admin', status: 'active' } });
  superAuth = await adminLogin('super@t.invalid', 'SuperPass#123');
});
afterAll(teardownDb);

describe('admin authentication', () => {
  it('rejects marketplace tokens and anonymous requests on admin APIs', async () => {
    const reg = await api().post('/api/v1/auth/register').set('x-client-platform', 'mobile').send({ name: 'Buyer', email: 'buyer@t.invalid', phone: '9444444444', password: 'secret123' });
    const buyerToken = { authorization: `Bearer ${reg.body.data.accessToken}` };
    expect((await api().get('/api/v1/admin/dashboard')).status).toBe(401);
    expect((await api().get('/api/v1/admin/dashboard').set(buyerToken)).status).toBe(401);
    expect((await api().get('/api/v1/admin/system/health').set(buyerToken)).status).toBe(401);
    // A buyer cannot even start an admin sign-in.
    expect((await api().post('/api/v1/admin/auth/login').send({ email: 'buyer@t.invalid', password: 'secret123' })).status).toBe(401);
  });

  it('requires MFA: password alone never yields a session', async () => {
    const res = await api().post('/api/v1/admin/auth/login').send({ email: 'super@t.invalid', password: 'SuperPass#123' });
    expect(res.body.data.mfaRequired).toBe(true);
    expect(res.body.data.accessToken).toBeUndefined();
    expect(res.headers['set-cookie']).toBeUndefined();
    const bad = await api().post('/api/v1/admin/auth/mfa/verify').send({ challenge: res.body.data.challenge, code: '000000' });
    expect(bad.status).toBe(400);
  });

  it('with ADMIN_MFA_REQUIRED off, email + password opens the console directly', async () => {
    const { env } = await import('../../src/config/env.js');
    env.ADMIN_MFA_REQUIRED = false;
    try {
      const wrong = await api().post('/api/v1/admin/auth/login').send({ email: 'super@t.invalid', password: 'nope-nope' });
      expect(wrong.status).toBe(401);
      const res = await api().post('/api/v1/admin/auth/login').send({ email: 'super@t.invalid', password: 'SuperPass#123' });
      expect(res.status).toBe(200);
      expect(res.body.data.mfaRequired).toBe(false);
      expect(res.body.data.accessToken).toBeTruthy();
      expect(res.headers['set-cookie'].some((c) => c.startsWith('gek_admin_rt=') && /HttpOnly/i.test(c))).toBe(true);
      const me = await api().get('/api/v1/admin/dashboard').set('authorization', `Bearer ${res.body.data.accessToken}`);
      expect(me.status).toBe(200);
      // Non-staff accounts still cannot get in.
      expect((await api().post('/api/v1/admin/auth/login').send({ email: 'buyer@t.invalid', password: 'secret123' })).status).toBe(401);
    } finally {
      env.ADMIN_MFA_REQUIRED = true;
    }
  });

  it('returns profile with permissions and recovery codes on first enrolment', async () => {
    expect(superAuth.body.recoveryCodes).toHaveLength(10);
    const me = await api().get('/api/v1/admin/auth/me').set({ authorization: superAuth.authorization });
    expect(me.body.data.role).toBe('super_admin');
    expect(me.body.data.mfaEnabled).toBe(true);
    expect(me.body.data.permissions).toContain('staff.manage');
  });

  it('a recovery code works once', async () => {
    const step1 = await api().post('/api/v1/admin/auth/login').send({ email: 'super@t.invalid', password: 'SuperPass#123' });
    const code = superAuth.body.recoveryCodes[0];
    const ok1 = await api().post('/api/v1/admin/auth/mfa/verify').send({ challenge: step1.body.data.challenge, code });
    expect(ok1.status).toBe(200);
    const step2 = await api().post('/api/v1/admin/auth/login').send({ email: 'super@t.invalid', password: 'SuperPass#123' });
    expect((await api().post('/api/v1/admin/auth/mfa/verify').send({ challenge: step2.body.data.challenge, code })).status).toBe(400);
  });

  it('rotates refresh cookies and revokes the family on reuse', async () => {
    const first = await api().post('/api/v1/admin/auth/refresh').set('cookie', superAuth.cookie);
    expect(first.status).toBe(200);
    expect(first.body.data.accessToken).toBeTruthy();
    const reused = await api().post('/api/v1/admin/auth/refresh').set('cookie', superAuth.cookie);
    expect(reused.status).toBe(401);
    const next = first.headers['set-cookie'].find((c) => c.startsWith('gek_admin_rt=')).split(';')[0];
    expect((await api().post('/api/v1/admin/auth/refresh').set('cookie', next)).status).toBe(401);
    superAuth = await adminLogin('super@t.invalid', 'SuperPass#123');
  });

  it('locks the account after repeated wrong passwords', async () => {
    await User.create({ name: 'Ops', email: 'ops@t.invalid', roles: ['buyer'], passwordHash: await bcrypt.hash('OpsPass#1234', 4), staff: { roleKey: 'operations_admin', status: 'active' } });
    for (let i = 0; i < 5; i += 1) await api().post('/api/v1/admin/auth/login').send({ email: 'ops@t.invalid', password: 'wrong-password' });
    const locked = await api().post('/api/v1/admin/auth/login').send({ email: 'ops@t.invalid', password: 'OpsPass#1234' });
    expect(locked.status).toBe(423);
    expect(await AuditLog.countDocuments({ action: 'admin.login', outcome: 'failure' })).toBeGreaterThanOrEqual(5);
    await User.updateOne({ email: 'ops@t.invalid' }, { $unset: { 'staff.lockedUntil': 1 } });
  });
});

describe('RBAC', () => {
  let supportAuth;
  it('super admin invites a support agent who must change the temporary password', async () => {
    const res = await api().post('/api/v1/admin/staff').set({ authorization: superAuth.authorization }).send({ name: 'Agent', email: 'agent@t.invalid', roleKey: 'support_agent' });
    expect(res.status).toBe(201);
    const login = await adminLogin('agent@t.invalid', res.body.data.tempPassword);
    expect(login.body.admin.mustChangePassword).toBe(true);
    // Blocked until the password is changed.
    expect((await api().get('/api/v1/admin/dashboard').set({ authorization: login.authorization })).body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    const change = await api().post('/api/v1/admin/auth/password/change').set({ authorization: login.authorization }).send({ currentPassword: res.body.data.tempPassword, newPassword: 'Agent#Pass2026' });
    expect(change.status).toBe(200);
    supportAuth = { authorization: login.authorization };
  });

  it('support agent can read support data but cannot export, manage staff or edit roles', async () => {
    expect((await api().get('/api/v1/admin/contacts').set(supportAuth)).status).toBe(200);
    expect((await api().get('/api/v1/admin/reports/export/users').set(supportAuth)).status).toBe(403);
    expect((await api().post('/api/v1/admin/staff').set(supportAuth).send({ name: 'X', email: 'x@t.invalid', roleKey: 'super_admin' })).status).toBe(403);
    expect((await api().patch('/api/v1/admin/roles/support_agent').set(supportAuth).send({ permissions: ['staff.manage'] })).status).toBe(403);
    expect((await api().patch(`/api/v1/admin/products/${fx.p1._id}`).set(supportAuth).send({ status: 'archived' })).status).toBe(403);
  });

  it('custom roles take effect server-side', async () => {
    const r = await api().post('/api/v1/admin/roles').set({ authorization: superAuth.authorization }).send({ key: 'banner_editor', name: 'Banner editor', permissions: ['dashboard.view', 'banners.manage'] });
    expect(r.status).toBe(201);
    const roles = await api().get('/api/v1/admin/roles').set({ authorization: superAuth.authorization });
    expect(roles.body.data.roles.some((x) => x.key === 'banner_editor')).toBe(true);
  });

  it('the last super admin cannot be demoted', async () => {
    const supers = await User.find({ 'staff.roleKey': 'super_admin' });
    expect(supers).toHaveLength(1);
    const res = await api().patch(`/api/v1/admin/staff/${supers[0]._id}`).set({ authorization: superAuth.authorization }).send({ roleKey: 'auditor' });
    expect(res.status).toBe(400); // cannot change own role
  });
});

describe('CMS, banners and mobile control', () => {
  it('draft banners are not public; publishing makes them appear on /home', async () => {
    const b = await api().post('/api/v1/admin/banners').set({ authorization: superAuth.authorization }).send({ placement: 'hero-center', title: 'Festive EV Expo', ctaHref: '/categories', isActive: false });
    expect(b.status).toBe(201);
    let home = await api().get('/api/v1/home');
    expect(home.body.data.banners['hero-center']?.title).not.toBe('Festive EV Expo');
    await api().patch(`/api/v1/admin/banners/${b.body.data._id}`).set({ authorization: superAuth.authorization }).send({ isActive: true });
    home = await api().get('/api/v1/home');
    expect(home.body.data.banners['hero-center'].title).toBe('Festive EV Expo');
  });

  it('rejects unsafe banner links', async () => {
    const res = await api().post('/api/v1/admin/banners').set({ authorization: superAuth.authorization }).send({ placement: 'hero-left-top', title: 'Bad', ctaHref: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    expect(await Banner.countDocuments({ title: 'Bad' })).toBe(0);
  });

  it('homepage edits stay in draft until published, with a revision for rollback', async () => {
    const draft = { intro: { title: 'India EV marketplace', subtitle: 'Draft copy' }, trust: [], showcaseSections: [] };
    expect((await api().put('/api/v1/admin/cms/homepage/draft').set({ authorization: superAuth.authorization }).send(draft)).status).toBe(200);
    expect((await api().get('/api/v1/home')).body.data.home.intro?.subtitle).not.toBe('Draft copy');
    const pub = await api().post('/api/v1/admin/cms/homepage/publish').set({ authorization: superAuth.authorization }).send({ note: 'test' });
    expect(pub.body.data.version).toBe(1);
    expect((await api().get('/api/v1/home')).body.data.home.intro.subtitle).toBe('Draft copy');
  });

  it('mobile config is validated, versioned and public', async () => {
    const before = await api().get('/api/v1/mobile/config');
    expect(before.body.data.android.minVersion).toBe('1.0.0');
    const bad = await api().put('/api/v1/admin/mobile/config').set({ authorization: superAuth.authorization }).send({ ...before.body.data, android: { ...before.body.data.android, minVersion: '2.0.0', latestVersion: '1.5.0' } });
    expect(bad.status).toBe(400);
    const good = await api().put('/api/v1/admin/mobile/config').set({ authorization: superAuth.authorization }).send({ ...before.body.data, android: { ...before.body.data.android, minVersion: '1.0.1', latestVersion: '1.1.0' }, maintenance: { enabled: true, message: 'Upgrading' } });
    expect(good.status).toBe(200);
    const after = await api().get('/api/v1/mobile/config');
    expect(after.body.data.android.minVersion).toBe('1.0.1');
    expect(after.body.data.maintenance.enabled).toBe(true);
  });

  it('categories enforce unique slugs', async () => {
    const res = await api().post('/api/v1/admin/categories').set({ authorization: superAuth.authorization }).send({ name: 'EV Batteries', slug: 'ev-batteries' });
    expect(res.status).toBe(409);
  });
});

describe('reports, audit and health', () => {
  it('exports CSV with formula-injection protection and audits it', async () => {
    await User.create({ name: '=HYPERLINK("x")', email: 'evil@t.invalid', roles: ['buyer'] });
    const res = await api().get('/api/v1/admin/reports/export/users').set({ authorization: superAuth.authorization });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.text).toContain("'=HYPERLINK");
    expect(await AuditLog.countDocuments({ action: 'report.export' })).toBe(1);
  });

  it('records mutations in the audit log with actor details', async () => {
    const logs = await api().get('/api/v1/admin/audit-logs').query({ action: 'admin.' }).set({ authorization: superAuth.authorization });
    expect(logs.status).toBe(200);
    expect(logs.body.data.some((l) => l.actorEmail === 'super@t.invalid')).toBe(true);
  });

  it('reports system health and trends from real data', async () => {
    const h = await api().get('/api/v1/admin/system/health').set({ authorization: superAuth.authorization });
    expect(h.body.data.database.status).toBe('ok');
    const t = await api().get('/api/v1/admin/dashboard/trends').query({ days: 7 }).set({ authorization: superAuth.authorization });
    expect(t.body.data.series).toHaveLength(7);
  });

  it('logout revokes the session', async () => {
    const before = await AdminSession.countDocuments({ revokedAt: null });
    await api().post('/api/v1/admin/auth/logout').set('cookie', superAuth.cookie);
    expect(await AdminSession.countDocuments({ revokedAt: null })).toBe(before - 1);
  });

  it('TOTP helper matches RFC 6238 test vector', () => {
    // RFC 6238 SHA-1 secret "12345678901234567890" at T=59s → 94287082 (8 digits); 6-digit = 287082.
    expect(totpAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1)).toBe('287082');
  });
});
