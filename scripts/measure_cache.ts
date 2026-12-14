// Runs one fixed browsing session against the app's own data functions and counts the requests that reach the
// public services, with the time each step takes. Run it on two commits to compare (same steps, real network):
//   npx vite-node scripts/measure_cache.ts [label]
// Polite by design: one session, Nominatim stays on its 1 request per second queue, Overpass is asked once.
// Writes docs/reports/cache-<label>.json.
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

// Scripts are not browsers: say who we are, without personal details, as the OpenStreetMap policies ask.
const UA = 'GeoTrace-AI-measure/2.2 (+https://github.com/nikshith-nooka/GeoTrace-AI)';
const realFetch = globalThis.fetch;
const log: { host: string; ms: number }[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = String(input);
  const t = performance.now();
  try {
    return await realFetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), 'User-Agent': UA } });
  } finally {
    log.push({ host: new URL(url).host, ms: performance.now() - t });
  }
}) as typeof fetch;

const air = await import('../services/airData');
const geo = await import('../services/geoService');

const HOME = { lat: 51.5072, lng: -0.1276 };
const SAVED = [{ lat: 48.8566, lng: 2.3522 }, { lat: 52.52, lng: 13.405 }, { lat: 40.7128, lng: -74.006 }];
const OPEN = { name: 'Paris, France', lat: 48.8566, lng: 2.3522 };
const { dotCities } = await import('../data/cities');

const steps: [string, () => Promise<unknown>][] = [
  ['dashboard: home air and saved places', () => Promise.all([air.fetchAir(HOME.lat, HOME.lng), air.currentAqiMany(SAVED)])],
  ['search: world list', () => air.currentAqiMany(dotCities)],
  ['search: typing "par"', async () => { for (const q of ['pa', 'par', 'pari', 'paris']) await air.suggestPlaces(q); }],
  ['map: open Paris', () => geo.analyzeLocationByCoordinates(OPEN.lat, OPEN.lng, 'English', OPEN.name)],
  ['map: nearby places for Paris', () => geo.nearbyFacilities(OPEN.lat, OPEN.lng).catch(() => null)],
  ['map: tap a spot (place name)', () => geo.analyzeLocationByCoordinates(48.86, 2.34, 'English')],
  ['data: home 30 days', () => air.fetchAir(HOME.lat, HOME.lng, 30)],
  ['dashboard again, two parts asking at once', () => Promise.all([air.fetchAir(HOME.lat, HOME.lng), air.fetchAir(HOME.lat, HOME.lng), air.currentAqiMany(SAVED)])],
  ['map again: world dots and Paris', () => Promise.all([air.currentAqiMany(dotCities), geo.analyzeLocationByCoordinates(OPEN.lat, OPEN.lng, 'English', OPEN.name)])],
  ['search again: typing "par"', async () => { for (const q of ['pa', 'par', 'pari', 'paris']) await air.suggestPlaces(q); }],
  ['data again: home 30 days', () => air.fetchAir(HOME.lat, HOME.lng, 30)],
];

const rows = [];
const t0 = performance.now();
for (const [name, run] of steps) {
  const before = log.length, t = performance.now();
  await run();
  rows.push({ step: name, requests: log.length - before, ms: Math.round(performance.now() - t) });
}
const byHost: Record<string, number> = {};
for (const l of log) byHost[l.host] = (byHost[l.host] ?? 0) + 1;
const report = {
  label: process.argv[2] ?? 'run', date: new Date().toISOString(),
  total: { requests: log.length, ms: Math.round(performance.now() - t0) }, byHost, steps: rows,
};
mkdirSync(resolve(import.meta.dirname, '../docs/reports'), { recursive: true });
writeFileSync(resolve(import.meta.dirname, `../docs/reports/cache-${report.label}.json`), JSON.stringify(report, null, 1) + '\n');
console.table(rows);
console.log(report.total, byHost);
