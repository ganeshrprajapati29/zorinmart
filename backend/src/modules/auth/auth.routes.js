import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { authenticate, optionalAuth } from '../../middleware/auth.js';
import { asyncHandler, created, ok } from '../../utils/http.js';
import { env } from '../../config/env.js';
import * as svc from './auth.service.js';

export const authRouter = Router();

const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');
const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');
const code = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');

const meta = (req) => ({ ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) });

/**
 * Native apps (header `X-Client-Platform: mobile`) keep the refresh token in device secure storage, so it is
 * returned in the body and later read only from the body — never from a cookie. Browsers get an HttpOnly cookie.
 */
const isNative = (req) => req.get('x-client-platform') === 'mobile';
const incomingRefresh = (req) => (isNative(req) ? (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined) : req.cookies?.[svc.REFRESH_COOKIE]);

function sendSession(req, res, { refreshToken, ...payload }, status = 200) {
  if (isNative(req)) payload.refreshToken = refreshToken;
  else res.cookie(svc.REFRESH_COOKIE, refreshToken, svc.refreshCookieOptions());
  return status === 201 ? created(res, payload) : ok(res, payload);
}

authRouter.post(
  '/register',
  authLimiter,
  validate(z.object({ name: z.string().trim().min(2).max(120), email, phone, password, role: z.enum(['buyer', 'seller']).default('buyer') })),
  asyncHandler(async (req, res) => sendSession(req, res, await svc.register(req.body, meta(req)), 201)),
);

authRouter.post(
  '/login',
  authLimiter,
  validate(z.object({ identifier: z.string().trim().min(3).max(254), password: z.string().min(1).max(128) })),
  asyncHandler(async (req, res) => sendSession(req, res, await svc.login(req.body, meta(req)))),
);

authRouter.post(
  '/otp/send',
  authLimiter,
  optionalAuth,
  validate(z.object({ phone, purpose: z.enum(['verify_phone', 'login']).default('login') })),
  asyncHandler(async (req, res) => ok(res, { sent: true, ...(await svc.sendOtp(req.body, req.user)) })),
);

authRouter.post(
  '/otp/verify',
  authLimiter,
  validate(z.object({ phone, code, purpose: z.enum(['verify_phone', 'login']).default('login') })),
  asyncHandler(async (req, res) => sendSession(req, res, await svc.verifyOtp(req.body, meta(req)))),
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    // Anonymous visitors simply have no session — not an error.
    const token = incomingRefresh(req);
    if (!token) return ok(res, null);
    try {
      sendSession(req, res, await svc.refresh(token, meta(req)));
    } catch (err) {
      if (!isNative(req)) res.clearCookie(svc.REFRESH_COOKIE, { path: '/api/v1/auth' });
      throw err;
    }
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await svc.logout(incomingRefresh(req));
    if (!isNative(req)) res.clearCookie(svc.REFRESH_COOKIE, { path: '/api/v1/auth' });
    ok(res, { loggedOut: true });
  }),
);

authRouter.get('/me', authenticate, asyncHandler(async (req, res) => ok(res, await svc.me(req.user._id))));

authRouter.post(
  '/forgot-password',
  authLimiter,
  // `email` may also hold the account's mobile number; the link always goes to the account email.
  validate(z.object({ email: z.string().trim().min(3, 'Enter your email or mobile number').max(254) })),
  asyncHandler(async (req, res) => {
    const origin = env.clientOrigins[0];
    await svc.forgotPassword(req.body, origin);
    ok(res, { message: 'If an account exists for this email or mobile number, a reset link has been emailed. Check your inbox and spam folder.' });
  }),
);

authRouter.post(
  '/reset-password',
  authLimiter,
  validate(z.object({ token: z.string().min(20).max(200), password })),
  asyncHandler(async (req, res) => {
    await svc.resetPassword(req.body);
    ok(res, { reset: true });
  }),
);
