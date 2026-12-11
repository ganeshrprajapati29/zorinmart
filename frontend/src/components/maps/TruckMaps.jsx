import { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { get } from '@/lib/apiClient';
import { cn, formatDate, formatPrice } from '@/lib/formatters';

/** OpenStreetMap tiles (free, attribution required). */
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
const INDIA = [22.6, 79.5];

// Plain SVG markers: no image files to bundle, crisp on every screen.
const truckSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';
const bubble = (bg, inner, size = 34) => L.divIcon({
  className: '',
  html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};display:grid;place-items:center;border:3px solid #fff;box-shadow:0 2px 8px rgba(2,18,53,.35)">${inner}</div>`,
  iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2],
});
const TRUCK_ICON = bubble('#F57300', truckSvg);
const PIN_ICON = L.divIcon({
  className: '',
  html: '<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 24 31"><path d="M12 0C5.4 0 0 5.2 0 11.7 0 20.4 12 31 12 31s12-10.6 12-19.3C24 5.2 18.6 0 12 0z" fill="#EE5A12"/><circle cx="12" cy="11.5" r="4.6" fill="#fff"/></svg>',
  iconSize: [34, 44], iconAnchor: [17, 44],
});
const GHOST_ICON = bubble('#94a3b8', truckSvg, 30);
const ME_ICON = bubble('#0A47C2', '<div style="width:8px;height:8px;border-radius:9999px;background:#fff"></div>', 22);

const route = (t) => `${[t.from?.city, t.from?.state].filter(Boolean).join(', ')} → ${[t.to?.city, t.to?.state].filter(Boolean).join(', ')}`;
const where = (a = {}) => [a.line, a.city, a.state, a.pincode].filter(Boolean).join(', ');

/** Keeps the view on the markers when they change; fixes the size when the map appears in a modal. */
function Fit({ points, center, radiusKm }) {
  const map = useMap();
  const key = JSON.stringify([points, center, radiusKm]);
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      if (center && radiusKm) { map.fitBounds(L.latLng(center.lat, center.lng).toBounds(radiusKm * 2000), { padding: [16, 16] }); return; }
      if (points.length === 1) { map.setView(points[0], 11); return; }
      if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 12 });
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-fit only when the data changes
  }, [key]);
  return null;
}

function MapFrame({ height = 420, className, children, center = INDIA, zoom = 5 }) {
  return (
    // isolate: Leaflet panes use z-index 400+; keep them under the site header and modals.
    <div className={cn('isolate overflow-hidden rounded-xl border border-line bg-gray-100', className)} style={{ height }}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} className="size-full" attributionControl>
        <TileLayer url={TILES} attribution={ATTRIBUTION} maxZoom={19} />
        {children}
      </MapContainer>
    </div>
  );
}

/**
 * All trucks with a location on OpenStreetMap. Each marker opens the truck's details and, when
 * `onBook` is given, a Book button. `near` draws the search circle and a "you are here" dot.
 */
export function TruckMap({ trucks = [], onBook, near, radiusKm, height = 420, className, emptyText = 'No trucks on the map for this search.' }) {
  const placed = useMemo(() => trucks.filter((t) => t.location), [trucks]);
  const points = placed.map((t) => [t.location.lat, t.location.lng]);
  return (
    <div className={cn('relative', className)}>
      <MapFrame height={height}>
        <Fit points={points} center={near} radiusKm={near ? radiusKm : null} />
        {near && <><Circle center={[near.lat, near.lng]} radius={radiusKm * 1000} pathOptions={{ color: '#0A47C2', weight: 1.5, fillOpacity: 0.06 }} /><Marker position={[near.lat, near.lng]} icon={ME_ICON}><Popup>{near.label || 'Your location'}</Popup></Marker></>}
        {placed.map((t) => (
          <Marker key={t.id} position={[t.location.lat, t.location.lng]} icon={TRUCK_ICON} title={t.truckNumber}>
            <Popup minWidth={230}>
              {/* Leaflet stops click propagation inside popups, so React onClick never fires there: native handler. */}
              <div className="space-y-1 text-[13px] leading-snug">
                <p className="font-bold text-navy-800">{t.truckNumber}{t.vehicleModel ? ` · ${t.vehicleModel}` : ''}</p>
                <p className="font-semibold">{route(t)}</p>
                {where(t.address) && <p className="text-gray-600">Truck now at: {where(t.address)}</p>}
                <p>{t.capacity} {t.capacityUnit} · {t.vehicleTypes?.join(', ')}</p>
                <p>Available {formatDate(t.availableDate)}{t.distanceKm != null ? ` · ${t.distanceKm} km away` : ''}</p>
                <p className="font-bold text-cta">{formatPrice(t.rateMinor)} {t.rateType === 'fixed' ? 'whole trip' : '/ km'}</p>
                {t.transporter && <p className="text-xs text-gray-500">{t.transporter.name}{t.transporter.verified ? ' · Verified' : ''}</p>}
                {t.location.source === 'address' && <p className="text-[11px] text-gray-500">Location from the address (approximate)</p>}
                {onBook && <button type="button" ref={(el) => { if (el) el.onclick = () => onBook(t); }} className="mt-1 w-full rounded-lg bg-cta px-3 py-1.5 text-sm font-bold text-white hover:bg-cta-600">Book this truck</button>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapFrame>
      {!placed.length && <p className="pointer-events-none absolute inset-x-0 top-3 z-[500] mx-auto w-fit rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-gray-700 shadow">{emptyText}</p>}
    </div>
  );
}

function ClickToPlace({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}
function FlyTo({ point }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => { map.invalidateSize(); if (point) map.setView([point.lat, point.lng], Math.max(map.getZoom(), 14)); }, 150);
    return () => clearTimeout(t);
  }, [map, point]);
  return null;
}
const round = (p) => ({ lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) });

/**
 * Seller: put the truck on the map. Click the map or drag the pin, search a place, or use the
 * phone's GPS. Picking a point fills the address (city / state / pincode) from OpenStreetMap.
 * `fallback` is the point found from the address when there is no pin yet.
 */
export function LocationPicker({ value, onChange, onAddress, addressText, fallback, height = 300 }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const markerRef = useRef(null);

  const fillAddress = async (p) => {
    try { const place = await get('/geo/reverse', p); if (place) onAddress?.(place); } catch { /* address stays as typed */ }
  };
  const pick = (p, { fill = true } = {}) => {
    const point = round(p);
    onChange(point); setResults([]); setMsg('');
    if (fill) fillAddress(point);
  };
  const find = async (text) => {
    const q = (text || '').trim();
    if (q.length < 3) { setMsg('Type at least 3 letters of the place or address.'); return; }
    setBusy('find'); setMsg('');
    try {
      const rows = await get('/geo/places', { q });
      if (!rows.length) setMsg('Place not found on the map. Try the city or pincode, or click on the map.');
      else if (rows.length === 1) pick(rows[0], { fill: false });
      else setResults(rows);
    } catch (e) { setMsg(e.message || 'Map search failed, try again.'); } finally { setBusy(''); }
  };
  const useGps = () => {
    if (!navigator.geolocation) { setMsg('This browser cannot share its location.'); return; }
    setBusy('gps'); setMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setBusy(''); pick({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
      (err) => { setBusy(''); setMsg(err.code === 1 ? 'Location permission denied. Allow location access or place the pin on the map.' : 'Could not get your location. Place the pin on the map.'); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };
  const shown = value || null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <div className="flex min-w-[220px] flex-1 gap-1">
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); find(query); } }} placeholder="Search place, area or pincode" className="h-9 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm" aria-label="Search a place on the map" />
          <Button type="button" size="sm" variant="outline" onClick={() => find(query)} loading={busy === 'find'} aria-label="Search on map"><Search className="size-4" /></Button>
        </div>
        {addressText && <Button type="button" size="sm" variant="outline" onClick={() => find(addressText)} disabled={!!busy}><MapPin className="size-4" /> Find address on map</Button>}
        <Button type="button" size="sm" variant="outline" onClick={useGps} disabled={!!busy}>{busy === 'gps' ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />} Use my current location</Button>
        {value && <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}><X className="size-4" /> Remove pin</Button>}
      </div>
      {results.length > 1 && (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white text-sm">
          {results.map((r, i) => <li key={i}><button type="button" className="w-full px-3 py-2 text-left hover:bg-navy-50" onClick={() => pick(r, { fill: false })}>{r.label}</button></li>)}
        </ul>
      )}
      {msg && <p role="alert" className="text-xs text-red-600">{msg}</p>}
      <MapFrame height={height} center={shown ? [shown.lat, shown.lng] : fallback ? [fallback.lat, fallback.lng] : INDIA} zoom={shown || fallback ? 13 : 5}>
        <ClickToPlace onPick={(p) => pick(p)} />
        <FlyTo point={shown} />
        {shown ? (
          <Marker position={[shown.lat, shown.lng]} icon={PIN_ICON} draggable ref={markerRef} eventHandlers={{ dragend: () => { const m = markerRef.current; if (m) pick(m.getLatLng()); } }} />
        ) : fallback ? <Marker position={[fallback.lat, fallback.lng]} icon={GHOST_ICON} /> : null}
      </MapFrame>
      <p className="flex items-start gap-1 text-xs text-muted"><Crosshair className="mt-0.5 size-3.5 shrink-0" />
        {shown ? `Pin at ${shown.lat.toFixed(5)}, ${shown.lng.toFixed(5)} — drag it or click the map to move. Buyers see the truck here.` : fallback ? 'Grey marker: placed from the address (approximate). Click the map to put the exact pin.' : 'Click the map where the truck stands, or use the buttons above. Without a pin we place it from the address.'}
      </p>
    </div>
  );
}
