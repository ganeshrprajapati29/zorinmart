// Builds every web + app brand asset from the client's final logo artwork.
// usage (from the repo root): node infra/brand/gen-brand.cjs infra/brand/zorinmart-final-logo.png <outDir>
// Then copy <outDir>/web/* to frontend/public/brand and <outDir>/app/* to zorinmart_app/assets/brand.
// The site serves optimised, cache-busted copies: emblem-v2.png (256w), wordmark-v2.png (720w), og-image-v2.jpg — bump the suffix when the logo changes.
const path = require('node:path');
const fs = require('node:fs');
const sharp = require(require.resolve('sharp', { paths: [path.join(__dirname, '../../backend')] }));

const [, , SRC, OUT] = process.argv;
const out = (p) => { const f = path.join(OUT, p); fs.mkdirSync(path.dirname(f), { recursive: true }); return f; };

// Regions measured on the 1600x900 artwork (pixel profile), with a small margin.
const R = {
  emblem: { left: 650, top: 27, width: 270, height: 226 },
  wordmark: { left: 268, top: 250, width: 1072, height: 104 },
  wordmarkTagline: { left: 268, top: 250, width: 1072, height: 143 },
  lockup: { left: 268, top: 27, width: 1072, height: 366 },
};

/** White background -> transparency (un-multiplies white so anti-aliased edges stay clean on any colour). */
async function knockOutWhite(buf) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    let a = 255 - Math.min(r, g, b);
    a = a < 14 ? 0 : Math.min(255, Math.round((a - 14) * 255 / 241)); // drop paper noise
    if (a === 0) continue;
    const k = 255 / a, w = 255 - a;
    px[j] = Math.max(0, Math.min(255, Math.round((r - w) * k)));
    px[j + 1] = Math.max(0, Math.min(255, Math.round((g - w) * k)));
    px[j + 2] = Math.max(0, Math.min(255, Math.round((b - w) * k)));
    px[j + 3] = a;
  }
  return sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

const crop = async (r, scale) => {
  const b = await sharp(SRC).extract(r).resize(Math.round(r.width * scale), null, { kernel: 'lanczos3' }).sharpen({ sigma: 0.6 }).png().toBuffer();
  return sharp(await knockOutWhite(b)).trim({ threshold: 1 }).png().toBuffer();
};

/** Places a transparent image centred on a square canvas, scaled to `fill` of the side. */
async function square(img, side, fill, background = { r: 0, g: 0, b: 0, alpha: 0 }) {
  const inner = Math.round(side * fill);
  const fitted = await sharp(img).resize(inner, inner, { fit: 'inside', kernel: 'lanczos3' }).png().toBuffer();
  return sharp({ create: { width: side, height: side, channels: 4, background } }).composite([{ input: fitted, gravity: 'center' }]).png();
}

/** Solid silhouette (for Android monochrome / notification icons). */
async function silhouette(img, colour = { r: 255, g: 255, b: 255 }) {
  const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) { data[i] = colour.r; data[i + 1] = colour.g; data[i + 2] = colour.b; data[i + 3] = data[i + 3] > 40 ? 255 : 0; }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

(async () => {
  const emblem = await crop(R.emblem, 4);          // ~1080 px wide master
  const wordmark = await crop(R.wordmark, 1.4);
  const wordmarkTagline = await crop(R.wordmarkTagline, 1.4);
  const lockup = await crop(R.lockup, 1.4);
  const banner = sharp(SRC);

  // ---------- Website (frontend/public/brand) ----------
  await sharp(emblem).resize(512, null).png().toFile(out('web/emblem.png'));
  await sharp(wordmark).resize(1200, null).png().toFile(out('web/wordmark.png'));
  await sharp(lockup).resize(1000, null).png().toFile(out('web/lockup.png'));
  await banner.clone().jpeg({ quality: 88, mozjpeg: true }).toFile(out('web/banner.jpg'));
  await banner.clone().resize(960, null).webp({ quality: 85 }).toFile(out('web/banner-960.webp'));
  await banner.clone().resize(1200, 630, { fit: 'contain', background: WHITE }).flatten({ background: '#ffffff' }).png().toFile(out('web/og-image.png'));
  await (await square(emblem, 64, 0.94)).toFile(out('web/favicon-64.png'));
  await (await square(emblem, 32, 0.98)).toFile(out('web/favicon-32.png'));
  await (await square(emblem, 180, 0.74, WHITE)).flatten({ background: '#ffffff' }).toFile(out('web/apple-touch-icon.png'));
  await (await square(emblem, 512, 0.72, WHITE)).flatten({ background: '#ffffff' }).toFile(out('web/icon-512.png'));
  await (await square(emblem, 192, 0.72, WHITE)).flatten({ background: '#ffffff' }).toFile(out('web/icon-192.png'));

  // ---------- Flutter app (zorinmart_app/assets/brand) ----------
  await sharp(emblem).resize(512, null).png().toFile(out('app/emblem.png'));
  await sharp(wordmark).resize(900, null).png().toFile(out('app/wordmark.png'));
  await sharp(wordmarkTagline).resize(900, null).png().toFile(out('app/wordmark-tagline.png'));
  await banner.clone().png({ compressionLevel: 9 }).toFile(out('app/badge.png'));
  const E = 'app/export/';
  await (await square(emblem, 1024, 0.72, WHITE)).flatten({ background: '#ffffff' }).toFile(out(E + 'icon.png'));
  await (await square(emblem, 1024, 0.72, WHITE)).flatten({ background: '#ffffff' }).toFile(out(E + 'icon-ios.png'));
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: WHITE } }).png().toFile(out(E + 'adaptive-background.png'));
  await (await square(emblem, 1024, 0.56)).toFile(out(E + 'adaptive-foreground.png')); // inside the 66% safe zone
  await (await square(await silhouette(emblem), 1024, 0.56)).toFile(out(E + 'adaptive-monochrome.png'));
  await (await square(await silhouette(emblem), 96, 0.86)).toFile(out(E + 'notification-icon.png'));
  await (await square(emblem, 512, 0.72, WHITE)).flatten({ background: '#ffffff' }).toFile(out(E + 'play-store-icon-512.png'));
  const rounded = Buffer.from('<svg width="512" height="512"><rect width="512" height="512" rx="112" fill="#fff"/></svg>');
  await sharp(rounded).composite([{ input: await sharp(emblem).resize(360, 360, { fit: 'inside' }).png().toBuffer(), gravity: 'center' }]).png().toFile(out(E + 'mark-rounded-512.png'));
  await (await square(emblem, 768, 0.62)).toFile(out(E + 'splash-mark.png'));
  await (await square(emblem, 1152, 0.5)).toFile(out(E + 'splash-android12.png')); // Android 12 crops to a circle of 2/3
  await sharp(wordmarkTagline).resize(600, 97, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(out(E + 'splash-branding.png'));

  for (const [n, b] of Object.entries({ emblem, wordmark, wordmarkTagline, lockup })) {
    const m = await sharp(b).metadata();
    console.log(n, m.width, m.height);
  }
})();
