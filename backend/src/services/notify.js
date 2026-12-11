import { env } from '../config/env.js';
import { DeviceToken, Notification } from '../models/Engagement.js';
import { User } from '../models/User.js';
import { email, emailLayout } from '../integrations/messaging.js';
import { sendPush } from '../integrations/push.js';
import { logger } from '../utils/logger.js';

/**
 * Notifies users in-app + by push (and optionally by email). Never throws: notifications must not
 * break the request that triggered them. Call without awaiting when latency matters.
 *
 * @param {object} p
 * @param {Array<string|import('mongoose').Types.ObjectId>} p.userIds
 * @param {string} p.title
 * @param {string} p.body
 * @param {string} [p.type]  e.g. enquiry, requirement, product, verification, loan, logistics, broadcast
 * @param {string} [p.link]  in-app route, e.g. /seller/enquiries
 * @param {{subject:string, heading?:string, intro?:string, rows?:Array<[string,string]>, cta?:{label:string, href:string}}} [p.mail]
 */
export async function notifyUsers({ userIds, title, body, type = 'general', link, mail }) {
  try {
    const ids = [...new Set(userIds.filter(Boolean).map(String))];
    if (!ids.length) return;
    await Notification.insertMany(ids.map((userId) => ({ userId, title, body, type, link })));
    await pushToUsers(ids, { title, body, data: { type, link: link || '' } });
    if (mail) {
      const users = await User.find({ _id: { $in: ids }, email: { $type: 'string' }, status: 'active' }).select('email name').lean();
      await Promise.all(users.map((u) => email.send({
        to: u.email,
        subject: mail.subject,
        text: `${title}\n\n${body}`,
        html: emailLayout({ heading: mail.heading || title, intro: mail.intro || body, rows: mail.rows, cta: mail.cta }),
      })));
    }
  } catch (err) {
    logger.error({ err: err.message, type }, 'notifyUsers failed');
  }
}

export async function pushToUsers(userIds, payload) {
  const tokens = await DeviceToken.find({ userId: { $in: userIds } }).select('token').lean();
  await pushToTokens(tokens.map((t) => t.token), payload);
}

export async function pushToTokens(tokens, payload) {
  if (!tokens.length) return 0;
  const { sent, invalid } = await sendPush(tokens, payload);
  if (invalid.length) await DeviceToken.deleteMany({ token: { $in: invalid } });
  return sent;
}

/** New-lead alert to the ZorinMart team inbox (ADMIN_NOTIFY_EMAILS). */
export async function alertAdmins({ subject, heading, intro, rows, path }) {
  try {
    if (!env.adminNotifyEmails.length) return;
    await email.send({
      to: env.adminNotifyEmails,
      subject,
      text: `${heading}\n\n${(rows || []).map(([k, v]) => `${k}: ${v}`).join('\n')}`,
      html: emailLayout({ heading, intro, rows, cta: path ? { label: 'Open admin panel', href: `${env.PUBLIC_SITE_URL}${path}` } : undefined, footer: 'ZorinMart admin alert.' }),
    });
  } catch (err) {
    logger.error({ err: err.message }, 'alertAdmins failed');
  }
}

export const siteLink = (path) => `${env.PUBLIC_SITE_URL}${path}`;
