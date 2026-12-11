// Original stylised regional scenes (480x600) — landmark silhouettes over gradient skies.
const W = 480;
const H = 600;
const INK = '#0B1B44';

const windows = (pts, color = '#FDE68A') => pts.map(([x, y, w = 8, h = 12]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${color}" opacity=".85"/>`).join('');

const LANDMARKS = {
  // India Gate style memorial arch
  delhi: () => `
    <rect x="150" y="250" width="180" height="26" fill="${INK}"/><rect x="160" y="232" width="160" height="22" fill="${INK}"/>
    <rect x="200" y="214" width="80" height="20" fill="${INK}"/><path d="M220 214 Q240 186 260 214 Z" fill="${INK}"/>
    <path d="M160 276 L160 470 L208 470 L208 352 A32 32 0 0 1 272 352 L272 470 L320 470 L320 276 Z" fill="${INK}"/>`,
  // Gateway style arch with four turrets
  maharashtra: () => `
    <rect x="110" y="270" width="260" height="200" fill="${INK}"/>
    ${[118, 168, 290, 340].map((x) => `<rect x="${x}" y="220" width="24" height="60" fill="${INK}"/><path d="M${x - 2} 222 Q${x + 12} 196 ${x + 26} 222 Z" fill="${INK}"/>`).join('')}
    <rect x="100" y="262" width="280" height="14" fill="${INK}"/>
    <path d="M200 470 L200 360 Q240 300 280 360 L280 470 Z" fill="#F97316" opacity=".35"/>
    ${windows([[132, 330, 14, 26], [334, 330, 14, 26], [132, 390, 14, 26], [334, 390, 14, 26]])}`,
  // Domed mausoleum with four minarets
  'uttar-pradesh': () => `
    <rect x="110" y="410" width="260" height="60" fill="${INK}"/>
    <rect x="150" y="300" width="180" height="112" fill="${INK}"/>
    <path d="M180 300 C170 230 210 196 240 176 C270 196 310 230 300 300 Z" fill="${INK}"/><rect x="237" y="150" width="6" height="30" fill="${INK}"/>
    ${[100, 370].map((x) => `<rect x="${x}" y="250" width="12" height="164" fill="${INK}"/><path d="M${x - 4} 252 Q${x + 6} 232 ${x + 16} 252 Z" fill="${INK}"/>`).join('')}
    <path d="M210 412 L210 346 Q240 316 270 346 L270 412 Z" fill="#FDE68A" opacity=".35"/>`,
  // Government palace with central dome
  karnataka: () => `
    <rect x="70" y="330" width="340" height="140" fill="${INK}"/>
    <rect x="160" y="290" width="160" height="44" fill="${INK}"/>
    <path d="M196 290 Q240 210 284 290 Z" fill="${INK}"/><rect x="236" y="196" width="8" height="28" fill="${INK}"/>
    ${Array.from({ length: 10 }, (_, i) => `<rect x="${86 + i * 32}" y="352" width="10" height="100" fill="#FDE68A" opacity=".3"/>`).join('')}`,
  // Stepped temple gateway tower
  'tamil-nadu': () => `
    ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${150 + i * 14}" y="${430 - i * 40}" width="${180 - i * 28}" height="42" fill="${INK}"/>`).join('')}
    <path d="M200 162 Q240 130 280 162 L280 176 L200 176 Z" fill="${INK}"/>
    <rect x="130" y="440" width="220" height="30" fill="${INK}"/>
    <path d="M220 470 L220 410 Q240 390 260 410 L260 470 Z" fill="#FDE68A" opacity=".4"/>`,
  // Four-minaret monument
  telangana: () => `
    <rect x="150" y="290" width="180" height="180" fill="${INK}"/>
    ${[136, 316].map((x) => `<rect x="${x}" y="190" width="28" height="280" fill="${INK}"/><path d="M${x - 2} 192 Q${x + 14} 160 ${x + 30} 192 Z" fill="${INK}"/><rect x="${x - 6}" y="250" width="40" height="8" fill="${INK}"/>`).join('')}
    <path d="M196 470 L196 380 Q240 330 284 380 L284 470 Z" fill="#FDE68A" opacity=".35"/>
    <rect x="150" y="300" width="180" height="12" fill="#FDE68A" opacity=".18"/>`,
  // Cantilever truss bridge over a river
  'west-bengal': () => `
    <rect x="0" y="430" width="${W}" height="10" fill="${INK}"/>
    ${[110, 350].map((x) => `<path d="M${x - 24} 440 L${x - 10} 230 L${x + 10} 230 L${x + 24} 440 Z" fill="${INK}"/>`).join('')}
    <path d="M0 430 Q110 300 110 240 Q240 380 350 240 Q350 300 480 430" stroke="${INK}" stroke-width="12" fill="none"/>
    ${Array.from({ length: 22 }, (_, i) => `<line x1="${i * 22}" y1="430" x2="${i * 22 + 11}" y2="${i < 11 ? 430 - Math.sin((i / 10) * Math.PI) * 120 : 430 - Math.sin(((i - 11) / 10) * Math.PI) * 120}" stroke="${INK}" stroke-width="4"/>`).join('')}
    <rect x="0" y="470" width="${W}" height="130" fill="#1E3A8A" opacity=".55"/>`,
  // Fort walls with chhatri pavilions
  rajasthan: () => `
    <path d="M60 470 L60 330 ${Array.from({ length: 18 }, (_, i) => `L${60 + i * 20} 330 L${60 + i * 20} 318 L${70 + i * 20} 318 L${70 + i * 20} 330`).join(' ')} L420 330 L420 470 Z" fill="${INK}"/>
    ${[110, 240, 370].map((x) => `<rect x="${x - 30}" y="250" width="60" height="80" fill="${INK}"/><path d="M${x - 34} 252 Q${x} 196 ${x + 34} 252 Z" fill="${INK}"/>`).join('')}
    ${windows([[96, 280, 10, 16], [116, 280, 10, 16], [226, 280, 10, 16], [246, 280, 10, 16], [356, 280, 10, 16], [376, 280, 10, 16]])}`,
  // Curvilinear temple spire
  gujarat: () => `
    <rect x="120" y="420" width="240" height="50" fill="${INK}"/>
    <path d="M170 420 L176 300 C180 230 220 176 240 150 C260 176 300 230 304 300 L310 420 Z" fill="${INK}"/>
    <path d="M140 420 L146 360 C150 330 166 320 176 314 L176 420 Z" fill="${INK}"/><path d="M340 420 L334 360 C330 330 314 320 304 314 L304 420 Z" fill="${INK}"/>
    <rect x="238" y="118" width="4" height="34" fill="${INK}"/><path d="M242 118 L264 126 L242 134 Z" fill="#F97316"/>`,
  // Golden shrine on water
  punjab: () => `
    <rect x="0" y="420" width="${W}" height="180" fill="#1E3A8A" opacity=".5"/>
    <rect x="150" y="320" width="180" height="100" fill="#B45309"/>
    <path d="M200 320 Q240 250 280 320 Z" fill="#D97706"/>
    ${[160, 320].map((x) => `<path d="M${x - 14} 320 Q${x} 290 ${x + 14} 320 Z" fill="#D97706"/>`).join('')}
    ${windows([[170, 350, 12, 22], [200, 350, 12, 22], [234, 350, 12, 22], [268, 350, 12, 22], [298, 350, 12, 22]], '#FEF3C7')}
    <g opacity=".35" transform="translate(0 840) scale(1 -1)"><rect x="150" y="320" width="180" height="100" fill="#D97706"/><path d="M200 320 Q240 250 280 320 Z" fill="#D97706"/></g>`,
  // Backwater palms and houseboat
  kerala: () => `
    <rect x="0" y="430" width="${W}" height="170" fill="#065F46" opacity=".55"/>
    ${[[80, 440, -10], [150, 450, 8], [390, 445, -6]].map(([x, y, r]) => `<g transform="rotate(${r} ${x} ${y})"><path d="M${x} ${y} Q${x + 6} ${y - 120} ${x + 2} ${y - 220}" stroke="${INK}" stroke-width="10" fill="none"/>${[-60, -25, 15, 50, 85].map((a) => `<path d="M${x + 2} ${y - 220} q${Math.cos((a * Math.PI) / 180) * 60} ${Math.sin((a * Math.PI) / 180) * 30 - 10} ${Math.cos((a * Math.PI) / 180) * 90} ${Math.sin((a * Math.PI) / 180) * 50 + 30}" stroke="${INK}" stroke-width="9" fill="none" stroke-linecap="round"/>`).join('')}</g>`).join('')}
    <path d="M190 470 Q260 500 350 470 L340 488 Q260 510 200 488 Z" fill="${INK}"/><path d="M210 470 Q270 420 330 470 Z" fill="${INK}"/>`,
  // Modern business skyline
  haryana: () => `
    ${[[60, 300, 50], [116, 220, 56], [178, 270, 44], [228, 170, 64], [298, 250, 50], [354, 200, 58], [418, 290, 44]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${470 - y}" fill="${INK}"/>${Array.from({ length: Math.floor((440 - y) / 26) }, (_, r) => [0, 1].map((c) => `<rect x="${x + 10 + c * (w / 2 - 4)}" y="${y + 16 + r * 26}" width="${w / 2 - 16}" height="10" fill="#FDE68A" opacity="${(r + c + x) % 3 ? 0.55 : 0.15}"/>`).join('')).join('')}`).join('')}`,
  // Ancient stupa with gateway
  'madhya-pradesh': () => `
    <rect x="80" y="440" width="320" height="30" fill="${INK}"/>
    <path d="M110 440 A130 130 0 0 1 370 440 Z" fill="${INK}"/>
    <rect x="226" y="296" width="28" height="18" fill="${INK}"/><rect x="216" y="286" width="48" height="10" fill="${INK}"/><rect x="238" y="260" width="4" height="26" fill="${INK}"/>
    <rect x="40" y="350" width="10" height="120" fill="${INK}"/><rect x="100" y="350" width="10" height="120" fill="${INK}"/>
    ${[350, 368, 386].map((y) => `<rect x="30" y="${y}" width="90" height="8" fill="${INK}"/>`).join('')}`,
  // Bihar — ancient university ruins (stepped brick)
  bihar: () => `
    ${[0, 1, 2, 3].map((i) => `<rect x="${100 + i * 30}" y="${330 + i * 0}" width="${280 - i * 60}" height="${140 - i * 34}" transform="translate(0 ${i * 34})" fill="${INK}"/>`).join('')}
    <rect x="100" y="300" width="280" height="40" fill="${INK}"/>
    ${Array.from({ length: 7 }, (_, i) => `<rect x="${118 + i * 36}" y="312" width="16" height="22" fill="#FDE68A" opacity=".3"/>`).join('')}`,
};

const SKIES = {
  delhi: ['#F97316', '#FDBA74', '#FEF3C7'],
  maharashtra: ['#1D4ED8', '#60A5FA', '#FDE68A'],
  'uttar-pradesh': ['#BE185D', '#F9A8D4', '#FFE4E6'],
  karnataka: ['#047857', '#6EE7B7', '#ECFDF5'],
  'tamil-nadu': ['#C2410C', '#FB923C', '#FFEDD5'],
  telangana: ['#6D28D9', '#C4B5FD', '#FAF5FF'],
  'west-bengal': ['#0E7490', '#67E8F9', '#ECFEFF'],
  rajasthan: ['#B91C1C', '#FCA5A5', '#FEF2F2'],
  gujarat: ['#A16207', '#FDE047', '#FEFCE8'],
  punjab: ['#1E40AF', '#93C5FD', '#FEF3C7'],
  kerala: ['#15803D', '#86EFAC', '#F0FDF4'],
  haryana: ['#0F172A', '#334155', '#94A3B8'],
  'madhya-pradesh': ['#9A3412', '#FDBA74', '#FFF7ED'],
  bihar: ['#4338CA', '#A5B4FC', '#EEF2FF'],
};

export function regionScene(slug) {
  const [top, mid, low] = SKIES[slug] || SKIES.delhi;
  const id = `sky-${slug}`;
  const draw = LANDMARKS[slug] || LANDMARKS.delhi;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${low}"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#${id})"/>
  <circle cx="360" cy="150" r="64" fill="#FFF7ED" opacity=".55"/><circle cx="360" cy="150" r="40" fill="#FFFBEB" opacity=".8"/>
  <path d="M0 400 Q120 340 240 380 T480 360 L480 600 L0 600 Z" fill="${INK}" opacity=".18"/>
  ${draw()}
  <rect x="0" y="470" width="${W}" height="130" fill="${INK}" opacity=".7"/>
  </svg>`;
}

export const REGION_SLUGS = Object.keys(SKIES);
