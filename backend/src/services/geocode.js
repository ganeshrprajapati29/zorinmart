import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * OpenStreetMap geocoding (Nominatim) for truck locations.
 * Nominatim's usage policy: identify the app, at most 1 request per second, cache results, no
 * autocomplete. All calls go through this module: a queue keeps 1.1 s between requests and
 * answers are cached for a week. Tests never reach the network (see setGeocoder).
 */
const ENDPOINT = 'https://nominatim.openstreetmap.org';
const UA = 'ZorinMart/1.0 (+https://zorinmart.in)';
const TTL = 7 * 24 * 3600_000;
const cache = new Map();
let chain = Promise.resolve();
let lastAt = 0;

/** India, generously: lat 6–38, lng 68–98. */
export const inIndia = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98;

async function fetchJson(path) {
  const run = async () => {
    const wait = lastAt + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    const res = await fetch(`${ENDPOINT}${path}`, { headers: { 'user-agent': UA, 'accept-language': 'en' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Nominatim ${res.status}`);
    return res.json();
  };
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}

async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = await fn();
  if (cache.size > 2000) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), value });
  return value;
}

const placeOf = (a = {}) => ({
  city: a.city || a.town || a.village || a.suburb || a.city_district || a.county || a.state_district || '',
  state: a.state || '',
  pincode: /^\d{6}$/.test(a.postcode || '') ? a.postcode : '',
});
const toPlace = (r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon), ...placeOf(r.address) });

let override = null;
/** Tests: replace the network geocoder ({ search, reverse }); pass null to restore. */
export const setGeocoder = (g) => { override = g; };

/** Places in India matching free text (max 5). */
export async function searchPlaces(q) {
  const text = String(q || '').trim().slice(0, 200);
  if (text.length < 3) return [];
  if (override) return override.search(text);
  if (env.isTest) return [];
  return cached(`s:${text.toLowerCase()}`, async () => {
    const rows = await fetchJson(`/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=in&q=${encodeURIComponent(text)}`);
    return rows.map(toPlace).filter((r) => inIndia(r.lat, r.lng));
  });
}

/** Address for a point (used when a seller drops the pin or shares their location). */
export async function reversePlace(lat, lng) {
  if (override) return override.reverse(lat, lng);
  if (env.isTest) return null;
  const key = `r:${lat.toFixed(4)},${lng.toFixed(4)}`;
  return cached(key, async () => {
    const r = await fetchJson(`/reverse?format=jsonv2&addressdetails=1&zoom=16&lat=${lat}&lon=${lng}`);
    if (!r || r.error) return null;
    const a = r.address || {};
    return { label: r.display_name, line: [a.road, a.neighbourhood || a.suburb].filter(Boolean).join(', '), ...placeOf(a) };
  });
}

/**
 * Best point for a truck without a pin: its address (line → pincode → city), else where its route
 * starts. Returns { lat, lng, source } or null. Never throws (geocoding is best-effort).
 */
export async function locateTruck({ address = {}, from = {} }) {
  const a = address || {};
  const tries = [
    [a.line, a.city, a.state, a.pincode].filter(Boolean).join(', '),
    a.pincode ? `${a.pincode}, ${a.state || 'India'}` : '',
    [a.city, a.state].filter(Boolean).join(', '),
    [from?.city, from?.state !== 'PAN India' ? from?.state : ''].filter(Boolean).join(', '),
  ].filter((t, i, arr) => t && t.length >= 3 && arr.indexOf(t) === i);
  const started = Date.now();
  for (const t of tries) {
    if (Date.now() - started > 9000) break; // keep saving a truck fast even when the map service is slow
    try {
      const [hit] = await searchPlaces(t);
      if (hit) return { lat: hit.lat, lng: hit.lng, source: 'address' };
    } catch (err) {
      logger.warn({ err: err.message, q: t }, 'geocode failed'); // try the next, coarser query
    }
  }
  return null;
}

/** Great-circle distance in km. */
export function distanceKm(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
