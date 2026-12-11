import rateLimit from 'express-rate-limit';

const handler = (_req, res) =>
  res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down and try again shortly.' } });

const base = { standardHeaders: 'draft-7', legacyHeaders: false, handler, skip: () => process.env.NODE_ENV === 'test' };

export const apiLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 300 });
export const authLimiter = rateLimit({ ...base, windowMs: 15 * 60_000, limit: 20 });
/** Public form submissions (RFQ, contact, newsletter) — tight limit to deter spam. */
export const formLimiter = rateLimit({ ...base, windowMs: 15 * 60_000, limit: 10 });
/** Vendor-application document uploads: a full application can carry ~30 files. */
export const fileLimiter = rateLimit({ ...base, windowMs: 60 * 60_000, limit: 80 });
