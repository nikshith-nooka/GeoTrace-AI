// Live data from free public services that need no key or account. Every call here needs internet; when it
// fails, the caller gets a NetworkError with a friendly message to show.
//   Air quality:   Open-Meteo Air Quality API (Copernicus CAMS model data), CC BY 4.0. Free for non-commercial use.
//   Place search:  Open-Meteo Geocoding API (GeoNames), CC BY 4.0; OpenStreetMap Nominatim as a fallback.
//   Place names:   OpenStreetMap Nominatim reverse geocoding, ODbL. At most 1 request per second, results cached.
//   Hospitals, clinics, parks: OpenStreetMap via the Overpass API, ODbL. Public Overpass servers are often busy, so
//                  results are cached for 7 days, three servers are tried in turn, the round is retried once after a
//                  pause, and Nominatim's search is the last fallback (see nearbyPlaces).
//   Satellite picture of a place: Esri World Imagery (the same imagery the globe uses when zoomed in).
// Every answer goes through one cache (http.ts) with limits that suit each source, so screens that ask for the same
// thing share one request, and a saved answer can be shown (marked as old) when the network is down.
// Identification: browsers do not let scripts set the User-Agent; Nominatim and Overpass identify browser apps by
// the Referer, so they get this site's origin only (never the page path, which can hold a place). Open-Meteo needs
// neither, so it gets no Referer. Node scripts set their own User-Agent (see scripts/).
import { cached, peek, POLICIES } from './http';
import { modelGap } from './aqi';

export class NetworkError extends Error {
  constructor(message = 'You seem to be offline. Live air data needs an internet connection; please try again when you are back online.') {
    super(message);
    this.name = 'NetworkError';
  }
}

// Location privacy: services get coordinates only as precise as they need. Air data: 2 decimals (about 1 km);
// place names, nearby places and the satellite picture: 3 decimals (about 100 m). See docs/security.md.
const round3 = (v: number) => Math.round(v * 1000) / 1000;

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const ORIGIN_ONLY: RequestInit = { referrerPolicy: 'strict-origin-when-cross-origin' };

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ---------- Resilience: timeouts, one retry with backoff, and a circuit breaker per service ----------
// Every request has a time limit. A request that times out, cannot connect, or gets 429 or a 5xx answer is tried
// once more after a pause (the pause doubles each time, with some randomness so many tabs do not retry together).
// Other answers (404, 400) are not retried. When one service fails 3 times in a row, the app stops asking it for a
// minute and says so, instead of making people wait for more timeouts; saved answers are still shown (http.ts).

export const RETRY = { attempts: 2, baseMs: 600 };
const BREAKER = { failures: 3, coolMs: 60_000 };
const breakers = new Map<string, { fails: number; openUntil: number }>();

/** For tests: close every circuit breaker. */
export const resetBreakers = () => breakers.clear();

const SERVICE_NAMES: Record<string, string> = {
  'air-quality-api.open-meteo.com': 'The air quality service', 'geocoding-api.open-meteo.com': 'The place search service',
  'nominatim.openstreetmap.org': 'The OpenStreetMap place name service',
};
const serviceName = (host: string) => SERVICE_NAMES[host] ?? 'This map server';

/** Throws at once while a service's breaker is open; after the cool-down one request is let through to test it. */
function checkBreaker(host: string) {
  const b = breakers.get(host);
  if (b && b.openUntil > Date.now()) {
    throw new NetworkError(`${serviceName(host)} has not been answering, so GeoTrace is giving it a minute before asking again. Saved answers are shown where there are some.`);
  }
}
function recordResult(host: string, ok: boolean) {
  if (ok) { breakers.delete(host); return; }
  const b = breakers.get(host) ?? { fails: 0, openUntil: 0 };
  b.fails++;
  if (b.fails >= BREAKER.failures) { b.openUntil = Date.now() + BREAKER.coolMs; b.fails = BREAKER.failures - 1; } // after the cool-down, one more failure re-opens it
  breakers.set(host, b);
}

/** A failure worth trying again: no connection, a timeout, or the server says it is busy or broken. */
class Retryable extends NetworkError {}

async function getJSON<T>(url: string, init: RequestInit = {}, timeoutMs = 12000, minPauseMs = 0): Promise<T> {
  if (isOffline()) throw new NetworkError();
  const host = new URL(url).host;
  checkBreaker(host);
  for (let attempt = 0; ; attempt++) {
    try {
      const data = await getOnce<T>(url, init, timeoutMs);
      recordResult(host, true);
      return data;
    } catch (e) {
      if (!(e instanceof Retryable) || isOffline()) throw e;
      if (attempt + 1 >= RETRY.attempts) { recordResult(host, false); throw e; }
      await sleep(Math.max(minPauseMs, RETRY.baseMs * 2 ** attempt * (0.75 + Math.random() / 2)));
    }
  }
}

async function getOnce<T>(url: string, init: RequestInit, timeoutMs: number): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { referrerPolicy: 'no-referrer', ...init, signal: ctrl.signal });
    if (!res.ok) {
      const busy = `The live data service is busy right now (error ${res.status}). Please try again in a moment.`;
      throw res.status === 429 || res.status >= 500 ? new Retryable(busy) : new NetworkError(busy);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof NetworkError) throw e;
    if (isOffline()) throw new NetworkError();
    throw new Retryable('We could not reach the live data service. Please check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Air quality (Open-Meteo) ----------

export const CURRENT_VARS = ['us_aqi', 'pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide', 'sulphur_dioxide', 'carbon_monoxide'] as const;
const HOURLY_VARS = ['us_aqi', 'pm2_5', 'ozone', 'nitrogen_dioxide'] as const;

export interface AirData {
  current: Record<(typeof CURRENT_VARS)[number], number | null> & { time: string };
  hourly: { time: string[] } & Record<(typeof HOURLY_VARS)[number], (number | null)[]>;
  timezone: string;
}

/** When the answer was fetched, and whether it is an old saved copy shown because the network failed. */
export interface Freshness { fetchedAt: number; stale: boolean }

const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const NO_DATA = 'There is no air quality data for this spot right now. Please try a nearby place.';

/**
 * An hour where PM2.5, ozone and NO2 are all exactly 0 is missing data, not clean air (the same rule as aqi.modelGap).
 * Those hours become null here, so no forecast, daily average or 30-day score is ever built from them.
 */
export function dropEmptyHours(air: AirData): AirData {
  const h = air.hourly;
  h.time.forEach((_, i) => {
    if (h.pm2_5[i] === 0 && h.ozone[i] === 0 && h.nitrogen_dioxide[i] === 0) h.us_aqi[i] = h.pm2_5[i] = h.ozone[i] = h.nitrogen_dioxide[i] = null;
  });
  return air;
}

export async function fetchAir(lat: number, lng: number, pastDays = 0): Promise<AirData & Freshness> {
  const q = new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lng.toFixed(2), // about 1 km: the model's grid is 10 to 40 km, so nothing is lost
    current: CURRENT_VARS.join(','), hourly: HOURLY_VARS.join(','),
    timezone: 'auto', forecast_days: '2', past_days: String(pastDays),
  });
  const r = await cached(`air?${q}`, pastDays ? POLICIES.history : POLICIES.air, async () => {
    const air = await getJSON<AirData>(`${AIR_URL}?${q}`);
    if (!air.current || air.current.us_aqi == null) throw new NetworkError(NO_DATA);
    return dropEmptyHours(air);
  });
  return { ...r.data, fetchedAt: r.at, stale: r.stale };
}

/** Hourly US AQI (and the pollutants that reveal missing data) for many places in one request. */
export interface AirLite {
  current: { time: string; us_aqi: number | null; pm2_5: number | null; pm10: number | null; nitrogen_dioxide: number | null; ozone: number | null };
  hourly: { time: string[]; us_aqi: (number | null)[] };
  timezone: string;
}

/** One request for several places: the next two days, or with `pastDays` the history too. Order follows `points`. */
export async function fetchAirMany(points: { lat: number; lng: number }[], pastDays = 0): Promise<{ places: AirLite[] } & Freshness> {
  if (!points.length) return { places: [], fetchedAt: Date.now(), stale: false };
  const q = new URLSearchParams({
    latitude: points.map(p => p.lat.toFixed(2)).join(','), longitude: points.map(p => p.lng.toFixed(2)).join(','),
    current: 'us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone', hourly: 'us_aqi',
    timezone: 'auto', forecast_days: pastDays ? '1' : '2', past_days: String(pastDays),
  });
  const r = await cached(`airmany?${q}`, pastDays ? POLICIES.history : POLICIES.air, async () => {
    const res = await getJSON<AirLite | AirLite[]>(`${AIR_URL}?${q}`);
    const places = Array.isArray(res) ? res : [res];
    // Only the AQI is asked for here; an hourly AQI of exactly 0 needs every pollutant at 0, so it is missing data too.
    for (const p of places) if (p.hourly) p.hourly.us_aqi = p.hourly.us_aqi.map(v => v || null);
    return places;
  });
  return { places: r.data, fetchedAt: r.at, stale: r.stale };
}

// ---------- Place names and search ----------

// Usage policy: at most 1 request per second. Calls wait in one queue, so two lookups started together
// (a search and a place name, say) still go out at least 1.1 s apart; a retry also waits at least 1.1 s, and the
// next call in the queue counts from the last request actually sent.
let lastNominatim = 0;
let nominatimQueue: Promise<unknown> = Promise.resolve();
function nominatim<T>(path: string): Promise<T> {
  const run = nominatimQueue.then(async () => {
    const wait = lastNominatim + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastNominatim = Date.now();
    try {
      return await getJSON<T>(`https://nominatim.openstreetmap.org/${path}`, { ...ORIGIN_ONLY, headers: { 'Accept-Language': 'en' } }, 12000, 1100);
    } finally { lastNominatim = Date.now(); }
  });
  nominatimQueue = run.catch(() => undefined);
  return run;
}

export const formatCoords = (lat: number, lng: number) =>
  `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'E' : 'W'}`;

/** A readable name for a point, e.g. "Bandra West, Mumbai, India". Falls back to the coordinates (e.g. at sea). */
export async function placeName(lat: number, lng: number): Promise<string> {
  try {
    return (await cached(`name:${lat.toFixed(3)},${lng.toFixed(3)}`, POLICIES.names, () => lookUpName(lat, lng))).data;
  } catch (e) {
    if (isOffline()) throw e;
    return `Near ${formatCoords(lat, lng)}`; // name lookup failed but air data may still work; not cached
  }
}

async function lookUpName(lat: number, lng: number): Promise<string> {
  const r = await nominatim<{ address?: Record<string, string>; error?: string }>(
    `reverse?format=jsonv2&zoom=12&lat=${lat.toFixed(3)}&lon=${lng.toFixed(3)}`);
  if (r.address) {
    const a = r.address;
    const local = a.suburb || a.neighbourhood || a.city_district || a.village || a.town;
    const city = a.city || a.town || a.county || a.state_district;
    const parts = [local, city !== local ? city : undefined, a.state && a.state !== city ? a.state : undefined, a.country].filter(Boolean);
    if (parts.length) return parts.slice(0, 3).join(', ');
  } else if (r.error && !r.error.includes('Unable to geocode')) {
    return `Near ${formatCoords(lat, lng)}`;
  }
  return `Open water near ${formatCoords(lat, lng)}`;
}

/** Longest search text sent to a service; longer text is cut (no place name is this long). */
export const MAX_QUERY = 120;
const clean = (q: string) => q.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_QUERY);

/** "28.61, 77.21" typed as a search: read it directly, no network needed. */
export function parseCoords(q: string): { lat: number; lng: number } | null {
  if (q.length > MAX_QUERY) return null;
  const m = q.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

interface OMPlace { name: string; latitude: number; longitude: number; admin1?: string; country?: string }

const geocode = (name: string, count: number, timeoutMs?: number) =>
  cached(`geo:${count}:${name}`, POLICIES.geocode, () => getJSON<{ results?: OMPlace[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?count=${count}&language=en&format=json&name=${encodeURIComponent(name)}`, {}, timeoutMs)).then(r => r.data);

export async function searchPlace(query: string): Promise<{ lat: number; lng: number; foundLocationName: string } | null> {
  query = clean(query);
  if (!query) return null;
  const om = await geocode(query.trim().toLowerCase(), 1);
  const p = om.results?.[0];
  if (p) {
    const label = [p.name, p.admin1 && p.admin1 !== p.name ? p.admin1 : undefined, p.country].filter(Boolean).join(', ');
    return { lat: p.latitude, lng: p.longitude, foundLocationName: label };
  }
  // Open-Meteo only knows place names; Nominatim also finds addresses and landmarks. Cached, as its policy asks.
  const r = await cached(`nsearch:${query.trim().toLowerCase()}`, POLICIES.names, async () => {
    const nm = await nominatim<{ lat: string; lon: string; display_name: string }[]>(
      `search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`);
    return nm[0] ? { lat: +nm[0].lat, lng: +nm[0].lon, foundLocationName: nm[0].display_name.split(', ').slice(0, 3).join(', ') } : null;
  });
  return r.data; // "found nothing" is cached too
}

/**
 * Up to 5 place-name suggestions while typing, from the Open-Meteo Geocoding API only (Nominatim's policy does not
 * allow search-as-you-type). Cached. Callers debounce; queries under 2 letters return nothing.
 */
export async function suggestPlaces(query: string): Promise<{ name: string; lat: number; lng: number }[]> {
  const q = clean(query).toLowerCase();
  if (q.length < 2) return [];
  const om = await geocode(q, 5, 8000);
  return (om.results ?? []).map(p => ({
    name: [p.name, p.admin1 && p.admin1 !== p.name ? p.admin1 : undefined, p.country].filter(Boolean).join(', '),
    lat: p.latitude, lng: p.longitude,
  }));
}

// ---------- Hospitals, clinics and parks (Overpass, Nominatim as a fallback) ----------

export interface OsmPlace { name: string; kind: 'Hospital' | 'Clinic' | 'Park'; lat: number; lng: number }

export const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
export const PLACES_BUSY = 'The free map servers that list nearby hospitals, clinics and parks are not answering right now. The air report above does not depend on them. Please try again in a few minutes.';

type OverpassRes = { remark?: string; elements?: { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };

/** One Overpass server. Busy servers answer 429/502/504, an HTML error page with status 200, or JSON with a "remark" and no elements. */
async function askOverpass(server: string, query: string): Promise<OverpassRes> {
  if (isOffline()) throw new NetworkError();
  const host = new URL(server).host;
  checkBreaker(host); // a server that keeps failing is skipped for a minute
  try {
    const r = await askOverpassOnce(server, query);
    recordResult(host, true);
    return r;
  } catch (e) {
    if (!isOffline()) recordResult(host, false);
    throw e;
  }
}

async function askOverpassOnce(server: string, query: string): Promise<OverpassRes> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(server, { ...ORIGIN_ONLY, method: 'POST', body: new URLSearchParams({ data: query }), signal: ctrl.signal });
    if (!res.ok) throw new NetworkError(PLACES_BUSY);
    const r = await res.json() as OverpassRes; // an HTML error page fails here
    if (r.remark && !r.elements?.length) throw new NetworkError(PLACES_BUSY);
    return r;
  } catch (e) {
    throw e instanceof NetworkError ? e : new NetworkError(isOffline() ? undefined : PLACES_BUSY);
  } finally {
    clearTimeout(timer);
  }
}

const overpassToPlaces = (r: OverpassRes): OsmPlace[] => (r.elements ?? []).flatMap(e => {
  const p = e.center ?? (e.lat != null && e.lon != null ? { lat: e.lat, lon: e.lon } : null);
  if (!p || !e.tags?.name) return [];
  const kind = e.tags.amenity === 'hospital' ? 'Hospital' : e.tags.amenity === 'clinic' ? 'Clinic' : 'Park';
  return [{ name: e.tags['name:en'] || e.tags.name, kind, lat: p.lat, lng: p.lon } as OsmPlace];
});

/** Last resort: Nominatim's search, limited to a box about 11 km across. Two requests, queued at 1 per second; what one of them finds is kept if the other fails. */
async function nominatimPlaces(lat: number, lng: number): Promise<OsmPlace[]> {
  lat = round3(lat); lng = round3(lng);
  const dLat = 0.05, dLng = 0.05 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const box = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map(v => v.toFixed(4)).join(',');
  type Hit = { name?: string; category?: string; type?: string; lat: string; lon: string };
  const out: OsmPlace[] = [];
  let answered = 0, lastError: unknown;
  for (const [word, kind, category] of [['hospital', 'Hospital', 'amenity'], ['park', 'Park', 'leisure']] as const) {
    try {
      const hits = await nominatim<Hit[]>(`search?format=jsonv2&limit=10&bounded=1&viewbox=${box}&q=${word}`);
      for (const h of hits) if (h.name && h.category === category && h.type === word) out.push({ name: h.name, kind, lat: +h.lat, lng: +h.lon });
      answered++;
    } catch (e) { lastError = e; } // keep the hospitals if only the parks search times out (seen in docs/reports/places.json)
  }
  if (!answered) throw lastError;
  return out;
}

export type PlacesSource = 'cache' | 'overpass' | 'nominatim';

const placesKey = (lat: number, lng: number) => `places:${lat.toFixed(2)},${lng.toFixed(2)}`; // about 1 km cells

/** Cached places for a point, or null. */
export const cachedPlaces = (lat: number, lng: number) => peek<{ places: OsmPlace[]; source: PlacesSource }>(placesKey(lat, lng), POLICIES.places)?.places ?? null;

/**
 * Named hospitals, clinics and parks near a point. Order: the 7-day cache; each Overpass server in turn; the same
 * round once more after a pause (`backoffMs`); then Nominatim. Throws a NetworkError with an honest message
 * (PLACES_BUSY, or the offline message) when everything fails and nothing is saved. Successful answers are cached,
 * empty ones too; when every server fails, a saved answer up to 30 days old is used.
 */
export async function nearbyPlaces(lat: number, lng: number, backoffMs = 1500): Promise<{ places: OsmPlace[]; source: PlacesSource }> {
  const r = await cached(placesKey(lat, lng), POLICIES.places, () => findPlaces(lat, lng, backoffMs));
  return r.fromCache ? { places: r.data.places, source: 'cache' } : r.data;
}

async function findPlaces(lat: number, lng: number, backoffMs: number): Promise<{ places: OsmPlace[]; source: PlacesSource }> {
  const save = (places: OsmPlace[], source: PlacesSource) => ({ places, source });
  const a = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const query = `[out:json][timeout:10];(nwr["amenity"="hospital"]["name"](around:6000,${a});nwr["amenity"="clinic"]["name"](around:4000,${a});nwr["leisure"="park"]["name"](around:3000,${a}););out center tags 80;`;
  for (let round = 0; round < 2; round++) {
    if (round) await sleep(backoffMs);
    for (const server of OVERPASS_SERVERS) {
      try {
        return save(overpassToPlaces(await askOverpass(server, query)), 'overpass');
      } catch {
        if (isOffline()) throw new NetworkError();
      }
    }
  }
  try {
    return save(await nominatimPlaces(lat, lng), 'nominatim');
  } catch {
    throw new NetworkError(isOffline() ? undefined : PLACES_BUSY);
  }
}

// ---------- Satellite picture ----------

/** An 800x450 Esri World Imagery picture centred on the point, about 3 km across. */
export function satelliteImageUrl(lat: number, lng: number): string {
  lat = round3(lat); lng = round3(lng);
  const dLat = 0.0135, dLng = 0.024 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const bbox = [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map(v => v.toFixed(5)).join(',');
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=4326&imageSR=3857&size=800,450&format=jpg&f=image`;
}

/** Current US AQI for many points in one request (for the dots on the globe). */
export async function currentAqiMany(points: { lat: number; lng: number }[]): Promise<(number | null)[]> {
  return (await currentAqiManyWithTime(points)).aqis;
}

type LiteNow = { time?: string; us_aqi: number | null; pm2_5?: number | null; pm10?: number | null; nitrogen_dioxide?: number | null; ozone?: number | null };

/**
 * The AQI to show for one place, or null with `missing` set when every main pollutant reads exactly 0 (the model's
 * data is missing, so the AQI built from it would look like perfectly clean air). The same rule as the dashboard.
 */
export const liteAqi = (c: LiteNow | undefined): { aqi: number | null; missing: boolean } =>
  !c ? { aqi: null, missing: false } : modelGap(c) ? { aqi: null, missing: true } : { aqi: c.us_aqi ?? null, missing: false };

/**
 * The same, with when the values were fetched, whether they are an old saved copy, the reading time of each place
 * (local to it) and which places' data looks missing (their AQI is then null).
 */
export async function currentAqiManyWithTime(points: { lat: number; lng: number }[]): Promise<{ aqis: (number | null)[]; missing: boolean[]; times: (string | null)[] } & Freshness> {
  if (!points.length) return { aqis: [], missing: [], times: [], fetchedAt: Date.now(), stale: false };
  const q = new URLSearchParams({
    latitude: points.map(p => p.lat.toFixed(2)).join(','), longitude: points.map(p => p.lng.toFixed(2)).join(','),
    current: 'us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone', timezone: 'auto',
  });
  const r = await cached(`aqimany?${q}`, POLICIES.air, async () => {
    const res = await getJSON<{ current?: LiteNow } | { current?: LiteNow }[]>(`${AIR_URL}?${q}`);
    return (Array.isArray(res) ? res : [res]).map(x => x.current ?? null);
  });
  const now = r.data.map(c => liteAqi(c ?? undefined));
  return { aqis: now.map(n => n.aqi), missing: now.map(n => n.missing), times: r.data.map(c => c?.time ?? null), fetchedAt: r.at, stale: r.stale };
}
