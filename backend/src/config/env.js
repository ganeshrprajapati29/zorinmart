import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5050),
  HOST: z.string().default('0.0.0.0'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  MONGODB_URI: z.string().min(1),
  CLIENT_ORIGINS: z.string().default('http://localhost:5173'),
  PUBLIC_SITE_URL: z.string().url().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  // OTP SMS via APITxT (https://apitxt.com) default OTP route — no DLT template needed.
  APITXT_AUTH_KEY: z.string().optional().default(''),
  APITXT_OTP_URL: z.string().url().default('https://apitxt.com/api/sendOTP'),
  // Transactional email over SMTP (password reset, enquiry and request notifications).
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_SECURE: z.preprocess((v) => (v === undefined || v === '' ? undefined : String(v) === 'true'), z.boolean().optional()),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().optional().default(''),
  /** Public help address shown in email footers. */
  SUPPORT_EMAIL: z.string().email().default('support@zorinmart.in'),
  /** Comma-separated inboxes that receive new-lead alerts (RFQs, loans, logistics, contact). */
  ADMIN_NOTIFY_EMAILS: z.string().optional().default(''),
  // Firebase Cloud Messaging: service-account JSON, base64-encoded (never commit it).
  FIREBASE_SERVICE_ACCOUNT_BASE64: z.string().optional().default(''),
  UPLOAD_DIR: z.string().default('./uploads'),
  /** Optional dedicated key for encrypting sensitive fields (MFA secrets). Defaults to a key derived from JWT_REFRESH_SECRET. */
  DATA_ENCRYPTION_KEY: z.string().optional().default(''),
  /** Two-factor (TOTP) sign-in for the admin console. Off unless set to true (owner decision, 2026-10-21). */
  ADMIN_MFA_REQUIRED: z.preprocess((v) => String(v ?? '').toLowerCase() === 'true', z.boolean()),
  ADMIN_SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(240).default(30),
  ADMIN_SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(72).default(12),
  SEED_ADMIN_EMAIL: z.string().optional().default(''),
  SEED_ADMIN_PASSWORD: z.string().optional().default(''),
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),
  CLOUDINARY_URL: z.string().optional().default(''),
  REDIS_URL: z.string().optional().default(''),
}).superRefine((value, ctx) => {
  const invalid = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  for (const origin of value.CLIENT_ORIGINS.split(',').map((s) => s.trim())) {
    try {
      const url = new URL(origin);
      if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol)) throw new Error();
      if (value.NODE_ENV === 'production' && url.protocol !== 'https:') invalid('CLIENT_ORIGINS', 'Production origins must use HTTPS');
    } catch { invalid('CLIENT_ORIGINS', 'Use comma-separated exact origins without paths or trailing slashes'); }
  }
  if (!/^\d+(ms|s|m|h|d)$/.test(value.ACCESS_TOKEN_TTL)) invalid('ACCESS_TOKEN_TTL', 'Use a duration such as 15m');
  if (value.COOKIE_SAME_SITE === 'none' && value.NODE_ENV !== 'production') invalid('COOKIE_SAME_SITE', 'Cross-site cookies require production HTTPS');
  if (value.NODE_ENV !== 'production') return;
  if (!value.PUBLIC_SITE_URL.startsWith('https://')) invalid('PUBLIC_SITE_URL', 'Production site URL must use HTTPS');
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
    if (/change-me|example|test-secret|replace/i.test(value[key])) invalid(key, 'Generate a unique production secret');
  }
  if (value.JWT_ACCESS_SECRET === value.JWT_REFRESH_SECRET) invalid('JWT_REFRESH_SECRET', 'Access and refresh secrets must differ');
  if (value.SMTP_HOST && !value.MAIL_FROM) invalid('MAIL_FROM', 'Set the sender address, e.g. "ZorinMart <no-reply@zorinmart.in>"');
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
  /** Outside production, an unconfigured SMS provider logs OTPs (and returns them) so flows stay testable. */
  smsConfigured: Boolean(parsed.data.APITXT_AUTH_KEY),
  emailConfigured: Boolean(parsed.data.SMTP_HOST),
  adminNotifyEmails: parsed.data.ADMIN_NOTIFY_EMAILS.split(',').map((s) => s.trim()).filter(Boolean),
  clientOrigins: parsed.data.CLIENT_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
};
