/** All-India states, cities and PIN codes (India Post directory, built by src/scripts/build-pincodes.js). */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MAJOR_CITIES } from '../data/majorCities.js';
import { ApiError } from '../utils/ApiError.js';

export const STATE_NAMES = Object.keys(MAJOR_CITIES);
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/india-pincodes.json.gz');

let db = null;
const fold = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Loads the directory once and builds the per-state city list and a flat search index. */
function load() {
  if (db) return db;
  const raw = JSON.parse(gunzipSync(readFileSync(FILE)).toString('utf8'));
  const cities = Object.fromEntries(STATE_NAMES.map((s) => [s, new Map()]));
  const index = [];
  for (const [pin, [si, district, areas]] of Object.entries(raw.pins)) {
    const state = raw.states[si];
    const list = cities[state];
    if (district && !list.has(fold(district))) list.set(fold(district), district);
    for (const area of areas) index.push({ key: fold(area), area, pincode: pin, district, state });
  }
  const cityLists = {};
  for (const state of STATE_NAMES) {
    const major = MAJOR_CITIES[state] || [];
    const seen = new Set(major.map(fold));
    const rest = [...cities[state].values()].filter((c) => !seen.has(fold(c))).sort((a, b) => a.localeCompare(b));
    cityLists[state] = [...major, ...rest];
  }
  db = { pins: raw.pins, states: raw.states, cityLists, index };
  return db;
}

export const canonicalState = (name) => STATE_NAMES.find((s) => fold(s) === fold(name)) || null;

/** Major cities first, then every district of the state, alphabetically. */
export function citiesOf(state) {
  const s = canonicalState(state);
  return s ? load().cityLists[s] : [];
}

export function lookupPincode(pincode) {
  const pin = String(pincode || '').trim();
  if (!/^[1-9]\d{5}$/.test(pin)) return null;
  const hit = load().pins[pin];
  if (!hit) return null;
  const [si, district, areas] = hit;
  return { pincode: pin, state: load().states[si], district, city: district, areas };
}

/** Locality / town / district search (min 2 chars), optionally inside one state. */
export function searchPlaces(q, state, limit = 20) {
  const term = fold(q);
  if (term.length < 2) return [];
  const s = state ? canonicalState(state) : null;
  const { index, cityLists } = load();
  const out = [];
  const seen = new Set();
  const push = (item) => {
    const k = `${item.name}|${item.district}|${item.state}`;
    if (!seen.has(k) && out.length < limit) { seen.add(k); out.push(item); }
  };
  for (const st of s ? [s] : STATE_NAMES) {
    for (const c of cityLists[st]) if (fold(c).startsWith(term)) push({ name: c, district: c, state: st, pincode: null, kind: 'city' });
  }
  for (const pass of [(k) => k.startsWith(term), (k) => k.includes(term)]) {
    for (const r of index) {
      if (out.length >= limit) break;
      if ((!s || r.state === s) && pass(r.key)) push({ name: r.area, district: r.district, state: r.state, pincode: r.pincode, kind: 'area' });
    }
  }
  return out;
}


/** Validates an optional PIN against its state; returns the PIN (or undefined) or throws a 400. */
export function checkPincode(pincode, state, label = '') {
  if (!pincode) return undefined;
  const hit = lookupPincode(pincode);
  const prefix = label ? `${label} PIN code` : 'PIN code';
  if (!hit) throw ApiError.badRequest(`${prefix} ${pincode} was not found`);
  if (state && hit.state !== canonicalState(state)) throw ApiError.badRequest(`${prefix} ${pincode} belongs to ${hit.state}, not ${state}`);
  return hit.pincode;
}
