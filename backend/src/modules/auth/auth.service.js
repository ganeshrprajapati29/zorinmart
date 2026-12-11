import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { User } from '../../models/User.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { OtpChallenge, RefreshSession } from '../../models/Auth.js';
import { ApiError } from '../../utils/ApiError.js';
import { email as emailAdapter, emailLayout, sms } from '../../integrations/messaging.js';

const sha256 = (v) => createHash('sha256').update(v).digest('hex');
const OTP_TTL_MS = 10 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_GAP_MS = 45_000;
const RESET_TTL_MS = 30 * 60_000;

export const REFRESH_COOKIE = 'gek_rt';

export function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 3600_000,
  };
}

export function publicUser(user, seller) {
  return {
    id: user._id,
    name: user.name,
    email: user.email || null,
    phone: user.phone || null,
    roles: user.roles,
    status: user.status,
    phoneVerified: !!user.phoneVerifiedAt,
    emailVerified: !!user.emailVerifiedAt,
    seller: seller ? { id: seller._id, slug: seller.slug, publicName: seller.publicName, verificationStatus: seller.verificationStatus } : null,
  };
}

function signAccess(user) {
  return jwt.sign({ sub: String(user._id), roles: user.roles }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL,
    issuer: 'zorinmart',
  });
}

async function createRefreshSession(user, meta, family = randomUUID()) {
  const token = randomBytes(48).toString('base64url');
  await RefreshSession.create({
    userId: user._id,
    tokenHash: sha256(token),
    family,
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 3600_000),
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  return token;
}

async function sessionPayload(user, meta, family) {
  const seller = user.roles.includes('seller') ? await SellerProfile.findOne({ userId: user._id }).lean() : null;
  return {
    user: publicUser(user, seller),
    accessToken: signAccess(user),
    refreshToken: await createRefreshSession(user, meta, family),
  };
}

// ---------- OTP ----------

async function issueOtp({ target, purpose, userId }) {
  const last = await OtpChallenge.findOne({ target, purpose }).sort({ createdAt: -1 }).lean();
  if (last && Date.now() - last.createdAt.getTime() < OTP_RESEND_GAP_MS) {
    throw new ApiError(429, 'Please wait a few seconds before requesting another code', 'OTP_COOLDOWN');
  }
  const code = String(randomInt(100000, 1000000));
  const challenge = await OtpChallenge.create({ target, channel: 'sms', purpose, userId, codeHash: sha256(code), expiresAt: new Date(Date.now() + OTP_TTL_MS) });
  try {
    const result = await sms.sendOtp(target, code);
    // Only a development server without an SMS key returns the code (never in production).
    return result.devCode ? { devCode: result.devCode } : {};
  } catch (err) {
    // An undelivered code must not block a retry through the resend cooldown.
    await OtpChallenge.deleteOne({ _id: challenge._id });
    throw err;
  }
}

async function consumeOtp({ target, purpose, code }) {
  const challenge = await OtpChallenge.findOne({ target, purpose, consumedAt: null }).sort({ createdAt: -1 });
  if (!challenge || challenge.expiresAt < new Date()) throw ApiError.badRequest('Code expired. Please request a new one.');
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) throw new ApiError(429, 'Too many incorrect attempts. Request a new code.', 'OTP_LOCKED');
  const ok = timingSafeEqual(Buffer.from(challenge.codeHash), Buffer.from(sha256(code)));
  if (!ok) {
    challenge.attempts += 1;
    await challenge.save();
    throw ApiError.badRequest('Incorrect code');
  }
  challenge.consumedAt = new Date();
  await challenge.save();
  return challenge;
}

// ---------- Public operations ----------

export async function register({ name, email, phone, password, role }, meta) {
  const normalizedEmail = email.toLowerCase();
  const clash = await User.findOne({ $or: [{ email: normalizedEmail }, { phone }] }).lean();
  if (clash) throw ApiError.conflict(clash.email === normalizedEmail ? 'An account with this email already exists' : 'An account with this mobile number already exists');

  const roles = role === 'seller' ? ['buyer', 'seller'] : ['buyer'];
  const user = await User.create({ name, email: normalizedEmail, phone, passwordHash: await bcrypt.hash(password, 12), roles });
  // The account exists even if the SMS gateway hiccups; the user can resend from the verify screen.
  let otp;
  try {
    otp = await issueOtp({ target: phone, purpose: 'verify_phone', userId: user._id });
  } catch {
    otp = { sendFailed: true };
  }
  sendWelcomeEmail(user, role); // fire-and-forget: mail problems never block sign-up
  return { ...(await sessionPayload(user, meta)), otp };
}

function sendWelcomeEmail(user, role) {
  const seller = role === 'seller';
  const site = env.PUBLIC_SITE_URL;
  const steps = seller
    ? [['Step 1', 'Complete your business profile'], ['Step 2', 'Add your GSTIN for the Verified badge'], ['Step 3', 'List your products with real photos']]
    : [['Step 1', 'Browse EV products and suppliers'], ['Step 2', 'Post your requirement — it is free'], ['Step 3', 'Compare quotes and close the deal']];
  emailAdapter
    .send({
      to: user.email,
      subject: seller ? 'Welcome to ZorinMart — start selling' : 'Welcome to ZorinMart',
      html: emailLayout({
        heading: `Welcome, ${user.name}!`,
        intro: seller
          ? "Your seller account is ready. Reach dealers, distributors and fleet buyers across India on India's EV B2B marketplace."
          : "Your account is ready. Source EV scooters, e-rickshaws, batteries, chargers and spares directly from manufacturers and dealers across India.",
        rows: steps,
        cta: seller ? { label: 'Set up my business', href: `${site}/seller/onboarding` } : { label: 'Post a requirement', href: `${site}/post-requirement` },
      }),
    })
    .catch(() => {});
}

export async function login({ identifier, password }, meta) {
  const query = identifier.includes('@') ? { email: identifier.toLowerCase() } : { phone: identifier };
  const user = await User.findOne(query).select('+passwordHash');
  // Same message for unknown user and wrong password to avoid account enumeration.
  const valid = user?.passwordHash && (await bcrypt.compare(password, user.passwordHash));
  if (!valid) throw ApiError.unauthorized('Incorrect email/mobile or password');
  if (user.status === 'suspended') throw ApiError.forbidden('This account has been suspended');
  user.lastLoginAt = new Date();
  await user.save();
  return sessionPayload(user, meta);
}

export async function sendOtp({ phone, purpose }, currentUser) {
  if (purpose === 'verify_phone') {
    if (!currentUser) throw ApiError.unauthorized();
    if (currentUser.phone !== phone) throw ApiError.forbidden('You can only verify your own number');
    return issueOtp({ target: phone, purpose, userId: currentUser._id });
  }
  // Login OTP: say plainly when the number has no account, otherwise people wait for an SMS that never
  // comes. Enumeration is bounded by the auth rate limiter (20 requests / 15 min per IP).
  const user = await User.findOne({ phone }).lean();
  if (!user) throw new ApiError(404, 'No account is registered with this mobile number. Please create an account first.', 'PHONE_NOT_REGISTERED');
  if (user.status === 'suspended') throw ApiError.forbidden('This account has been suspended');
  return issueOtp({ target: phone, purpose: 'login', userId: user._id });
}

export async function verifyOtp({ phone, code, purpose }, meta) {
  await consumeOtp({ target: phone, purpose, code });
  const user = await User.findOne({ phone });
  if (!user) throw ApiError.badRequest('Incorrect code');
  if (!user.phoneVerifiedAt) {
    user.phoneVerifiedAt = new Date();
    await user.save();
  }
  return sessionPayload(user, meta);
}

/** Rotates the refresh token. Reuse of a rotated token revokes the whole family. */
export async function refresh(token, meta) {
  if (!token) throw ApiError.unauthorized('No session');
  const session = await RefreshSession.findOne({ tokenHash: sha256(token) });
  if (!session) throw ApiError.unauthorized('Invalid session');
  if (session.revokedAt) {
    await RefreshSession.updateMany({ family: session.family, revokedAt: null }, { revokedAt: new Date() });
    throw ApiError.unauthorized('Session revoked. Please sign in again.');
  }
  if (session.expiresAt < new Date()) throw ApiError.unauthorized('Session expired');
  const user = await User.findById(session.userId);
  if (!user || user.status === 'suspended') throw ApiError.unauthorized('Account unavailable');

  const payload = await sessionPayload(user, meta, session.family);
  session.revokedAt = new Date();
  session.replacedBy = sha256(payload.refreshToken);
  await session.save();
  return payload;
}

export async function logout(token) {
  if (token) await RefreshSession.updateOne({ tokenHash: sha256(token), revokedAt: null }, { revokedAt: new Date() });
}

export async function me(userId) {
  const user = await User.findById(userId).lean();
  if (!user) throw ApiError.unauthorized();
  const seller = user.roles.includes('seller') ? await SellerProfile.findOne({ userId }).lean() : null;
  return publicUser(user, seller);
}

export async function forgotPassword({ email: identifier }, origin) {
  const raw = identifier.trim();
  const mobile = raw.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=[6-9]\d{9}$)/, '');
  const query = raw.includes('@') ? { email: raw.toLowerCase() } : /^[6-9]\d{9}$/.test(mobile) ? { phone: mobile } : null;
  if (!query) throw ApiError.badRequest('Enter a valid email address or 10-digit mobile number');
  const user = await User.findOne({ ...query, status: { $ne: 'deleted' } }).lean();
  if (!user?.email) return; // no enumeration
  const token = randomBytes(32).toString('base64url');
  await OtpChallenge.create({ target: user.email, channel: 'email', purpose: 'reset_password', userId: user._id, codeHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) });
  const link = `${origin}/reset-password?token=${token}`;
  // `required`: if the mail server refuses, the person sees an error instead of a false "sent".
  await emailAdapter.send({
    to: user.email,
    subject: 'Reset your ZorinMart password',
    text: `Hi ${user.name},\n\nOpen this link within 30 minutes to set a new ZorinMart password:\n${link}\n\nIf you did not ask for this, ignore this email — your password stays the same.`,
    html: emailLayout({
      heading: 'Reset your password',
      intro: `Hi ${user.name}, we received a request to reset your ZorinMart password. The link is valid for 30 minutes and can be used once. If you did not ask for this, you can ignore this email — your password stays the same.`,
      cta: { label: 'Set a new password', href: link },
      footer: `Button not working? Copy this link into your browser: ${link}`,
    }),
  }, { required: true });
}

export async function resetPassword({ token, password }) {
  const challenge = await OtpChallenge.findOne({ codeHash: sha256(token), purpose: 'reset_password', consumedAt: null });
  if (!challenge || challenge.expiresAt < new Date()) throw ApiError.badRequest('This reset link is invalid or has expired');
  challenge.consumedAt = new Date();
  await challenge.save();
  await User.updateOne({ _id: challenge.userId }, { passwordHash: await bcrypt.hash(password, 12) });
  // Sign out every device after a password change.
  await RefreshSession.updateMany({ userId: challenge.userId, revokedAt: null }, { revokedAt: new Date() });
  const user = await User.findById(challenge.userId).select('name email').lean();
  if (user?.email) {
    emailAdapter.send({
      to: user.email,
      subject: 'Your ZorinMart password was changed',
      html: emailLayout({
        heading: 'Password changed',
        intro: `Hi ${user.name}, the password for your ZorinMart account was just changed and all devices were signed out. If this was not you, reset it again right away and contact support@zorinmart.in.`,
        cta: { label: 'Sign in', href: `${env.PUBLIC_SITE_URL}/login` },
      }),
    }).catch(() => {});
  }
}
