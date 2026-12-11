import { Setting } from '../models/Content.js';

/** Defaults for the mobile app control centre (overridden by the "mobile" setting). */
export const DEFAULT_MOBILE_CONFIG = {
  android: { minVersion: '1.0.0', latestVersion: '1.0.0', storeUrl: 'https://play.google.com/store/apps/details?id=com.zorinmart.app', releaseNotes: '' },
  ios: { minVersion: '1.0.0', latestVersion: '1.0.0', storeUrl: '', releaseNotes: '' },
  maintenance: { enabled: false, message: 'ZorinMart is being upgraded. Please check back in a few minutes.' },
  announcement: { enabled: false, text: '', link: '' },
  featureFlags: { sellerProductUpload: true, truckBooking: true, evLoans: true, guestRfq: true },
  supportPhone: '',
  supportEmail: '',
};

/** Published mobile config merged over defaults (what the apps read). */
export async function getMobileConfig() {
  const saved = (await Setting.findOne({ key: 'mobile' }).lean())?.value || {};
  return { ...DEFAULT_MOBILE_CONFIG, ...saved, featureFlags: { ...DEFAULT_MOBILE_CONFIG.featureFlags, ...(saved.featureFlags || {}) } };
}
