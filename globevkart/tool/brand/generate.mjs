// Generates every ZorinMart brand asset for the app and the website from the client's logo.
// Source of truth: <repo>/assets/logo.jpeg (1254x1254 blue tile: globe + bag + "Z" + cart, "ZorinMart" wordmark).
// Brand colours (client brief, doc/ZorinMart_Premium_Logo_Developer_Brief.pdf): Blue #073A98, Orange #FF7A00, White.
// Keep in sync with lib/core/theme/tokens.dart and frontend/src/styles/index.css.
//
// Outputs
//   app  -> zorinmart_app/assets/brand/*, assets/brand/export/*, assets/onboarding/*, assets/illustrations/*
//   web  -> frontend/public/brand/*
// Usage: cd tool/brand && npm install && node generate.mjs
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const appAssets = join(here, '..', '..', 'assets');
const repo = join(here, '..', '..', '..');
const LOGO = join(repo, 'assets', 'logo.jpeg');
const app = (...p) => join(appAssets, 'brand', ...p);
const web = (...p) => join(repo, 'frontend', 'public', 'brand', ...p);

const C = {
  blue: '#073A98', blueDeep: '#04256B', blueBright: '#0B4FD8', blueSoft: '#E8EEFC',
  orange: '#FF7A00', orangeDeep: '#E25F00', orangeSoft: '#FFF1E3', yellow: '#FFB300',
  line: '#E4E9F2', slate: '#14213D', muted: '#98A2B3', green: '#16A34A', greenSoft: '#E3F6EC', white: '#FFFFFF',
};
const BLUE_RGB = { r: 0x07, g: 0x3a, b: 0x98 };
const ORANGE_RGB = { r: 0xff, g: 0x7a, b: 0x00 };

async function write(path, content) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>\n`;

// ---------------------------------------------------------------------------------------------
// Logo pieces
// ---------------------------------------------------------------------------------------------

/** Brand-blue radial field matching the logo's background. */
const field = (w, h, rx = 0) => Buffer.from(svg(w, h, `<defs><radialGradient id="g" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#0B4BD2"/><stop offset=".55" stop-color="#0634A6"/><stop offset="1" stop-color="#03196A"/></radialGradient></defs><rect width="${w}" height="${h}" rx="${rx}" fill="url(#g)"/>`));

/** Emblem (globe + bag + Z + cart) with feathered edges so it melts into any brand-blue field. */
async function emblemFeathered() {
  const box = { left: 90, top: 28, width: 1080, height: 700 };
  const mask = Buffer.from(svg(box.width, box.height, `<defs><filter id="b"><feGaussianBlur stdDeviation="34"/></filter></defs><rect x="70" y="60" width="${box.width - 140}" height="${box.height - 110}" rx="220" fill="#fff" filter="url(#b)"/>`));
  return sharp(LOGO).extract(box).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}

/** Simplified mark for tiny sizes (favicon, notification): only the bag + "Z". */
async function zMark() {
  const box = { left: 360, top: 95, width: 560, height: 610 };
  return sharp(LOGO).extract(box).png().toBuffer();
}

/** Places [img] on a brand-blue square tile. */
async function tile(img, size, fill, radius = 0) {
  const inner = Math.round(size * fill);
  const fitted = await sharp(img).resize(inner, inner, { fit: 'inside' }).png().toBuffer();
  let out = sharp(field(size, size)).composite([{ input: fitted, gravity: 'centre' }]);
  if (radius) {
    const round = Buffer.from(svg(size, size, `<rect width="${size}" height="${size}" rx="${radius}" fill="#fff"/>`));
    out = sharp(await out.png().toBuffer()).composite([{ input: round, blend: 'dest-in' }]);
  }
  return out.png().toBuffer();
}

/** Places [img] centred on a transparent (or coloured) square canvas. */
async function onCanvas(img, size, fill, background = { r: 0, g: 0, b: 0, alpha: 0 }) {
  const inner = Math.round(size * fill);
  const fitted = await sharp(img).resize(inner, inner, { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } }).composite([{ input: fitted, gravity: 'centre' }]).png().toBuffer();
}

/**
 * Lifts the wordmark off the logo's dark-blue field. The field has almost no red, while both the white
 * "Zorin" and the orange "Mart" are red-heavy, so the red channel is a clean alpha key.
 * mode 'light' = for white backgrounds (Zorin -> brand blue, Mart -> brand orange)
 * mode 'dark'  = for blue backgrounds (Zorin white, Mart keeps its original orange gradient)
 */
async function wordmark({ tagline, mode }) {
  const box = { left: 108, top: 728, width: 1090, height: tagline ? 245 : 150 };
  const splitX = 662 - box.left; // where "Mart" begins
  const tagTop = 895 - box.top;
  const { data, info } = await sharp(LOGO).extract(box).raw().toBuffer({ resolveWithObject: true });
  const px = Buffer.alloc(info.width * info.height * 4);
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 3, o = (y * info.width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const a = Math.max(0, Math.min(1, (r - 14) / 226));
      if (a <= 0) continue;
      // Un-mix from the (near-black-blue) background to recover the true ink colour.
      const ur = Math.min(255, r / a), ug = Math.min(255, Math.max(0, (g - (1 - a) * 18) / a)), ub = Math.min(255, Math.max(0, (b - (1 - a) * 95) / a));
      const warm = ur > 200 && ub < 120 && ug < 215;
      const isTag = y >= tagTop;
      let col;
      if (mode === 'dark') col = warm ? { r: ur, g: ug, b: ub } : { r: 255, g: 255, b: 255 };
      else if (isTag) col = warm ? ORANGE_RGB : { r: 0x14, g: 0x21, b: 0x3d };
      else if (x >= splitX) col = warm ? { r: ur, g: ug, b: ub } : ORANGE_RGB;
      else col = warm ? ORANGE_RGB : BLUE_RGB;
      px[o] = col.r; px[o + 1] = col.g; px[o + 2] = col.b; px[o + 3] = Math.round(a * 255);
    }
  }
  return sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer().then((b) => sharp(b).trim({ threshold: 1 }).png().toBuffer());
}

/** White silhouette of the bright parts (Z, cart, handle) for Android monochrome / notification icons. */
async function silhouette(img) {
  const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const on = (lum > 170 && sat < 90) || (r > 200 && g > 90 && b < 90); // white strokes or the orange bag
    data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = on ? data[i + 3] : 0;
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

/** The whole client tile with its black outer corners cut away. */
async function fullLogo() {
  const box = { left: 8, top: 10, width: 1238, height: 1232 };
  const round = Buffer.from(svg(box.width, box.height, `<rect x="4" y="4" width="${box.width - 8}" height="${box.height - 8}" rx="190" fill="#fff"/>`));
  return sharp(LOGO).extract(box).ensureAlpha().composite([{ input: round, blend: 'dest-in' }]).png().toBuffer();
}

const emblem = await emblemFeathered();
const z = await zMark();
const wmLight = await wordmark({ tagline: false, mode: 'light' });
const wmLightTag = await wordmark({ tagline: true, mode: 'light' });
const wmDark = await wordmark({ tagline: false, mode: 'dark' });
const wmDarkTag = await wordmark({ tagline: true, mode: 'dark' });
const logoFull = await fullLogo();

// Square brand tile used as the app/brand mark everywhere (rounded corners baked in).
const markTile = await tile(emblem, 1024, 0.98, 230);
const zTile = await tile(z, 256, 0.84, 56);

/** Horizontal lockup: brand tile + wordmark (+ tagline). */
async function lockup(word, height) {
  const t = await sharp(markTile).resize(height, height).png().toBuffer();
  const w = await sharp(word).resize(null, Math.round(height * 0.78), { fit: 'inside' }).png().toBuffer();
  const wm = await sharp(w).metadata();
  const gap = Math.round(height * 0.22);
  const width = height + gap + wm.width;
  return sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: t, left: 0, top: 0 }, { input: w, left: height + gap, top: Math.round((height - wm.height) / 2) }])
    .png().toBuffer();
}
const lockLight = await lockup(wmLightTag, 240);
const lockDark = await lockup(wmDarkTag, 240);

// ---------- App ----------
await mkdir(app('export'), { recursive: true });
await sharp(markTile).resize(512, 512).toFile(app('emblem.png'));
await sharp(wmLight).resize(900, null).toFile(app('wordmark.png'));
await sharp(wmLightTag).resize(900, null).toFile(app('wordmark-tagline.png'));
await sharp(wmDark).resize(900, null).toFile(app('wordmark-dark.png'));
await sharp(wmDarkTag).resize(900, null).toFile(app('wordmark-tagline-dark.png'));
await sharp(logoFull).resize(1024, 1024).toFile(app('badge.png'));
await sharp(emblem).resize(900, null).toFile(app('emblem-art.png'));

// Launcher icons: full-bleed blue field with the emblem (no tagline, per the brief).
await sharp(await tile(emblem, 1024, 0.96)).removeAlpha().toFile(app('export', 'icon.png'));
await sharp(await tile(emblem, 1024, 0.96)).removeAlpha().toFile(app('export', 'icon-ios.png'));
await sharp(field(1024, 1024)).png().toFile(app('export', 'adaptive-background.png'));
await sharp(await onCanvas(emblem, 1024, 0.66)).toFile(app('export', 'adaptive-foreground.png'));
await sharp(await onCanvas(await silhouette(z), 1024, 0.46)).toFile(app('export', 'adaptive-monochrome.png'));
await sharp(await onCanvas(await silhouette(z), 96, 0.9)).toFile(app('export', 'notification-icon.png'));
// Native splash sits on brand blue (#073A98): emblem centred; Android 12 keeps it inside its circle.
await sharp(await onCanvas(emblem, 768, 0.8)).toFile(app('export', 'splash-mark.png'));
await sharp(await onCanvas(emblem, 1152, 0.58)).toFile(app('export', 'splash-android12.png'));
await sharp(wmDarkTag).resize(600, null).toFile(app('export', 'splash-branding.png'));
// Store assets
await sharp(markTile).resize(512, 512).toFile(app('export', 'mark-rounded-512.png'));
await sharp(await tile(emblem, 512, 0.96)).removeAlpha().toFile(app('export', 'play-store-icon-512.png'));
const feature = await sharp(field(1024, 500)).composite([
  { input: await sharp(emblem).resize(520, null).toBuffer(), left: 20, top: 80 },
  { input: await sharp(wmDarkTag).resize(440, null).toBuffer(), left: 552, top: 190 },
]).png().toBuffer();
await sharp(feature).removeAlpha().toFile(app('export', 'play-feature-graphic-1024x500.png'));

// ---------- Website ----------
await mkdir(web(), { recursive: true });
await sharp(markTile).resize(256, 256).toFile(web('zm-mark.png'));
await sharp(zTile).resize(128, 128).toFile(web('zm-mark-small.png'));
await sharp(wmLight).resize(720, null).toFile(web('zm-wordmark.png'));
await sharp(wmLightTag).resize(720, null).toFile(web('zm-wordmark-tagline.png'));
await sharp(wmDark).resize(720, null).toFile(web('zm-wordmark-dark.png'));
await sharp(wmDarkTag).resize(720, null).toFile(web('zm-wordmark-tagline-dark.png'));
await sharp(lockLight).resize(null, 160).toFile(web('zm-lockup.png'));
await sharp(lockDark).resize(null, 160).toFile(web('zm-lockup-dark.png'));
await sharp(logoFull).resize(640, 640).toFile(web('zm-logo.png'));
await sharp(emblem).resize(900, null).webp({ quality: 88 }).toFile(web('zm-emblem-art.webp'));
await sharp(await onCanvas(zTile, 32, 1)).toFile(web('favicon-32.png'));
await sharp(await onCanvas(zTile, 64, 1)).toFile(web('favicon-64.png'));
await sharp(await tile(emblem, 180, 0.96)).removeAlpha().toFile(web('apple-touch-icon.png'));
await sharp(await tile(emblem, 192, 0.96)).removeAlpha().toFile(web('icon-192.png'));
await sharp(await tile(emblem, 512, 0.96)).removeAlpha().toFile(web('icon-512.png'));
// Social share image 1200x630
const og = await sharp(field(1200, 630)).composite([
  { input: await sharp(emblem).resize(600, null).toBuffer(), left: 20, top: 120 },
  { input: await sharp(wmDarkTag).resize(520, null).toBuffer(), left: 640, top: 250 },
]).png().toBuffer();
await sharp(og).flatten({ background: C.blue }).jpeg({ quality: 88, mozjpeg: true }).toFile(web('zm-og-image.jpg'));
await sharp(logoFull).flatten({ background: '#ffffff' }).resize(960, 960).webp({ quality: 85 }).toFile(web('zm-banner-960.webp'));
await copyFile(LOGO, web('zm-logo-original.jpeg'));

// ---------------------------------------------------------------------------------------------
// Original SVG illustrations in the brand palette (onboarding + empty/error states)
// ---------------------------------------------------------------------------------------------
const bag = (x, y, w, h, fill, handle = C.slate) =>
  `<path d="M${x + w * 0.28} ${y} q0 -${h * 0.32} ${w * 0.22} -${h * 0.32} q${w * 0.22} 0 ${w * 0.22} ${h * 0.32}" fill="none" stroke="${handle}" stroke-width="${Math.max(3, w * 0.06)}" stroke-linecap="round"/>` +
  `<path d="M${x} ${y} h${w} l${w * 0.06} ${h} h-${w * 1.12} z" fill="${fill}"/>`;
const blob = (fill) => `<circle cx="180" cy="146" r="124" fill="${fill}"/>`;
const card = (x, y, w, h, r = 12) => `<rect x="${x + 2}" y="${y + 5}" width="${w}" height="${h}" rx="${r}" fill="${C.blue}" opacity=".08"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff" stroke="${C.line}"/>`;
const star = (x, y, s, fill) => `<path transform="translate(${x} ${y}) scale(${s})" d="M10 0l3 7 7 .6-5.4 4.6 1.7 7L10 15.4 3.7 19.2l1.7-7L0 7.6 7 7z" fill="${fill}"/>`;

const onboarding = {
  // Storefront with awning, phone showing a cart, shopping bags (matches the "Shop Smarter" screen).
  'shop.svg': svg(360, 280, `
    ${blob(C.blueSoft)}<circle cx="306" cy="60" r="16" fill="${C.orangeSoft}"/><circle cx="52" cy="220" r="12" fill="${C.orangeSoft}"/>
    ${star(58, 54, 1.2, C.yellow)}${star(298, 150, 0.8, C.orange)}
    <rect x="30" y="246" width="300" height="6" rx="3" fill="${C.line}"/>
    <rect x="96" y="98" width="168" height="148" rx="6" fill="#fff" stroke="${C.line}" stroke-width="2"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${90 + i * 30} 70 h30 v30 a15 15 0 0 1 -30 0z" fill="${i % 2 ? '#fff' : C.orange}" stroke="${i % 2 ? C.line : C.orange}"/>`).join('')}
    <rect x="86" y="60" width="188" height="14" rx="6" fill="${C.blue}"/>
    <rect x="136" y="118" width="88" height="128" rx="14" fill="${C.blue}"/><rect x="143" y="128" width="74" height="104" rx="8" fill="#fff"/>
    <g transform="translate(155 158)"><path d="M0 4h8l8 30h30l7-22H14" fill="none" stroke="${C.blue}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="42" r="4.5" fill="${C.blue}"/><circle cx="42" cy="42" r="4.5" fill="${C.blue}"/></g>
    ${bag(40, 186, 44, 60, C.orange)}${bag(62, 200, 34, 46, C.blue)}
    ${bag(268, 180, 46, 66, '#16A34A')}${bag(292, 202, 32, 44, C.yellow)}`),
  'delivery.svg': svg(360, 280, `
    ${blob(C.orangeSoft)}<circle cx="304" cy="232" r="14" fill="${C.blueSoft}"/>
    <path d="M70 104 C 120 40, 210 150, 284 76" fill="none" stroke="${C.blue}" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>
    <path d="M284 44c-9 0-16 7-16 16 0 12 16 26 16 26s16-14 16-26c0-9-7-16-16-16z" fill="${C.orange}"/><circle cx="284" cy="60" r="6" fill="#fff"/>
    <rect x="24" y="226" width="312" height="18" rx="9" fill="#D5DCEA"/>
    <g transform="translate(70 130)">
      <rect x="0" y="10" width="130" height="70" rx="8" fill="${C.blue}"/><rect x="14" y="26" width="56" height="34" rx="4" fill="#fff" opacity=".2"/>
      <path d="M134 32h34l24 26v22h-58z" fill="${C.orange}"/><path d="M142 38h22l16 18h-38z" fill="#fff" opacity=".85"/>
      <rect x="0" y="78" width="194" height="10" rx="4" fill="${C.slate}"/>
      <circle cx="36" cy="92" r="15" fill="${C.slate}"/><circle cx="36" cy="92" r="6" fill="#D0D5DD"/><circle cx="158" cy="92" r="15" fill="${C.slate}"/><circle cx="158" cy="92" r="6" fill="#D0D5DD"/>
    </g>
    ${card(206, 96, 96, 42, 10)}<circle cx="224" cy="117" r="9" fill="${C.greenSoft}"/><path d="M220 117l3 3 6-7" fill="none" stroke="${C.green}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="238" y="108" width="52" height="6" rx="3" fill="${C.slate}" opacity=".8"/><rect x="238" y="120" width="34" height="5" rx="2.5" fill="${C.muted}"/>`),
  'secure.svg': svg(360, 280, `
    ${blob(C.blueSoft)}<circle cx="60" cy="70" r="14" fill="${C.orangeSoft}"/>
    ${card(70, 80, 170, 108, 14)}<rect x="70" y="104" width="170" height="20" fill="${C.blue}"/><rect x="86" y="142" width="64" height="10" rx="5" fill="${C.line}"/><rect x="86" y="160" width="40" height="8" rx="4" fill="${C.line}"/>
    <rect x="196" y="150" width="30" height="20" rx="4" fill="${C.orange}"/>
    <path d="M250 96 l46 16 v36 c0 30 -22 48 -46 58 c-24 -10 -46 -28 -46 -58 v-36z" fill="${C.blue}"/>
    <path d="M232 150 l14 14 26 -28" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    ${star(300, 70, 1, C.yellow)}`),
};

const base = (fill) => `<ellipse cx="100" cy="140" rx="70" ry="8" fill="${C.line}"/><circle cx="100" cy="76" r="62" fill="${fill}"/>`;
const illustrations = {
  'empty-box.svg': svg(200, 160, `${base(C.blueSoft)}
    <path d="M52 66l48-20 48 20-48 20z" fill="${C.orangeSoft}"/><path d="M52 66v46l48 20V86z" fill="${C.orange}"/><path d="M148 66v46l-48 20V86z" fill="${C.orangeDeep}"/>
    <path d="M52 66l-12 16 48 20 12-16zM148 66l12 16-48 20-12-16z" fill="#FF9A3D"/>`),
  'empty-cart.svg': svg(200, 160, `${base(C.blueSoft)}
    <g transform="translate(48 40)"><path d="M0 8h16l16 58h58l14-44H26" fill="none" stroke="${C.blue}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="40" cy="84" r="9" fill="${C.blue}"/><circle cx="82" cy="84" r="9" fill="${C.blue}"/><path d="M48 36h36" stroke="${C.orange}" stroke-width="7" stroke-linecap="round"/></g>`),
  'no-results.svg': svg(200, 160, `${base(C.blueSoft)}
    ${card(48, 40, 80, 76, 12)}<rect x="58" y="50" width="60" height="34" rx="7" fill="${C.orangeSoft}"/><rect x="58" y="92" width="44" height="6" rx="3" fill="${C.slate}" opacity=".6"/><rect x="58" y="104" width="30" height="5" rx="2.5" fill="${C.muted}"/>
    <circle cx="128" cy="88" r="24" fill="#fff" fill-opacity=".6" stroke="${C.blue}" stroke-width="7"/><path d="M146 106l18 18" stroke="${C.blue}" stroke-width="9" stroke-linecap="round"/><path d="M119 80l18 16M137 80l-18 16" stroke="${C.orange}" stroke-width="5" stroke-linecap="round"/>`),
  'offline.svg': svg(200, 160, `${base(C.blueSoft)}
    <path d="M62 104a22 22 0 0 1 4-44 30 30 0 0 1 57-6 24 24 0 0 1 17 50z" fill="#fff" stroke="${C.blue}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M78 84a32 32 0 0 1 44 0M88 94a17 17 0 0 1 24 0" fill="none" stroke="${C.muted}" stroke-width="5" stroke-linecap="round"/><path d="M68 54l64 60" stroke="${C.orange}" stroke-width="7" stroke-linecap="round"/>`),
  'error.svg': svg(200, 160, `${base(C.orangeSoft)}
    <path d="M100 34l50 86H50z" fill="#fff" stroke="${C.blue}" stroke-width="7" stroke-linejoin="round"/><rect x="95" y="64" width="10" height="30" rx="5" fill="${C.orange}"/><circle cx="100" cy="106" r="6" fill="${C.orange}"/>`),
  'success.svg': svg(200, 160, `${base(C.greenSoft)}
    <circle cx="100" cy="76" r="38" fill="${C.green}"/><path d="M82 77l12 12 24-26" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="44" cy="40" r="5" fill="${C.orange}"/><circle cx="160" cy="30" r="4" fill="${C.blue}"/><rect x="150" y="104" width="10" height="10" rx="2" fill="${C.orange}" transform="rotate(20 155 109)"/>
    <rect x="36" y="100" width="8" height="8" rx="2" fill="${C.yellow}" transform="rotate(-20 40 104)"/><circle cx="150" cy="58" r="4" fill="${C.yellow}"/>`),
  'product-placeholder.svg': svg(400, 300, `<rect width="400" height="300" fill="#F2F4F8"/><circle cx="200" cy="146" r="60" fill="#E4E9F2"/>${bag(172, 140, 56, 50, C.muted, C.muted)}`),
};

for (const [name, content] of Object.entries(onboarding)) await write(join(appAssets, 'onboarding', name), content);
for (const [name, content] of Object.entries(illustrations)) await write(join(appAssets, 'illustrations', name), content);
console.log('ZorinMart brand assets generated:', appAssets, '+', web());
