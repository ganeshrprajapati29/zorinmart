import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let messagingPromise;

/** Lazily initialises Firebase Admin from FIREBASE_SERVICE_ACCOUNT_BASE64. Resolves to null when not configured. */
function messaging() {
  if (!messagingPromise) {
    messagingPromise = (async () => {
      if (!env.FIREBASE_SERVICE_ACCOUNT_BASE64) return null;
      try {
        const credentials = JSON.parse(Buffer.from(env.FIREBASE_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf8'));
        const { initializeApp, cert, getApps } = await import('firebase-admin/app');
        const { getMessaging } = await import('firebase-admin/messaging');
        const app = getApps()[0] || initializeApp({ credential: cert(credentials) });
        return getMessaging(app);
      } catch (err) {
        logger.error({ err: err.message }, 'Firebase Admin could not be initialised — push disabled');
        return null;
      }
    })();
  }
  return messagingPromise;
}

export const pushConfigured = () => Boolean(env.FIREBASE_SERVICE_ACCOUNT_BASE64);

/**
 * Sends one notification to many FCM tokens. Returns the tokens FCM reports as dead so callers can delete them.
 * `data` values must be strings (FCM requirement).
 */
export async function sendPush(tokens, { title, body, data = {} }) {
  const fcm = await messaging();
  if (!fcm || !tokens.length) return { sent: 0, invalid: [] };
  const invalid = [];
  let sent = 0;
  for (let i = 0; i < tokens.length; i += 500) {
    const batch = tokens.slice(i, i + 500);
    try {
      const res = await fcm.sendEachForMulticast({
        tokens: batch,
        notification: { title, body },
        data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
        android: { priority: 'high', notification: { channelId: 'zorinmart_updates', color: '#088A2E', icon: 'ic_notification' } },
        apns: { payload: { aps: { sound: 'default' } } },
      });
      sent += res.successCount;
      res.responses.forEach((r, idx) => {
        const code = r.error?.code || '';
        if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token') || code.includes('invalid-argument')) invalid.push(batch[idx]);
      });
    } catch (err) {
      logger.error({ err: err.message }, 'FCM send failed');
    }
  }
  return { sent, invalid };
}
