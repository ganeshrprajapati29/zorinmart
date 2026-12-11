// Original ZorinMart EV illustrations. Every function returns SVG markup drawn
// in a 400x400 coordinate space with the ground line around y≈315.

export function shade(hex, amt) {
  const n = hex.replace('#', '');
  const num = parseInt(n.length === 3 ? n.split('').map((c) => c + c).join('') : n, 16);
  const mix = (c) => {
    const v = amt >= 0 ? c + (255 - c) * amt : c * (1 + amt);
    return Math.max(0, Math.min(255, Math.round(v)));
  };
  const r = mix((num >> 16) & 255);
  const g = mix((num >> 8) & 255);
  const b = mix(num & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

let gid = 0;
const uid = (p) => `${p}${++gid}`;

export const shadow = (cx = 200, cy = 318, rx = 150, ry = 11) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#0F172A" opacity=".12"/>`;

export function wheel(cx, cy, r) {
  const spokes = [0, 72, 144, 216, 288]
    .map((a) => {
      const rad = (a * Math.PI) / 180;
      return `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(rad) * r * 0.56).toFixed(1)}" y2="${(cy + Math.sin(rad) * r * 0.56).toFixed(1)}" stroke="#94A3B8" stroke-width="${(r * 0.1).toFixed(1)}" stroke-linecap="round"/>`;
    })
    .join('');
  return `<g><circle cx="${cx}" cy="${cy}" r="${r}" fill="#1E293B"/><circle cx="${cx}" cy="${cy}" r="${r * 0.8}" fill="#0F172A"/><circle cx="${cx}" cy="${cy}" r="${r * 0.66}" fill="#CBD5E1"/><circle cx="${cx}" cy="${cy}" r="${r * 0.58}" fill="#E2E8F0"/>${spokes}<circle cx="${cx}" cy="${cy}" r="${r * 0.2}" fill="#F8FAFC" stroke="#64748B" stroke-width="2"/></g>`;
}

const grad = (id, c1, c2, vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;

const bolt = (x, y, s = 1, fill = '#fff') =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M14 0 L0 22 L10 22 L5 40 L24 14 L13 14 L20 0 Z" fill="${fill}"/>`;

// ---------------- Vehicles ----------------

export function scooter(color = '#1643D8', accent = '#FF5100') {
  const g = uid('sc');
  return `<defs>${grad(g, shade(color, 0.25), shade(color, -0.15))}</defs>
  ${shadow(205, 314, 150, 10)}
  <path d="M118 272 L198 252" stroke="#475569" stroke-width="11" stroke-linecap="round"/>
  <path d="M290 196 L292 272" stroke="#64748B" stroke-width="8" stroke-linecap="round"/>
  ${wheel(118, 272, 40)}${wheel(292, 272, 40)}
  <path d="M56 256 C52 220 78 194 124 190 L206 188 C216 188 219 199 213 208 L201 236 L198 256 L164 256 A46 46 0 0 0 72 256 Z" fill="url(#${g})"/>
  <path d="M84 222 C104 212 150 208 198 210" stroke="${accent}" stroke-width="6" fill="none" stroke-linecap="round"/>
  <path d="M82 206 C100 199 146 197 194 199" stroke="#fff" stroke-opacity=".45" stroke-width="4" fill="none" stroke-linecap="round"/>
  <rect x="192" y="242" width="64" height="14" rx="5" fill="#334155"/>
  <path d="M246 256 L252 238 C258 200 264 166 272 136 L294 132 C291 168 290 204 298 228 C314 230 330 242 338 256 Z" fill="url(#${g})"/>
  <path d="M247 262 A46 46 0 0 1 339 262 L330 262 A37 37 0 0 0 256 262 Z" fill="${shade(color, -0.2)}"/>
  <ellipse cx="292" cy="152" rx="7" ry="11" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2"/>
  <path d="M282 134 L276 98" stroke="#334155" stroke-width="8" stroke-linecap="round"/>
  <path d="M276 100 L266 80" stroke="#334155" stroke-width="3"/><ellipse cx="264" cy="76" rx="9" ry="5" fill="#334155"/>
  <path d="M256 97 L302 92" stroke="#0F172A" stroke-width="9" stroke-linecap="round"/>
  <path d="M98 192 C102 176 120 170 142 170 L198 172 C210 172 212 186 204 190 Z" fill="#0F172A"/>
  <path d="M56 236 L67 234 L69 247 L57 249 Z" fill="#EF4444"/>
  ${bolt(150, 222, 0.5, '#fff')}`;
}

export function motorcycle(color = '#0F172A', accent = '#FF5100') {
  const g = uid('mc');
  return `<defs>${grad(g, shade(color, 0.3), color)}</defs>
  ${shadow(205, 318, 160, 10)}
  <path d="M110 270 L210 246" stroke="#475569" stroke-width="11" stroke-linecap="round"/>
  <path d="M302 270 L270 150" stroke="#94A3B8" stroke-width="9" stroke-linecap="round"/>
  ${wheel(110, 270, 46)}${wheel(302, 270, 46)}
  <rect x="158" y="202" width="96" height="58" rx="12" fill="#1F2937"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${168 + i * 13}" y="212" width="6" height="38" rx="3" fill="#475569"/>`).join('')}
  <path d="M146 204 C156 170 200 156 252 158 L282 160 C290 176 280 198 262 206 L158 212 Z" fill="url(#${g})"/>
  <path d="M170 196 L262 190" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
  <path d="M78 196 C88 182 120 178 162 180 L178 194 C150 202 110 206 82 208 Z" fill="#111827"/>
  <path d="M52 194 L86 186 L92 204 L60 212 Z" fill="url(#${g})"/>
  <path d="M60 228 A52 52 0 0 1 160 222" stroke="${shade(color, 0.15)}" stroke-width="8" fill="none" stroke-linecap="round"/>
  <circle cx="286" cy="170" r="12" fill="#FEF3C7" stroke="#F59E0B" stroke-width="3"/>
  <path d="M258 138 L296 128" stroke="#0F172A" stroke-width="9" stroke-linecap="round"/>
  ${bolt(196, 214, 0.55)}`;
}

export function erickshaw(color = '#16A34A', accent = '#FF5100') {
  const g = uid('er');
  return `<defs>${grad(g, shade(color, 0.2), shade(color, -0.12))}</defs>
  ${shadow(200, 318, 160, 10)}
  <path d="M56 114 Q58 92 90 90 L300 90 Q330 92 336 114 Z" fill="${shade(color, -0.3)}"/>
  <rect x="70" y="112" width="7" height="88" fill="#334155"/><rect x="230" y="112" width="7" height="86" fill="#334155"/>
  <path d="M316 112 L300 164" stroke="#334155" stroke-width="7"/>
  <path d="M300 114 L326 114 L330 172 L304 164 Z" fill="#BFDBFE" opacity=".85"/>
  <rect x="86" y="146" width="120" height="14" rx="7" fill="#0F172A"/>
  <rect x="86" y="178" width="134" height="18" rx="7" fill="#1E293B"/>
  <rect x="242" y="152" width="32" height="14" rx="6" fill="#1E293B"/>
  <path d="M272 150 L298 144" stroke="#0F172A" stroke-width="6" stroke-linecap="round"/>
  <path d="M62 264 L62 212 Q62 196 80 196 L238 196 L272 166 Q282 158 296 162 L322 172 Q336 178 336 196 L338 264 Z" fill="url(#${g})"/>
  <rect x="62" y="226" width="276" height="9" fill="${accent}"/>
  <circle cx="331" cy="190" r="7" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2"/>
  <circle cx="120" cy="282" r="38" fill="#0F172A"/><circle cx="306" cy="282" r="36" fill="#0F172A"/>
  ${wheel(120, 282, 31)}${wheel(306, 282, 29)}
  ${bolt(150, 238, 0.45)}`;
}

export function loader(color = '#EA580C') {
  const g = uid('ld');
  return `<defs>${grad(g, shade(color, 0.2), shade(color, -0.12))}</defs>
  ${shadow(200, 318, 160, 10)}
  <path d="M228 114 Q230 94 252 92 L306 92 Q332 94 336 114 Z" fill="#1E293B"/>
  <rect x="234" y="112" width="7" height="86" fill="#334155"/><path d="M318 112 L302 164" stroke="#334155" stroke-width="7"/>
  <path d="M302 114 L328 114 L332 172 L306 164 Z" fill="#BFDBFE" opacity=".85"/>
  <rect x="246" y="152" width="30" height="14" rx="6" fill="#1E293B"/>
  <rect x="54" y="168" width="178" height="9" rx="3" fill="#334155"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${58 + i * 33}" y="174" width="6" height="30" fill="#475569"/>`).join('')}
  <rect x="54" y="200" width="178" height="56" rx="6" fill="url(#${g})"/>
  ${[0, 1, 2, 3].map((i) => `<rect x="${66 + i * 42}" y="210" width="30" height="36" rx="3" fill="#fff" opacity=".18"/>`).join('')}
  <path d="M232 262 L232 210 Q232 196 246 196 L274 166 Q284 158 298 162 L322 172 Q336 178 336 196 L338 262 Z" fill="url(#${g})"/>
  <rect x="44" y="254" width="296" height="10" rx="4" fill="#1F2937"/>
  <circle cx="331" cy="190" r="7" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2"/>
  <circle cx="118" cy="282" r="38" fill="#0F172A"/><circle cx="306" cy="282" r="36" fill="#0F172A"/>
  ${wheel(118, 282, 31)}${wheel(306, 282, 29)}`;
}

export function cargo3w(color = '#1643D8', box = '#F8FAFC') {
  const g = uid('cg');
  return `<defs>${grad(g, shade(color, 0.2), shade(color, -0.15))}</defs>
  ${shadow(200, 318, 160, 10)}
  <rect x="46" y="104" width="190" height="152" rx="8" fill="${box}" stroke="#CBD5E1" stroke-width="3"/>
  <rect x="46" y="200" width="190" height="16" fill="${color}"/>
  <rect x="62" y="126" width="88" height="10" rx="5" fill="#CBD5E1"/><rect x="62" y="146" width="56" height="8" rx="4" fill="#E2E8F0"/>
  ${bolt(190, 128, 0.9, '#FF5100')}
  <path d="M236 262 L236 132 Q236 116 252 114 L300 114 Q320 116 328 140 L342 204 L344 262 Z" fill="url(#${g})"/>
  <path d="M296 126 Q314 128 318 144 L328 188 L296 188 Z" fill="#BFDBFE" opacity=".9"/>
  <rect x="252" y="134" width="34" height="50" rx="6" fill="#BFDBFE" opacity=".7"/>
  <rect x="252" y="200" width="18" height="5" rx="2" fill="#0F172A" opacity=".5"/>
  <circle cx="336" cy="216" r="8" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2"/>
  <rect x="40" y="254" width="306" height="10" rx="4" fill="#1F2937"/>
  <circle cx="110" cy="282" r="38" fill="#0F172A"/><circle cx="310" cy="282" r="36" fill="#0F172A"/>
  ${wheel(110, 282, 31)}${wheel(310, 282, 29)}`;
}

// ---------------- Energy ----------------

export function batteryPack(color = '#1643D8') {
  return `${shadow(205, 316, 130, 12)}
  <polygon points="96,150 246,116 314,158 164,194" fill="${shade(color, 0.35)}"/>
  <polygon points="96,150 164,194 164,306 96,266" fill="${shade(color, -0.25)}"/>
  <polygon points="164,194 314,158 314,268 164,306" fill="${color}"/>
  <polygon points="164,194 314,158 314,170 164,206" fill="#fff" opacity=".15"/>
  <ellipse cx="190" cy="152" rx="14" ry="7" fill="#DC2626"/><rect x="176" y="138" width="28" height="14" fill="#DC2626"/><ellipse cx="190" cy="138" rx="14" ry="7" fill="#F87171"/>
  <ellipse cx="244" cy="140" rx="14" ry="7" fill="#111827"/><rect x="230" y="126" width="28" height="14" fill="#111827"/><ellipse cx="244" cy="126" rx="14" ry="7" fill="#475569"/>
  <path d="M160 168 L222 154" stroke="#0F172A" stroke-width="5" stroke-linecap="round" opacity=".35"/>
  <path transform="translate(226 200) skewY(-13)" d="M18 0 L0 30 L13 30 L7 56 L32 20 L18 20 L26 0 Z" fill="#fff"/>
  <path d="M184 270 L292 244" stroke="#fff" stroke-width="5" opacity=".5" stroke-linecap="round"/>
  <path d="M184 284 L252 268" stroke="#fff" stroke-width="5" opacity=".3" stroke-linecap="round"/>`;
}

export function leadBattery(color = '#16A34A') {
  return `${shadow(200, 316, 120, 10)}
  <rect x="122" y="112" width="34" height="26" rx="4" fill="#DC2626"/><rect x="244" y="112" width="34" height="26" rx="4" fill="#111827"/>
  <rect x="94" y="132" width="212" height="34" rx="8" fill="${shade(color, -0.2)}"/>
  <rect x="100" y="160" width="200" height="146" rx="10" fill="#1F2937"/>
  <rect x="100" y="196" width="200" height="56" fill="${color}"/>
  ${bolt(188, 202, 1.1)}
  <text x="139" y="128" font-family="Arial,sans-serif" font-size="22" font-weight="700" fill="#fff" text-anchor="middle">+</text>
  <text x="261" y="128" font-family="Arial,sans-serif" font-size="22" font-weight="700" fill="#fff" text-anchor="middle">−</text>
  <rect x="118" y="270" width="80" height="8" rx="4" fill="#475569"/><rect x="118" y="284" width="50" height="8" rx="4" fill="#334155"/>`;
}

export function cells(color = '#0EA5E9') {
  const xs = [110, 150, 190, 230, 270];
  return `${shadow(200, 316, 120, 10)}
  ${xs
    .map((x, i) => {
      const c = i % 2 ? shade(color, -0.15) : color;
      return `<rect x="${x - 18}" y="132" width="36" height="170" rx="10" fill="${c}"/><rect x="${x - 18}" y="132" width="10" height="170" rx="5" fill="#fff" opacity=".18"/><ellipse cx="${x}" cy="134" rx="18" ry="7" fill="${shade(c, 0.35)}"/><rect x="${x - 6}" y="124" width="12" height="8" rx="2" fill="#CBD5E1"/>`;
    })
    .join('')}
  <rect x="88" y="118" width="204" height="10" rx="3" fill="#94A3B8"/>
  <rect x="88" y="210" width="204" height="22" fill="#fff" opacity=".9"/>
  <text x="190" y="226" font-family="Arial,sans-serif" font-size="13" font-weight="700" fill="#0F172A" text-anchor="middle" letter-spacing="2">3.7V Li-ion</text>`;
}

export function bms(color = '#065F46') {
  return `${shadow(200, 316, 130, 10)}
  <path d="M90 190 C60 190 50 220 30 230" stroke="#DC2626" stroke-width="6" fill="none"/><path d="M90 210 C64 210 56 244 36 254" stroke="#111827" stroke-width="6" fill="none"/>
  <rect x="88" y="126" width="230" height="160" rx="12" fill="${color}"/>
  <rect x="88" y="126" width="230" height="160" rx="12" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="3"/>
  <path d="M110 150 H180 V190 H230 M120 260 H170 V220 H260 V250 H300 M250 150 V180 H300" stroke="#FCD34D" stroke-width="3" fill="none" opacity=".8"/>
  <rect x="150" y="170" width="60" height="60" rx="6" fill="#111827"/><rect x="160" y="180" width="40" height="40" rx="4" fill="#1F2937"/>
  ${[0, 1, 2, 3, 4].map((i) => `<rect x="${156 + i * 11}" y="162" width="4" height="8" fill="#CBD5E1"/><rect x="${156 + i * 11}" y="230" width="4" height="8" fill="#CBD5E1"/>`).join('')}
  <rect x="236" y="196" width="50" height="26" rx="4" fill="#111827"/><rect x="110" y="236" width="26" height="30" rx="3" fill="#F59E0B"/>
  <circle cx="290" cy="150" r="6" fill="#22C55E"/><circle cx="270" cy="150" r="6" fill="#EF4444"/>`;
}

export function acCharger(color = '#1643D8') {
  return `${shadow(200, 318, 110, 10)}
  <rect x="120" y="70" width="160" height="230" rx="10" fill="#E2E8F0"/>
  <rect x="138" y="88" width="124" height="176" rx="26" fill="#fff" stroke="#CBD5E1" stroke-width="3"/>
  <rect x="138" y="88" width="124" height="44" rx="22" fill="${color}"/><rect x="138" y="110" width="124" height="22" fill="${color}"/>
  ${bolt(186, 92, 0.8)}
  <rect x="160" y="146" width="80" height="40" rx="8" fill="#0F172A"/><rect x="168" y="156" width="40" height="7" rx="3" fill="#22C55E"/><rect x="168" y="168" width="58" height="6" rx="3" fill="#334155"/>
  <circle cx="200" cy="218" r="18" fill="none" stroke="#22C55E" stroke-width="5"/><circle cx="200" cy="218" r="7" fill="#22C55E"/>
  <path d="M200 264 C200 300 260 300 280 270 C300 240 300 220 300 210" stroke="#111827" stroke-width="10" fill="none" stroke-linecap="round"/>
  <path d="M286 216 L314 186 L328 198 L302 230 Z" fill="#111827"/><circle cx="318" cy="186" r="12" fill="#334155"/>`;
}

export function dcCharger(color = '#FF5100') {
  return `${shadow(200, 320, 120, 11)}
  <rect x="150" y="290" width="120" height="22" rx="6" fill="#334155"/>
  <rect x="146" y="58" width="128" height="240" rx="16" fill="#fff" stroke="#CBD5E1" stroke-width="3"/>
  <rect x="146" y="58" width="128" height="36" rx="16" fill="${color}"/><rect x="146" y="78" width="128" height="16" fill="${color}"/>
  <rect x="164" y="110" width="92" height="64" rx="8" fill="#0F172A"/>
  <path d="M178 160 L196 140 L210 150 L238 124" stroke="#22C55E" stroke-width="4" fill="none" stroke-linecap="round"/>
  <rect x="164" y="186" width="92" height="8" rx="4" fill="#E2E8F0"/><rect x="164" y="186" width="60" height="8" rx="4" fill="#22C55E"/>
  <circle cx="186" cy="222" r="10" fill="#E2E8F0"/><circle cx="214" cy="222" r="10" fill="#E2E8F0"/><circle cx="242" cy="222" r="10" fill="${color}"/>
  <rect x="274" y="150" width="20" height="60" rx="6" fill="#334155"/><path d="M284 210 C290 260 320 270 330 240" stroke="#111827" stroke-width="9" fill="none" stroke-linecap="round"/>
  <path d="M322 236 L340 196 L356 204 L338 246 Z" fill="#111827"/>
  <rect x="126" y="150" width="20" height="60" rx="6" fill="#334155"/>
  ${bolt(196, 62, 0.65)}`;
}

export function portableCharger(color = '#0F172A') {
  return `${shadow(200, 316, 130, 10)}
  <path d="M120 230 C60 230 60 290 120 290 L280 290 C330 290 330 240 290 236" stroke="#111827" stroke-width="7" fill="none"/>
  <g transform="rotate(-8 200 190)"><rect x="120" y="140" width="170" height="96" rx="14" fill="${color}"/>
  ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${140 + i * 20}" y="156" width="8" height="64" rx="4" fill="#fff" opacity=".12"/>`).join('')}
  <rect x="210" y="176" width="60" height="22" rx="4" fill="#FF5100"/></g>
  <rect x="292" y="222" width="40" height="34" rx="6" fill="#F8FAFC" stroke="#94A3B8" stroke-width="3"/>
  <rect x="302" y="256" width="6" height="16" fill="#94A3B8"/><rect x="316" y="256" width="6" height="16" fill="#94A3B8"/>
  <path d="M80 250 L60 232 L74 218 L96 238 Z" fill="#111827"/>`;
}

export function connectorGun(color = '#111827') {
  return `${shadow(200, 318, 110, 10)}
  <path d="M250 240 C300 260 330 300 340 330" stroke="#111827" stroke-width="16" fill="none" stroke-linecap="round"/>
  <path d="M150 120 C190 96 240 110 250 150 L270 230 C274 250 254 262 238 252 L190 200 C160 190 140 150 150 120 Z" fill="${color}"/>
  <path d="M206 186 L240 222" stroke="#FF5100" stroke-width="8" stroke-linecap="round"/>
  <circle cx="148" cy="132" r="54" fill="#334155"/><circle cx="148" cy="132" r="44" fill="#1F2937"/>
  ${[[148, 110], [128, 126], [168, 126], [136, 150], [160, 150]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#0F172A" stroke="#CBD5E1" stroke-width="3"/>`).join('')}
  <circle cx="148" cy="132" r="54" fill="none" stroke="#1643D8" stroke-width="4"/>`;
}

export function swapStation(color = '#1643D8') {
  const slots = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
    const x = 132 + c * 72;
    const y = 104 + r * 46;
    slots.push(`<rect x="${x}" y="${y}" width="64" height="38" rx="6" fill="#0F172A"/><rect x="${x + 6}" y="${y + 6}" width="42" height="26" rx="4" fill="${shade(color, 0.2)}"/><circle cx="${x + 56}" cy="${y + 19}" r="4" fill="${(r + c) % 3 ? '#22C55E' : '#F59E0B'}"/>`);
  }
  return `${shadow(200, 318, 110, 10)}
  <rect x="118" y="60" width="164" height="252" rx="14" fill="#fff" stroke="#CBD5E1" stroke-width="3"/>
  <rect x="118" y="60" width="164" height="34" rx="14" fill="${color}"/><rect x="118" y="80" width="164" height="14" fill="${color}"/>
  ${bolt(190, 64, 0.6)}${slots.join('')}
  <rect x="132" y="290" width="136" height="10" rx="5" fill="#E2E8F0"/>`;
}

// ---------------- Parts ----------------

export function hubMotor(color = '#64748B') {
  const holes = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return `<circle cx="${(200 + Math.cos(a) * 76).toFixed(1)}" cy="${(196 + Math.sin(a) * 76).toFixed(1)}" r="6" fill="#334155"/>`;
  }).join('');
  const g = uid('hm');
  return `<defs><radialGradient id="${g}" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#F1F5F9"/><stop offset="1" stop-color="${color}"/></radialGradient></defs>
  ${shadow(200, 320, 120, 10)}
  <circle cx="200" cy="196" r="116" fill="#1E293B"/><circle cx="200" cy="196" r="100" fill="url(#${g})"/>${holes}
  <circle cx="200" cy="196" r="52" fill="#E2E8F0" stroke="#94A3B8" stroke-width="4"/>
  <circle cx="200" cy="196" r="18" fill="#475569"/><circle cx="200" cy="196" r="8" fill="#CBD5E1"/>
  <path d="M212 210 C240 260 280 270 320 290" stroke="#DC2626" stroke-width="5" fill="none"/><path d="M206 214 C230 270 270 286 316 304" stroke="#111827" stroke-width="5" fill="none"/><path d="M216 206 C250 250 290 256 326 274" stroke="#FACC15" stroke-width="5" fill="none"/>
  <path d="M200 120 A76 76 0 0 1 270 160" stroke="#fff" stroke-opacity=".5" stroke-width="6" fill="none" stroke-linecap="round"/>`;
}

export function controller(color = '#94A3B8') {
  return `${shadow(200, 316, 130, 10)}
  <path d="M100 230 C70 240 60 270 40 290" stroke="#DC2626" stroke-width="6" fill="none"/><path d="M104 244 C80 258 74 284 58 304" stroke="#111827" stroke-width="6" fill="none"/>
  <path d="M300 220 C330 230 340 260 360 270" stroke="#2563EB" stroke-width="5" fill="none"/><path d="M300 236 C326 250 334 278 350 292" stroke="#16A34A" stroke-width="5" fill="none"/><path d="M300 206 C330 210 344 236 366 244" stroke="#FACC15" stroke-width="5" fill="none"/>
  <rect x="96" y="150" width="210" height="120" rx="12" fill="${color}"/>
  ${Array.from({ length: 9 }, (_, i) => `<rect x="${110 + i * 21}" y="120" width="12" height="40" rx="3" fill="${shade(color, -0.15)}"/>`).join('')}
  <rect x="96" y="150" width="210" height="16" fill="#fff" opacity=".25"/>
  <rect x="130" y="196" width="140" height="44" rx="6" fill="#0F172A"/>
  <text x="200" y="224" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#fff" text-anchor="middle" letter-spacing="1">48-72V</text>`;
}

export function tyre() {
  return `${shadow(200, 322, 120, 10)}
  <circle cx="200" cy="196" r="128" fill="none" stroke="#111827" stroke-width="14" stroke-dasharray="14 9"/>
  <circle cx="200" cy="196" r="108" fill="none" stroke="#1F2937" stroke-width="40"/>
  <circle cx="200" cy="196" r="88" fill="none" stroke="#334155" stroke-width="4"/>
  <circle cx="200" cy="196" r="84" fill="#CBD5E1"/><circle cx="200" cy="196" r="72" fill="#E2E8F0"/>
  ${[0, 60, 120, 180, 240, 300].map((a) => `<rect x="194" y="128" width="12" height="60" rx="6" fill="#94A3B8" transform="rotate(${a} 200 196)"/>`).join('')}
  <circle cx="200" cy="196" r="20" fill="#F8FAFC" stroke="#64748B" stroke-width="4"/>
  <path d="M110 140 A110 110 0 0 1 170 92" stroke="#fff" stroke-opacity=".25" stroke-width="8" fill="none" stroke-linecap="round"/>`;
}

export function headlight(color = '#0F172A') {
  return `${shadow(200, 318, 110, 10)}
  <rect x="186" y="270" width="28" height="40" rx="4" fill="#334155"/>
  <circle cx="200" cy="186" r="112" fill="${color}"/><circle cx="200" cy="186" r="96" fill="#CBD5E1"/><circle cx="200" cy="186" r="86" fill="#F8FAFC"/>
  <circle cx="200" cy="186" r="86" fill="none" stroke="#38BDF8" stroke-width="6" opacity=".7"/>
  ${[[170, 160], [230, 160], [200, 186], [170, 212], [230, 212]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="18" fill="#FEF9C3" stroke="#FACC15" stroke-width="4"/>`).join('')}
  <path d="M140 120 A86 86 0 0 1 200 100" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>`;
}

export function brakeDisc(color = '#DC2626') {
  const holes = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return `<circle cx="${(200 + Math.cos(a) * 92).toFixed(1)}" cy="${(196 + Math.sin(a) * 92).toFixed(1)}" r="6" fill="#64748B"/>`;
  }).join('');
  return `${shadow(200, 320, 120, 10)}
  <circle cx="200" cy="196" r="120" fill="#CBD5E1"/><circle cx="200" cy="196" r="110" fill="#E2E8F0"/>${holes}
  <circle cx="200" cy="196" r="58" fill="#475569"/><circle cx="200" cy="196" r="44" fill="#94A3B8"/>
  ${[0, 72, 144, 216, 288].map((a) => `<circle cx="200" cy="164" r="6" fill="#334155" transform="rotate(${a} 200 196)"/>`).join('')}
  <path d="M276 92 C318 120 330 170 318 210 L290 200 C298 170 290 136 262 116 Z" fill="${color}"/>
  <rect x="292" y="150" width="20" height="14" rx="3" fill="#fff" opacity=".6"/>`;
}

export function shockAbsorber(color = '#FF5100') {
  const coil = Array.from({ length: 9 }, (_, i) => `${i % 2 ? 236 : 164},${120 + i * 18}`).join(' ');
  return `${shadow(200, 320, 90, 8)}
  <circle cx="200" cy="74" r="20" fill="#475569"/><circle cx="200" cy="74" r="8" fill="#E2E8F0"/>
  <circle cx="200" cy="300" r="20" fill="#475569"/><circle cx="200" cy="300" r="8" fill="#E2E8F0"/>
  <rect x="186" y="86" width="28" height="200" rx="6" fill="#94A3B8"/>
  <rect x="160" y="100" width="80" height="16" rx="6" fill="#334155"/><rect x="160" y="270" width="80" height="16" rx="6" fill="#334155"/>
  <polyline points="${coil}" stroke="${color}" stroke-width="12" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
}

export function instrumentCluster(color = '#0EA5E9') {
  return `${shadow(200, 316, 140, 10)}
  <rect x="70" y="110" width="260" height="180" rx="36" fill="#0F172A"/>
  <rect x="82" y="122" width="236" height="156" rx="28" fill="#111827" stroke="#334155" stroke-width="3"/>
  <path d="M120 236 A80 80 0 0 1 280 236" stroke="#1E293B" stroke-width="14" fill="none" stroke-linecap="round"/>
  <path d="M120 236 A80 80 0 0 1 236 166" stroke="${color}" stroke-width="14" fill="none" stroke-linecap="round"/>
  <text x="200" y="232" font-family="Arial,sans-serif" font-size="46" font-weight="700" fill="#fff" text-anchor="middle">42</text>
  <text x="200" y="256" font-family="Arial,sans-serif" font-size="13" fill="#94A3B8" text-anchor="middle">km/h</text>
  <rect x="150" y="262" width="100" height="8" rx="4" fill="#1E293B"/><rect x="150" y="262" width="74" height="8" rx="4" fill="#22C55E"/>
  ${bolt(108, 136, 0.5, '#22C55E')}`;
}

export function chassis(color = '#334155') {
  return `${shadow(205, 316, 150, 10)}
  <g stroke="${color}" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M80 240 L200 250 L280 140"/><path d="M100 190 L220 200 L200 250"/><path d="M80 240 L100 190"/><path d="M220 200 L268 150"/>
  <path d="M280 140 L300 270"/></g>
  <circle cx="280" cy="140" r="14" fill="#94A3B8"/><circle cx="200" cy="250" r="12" fill="#94A3B8"/>
  <circle cx="110" cy="272" r="40" fill="none" stroke="#CBD5E1" stroke-width="8" stroke-dasharray="10 8"/><circle cx="300" cy="272" r="40" fill="none" stroke="#CBD5E1" stroke-width="8" stroke-dasharray="10 8"/>`;
}

export function helmet(color = '#FF5100') {
  const g = uid('hl');
  return `<defs>${grad(g, shade(color, 0.25), shade(color, -0.2))}</defs>
  ${shadow(200, 312, 120, 10)}
  <path d="M88 236 C80 150 140 84 220 86 C290 88 330 150 324 224 L320 270 L200 284 C150 286 110 276 92 262 Z" fill="url(#${g})"/>
  <path d="M190 150 C250 140 314 160 322 214 L318 246 L200 250 C186 220 180 180 190 150 Z" fill="#0F172A"/>
  <path d="M206 162 C250 156 296 170 306 204" stroke="#fff" stroke-opacity=".35" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path d="M110 150 C140 110 180 98 220 98" stroke="#fff" stroke-opacity=".4" stroke-width="8" fill="none" stroke-linecap="round"/>
  <path d="M100 248 C140 262 180 264 200 262" stroke="#0F172A" stroke-width="10" stroke-linecap="round" fill="none"/>`;
}

export function phoneHolder(color = '#0F172A') {
  return `${shadow(200, 318, 100, 9)}
  <rect x="186" y="248" width="28" height="60" rx="6" fill="#475569"/><circle cx="200" cy="246" r="20" fill="#334155"/>
  <rect x="130" y="70" width="140" height="196" rx="20" fill="${color}"/>
  <rect x="142" y="84" width="116" height="168" rx="12" fill="#1643D8"/>
  <path d="M152 210 L180 170 L204 196 L226 150 L248 186" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>
  <circle cx="226" cy="118" r="14" fill="#FF5100"/>
  <rect x="116" y="150" width="20" height="60" rx="6" fill="#334155"/><rect x="264" y="150" width="20" height="60" rx="6" fill="#334155"/>`;
}

export function seatCover(color = '#7C2D12') {
  return `${shadow(205, 300, 150, 10)}
  <path d="M60 230 C60 190 100 170 160 168 L300 160 C340 158 360 180 350 206 C340 230 300 246 240 250 L100 256 C76 256 60 248 60 230 Z" fill="${color}"/>
  <path d="M80 222 C90 196 130 186 170 186 L296 178 C326 178 338 194 330 206" stroke="#FDE68A" stroke-width="3" stroke-dasharray="8 6" fill="none" opacity=".8"/>
  ${[120, 170, 220, 270].map((x) => `<path d="M${x} 176 L${x - 6} 246" stroke="${shade(color, -0.3)}" stroke-width="4"/>`).join('')}
  <path d="M90 252 L320 238 L316 262 L100 274 Z" fill="${shade(color, -0.35)}"/>`;
}

export function ckdContainer(color = '#1643D8') {
  const ribs = Array.from({ length: 11 }, (_, i) => `<rect x="${120 + i * 18}" y="${132 - i * 3.2}" width="7" height="150" fill="#000" opacity=".12" transform="skewY(0)"/>`).join('');
  return `${shadow(205, 318, 165, 12)}
  <polygon points="40,150 120,128 340,96 270,120" fill="${shade(color, 0.3)}"/>
  <polygon points="40,150 120,128 120,286 40,300" fill="${shade(color, -0.25)}"/>
  <polygon points="120,128 340,96 340,252 120,286" fill="${color}"/>
  ${ribs}
  <rect x="56" y="170" width="6" height="110" fill="#0F172A" opacity=".35"/><rect x="88" y="164" width="6" height="110" fill="#0F172A" opacity=".35"/>
  <polygon points="168,170 300,150 300,200 168,220" fill="#fff"/>
  <text x="234" y="198" font-family="Arial,sans-serif" font-size="30" font-weight="800" fill="#06276F" text-anchor="middle" transform="rotate(-8.5 234 190)">CKD</text>
  ${bolt(268, 214, 0.7, '#FF5100')}`;
}

export function toolkit(color = '#FF5100') {
  return `${shadow(200, 316, 140, 10)}
  <rect x="170" y="110" width="60" height="30" rx="8" fill="none" stroke="#334155" stroke-width="10"/>
  <rect x="80" y="136" width="240" height="170" rx="18" fill="${color}"/>
  <rect x="80" y="190" width="240" height="14" fill="#000" opacity=".15"/>
  <rect x="180" y="182" width="40" height="30" rx="6" fill="#F8FAFC"/>
  <path d="M120 250 L170 250 M130 270 L190 270" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/>`;
}

/** Registry used by the asset generator and seed data. */
export const ART = {
  scooter, motorcycle, erickshaw, loader, cargo3w, batteryPack, leadBattery, cells, bms, acCharger, dcCharger,
  portableCharger, connectorGun, swapStation, hubMotor, controller, tyre, headlight, brakeDisc, shockAbsorber,
  instrumentCluster, chassis, helmet, phoneHolder, seatCover, ckdContainer, toolkit,
};
