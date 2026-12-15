// Stand-in answers for the seven public services the app calls, shared by the smoke test (scripts/smoke.mjs) and
// the end-to-end tests (e2e/). Tests never contact the real services. The air answers are saved Open-Meteo answers
// (tests/fixtures/air-*.json) moved to today: New Delhi for places north of the equator, Sydney for the south.
// They are test data, not live readings.
import { readFileSync } from 'node:fs';

export const STUBBED = ['air-quality-api.open-meteo.com', 'geocoding-api.open-meteo.com', 'nominatim.openstreetmap.org',
  'overpass-api.de', 'overpass.private.coffee', 'overpass.kumi.systems', 'server.arcgisonline.com'];

/** A saved answer with every time moved by whole days so its current hour is today. */
function today(file) {
  const text = readFileSync(new URL(`../tests/fixtures/${file}`, import.meta.url), 'utf8');
  const shift = Math.round((Date.now() - Date.parse(JSON.parse(text).current.time + 'Z')) / 864e5) * 864e5;
  return text.replace(/"(\d{4}-\d\d-\d\dT\d\d:\d\d)"/g, (_, t) => `"${new Date(Date.parse(t + 'Z') + shift).toISOString().slice(0, 16)}"`);
}
export const AIR = { delhi: today('air-new-delhi.json'), sydney: today('air-sydney.json') };

/** The same answer with every pollutant at 0, as the model sometimes returns when its data is missing. */
export const zeroed = json => {
  const a = JSON.parse(json);
  for (const k of Object.keys(a.current)) if (!['time', 'interval'].includes(k)) a.current[k] = 0;
  for (const k of Object.keys(a.hourly)) if (k !== 'time') a.hourly[k] = a.hourly[k].map(v => (v == null ? v : 0));
  return JSON.stringify(a);
};

/** Place-name search answers (Open-Meteo Geocoding shape), by the lower-case start of the query. */
export const PLACES = {
  porto: { name: 'Porto', latitude: 41.14961, longitude: -8.61099, admin1: 'Porto', country: 'Portugal' },
  hobart: { name: 'Hobart', latitude: -42.87936, longitude: 147.32941, admin1: 'Tasmania', country: 'Australia' },
};

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

/**
 * The answer for one request: `{ type, body }` with the body as a Buffer. `air` picks the air answer for a
 * latitude (default: New Delhi north of the equator, Sydney south of it); `image` is the Esri picture to send.
 */
export function stub(url, postData = '', { air = lat => (lat < 0 ? AIR.sydney : AIR.delhi), image = PNG } = {}) {
  const u = new URL(url);
  const json = body => ({ type: 'application/json', body: Buffer.from(body) });
  if (u.host === 'server.arcgisonline.com') return { type: image === PNG ? 'image/png' : 'image/jpeg', body: image };
  if (u.host === 'air-quality-api.open-meteo.com') {
    const lats = (u.searchParams.get('latitude') ?? '').split(',').map(Number);
    return json(lats.length > 1 ? `[${lats.map(air).join(',')}]` : air(lats[0]));
  }
  if (u.host === 'geocoding-api.open-meteo.com') {
    const q = (u.searchParams.get('name') ?? '').toLowerCase();
    const hit = q && Object.entries(PLACES).find(([k]) => k.startsWith(q) || q.startsWith(k));
    return json(JSON.stringify({ results: hit ? [hit[1]] : [] }));
  }
  if (u.host === 'nominatim.openstreetmap.org') return json(u.pathname.includes('reverse') ? '{"error":"Unable to geocode"}' : '[]');
  // Overpass: a hospital and a park a little way from the point asked about.
  const m = decodeURIComponent(postData.replace(/\+/g, ' ')).match(/around:\d+,(-?[\d.]+),(-?[\d.]+)/);
  if (!m) return json('{"elements":[]}');
  const [lat, lng] = [+m[1], +m[2]];
  return json(JSON.stringify({ elements: [
    { type: 'node', lat: lat + 0.01, lon: lng + 0.004, tags: { amenity: 'hospital', name: 'Example General Hospital' } },
    { type: 'way', center: { lat: lat - 0.006, lon: lng - 0.008 }, tags: { leisure: 'park', name: 'Example Riverside Park' } },
  ] }));
}
