// How often do nearby hospitals, clinics and parks load? Runs the app's own nearbyPlaces() (three Overpass servers,
// a second round after a pause, then Nominatim) once for each of 20 fixed cities, one city at a time with a pause
// in between, and records which source answered. Run it sparingly: it asks the free public servers for real.
// Usage: npx vite-node scripts/places_check.ts   -> docs/reports/places.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};

const UA = 'GeoTrace-AI-places-check/2.2 (+https://github.com/nikshith-nooka/GeoTrace-AI)';
const realFetch = globalThis.fetch;
let calls: { host: string; status: number | string }[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const host = new URL(String(input)).host;
  try {
    const res = await realFetch(String(input), { ...init, headers: { ...(init.headers as Record<string, string>), 'User-Agent': UA } });
    calls.push({ host, status: res.status });
    return res;
  } catch (e) {
    calls.push({ host, status: (e as Error).name });
    throw e;
  }
}) as typeof fetch;

const { nearbyPlaces } = await import('../services/airData');

const CITIES: [string, number, number][] = [
  ['New Delhi', 28.6139, 77.209], ['Mumbai', 19.076, 72.8777], ['Beijing', 39.9042, 116.4074], ['Tokyo', 35.6762, 139.6503],
  ['Jakarta', -6.2088, 106.8456], ['Sydney', -33.8688, 151.2093], ['Cairo', 30.0444, 31.2357], ['Lagos', 6.5244, 3.3792],
  ['Nairobi', -1.2921, 36.8219], ['Johannesburg', -26.2041, 28.0473], ['London', 51.5072, -0.1276], ['Paris', 48.8566, 2.3522],
  ['Berlin', 52.52, 13.405], ['Moscow', 55.7558, 37.6173], ['Istanbul', 41.0082, 28.9784], ['New York', 40.7128, -74.006],
  ['Mexico City', 19.4326, -99.1332], ['Sao Paulo', -23.5505, -46.6333], ['Lima', -12.0464, -77.0428], ['Los Angeles', 34.0522, -118.2437],
];

const rows = [];
for (const [name, lat, lng] of CITIES) {
  calls = [];
  const t = performance.now();
  let source = 'failed', found = 0;
  try {
    const r = await nearbyPlaces(lat, lng);
    source = r.source; found = r.places.length;
  } catch { /* counted as failed */ }
  const firstServerOk = calls[0]?.host === 'overpass-api.de' && calls[0].status === 200 && source === 'overpass' && calls.length === 1;
  rows.push({ city: name, source, found, firstServerOk, ms: Math.round(performance.now() - t), calls });
  console.log(name.padEnd(14), source.padEnd(10), String(found).padStart(3), `${Math.round(performance.now() - t)} ms`, calls.map(c => `${c.host.split('.')[0]}:${c.status}`).join(' '));
  await new Promise(r => setTimeout(r, 3000)); // be polite between cities
}

const n = rows.length;
const count = (f: (r: typeof rows[number]) => boolean) => rows.filter(f).length;
const summary = {
  cities: n,
  loaded: count(r => r.source !== 'failed'),
  overpass: count(r => r.source === 'overpass'),
  overpass_first_server: count(r => r.firstServerOk),
  nominatim_fallback: count(r => r.source === 'nominatim'),
  failed: count(r => r.source === 'failed'),
  with_places: count(r => r.found > 0),
  median_ms: rows.map(r => r.ms).sort((a, b) => a - b)[Math.floor(n / 2)],
  requests: rows.reduce((a, r) => a + r.calls.length, 0),
};
mkdirSync(resolve(import.meta.dirname, '../docs/reports'), { recursive: true });
writeFileSync(resolve(import.meta.dirname, '../docs/reports/places.json'), JSON.stringify({ date: new Date().toISOString(), summary, rows }, null, 1) + '\n');
console.log(summary);
