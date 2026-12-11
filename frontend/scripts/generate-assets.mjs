// Generates all original ZorinMart SVG artwork into public/images.
// Run: npm run assets   (output is committed; re-run after editing scripts/art/*)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART, shade, scooter, erickshaw, batteryPack, dcCharger, acCharger, ckdContainer, loader, cargo3w, wheel } from './art/illustrations.mjs';
import { regionScene, REGION_SLUGS } from './art/regions.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const out = (rel, svg) => {
  const p = join(root, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, svg.replace(/\n\s+/g, '\n').trim() + '\n');
};

const COLORS = {
  blue: '#1643D8', navy: '#06276F', orange: '#FF5100', red: '#DC2626', green: '#16A34A', teal: '#0D9488',
  white: '#E2E8F0', black: '#1F2937', yellow: '#EAB308', purple: '#7C3AED', sky: '#0EA5E9', grey: '#64748B', maroon: '#7C2D12',
};

const TINTS = {
  scooters: ['#F2F6FF', '#DCE6FF'], rickshaw: ['#F0FDF4', '#D1FADF'], cargo: ['#FFF7F0', '#FFE2CC'],
  battery: ['#F0F8FF', '#D6ECFF'], charger: ['#FFF8F0', '#FFE7CF'], parts: ['#F6F7F9', '#E4E7EC'],
  accessory: ['#FDF4FB', '#FBE3F4'], ckd: ['#F2F5FF', '#DDE5FF'],
};

/** [file, illustration, colorKey, tint] — referenced by backend seed data. */
export const PRODUCT_ART = [
  ['scooter-blue', 'scooter', 'blue', 'scooters'], ['scooter-red', 'scooter', 'red', 'scooters'], ['scooter-white', 'scooter', 'white', 'scooters'],
  ['scooter-black', 'scooter', 'black', 'scooters'], ['scooter-teal', 'scooter', 'teal', 'scooters'], ['scooter-yellow', 'scooter', 'yellow', 'scooters'],
  ['scooter-purple', 'scooter', 'purple', 'scooters'], ['scooter-orange', 'scooter', 'orange', 'scooters'],
  ['motorcycle-black', 'motorcycle', 'black', 'scooters'], ['motorcycle-red', 'motorcycle', 'red', 'scooters'], ['motorcycle-blue', 'motorcycle', 'navy', 'scooters'],
  ['erickshaw-green', 'erickshaw', 'green', 'rickshaw'], ['erickshaw-blue', 'erickshaw', 'blue', 'rickshaw'], ['erickshaw-yellow', 'erickshaw', 'yellow', 'rickshaw'],
  ['erickshaw-teal', 'erickshaw', 'teal', 'rickshaw'],
  ['loader-orange', 'loader', 'orange', 'rickshaw'], ['loader-blue', 'loader', 'blue', 'rickshaw'], ['loader-green', 'loader', 'green', 'rickshaw'],
  ['cargo-blue', 'cargo3w', 'blue', 'cargo'], ['cargo-orange', 'cargo3w', 'orange', 'cargo'], ['cargo-green', 'cargo3w', 'green', 'cargo'], ['cargo-navy', 'cargo3w', 'navy', 'cargo'],
  ['battery-blue', 'batteryPack', 'blue', 'battery'], ['battery-teal', 'batteryPack', 'teal', 'battery'], ['battery-orange', 'batteryPack', 'orange', 'battery'],
  ['battery-black', 'batteryPack', 'black', 'battery'],
  ['lead-battery-green', 'leadBattery', 'green', 'battery'], ['lead-battery-red', 'leadBattery', 'red', 'battery'],
  ['cells-sky', 'cells', 'sky', 'battery'], ['cells-green', 'cells', 'green', 'battery'], ['bms-green', 'bms', 'green', 'battery'],
  ['ac-charger-blue', 'acCharger', 'blue', 'charger'], ['ac-charger-green', 'acCharger', 'green', 'charger'],
  ['dc-charger-orange', 'dcCharger', 'orange', 'charger'], ['dc-charger-blue', 'dcCharger', 'blue', 'charger'],
  ['portable-charger', 'portableCharger', 'black', 'charger'], ['connector-gun', 'connectorGun', 'black', 'charger'],
  ['swap-station', 'swapStation', 'blue', 'charger'],
  ['hub-motor', 'hubMotor', 'grey', 'parts'], ['controller', 'controller', 'grey', 'parts'], ['tyre', 'tyre', 'black', 'parts'],
  ['headlight', 'headlight', 'black', 'parts'], ['brake-disc', 'brakeDisc', 'red', 'parts'], ['shock-absorber', 'shockAbsorber', 'orange', 'parts'],
  ['instrument-cluster', 'instrumentCluster', 'sky', 'parts'], ['chassis', 'chassis', 'black', 'ckd'],
  ['helmet-orange', 'helmet', 'orange', 'accessory'], ['helmet-blue', 'helmet', 'blue', 'accessory'], ['phone-holder', 'phoneHolder', 'black', 'accessory'],
  ['seat-cover', 'seatCover', 'maroon', 'accessory'], ['toolkit', 'toolkit', 'orange', 'accessory'],
  ['ckd-container-blue', 'ckdContainer', 'blue', 'ckd'], ['ckd-container-orange', 'ckdContainer', 'orange', 'ckd'],
];

const svg = (w, h, body, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"${label ? ` aria-label="${label}"` : ''}>${body}</svg>`;

const place = (markup, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${markup}</g>`;

function tile(tint, body, w = 400, h = 400) {
  const [a, b] = TINTS[tint];
  const id = `bg-${tint}-${w}`;
  return `<defs><radialGradient id="${id}" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#${id})"/>${body}`;
}

// ---------- Products ----------
for (const [file, fn, color, tint] of PRODUCT_ART) {
  const markup = ART[fn](COLORS[color]);
  out(`images/products/${file}.svg`, svg(400, 400, tile(tint, place(markup, 20, 14, 0.9))));
}

// ---------- Category covers (600x450) ----------
const CATEGORY_ART = {
  'electric-scooters': ['scooters', scooter(COLORS.blue)],
  'e-rickshaws': ['rickshaw', erickshaw(COLORS.green)],
  'l5-cargo-vehicles': ['cargo', cargo3w(COLORS.orange)],
  'ev-batteries': ['battery', batteryPack(COLORS.blue)],
  'ev-chargers': ['charger', dcCharger(COLORS.orange)],
  'ev-spare-parts': ['parts', ART.hubMotor('#64748B')],
  'ev-accessories': ['accessory', ART.helmet(COLORS.orange)],
  'oem-ckd-kits': ['ckd', ckdContainer(COLORS.blue)],
};
const dots = (w, h, color) => {
  let s = '';
  for (let y = 24; y < h; y += 28) for (let x = 24; x < w; x += 28) s += `<circle cx="${x}" cy="${y}" r="1.6" fill="${color}" opacity=".35"/>`;
  return s;
};
for (const [slug, [tint, markup]] of Object.entries(CATEGORY_ART)) {
  out(`images/categories/${slug}.svg`, svg(600, 450, tile(tint, dots(600, 450, shade(TINTS[tint][1], -0.25)) + place(markup, 105, 30, 0.98), 600, 450)));
}

// ---------- Regions ----------
for (const slug of REGION_SLUGS) out(`images/regions/${slug}.svg`, regionScene(slug));

// ---------- Hero artwork (transparent backgrounds; the banner component paints the theme) ----------
function shelves() {
  let s = '';
  for (const x of [20, 220, 420]) {
    s += `<rect x="${x}" y="40" width="180" height="250" rx="6" fill="#fff" opacity=".07"/>`;
    for (const y of [86, 160, 234]) {
      s += `<rect x="${x}" y="${y}" width="180" height="8" fill="#93C5FD" opacity=".35"/>`;
      for (let i = 0; i < 4; i++) s += `<rect x="${x + 10 + i * 42}" y="${y - 38 + (i % 2) * 6}" width="36" height="${38 - (i % 2) * 6}" rx="3" fill="${['#F59E0B', '#FDBA74', '#FCD34D', '#FB923C'][i]}" opacity=".85"/>`;
    }
  }
  return s;
}
out(
  'images/hero/warehouse.svg',
  svg(640, 420, `${shelves()}<ellipse cx="320" cy="400" rx="300" ry="18" fill="#000" opacity=".2"/>
  ${place(ckdContainer(COLORS.orange), 380, 150, 0.62)}
  ${place(scooter('#E2E8F0'), -10, 150, 0.68)}${place(scooter(COLORS.orange), 120, 168, 0.66)}${place(scooter(COLORS.sky), 240, 188, 0.62)}`),
);
out('images/hero/buyers.svg', svg(400, 300, `${place(batteryPack(COLORS.orange), 150, 40, 0.62)}${place(scooter('#E2E8F0'), -10, 40, 0.7)}`));
out('images/hero/dealer.svg', svg(400, 300, `${place(erickshaw('#FACC15'), 20, -10, 0.78)}`));
out(
  'images/hero/free-listing.svg',
  svg(400, 300, `
  <rect x="70" y="80" width="260" height="180" rx="10" fill="#fff"/>
  ${Array.from({ length: 8 }, (_, i) => `<path d="M${60 + i * 35} 60 L${95 + i * 35} 60 L${95 + i * 35} 100 Q${77 + i * 35} 120 ${60 + i * 35} 100 Z" fill="${i % 2 ? '#FFFFFF' : '#FF5100'}"/>`).join('')}
  <rect x="56" y="48" width="288" height="14" rx="4" fill="#06276F"/>
  <rect x="96" y="134" width="130" height="110" rx="6" fill="#DBEAFE"/>${place(scooter(COLORS.blue), 92, 120, 0.34)}
  <rect x="244" y="134" width="64" height="126" rx="4" fill="#06276F"/><circle cx="296" cy="200" r="4" fill="#FCD34D"/>
  <g transform="rotate(-12 300 70)"><rect x="250" y="30" width="110" height="46" rx="10" fill="#16A34A"/><text x="305" y="61" font-family="Arial,sans-serif" font-size="22" font-weight="800" fill="#fff" text-anchor="middle">FREE</text></g>`),
);
out(
  'images/hero/network.svg',
  svg(400, 300, `
  ${[[200, 150, 70, 70], [200, 150, 330, 60], [200, 150, 80, 240], [200, 150, 320, 240], [200, 150, 200, 30]].map(([a, b, c, d]) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#fff" stroke-width="3" stroke-dasharray="6 6" opacity=".7"/>`).join('')}
  <circle cx="200" cy="150" r="54" fill="#fff"/>${place(batteryPack(COLORS.blue), 156, 108, 0.22)}
  ${[[70, 70, COLORS.orange], [330, 60, COLORS.green], [80, 240, COLORS.sky], [320, 240, COLORS.purple], [200, 30, COLORS.yellow]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="26" fill="${c}"/><circle cx="${x}" cy="${y - 6}" r="8" fill="#fff"/><path d="M${x - 13} ${y + 14} Q${x} ${y - 2} ${x + 13} ${y + 14} Z" fill="#fff"/>`).join('')}`),
);

// Mobile hero alternatives reuse the same art inside a portrait frame.
out('images/hero/warehouse-mobile.svg', svg(400, 300, `${place(scooter(COLORS.orange), 20, 20, 0.72)}${place(acCharger(COLORS.blue), 230, 40, 0.48)}`));

// ---------- Placeholders ----------
out(
  'images/placeholders/product.svg',
  svg(400, 400, `<rect width="400" height="400" fill="#F1F5F9"/><g opacity=".5">${wheel(150, 230, 40)}${wheel(260, 230, 40)}</g><path d="M180 140 L160 180 L178 180 L170 210 L200 168 L182 168 L192 140 Z" fill="#94A3B8"/><text x="200" y="320" font-family="Arial,sans-serif" font-size="16" fill="#64748B" text-anchor="middle">Image coming soon</text>`, 'Product image placeholder'),
);
out(
  'images/placeholders/supplier.svg',
  svg(200, 200, `<rect width="200" height="200" rx="24" fill="#EEF2FF"/><rect x="50" y="80" width="100" height="80" rx="6" fill="#06276F"/><path d="M40 84 L100 44 L160 84 Z" fill="#FF5100"/><rect x="88" y="120" width="24" height="40" fill="#fff"/>`, 'Supplier logo placeholder'),
);

// Extra composites used on landing pages
out('images/hero/logistics.svg', svg(400, 300, `${place(cargo3w(COLORS.blue), 10, -10, 0.78)}`));
out('images/hero/loans.svg', svg(400, 300, `${place(loader(COLORS.orange), 10, -10, 0.78)}`));

console.log(`Generated ${PRODUCT_ART.length} product images, ${Object.keys(CATEGORY_ART).length} category covers, ${REGION_SLUGS.length} regions and hero art.`);
