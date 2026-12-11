import sharp from 'sharp';
import { Setting } from '../models/Content.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { storeBuffer } from './uploads.js';

/**
 * Admin-managed brand assets (Admin → Logo & branding). Empty fields mean "use the built-in logo".
 *   logo     – full logo (WebP, max 1200 px wide) used in headers, sidebars, footers
 *   logoPng  – same logo as PNG (max 600 px) for emails, where WebP is not reliable
 *   icon     – square icon (PNG 512) for small marks and app-style tiles
 *   favicon  – PNG 64 for the browser tab
 * Cached in memory so synchronous code (email templates) can read it.
 */
export const EMPTY_BRANDING = { logo: '', logoPng: '', icon: '', favicon: '', updatedAt: null };
let cache = { ...EMPTY_BRANDING };

export async function loadBranding() {
  try {
    cache = { ...EMPTY_BRANDING, ...((await Setting.findOne({ key: 'branding' }).lean())?.value || {}) };
  } catch (err) {
    logger.warn({ err: err.message }, 'Could not load branding; using built-in logo');
  }
  return cache;
}
export const brandingCache = () => cache;

async function save(patch) {
  const value = { ...cache, ...patch, updatedAt: new Date().toISOString() };
  await Setting.updateOne({ key: 'branding' }, { $set: { value } }, { upsert: true });
  cache = value;
  return value;
}

export async function uploadBranding(kind, buffer) {
  let img;
  try {
    img = sharp(buffer, { failOn: 'error' }).rotate();
    await img.metadata();
  } catch {
    throw new ApiError(400, 'This file is not a valid image', 'INVALID_IMAGE');
  }
  if (kind === 'logo') {
    // Trim plain margins so the logo sits tight in every slot.
    const trimmed = await img.clone().trim({ threshold: 8 }).toBuffer().catch(() => buffer);
    const [webp, png] = await Promise.all([
      sharp(trimmed).resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 90 }).toBuffer(),
      sharp(trimmed).resize({ width: 600, withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer(),
    ]);
    return save({ logo: await storeBuffer(webp, 'branding', 'webp'), logoPng: await storeBuffer(png, 'branding', 'png') });
  }
  const square = (size) => sharp(buffer).rotate().resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toBuffer();
  const [icon, favicon] = await Promise.all([square(512), square(64)]);
  return save({ icon: await storeBuffer(icon, 'branding', 'png'), favicon: await storeBuffer(favicon, 'branding', 'png') });
}

export async function resetBranding(kind) {
  return save(kind === 'logo' ? { logo: '', logoPng: '' } : { icon: '', favicon: '' });
}
