import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ApiError } from '../utils/ApiError.js';
import { brandingCache } from '../services/branding.js';

const unavailable = (what) => new ApiError(503, `${what} could not be sent right now. Please try again in a moment.`, 'MESSAGING_UNAVAILABLE');

// ---------------- OTP SMS (APITxT default OTP route, no DLT template) ----------------

/**
 * Sends a one-time code to an Indian mobile number. Returns `{ delivered, devCode? }`.
 * Outside production without an API key the code is only logged and returned, so local flows stay testable.
 */
async function sendOtp(phone, code) {
  if (!env.smsConfigured) {
    if (env.isProd) {
      logger.error('APITXT_AUTH_KEY is not set — OTP SMS cannot be delivered');
      throw unavailable('Verification code');
    }
    logger.info({ phone }, `[DEV OTP] ${code}`);
    return { delivered: false, devCode: code };
  }
  let response;
  let body;
  try {
    response = await fetch(env.APITXT_OTP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ authkey: env.APITXT_AUTH_KEY, mobile: `91${phone}`, otp: code, channel: 'sms' }),
      signal: AbortSignal.timeout(12_000),
    });
    body = await response.json().catch(() => ({}));
  } catch (err) {
    logger.error({ err: err.message }, 'APITxT request failed');
    throw unavailable('Verification code');
  }
  if (!response.ok || String(body.status).toLowerCase() !== 'success') {
    // Never log the auth key or the code; status/message are safe.
    logger.error({ httpStatus: response.status, status: body.status, message: body.message }, 'APITxT rejected the OTP request');
    throw unavailable('Verification code');
  }
  return { delivered: true };
}

export const sms = { sendOtp };

// ---------------- Email (SMTP) ----------------

let transport;
function mailer() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
    });
  }
  return transport;
}

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Branded, inline-styled HTML email. `rows` render as a label/value table. */
export function emailLayout({ heading, intro, rows = [], cta, footer }) {
  const site = env.PUBLIC_SITE_URL;
  const table = rows.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:16px 0">${rows
        .map(([k, v]) => `<tr><td style="padding:8px 10px;border-bottom:1px solid #E4E9F2;color:#667085;font-size:13px;width:38%">${escape(k)}</td><td style="padding:8px 10px;border-bottom:1px solid #E4E9F2;color:#14213D;font-size:14px;font-weight:600">${escape(v)}</td></tr>`)
        .join('')}</table>`
    : '';
  const button = cta ? `<p style="margin:22px 0"><a href="${escape(cta.href)}" style="background:#088A2E;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;display:inline-block">${escape(cta.label)}</a></p>` : '';
  return `<!doctype html><html><body style="margin:0;background:#F3F6FB;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #E4E9F2">
<tr><td align="center" style="background:#ffffff;padding:20px 24px 14px;border-bottom:4px solid #088A2E"><a href="${site}" style="text-decoration:none"><img src="${brandingCache().logoPng ? `${site}${brandingCache().logoPng}` : `${site}/brand/zm-lockup.png`}" width="200" alt="ZorinMart — EV B2B Marketplace" style="display:block;border:0;width:200px;height:auto;color:#042B78;font-size:20px;font-weight:800"></a></td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 8px;font-size:20px;color:#042B78">${escape(heading)}</h1><p style="margin:0;color:#475467;font-size:14px;line-height:1.6">${escape(intro)}</p>${table}${button}
<p style="margin:18px 0 0;color:#98A2B3;font-size:12px;line-height:1.5">${escape(footer || "You are receiving this because of activity on your ZorinMart account. India's EV B2B marketplace.")}</p></td></tr>
<tr><td style="background:#F6F8FB;padding:14px 24px;color:#667085;font-size:12px;line-height:1.6;border-top:1px solid #E4E9F2">Need help? Write to <a href="mailto:${escape(env.SUPPORT_EMAIL)}" style="color:#0337A4">${escape(env.SUPPORT_EMAIL)}</a> · <a href="${site}" style="color:#0337A4">zorinmart.in</a></td></tr>
</table></td></tr></table></body></html>`;
}

const htmlToText = (html = '') =>
  html
    .replace(/<(br|\/p|\/tr|\/h1)[^>]*>/gi, '\n')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n\s*\n\s*/g, '\n\n')
    .trim();

/** Sends an email. Throws 503 when `required` and delivery fails; otherwise logs and returns false. */
async function sendEmail({ to, subject, html, text, replyTo }, { required = false } = {}) {
  const recipients = [].concat(to).filter(Boolean);
  if (!recipients.length) return false;
  if (!env.emailConfigured) {
    if (env.isProd) logger.warn({ subject }, 'SMTP is not configured — email skipped');
    else logger.info({ to: recipients, subject }, '[DEV EMAIL]');
    if (required && env.isProd) throw unavailable('Email');
    return false;
  }
  try {
    // A plain-text part improves deliverability; derive one from the HTML when the caller gave none.
    const plain = text || htmlToText(html);
    await mailer().sendMail({ from: env.MAIL_FROM, to: recipients.join(', '), subject, html, text: plain, replyTo });
    return true;
  } catch (err) {
    logger.error({ err: err.message, subject }, 'SMTP delivery failed');
    if (required) throw unavailable('Email');
    return false;
  }
}

export const email = { send: sendEmail };
