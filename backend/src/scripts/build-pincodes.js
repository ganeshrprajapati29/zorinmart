/**
 * Builds src/data/india-pincodes.json.gz — the all-India PIN code directory used by /geo/* endpoints.
 *
 * Source: India Post "All India Pincode Directory" (via the MIT-licensed `indian-pincodes` npm data file,
 * data/pincodes.json — 154,874 post offices, 19,159 PIN codes).
 *
 *   node src/scripts/build-pincodes.js <path/to/pincodes.json>
 *
 * Output shape: { v, source, states: [canonical names], pins: { "110001": [stateIndex, district, [areas...]] } }
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MAJOR_CITIES } from '../data/majorCities.js';

const input = process.argv[2];
if (!input) {
  console.error('Usage: node src/scripts/build-pincodes.js <pincodes.json>');
  process.exit(1);
}

const STATES = Object.keys(MAJOR_CITIES);
const ALIASES = {
  'Andaman & Nicobar': 'Andaman and Nicobar Islands',
  Chattisgarh: 'Chhattisgarh',
  'Dadra & Nagar Haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'Daman & Diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'Jammu & Kashmir': 'Jammu and Kashmir',
  Pondicherry: 'Puducherry',
};
const LADAKH = new Set(['leh', 'kargil']);

const clean = (s) => String(s ?? '')
  .replace(/[;`[\]"]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const rows = JSON.parse(readFileSync(input, 'utf8'));
const pins = {};
const unknown = new Set();
for (const r of rows) {
  const pin = String(r.pincode);
  if (!/^[1-9]\d{5}$/.test(pin)) continue;
  const district = clean(r.district);
  let state = ALIASES[r.state] || r.state;
  if (LADAKH.has(district.toLowerCase())) state = 'Ladakh';
  const idx = STATES.indexOf(state);
  if (idx < 0) { unknown.add(r.state); continue; }
  const area = clean(r.name);
  const entry = (pins[pin] ??= [idx, district, []]);
  if (area && !entry[2].includes(area)) entry[2].push(area);
}
if (unknown.size) {
  console.error('Unmapped states:', [...unknown]);
  process.exit(1);
}
for (const e of Object.values(pins)) e[2].sort((a, b) => a.localeCompare(b));

const out = { v: 1, source: 'India Post All India Pincode Directory', states: STATES, pins };
const target = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/india-pincodes.json.gz');
const buf = gzipSync(JSON.stringify(out), { level: 9 });
writeFileSync(target, buf);
console.log(`PIN codes: ${Object.keys(pins).length}, areas: ${Object.values(pins).reduce((n, e) => n + e[2].length, 0)}, file: ${(buf.length / 1024).toFixed(0)} KB`);
