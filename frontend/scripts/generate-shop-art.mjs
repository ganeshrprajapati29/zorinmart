// Original SVG artwork for ZorinMart's demo catalogue (products + categories), in the brand palette.
// Usage: node scripts/generate-shop-art.mjs   (writes to public/images/products and public/images/categories)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'images');
const out = (rel, body) => {
  const p = join(root, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, body);
};
const svg = (body, label, w = 400, h = 400) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}">${body}</svg>\n`;

const INK = '#14213D';
const shade = (hex, amt) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('')}`;
};
const bg = (tint) => `<rect width="400" height="400" fill="${tint}"/><ellipse cx="200" cy="330" rx="130" ry="16" fill="#000" opacity=".07"/>`;

// Each drawer gets a main colour and returns markup centred in a 400×400 tile.
const D = {
  earbuds: (c) => `
    <rect x="110" y="200" width="180" height="120" rx="56" fill="${c}" stroke="#DDE3EE" stroke-width="4"/><rect x="110" y="236" width="180" height="6" fill="#E6EAF2"/><circle cx="200" cy="286" r="5" fill="#9BE7A8"/>
    <g transform="translate(128 96) rotate(-12)"><ellipse cx="34" cy="40" rx="34" ry="38" fill="${c}" stroke="#DDE3EE" stroke-width="4"/><rect x="44" y="52" width="20" height="74" rx="10" fill="${c}" stroke="#DDE3EE" stroke-width="4"/><circle cx="26" cy="34" r="12" fill="#CBD3E1"/></g>
    <g transform="translate(212 90) rotate(12)"><ellipse cx="34" cy="40" rx="34" ry="38" fill="${c}" stroke="#DDE3EE" stroke-width="4"/><rect x="4" y="52" width="20" height="74" rx="10" fill="${c}" stroke="#DDE3EE" stroke-width="4"/><circle cx="42" cy="34" r="12" fill="#CBD3E1"/></g>`,
  headphones: (c) => `
    <path d="M100 230 v-40 a100 100 0 0 1 200 0 v40" fill="none" stroke="${INK}" stroke-width="22" stroke-linecap="round"/>
    <rect x="76" y="200" width="70" height="118" rx="30" fill="${c}"/><rect x="254" y="200" width="70" height="118" rx="30" fill="${c}"/>
    <rect x="96" y="220" width="30" height="78" rx="15" fill="${shade(c, -0.15)}"/><rect x="274" y="220" width="30" height="78" rx="15" fill="${shade(c, -0.15)}"/>`,
  speaker: (c) => `
    <rect x="84" y="150" width="232" height="150" rx="70" fill="${c}"/><rect x="84" y="150" width="232" height="150" rx="70" fill="url(#mesh)" opacity=".35"/>
    <defs><pattern id="mesh" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="2" fill="#000"/></pattern></defs>
    <circle cx="150" cy="225" r="40" fill="${shade(c, -0.18)}"/><circle cx="250" cy="225" r="40" fill="${shade(c, -0.18)}"/><circle cx="150" cy="225" r="16" fill="${INK}"/><circle cx="250" cy="225" r="16" fill="${INK}"/>
    <rect x="170" y="128" width="60" height="22" rx="8" fill="${INK}"/>`,
  watch: (c) => `
    <rect x="160" y="60" width="80" height="90" rx="20" fill="${c}"/><rect x="160" y="250" width="80" height="90" rx="20" fill="${c}"/>
    <rect x="130" y="130" width="140" height="140" rx="38" fill="${INK}"/><rect x="144" y="144" width="112" height="112" rx="28" fill="#0B1530"/>
    <text x="200" y="200" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="800" fill="#fff" text-anchor="middle">10:09</text>
    <path d="M166 226 l14 -10 12 14 14 -20 12 10 16 -6" fill="none" stroke="#FF7A00" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="270" y="180" width="10" height="34" rx="4" fill="${c}"/>`,
  laptop: (c) => `
    <rect x="96" y="100" width="208" height="140" rx="12" fill="${c}"/><rect x="108" y="112" width="184" height="116" rx="6" fill="#0B3FA8"/>
    <path d="M118 210 l40 -40 30 24 46 -56 48 40" fill="none" stroke="#7FB2FF" stroke-width="6" stroke-linejoin="round"/>
    <path d="M66 250 h268 l-20 32 h-228 z" fill="${shade(c, -0.1)}"/><rect x="176" y="252" width="48" height="8" rx="4" fill="${shade(c, -0.25)}"/>`,
  phone: (c) => `
    <rect x="132" y="56" width="136" height="276" rx="26" fill="${c}"/><rect x="142" y="70" width="116" height="246" rx="18" fill="#0B1F4D"/>
    <rect x="142" y="70" width="116" height="246" rx="18" fill="url(#scr)"/><defs><linearGradient id="scr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2D6BFF"/><stop offset="1" stop-color="#FF7A00"/></linearGradient></defs>
    <rect x="182" y="78" width="36" height="8" rx="4" fill="#0B1F4D"/><circle cx="168" cy="120" r="10" fill="#fff" opacity=".6"/>`,
  tablet: (c) => `
    <rect x="86" y="80" width="228" height="250" rx="22" fill="${c}"/><rect x="98" y="92" width="204" height="226" rx="12" fill="#1F4FD1"/>
    <rect x="114" y="110" width="80" height="60" rx="8" fill="#fff" opacity=".85"/><rect x="206" y="110" width="80" height="60" rx="8" fill="#FF7A00" opacity=".9"/><rect x="114" y="182" width="172" height="20" rx="6" fill="#fff" opacity=".5"/>`,
  powerbank: (c) => `
    <rect x="130" y="70" width="140" height="260" rx="24" fill="${c}"/><rect x="152" y="96" width="96" height="40" rx="10" fill="#0B1530"/>
    <text x="200" y="124" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="800" fill="#7CF29B" text-anchor="middle">100%</text>
    <rect x="174" y="300" width="52" height="10" rx="5" fill="#000" opacity=".5"/><path d="M206 176 l-24 40 h18 l-6 34 26 -44 h-18 z" fill="#FF7A00"/>`,
  shoes: (c) => `
    <path d="M70 250 c0-40 18-90 40-110 c14 10 50 26 70 20 l30 40 c30 10 80 14 110 30 c18 10 20 30 10 40 h-250 z" fill="${c}"/>
    <path d="M60 290 h282 c6 0 10 6 8 12 l-4 10 h-280 z" fill="#fff" stroke="#DDE3EE" stroke-width="4"/>
    <path d="M120 170 l24 18 M138 160 l24 18 M156 152 l24 18" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
    <path d="M200 228 c40 4 80 16 110 32" fill="none" stroke="#FF7A00" stroke-width="10" stroke-linecap="round"/>`,
  kurti: (c) => `
    <path d="M150 70 h100 l58 40 -24 44 -26 -14 v200 h-166 v-200 l-26 14 -24 -44 z" fill="${c}"/>
    <path d="M176 70 q24 40 48 0" fill="none" stroke="${shade(c, -0.2)}" stroke-width="6"/>
    ${[0, 1, 2, 3].map((r) => [0, 1, 2].map((k) => `<circle cx="${160 + k * 40 + (r % 2) * 20}" cy="${170 + r * 44}" r="9" fill="#fff" opacity=".75"/>`).join('')).join('')}`,
  tshirt: (c) => `
    <path d="M150 80 h100 l70 40 -30 52 -34 -18 v176 h-142 v-176 l-34 18 -30 -52 z" fill="${c}"/>
    <path d="M172 80 q28 32 56 0" fill="none" stroke="${shade(c, -0.25)}" stroke-width="8"/><rect x="166" y="150" width="20" height="26" rx="4" fill="#fff" opacity=".7"/>`,
  jeans: (c) => `
    <path d="M130 70 h140 l20 270 h-74 l-16 -200 -16 200 h-74 z" fill="${c}"/><rect x="130" y="70" width="140" height="22" fill="${shade(c, -0.15)}"/>
    <path d="M150 92 q10 40 40 40 M250 92 q-10 40 -40 40" fill="none" stroke="#FFB300" stroke-width="3" stroke-dasharray="6 5"/><circle cx="200" cy="82" r="5" fill="#FFB300"/>`,
  backpack: (c) => `
    <path d="M160 96 a40 40 0 0 1 80 0" fill="none" stroke="${INK}" stroke-width="14"/>
    <rect x="110" y="96" width="180" height="234" rx="50" fill="${c}"/><rect x="140" y="210" width="120" height="96" rx="20" fill="${shade(c, -0.12)}"/><rect x="140" y="226" width="120" height="8" fill="${INK}" opacity=".5"/><rect x="186" y="120" width="28" height="60" rx="8" fill="#fff" opacity=".35"/>`,
  sunglasses: (c) => `
    <path d="M70 170 h260" stroke="${INK}" stroke-width="14" stroke-linecap="round"/>
    <path d="M86 170 h96 v34 a48 48 0 0 1 -96 0z" fill="${c}"/><path d="M218 170 h96 v34 a48 48 0 0 1 -96 0z" fill="${c}"/>
    <path d="M100 186 l30 -10" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".5"/><path d="M232 186 l30 -10" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".5"/>`,
  mixer: (c) => `
    <path d="M150 60 h100 l-10 140 h-80 z" fill="#E6EEF9" stroke="#B8C4D6" stroke-width="5"/><rect x="146" y="50" width="108" height="20" rx="8" fill="${INK}"/>
    <rect x="120" y="200" width="160" height="120" rx="24" fill="${c}" stroke="#DDE3EE" stroke-width="4"/><circle cx="200" cy="264" r="22" fill="${INK}"/><circle cx="200" cy="264" r="8" fill="#FF7A00"/>`,
  airfryer: (c) => `
    <rect x="110" y="70" width="180" height="250" rx="60" fill="${c}"/><rect x="140" y="100" width="120" height="50" rx="14" fill="#0B1530"/>
    <text x="200" y="134" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="800" fill="#FF7A00" text-anchor="middle">180°</text>
    <rect x="128" y="180" width="144" height="110" rx="26" fill="${shade(c, 0.08)}"/><rect x="170" y="226" width="60" height="16" rx="8" fill="#C9D2E0"/>`,
  cooker: (c) => `
    <path d="M110 170 h180 v110 a40 40 0 0 1 -40 40 h-100 a40 40 0 0 1 -40 -40z" fill="${c}"/><ellipse cx="200" cy="170" rx="96" ry="22" fill="${shade(c, 0.1)}"/>
    <rect x="290" y="160" width="90" height="20" rx="10" fill="${INK}"/><rect x="196" y="120" width="10" height="36" fill="${INK}"/><circle cx="201" cy="116" r="12" fill="${INK}"/><path d="M130 220 h140" stroke="#fff" stroke-width="6" opacity=".5"/>`,
  cookware: (c) => `
    <ellipse cx="170" cy="220" rx="110" ry="40" fill="${INK}"/><ellipse cx="170" cy="210" rx="104" ry="34" fill="${c}"/><rect x="270" y="200" width="110" height="20" rx="10" fill="${INK}"/>
    <ellipse cx="170" cy="210" rx="70" ry="20" fill="${shade(c, -0.2)}"/>`,
  bottle: (c) => `
    <rect x="168" y="50" width="64" height="40" rx="10" fill="${INK}"/><rect x="150" y="86" width="100" height="250" rx="40" fill="${c}"/><rect x="150" y="160" width="100" height="16" fill="${shade(c, -0.15)}"/><rect x="170" y="190" width="14" height="110" rx="7" fill="#fff" opacity=".35"/>`,
  serum: (c) => `
    <rect x="186" y="60" width="28" height="50" rx="6" fill="${INK}"/><ellipse cx="200" cy="64" rx="26" ry="18" fill="${INK}"/>
    <rect x="140" y="110" width="120" height="210" rx="30" fill="${c}" opacity=".9"/><rect x="158" y="170" width="84" height="90" rx="10" fill="#fff"/>
    <text x="200" y="215" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="800" fill="${c}" text-anchor="middle">C</text><text x="200" y="244" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700" fill="${INK}" text-anchor="middle">SERUM</text>`,
  lipstick: (c) => [0, 1, 2].map((i) => `<g transform="translate(${110 + i * 70} ${60 + (i % 2) * 20})"><path d="M14 30 l26 -26 v60 h-26z" fill="${shade(c, i * 0.08 - 0.05)}"/><rect x="6" y="64" width="42" height="44" rx="4" fill="#E8C66A"/><rect x="0" y="106" width="54" height="150" rx="8" fill="${INK}"/></g>`).join(''),
  trimmer: (c) => `
    <rect x="160" y="110" width="80" height="230" rx="40" fill="${c}"/><rect x="150" y="60" width="100" height="60" rx="10" fill="#C9D2E0"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${154 + i * 12}" y="52" width="6" height="16" rx="2" fill="#8A97AD"/>`).join('')}<circle cx="200" cy="190" r="16" fill="#FF7A00"/>`,
  yogamat: (c) => `
    <rect x="60" y="170" width="200" height="130" rx="10" fill="${c}"/><circle cx="276" cy="235" r="65" fill="${shade(c, -0.12)}"/><circle cx="276" cy="235" r="40" fill="${c}"/><circle cx="276" cy="235" r="14" fill="${shade(c, -0.2)}"/>`,
  dumbbell: (c) => `
    <rect x="120" y="190" width="160" height="22" rx="10" fill="#9AA6BA"/>
    <rect x="80" y="140" width="44" height="122" rx="14" fill="${c}"/><rect x="58" y="160" width="28" height="82" rx="10" fill="${c}"/>
    <rect x="276" y="140" width="44" height="122" rx="14" fill="${c}"/><rect x="314" y="160" width="28" height="82" rx="10" fill="${c}"/>`,
  bat: (c) => `
    <g transform="rotate(-35 200 200)"><rect x="184" y="20" width="32" height="130" rx="12" fill="${INK}"/><rect x="160" y="140" width="80" height="230" rx="22" fill="${c}"/><rect x="176" y="180" width="10" height="160" rx="5" fill="#fff" opacity=".3"/></g>
    <circle cx="300" cy="300" r="26" fill="#D7263D"/><path d="M280 290 q20 10 40 0" stroke="#fff" stroke-width="3" fill="none"/>`,
  teddy: (c) => `
    <circle cx="140" cy="110" r="34" fill="${c}"/><circle cx="260" cy="110" r="34" fill="${c}"/><circle cx="200" cy="150" r="76" fill="${c}"/>
    <ellipse cx="200" cy="270" rx="90" ry="76" fill="${c}"/><ellipse cx="200" cy="176" rx="34" ry="26" fill="${shade(c, 0.15)}"/><circle cx="200" cy="166" r="10" fill="${INK}"/>
    <circle cx="172" cy="136" r="8" fill="${INK}"/><circle cx="228" cy="136" r="8" fill="${INK}"/><path d="M176 226 l24 14 24 -14 -24 -6z" fill="#FF7A00"/>`,
  rccar: (c) => `
    <path d="M70 250 v-40 l50 -10 40 -46 h100 l48 46 22 10 v40 z" fill="${c}"/><path d="M170 162 h82 l34 38 h-124z" fill="#BFD6FF"/>
    <circle cx="130" cy="262" r="34" fill="${INK}"/><circle cx="130" cy="262" r="14" fill="#C9D2E0"/><circle cx="282" cy="262" r="34" fill="${INK}"/><circle cx="282" cy="262" r="14" fill="#C9D2E0"/>
    <path d="M300 150 v-60" stroke="${INK}" stroke-width="5"/><circle cx="300" cy="86" r="7" fill="#FF7A00"/>`,
};

const TINT = { blue: '#EAF0FD', orange: '#FFF1E3', pink: '#FDEBF3', green: '#E6F7EC', purple: '#F1EAFD', grey: '#EEF1F6', yellow: '#FFF7DB', brown: '#F7EEE6' };

// [file, drawer, colour, tint]
const PRODUCTS = [
  ['earbuds-white', 'earbuds', '#FFFFFF', TINT.blue], ['headphones-blue', 'headphones', '#073A98', TINT.orange], ['speaker-orange', 'speaker', '#FF7A00', TINT.blue],
  ['watch-black', 'watch', '#1F2937', TINT.orange], ['laptop-grey', 'laptop', '#8A97AD', TINT.blue], ['phone-blue', 'phone', '#073A98', TINT.orange],
  ['phone-black', 'phone', '#1F2937', TINT.blue], ['tablet-grey', 'tablet', '#64748B', TINT.grey], ['powerbank-black', 'powerbank', '#1F2937', TINT.yellow],
  ['shoes-navy', 'shoes', '#1D3A7A', TINT.orange], ['shoes-white', 'shoes', '#F2F4F8', TINT.blue], ['kurti-pink', 'kurti', '#DB2777', TINT.pink],
  ['tshirt-blue', 'tshirt', '#2563EB', TINT.orange], ['jeans-blue', 'jeans', '#28508F', TINT.grey], ['backpack-orange', 'backpack', '#FF7A00', TINT.blue],
  ['sunglasses-black', 'sunglasses', '#1F2937', TINT.yellow], ['mixer-white', 'mixer', '#FFFFFF', TINT.orange], ['airfryer-black', 'airfryer', '#273449', TINT.orange],
  ['cooker-steel', 'cooker', '#B8C4D6', TINT.blue], ['cookware-red', 'cookware', '#D7263D', TINT.grey], ['bottle-blue', 'bottle', '#0EA5E9', TINT.orange],
  ['serum-orange', 'serum', '#FF7A00', TINT.yellow], ['lipstick-red', 'lipstick', '#C81E4A', TINT.pink], ['trimmer-black', 'trimmer', '#1F2937', TINT.blue],
  ['yogamat-purple', 'yogamat', '#7C3AED', TINT.purple], ['dumbbell-black', 'dumbbell', '#273449', TINT.orange], ['bat-wood', 'bat', '#E2B36B', TINT.green],
  ['teddy-brown', 'teddy', '#B7793F', TINT.brown], ['rccar-red', 'rccar', '#D7263D', TINT.blue],
];
for (const [file, draw, colour, tint] of PRODUCTS) out(`products/${file}.svg`, svg(bg(tint) + D[draw](colour), file.replace(/-/g, ' ')));

// Category tiles (square, used as round icons in the apps and as cards on the website).
const CATEGORIES = [
  ['mobiles', 'phone', '#073A98', TINT.blue], ['fashion', 'tshirt', '#FF7A00', TINT.orange], ['electronics', 'headphones', '#073A98', TINT.orange],
  ['home-kitchen', 'cooker', '#B8C4D6', TINT.green], ['appliances', 'mixer', '#FFFFFF', TINT.blue], ['beauty-personal-care', 'serum', '#DB2777', TINT.pink],
  ['sports-fitness', 'dumbbell', '#FF7A00', TINT.yellow], ['toys-baby', 'teddy', '#B7793F', TINT.brown],
];
for (const [slug, draw, colour, tint] of CATEGORIES) out(`categories/${slug}.svg`, svg(`<rect width="400" height="400" fill="${tint}"/>${D[draw](colour)}`, slug.replace(/-/g, ' ')));

console.log(`Wrote ${PRODUCTS.length} product and ${CATEGORIES.length} category images to ${root}`);
