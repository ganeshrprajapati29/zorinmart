import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { validate } from '../../middleware/validate.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { adminAuthenticate, adminChallengeKey, audit, permissionsFor, signAdminAccess, staffRoleOf } from '../../middleware/adminAuth.js';
import { asyncHandler, assertObjectId, ok } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { decrypt, encrypt, newRecoveryCodes, newTotpSecret, sha256, verifyTotp } from '../../utils/crypto.js';
import { User } from '../../models/User.js';
import { AdminSession, Role } from '../../models/Admin.js';
import { OtpChallenge } from '../../models/Auth.js';
import { email as mailer, emailLayout } from '../../integrations/messaging.js';
import { SYSTEM_ROLES } from './permissions.js';

export const adminAuthRouter = Router();

export const ADMIN_COOKIE = 'gek_admin_rt';
const COOKIE_PATH = '/api/v1/admin/auth';
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const password = z.string().min(10, 'Use at least 10 characters').max(128).regex(/[A-Za-z]/, 'Add a letter').regex(/\d/, 'Add a number').regex(/[^A-Za-z0-9]/, 'Add a symbol');
const emailField = z.string().trim().toLowerCase().email().max(254);
const meta = (req) => ({ ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) });

const cookieOptions = () => ({ httpOnly: true, secure: env.isProd, sameSite: 'strict', path: COOKIE_PATH, maxAge: env.ADMIN_SESSION_MAX_HOURS * 3600_000 });

function signChallenge(user, purpose) {
  return jwt.sign({ sub: String(user._id), typ: 'admin-mfa', purpose }, adminChallengeKey(), { algorithm: 'HS256', expiresIn: '10m', issuer: 'zorinmart', audience: 'zorinmart-admin-mfa' });
}
function readChallenge(token) {
  try {
    return jwt.verify(token, adminChallengeKey(), { algorithms: ['HS256'], issuer: 'zorinmart', audience: 'zorinmart-admin-mfa' });
  } catch {
    throw ApiError.unauthorized('Your sign-in step expired. Please sign in again.');
  }
}

export async function adminProfile(user) {
  const role = staffRoleOf(user);
  const roleDoc = (await Role.findOne({ key: role }).lean()) || SYSTEM_ROLES.find((r) => r.key === role);
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role,
    roleName: roleDoc?.name || role,
    permissions: await permissionsFor(role),
    mfaEnabled: !!user.staff?.mfa?.enabledAt,
    mustChangePassword: !!user.staff?.mustChangePassword,
    lastLoginAt: user.staff?.lastLoginAt || null,
  };
}

async function issueSession(req, res, user, family = randomUUID()) {
  const token = randomBytes(48).toString('base64url');
  const session = await AdminSession.create({
    userId: user._id,
    tokenHash: sha256(token),
    family,
    expiresAt: new Date(Date.now() + env.ADMIN_SESSION_MAX_HOURS * 3600_000),
    ...meta(req),
  });
  res.cookie(ADMIN_COOKIE, token, cookieOptions());
  return { accessToken: signAdminAccess(user, session._id), admin: await adminProfile(user), idleMinutes: env.ADMIN_SESSION_IDLE_MINUTES };
}

/** Final step of a successful sign-in: resets lockout counters, opens the session, audits, alerts on new IPs. */
async function completeLogin(req, res, user) {
  const newIp = user.staff.lastLoginIp && user.staff.lastLoginIp !== req.ip;
  user.staff.failedLogins = 0;
  user.staff.lockedUntil = undefined;
  user.staff.lastLoginAt = new Date();
  user.staff.lastLoginIp = req.ip;
  await user.save();
  const session = await issueSession(req, res, user);
  await audit(req, 'admin.login', { actor: user, summary: newIp ? 'Signed in from a new IP address' : 'Signed in' });
  if (newIp && user.email) {
    mailer.send({
      to: user.email,
      subject: 'New sign-in to ZorinMart Admin',
      text: `A new sign-in to your admin account from IP ${req.ip}. If this wasn't you, reset your password and revoke sessions.`,
      html: emailLayout({ heading: 'New admin sign-in', intro: "If this wasn't you, reset your password immediately and sign out other sessions from Security.", rows: [['IP address', req.ip], ['Device', req.get('user-agent')?.slice(0, 80) || '—'], ['Time', new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })]] }),
    });
  }
  return session;
}

// ---------------- Login (step 1: password) ----------------

adminAuthRouter.post(
  '/login',
  authLimiter,
  validate(z.object({ email: emailField, password: z.string().min(1).max(128) })),
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
    const role = staffRoleOf(user);
    const generic = () => ApiError.unauthorized('Incorrect email or password');
    if (!user || !role) {
      await audit(req, 'admin.login', { outcome: 'failure', summary: `Unknown admin ${req.body.email}` });
      throw generic();
    }
    if (user.staff?.lockedUntil && user.staff.lockedUntil > new Date()) {
      await audit(req, 'admin.login', { outcome: 'failure', actor: user, summary: 'Attempt while locked' });
      throw new ApiError(423, `Too many failed attempts. Try again after ${user.staff.lockedUntil.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST or reset your password.`, 'ACCOUNT_LOCKED');
    }
    const valid = user.passwordHash && (await bcrypt.compare(req.body.password, user.passwordHash));
    if (!valid || user.status !== 'active') {
      const failed = (user.staff?.failedLogins || 0) + 1;
      await User.updateOne({ _id: user._id }, { $set: { 'staff.failedLogins': failed, ...(failed >= MAX_FAILED ? { 'staff.lockedUntil': new Date(Date.now() + LOCK_MINUTES * 60_000), 'staff.failedLogins': 0 } : {}) } });
      await audit(req, 'admin.login', { outcome: 'failure', actor: user, summary: failed >= MAX_FAILED ? 'Account locked after repeated failures' : 'Wrong password' });
      throw generic();
    }
    if (!user.staff?.roleKey) {
      user.set('staff.roleKey', role);
      user.set('staff.status', 'active');
      await user.save();
    }
    // Two-factor sign-in is controlled by ADMIN_MFA_REQUIRED (owner decision); password alone opens the console when off.
    if (!env.ADMIN_MFA_REQUIRED) return ok(res, { mfaRequired: false, ...(await completeLogin(req, res, user)) });
    const mfaEnrolled = !!user.staff?.mfa?.enabledAt;
    ok(res, { mfaRequired: true, mfaSetupRequired: !mfaEnrolled, challenge: signChallenge(user, mfaEnrolled ? 'verify' : 'setup') });
  }),
);

// ---------------- MFA ----------------

adminAuthRouter.post(
  '/mfa/setup',
  authLimiter,
  validate(z.object({ challenge: z.string().min(20) })),
  asyncHandler(async (req, res) => {
    const c = readChallenge(req.body.challenge);
    if (c.purpose !== 'setup') throw ApiError.badRequest('Two-factor authentication is already set up');
    const user = await User.findById(c.sub).lean();
    if (!user) throw ApiError.unauthorized();
    const secret = newTotpSecret();
    await User.updateOne({ _id: user._id }, { $set: { 'staff.mfa.pendingSecretEnc': encrypt(secret) } });
    const label = encodeURIComponent(`ZorinMart Admin:${user.email}`);
    const otpauth = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent('ZorinMart Admin')}&algorithm=SHA1&digits=6&period=30`;
    ok(res, { secret, otpauth, qr: await QRCode.toDataURL(otpauth, { margin: 1, width: 240 }) });
  }),
);

adminAuthRouter.post(
  '/mfa/verify',
  authLimiter,
  validate(z.object({ challenge: z.string().min(20), code: z.string().trim().max(20) })),
  asyncHandler(async (req, res) => {
    const c = readChallenge(req.body.challenge);
    const user = await User.findById(c.sub).select('+staff.mfa.secretEnc +staff.mfa.pendingSecretEnc +staff.mfa.recoveryCodeHashes');
    if (!user || !staffRoleOf(user) || user.status !== 'active') throw ApiError.unauthorized();
    const code = req.body.code.replace(/\s/g, '').toUpperCase();
    let recoveryCodes;

    if (c.purpose === 'setup') {
      if (!user.staff?.mfa?.pendingSecretEnc) throw ApiError.badRequest('Start the setup again');
      const secret = decrypt(user.staff.mfa.pendingSecretEnc);
      const step = verifyTotp(secret, code);
      if (step == null) {
        await audit(req, 'admin.mfa.setup', { outcome: 'failure', actor: user });
        throw ApiError.badRequest('That code is not valid. Check the time on your phone and try again.');
      }
      const rc = newRecoveryCodes();
      recoveryCodes = rc.plain;
      user.staff.mfa.secretEnc = user.staff.mfa.pendingSecretEnc;
      user.staff.mfa.pendingSecretEnc = undefined;
      user.staff.mfa.enabledAt = new Date();
      user.staff.mfa.lastStep = step;
      user.staff.mfa.recoveryCodeHashes = rc.hashes;
      await audit(req, 'admin.mfa.enabled', { actor: user, entity: 'user', entityId: user._id });
    } else {
      const secret = decrypt(user.staff.mfa.secretEnc);
      const step = verifyTotp(secret, code, { minStep: user.staff.mfa.lastStep ?? -1 });
      if (step != null) {
        user.staff.mfa.lastStep = step;
      } else {
        const idx = (user.staff.mfa.recoveryCodeHashes || []).indexOf(sha256(code));
        if (idx < 0) {
          await audit(req, 'admin.mfa.verify', { outcome: 'failure', actor: user });
          throw ApiError.badRequest('Invalid or already used code');
        }
        user.staff.mfa.recoveryCodeHashes.splice(idx, 1);
        await audit(req, 'admin.mfa.recovery_code_used', { actor: user, summary: `${user.staff.mfa.recoveryCodeHashes.length} recovery codes left` });
      }
    }

    ok(res, { ...(await completeLogin(req, res, user)), ...(recoveryCodes ? { recoveryCodes } : {}) });
  }),
);

// ---------------- Session refresh / logout ----------------

adminAuthRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[ADMIN_COOKIE];
    if (!token) return ok(res, null);
    const session = await AdminSession.findOne({ tokenHash: sha256(token) });
    const fail = (msg) => {
      res.clearCookie(ADMIN_COOKIE, { path: COOKIE_PATH });
      throw ApiError.unauthorized(msg);
    };
    if (!session) return fail('Admin session ended');
    if (session.revokedAt) {
      // Reuse of a rotated token: revoke the whole family.
      await AdminSession.updateMany({ family: session.family, revokedAt: null }, { revokedAt: new Date(), revokedReason: 'token_reuse' });
      return fail('Admin session ended');
    }
    if (session.expiresAt < new Date()) return fail('Admin session expired. Please sign in again.');
    if (Date.now() - session.lastSeenAt.getTime() > env.ADMIN_SESSION_IDLE_MINUTES * 60_000) {
      session.revokedAt = new Date();
      session.revokedReason = 'idle_timeout';
      await session.save();
      return fail('Signed out after inactivity. Please sign in again.');
    }
    const user = await User.findById(session.userId);
    if (!user || user.status !== 'active' || !staffRoleOf(user)) return fail('Admin access is no longer enabled');
    // Rotate: new token, same family and absolute expiry.
    const next = randomBytes(48).toString('base64url');
    const replacement = await AdminSession.create({ userId: user._id, tokenHash: sha256(next), family: session.family, expiresAt: session.expiresAt, ...meta(req) });
    session.revokedAt = new Date();
    session.revokedReason = 'rotated';
    await session.save();
    res.cookie(ADMIN_COOKIE, next, { ...cookieOptions(), maxAge: Math.max(0, session.expiresAt.getTime() - Date.now()) });
    ok(res, { accessToken: signAdminAccess(user, replacement._id), admin: await adminProfile(user), idleMinutes: env.ADMIN_SESSION_IDLE_MINUTES });
  }),
);

adminAuthRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[ADMIN_COOKIE];
    if (token) {
      const s = await AdminSession.findOneAndUpdate({ tokenHash: sha256(token), revokedAt: null }, { revokedAt: new Date(), revokedReason: 'logout' });
      if (s) await audit(req, 'admin.logout', { actor: await User.findById(s.userId).lean() });
    }
    res.clearCookie(ADMIN_COOKIE, { path: COOKIE_PATH });
    ok(res, { loggedOut: true });
  }),
);

// ---------------- Authenticated: profile, sessions, password, recovery codes ----------------

adminAuthRouter.get('/me', adminAuthenticate, asyncHandler(async (req, res) => ok(res, await adminProfile(req.admin.user))));

adminAuthRouter.get(
  '/sessions',
  adminAuthenticate,
  asyncHandler(async (req, res) => {
    const sessions = await AdminSession.find({ userId: req.admin.user._id, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ lastSeenAt: -1 }).lean();
    ok(res, sessions.map((s) => ({ id: s._id, ip: s.ip, userAgent: s.userAgent, createdAt: s.createdAt, current: String(s._id) === String(req.admin.sessionId) })));
  }),
);

adminAuthRouter.delete(
  '/sessions/:id',
  adminAuthenticate,
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    await AdminSession.updateOne({ _id: req.params.id, userId: req.admin.user._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: 'revoked_by_user' });
    await audit(req, 'admin.session.revoke', { entity: 'session', entityId: req.params.id });
    ok(res, { revoked: true });
  }),
);

adminAuthRouter.post(
  '/password/change',
  adminAuthenticate,
  validate(z.object({ currentPassword: z.string().min(1).max(128), newPassword: password })),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.admin.user._id).select('+passwordHash');
    if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash || ''))) throw ApiError.badRequest('Current password is incorrect');
    if (req.body.currentPassword === req.body.newPassword) throw ApiError.badRequest('Choose a new password different from the current one');
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    if (user.staff) user.staff.mustChangePassword = false;
    await user.save();
    // Sign out every other admin session.
    await AdminSession.updateMany({ userId: user._id, revokedAt: null, _id: { $ne: req.admin.sessionId } }, { revokedAt: new Date(), revokedReason: 'password_changed' });
    await audit(req, 'admin.password.change', { entity: 'user', entityId: user._id });
    ok(res, { changed: true });
  }),
);

adminAuthRouter.post(
  '/mfa/recovery-codes',
  adminAuthenticate,
  validate(z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator') })),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.admin.user._id).select('+staff.mfa.secretEnc');
    // Step-up: a fresh TOTP code is required to regenerate recovery codes.
    const step = verifyTotp(decrypt(user.staff.mfa.secretEnc), req.body.code, { minStep: user.staff.mfa.lastStep ?? -1 });
    if (step == null) throw ApiError.badRequest('Invalid code');
    const rc = newRecoveryCodes();
    await User.updateOne({ _id: user._id }, { $set: { 'staff.mfa.recoveryCodeHashes': rc.hashes, 'staff.mfa.lastStep': step } });
    await audit(req, 'admin.mfa.recovery_codes_regenerated', { entity: 'user', entityId: user._id });
    ok(res, { recoveryCodes: rc.plain });
  }),
);

// ---------------- Forgot / reset password (email link) ----------------

adminAuthRouter.post(
  '/password/forgot',
  authLimiter,
  validate(z.object({ email: emailField })),
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).lean();
    if (user && staffRoleOf(user)) {
      const token = randomBytes(32).toString('base64url');
      await OtpChallenge.create({ target: user.email, channel: 'email', purpose: 'reset_password', userId: user._id, codeHash: sha256(`admin:${token}`), expiresAt: new Date(Date.now() + 30 * 60_000) });
      const link = `${env.PUBLIC_SITE_URL}/admin/reset-password?token=${token}`;
      await mailer.send({ to: user.email, subject: 'Reset your ZorinMart Admin password', text: `Reset link (30 minutes): ${link}`, html: emailLayout({ heading: 'Reset your admin password', intro: 'Use this link within 30 minutes to set a new ZorinMart Admin password. If you did not ask for this, ignore this email — your password stays the same.', cta: { label: 'Set a new password', href: link }, footer: `Button not working? Copy this link into your browser: ${link}` }) });
      await audit(req, 'admin.password.forgot', { actor: user });
    }
    ok(res, { message: 'If this is an admin account, a reset link has been emailed.' });
  }),
);

adminAuthRouter.post(
  '/password/reset',
  authLimiter,
  validate(z.object({ token: z.string().min(20).max(200), password })),
  asyncHandler(async (req, res) => {
    const challenge = await OtpChallenge.findOne({ codeHash: sha256(`admin:${req.body.token}`), purpose: 'reset_password', consumedAt: null });
    if (!challenge || challenge.expiresAt < new Date()) throw ApiError.badRequest('This reset link is invalid or has expired');
    challenge.consumedAt = new Date();
    await challenge.save();
    await User.updateOne({ _id: challenge.userId }, { $set: { passwordHash: await bcrypt.hash(req.body.password, 12), 'staff.mustChangePassword': false, 'staff.failedLogins': 0 }, $unset: { 'staff.lockedUntil': 1 } });
    await AdminSession.updateMany({ userId: challenge.userId, revokedAt: null }, { revokedAt: new Date(), revokedReason: 'password_reset' });
    await audit(req, 'admin.password.reset', { actor: await User.findById(challenge.userId).lean(), entity: 'user', entityId: challenge.userId });
    ok(res, { reset: true });
  }),
);
