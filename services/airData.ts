// Live data from free public services that need no key or account. Every call here needs internet; when it
// fails, the caller gets a NetworkError with a friendly message to show.
//   Air quality:   Open-Meteo Air Quality API (Copernicus CAMS model data), CC BY 4.0. Free for non-commercial use.
//   Place search:  Open-Meteo Geocoding API (GeoNames), CC BY 4.0; OpenStreetMap Nominatim as a fallback.
//   Place names:   OpenStreetMap Nominatim reverse geocoding, ODbL. At most 1 request per second, results cached.
//   Hospitals, clinics, parks: OpenStreetMap via the Overpass API, ODbL. Public Overpass servers are often busy, so
//                  results are cached for 7 days, three servers are tried in turn, the round is retried once after a
//                  pause, and Nominatim's search is the last fallback (see nearbyPlaces).
//   Satellite picture of a place: Esri World Imagery (the same imagery the globe uses when zoomed in).
// Browsers send the page as the Referer and do not let scripts change the User-Agent, which is how Nominatim
// identifies browser apps under its usage policy.

export class NetworkError extends Error {
  constructor(message = 'You seem to be offline. Live air data needs an internet connection; please try again when you are back online.') {
    super(message);
    this.name = 'NetworkError';
  }
}

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

async function getJSON<T>(url: string, init: RequestInit = {}, timeoutMs = 12000): Promise<T> {
  if (isOffline()) throw new NetworkError();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    if (!res.ok) throw new NetworkError(`The live data service is busy right now (error ${res.status}). Please try again in a moment.`);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof NetworkError) throw e;
    throw new NetworkError(isOffline() ? undefined : 'We could not reach the live data service. Please check your connection and try again.');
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

export async function fetchAir(lat: number, lng: number, pastDays = 0): Promise<AirData> {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lng.toFixed(4),
    current: CURRENT_VARS.join(','), hourly: HOURLY_VARS.join(','),
    timezone: 'auto', forecast_days: '2', past_days: String(pastDays),
  });
  const air = await getJSON<AirData>(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}`);
  if (!air.current || air.current.us_aqi == null) throw new NetworkError('There is no air quality data for this spot right now. Please try a nearby place.');
  return air;
}

// ---------- Place names and search ----------

const cacheGet = <T,>(key: string): T | null => {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : null; } catch { return null; }
};
const cacheSet = (key: string, v: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full: skip caching */ }
};

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Usage policy: at most 1 request per second. Calls wait in one queue, so two lookups started together
// (a search and a place name, say) still go out at least 1.1 s apart.
let lastNominatim = 0;
let nominatimQueue: Promise<unknown> = Promise.resolve();
function nominatim<T>(path: string): Promise<T> {
  const run = nominatimQueue.then(async () => {
    const wait = lastNominatim + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastNominatim = Date.now();
    return getJSON<T>(`https://nominatim.openstreetmap.org/${path}`, { headers: { 'Accept-Language': 'en' } });
  });
  nominatimQueue = run.catch(() => undefined);
  return run;
}

export const formatCoords = (lat: number, lng: number) =>
  `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'E' : 'W'}`;

/** A readable name for a point, e.g. "Bandra West, Mumbai, India". Falls back to the coordinates (e.g. at sea). */
export async function placeName(lat: number, lng: number): Promise<string> {
  const key = `geotrace_place_${lat.toFixed(3)}_${lng.toFixed(3)}`;
  const hit = cacheGet<string>(key);
  if (hit) return hit;
  let name = `Open water near ${formatCoords(lat, lng)}`;
  try {
    const r = await nominatim<{ address?: Record<string, string>; error?: string }>(
      `reverse?format=jsonv2&zoom=12&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`);
    if (r.address) {
      const a = r.address;
      const local = a.suburb || a.neighbourhood || a.city_district || a.village || a.town;
      const city = a.city || a.town || a.county || a.state_district;
      const parts = [local, city !== local ? city : undefined, a.state && a.state !== city ? a.state : undefined, a.country].filter(Boolean);
      if (parts.length) name = parts.slice(0, 3).join(', ');
    } else if (r.error) {
      name = `Near ${formatCoords(lat, lng)}`;
      if (r.error.includes('Unable to geocode')) name = `Open water near ${formatCoords(lat, lng)}`;
    }
  } catch (e) {
    if (isOffline()) throw e;
    name = `Near ${formatCoords(lat, lng)}`; // name lookup failed but air data may still work
  }
  cacheSet(key, name);
  return name;
}

/** "28.61, 77.21" typed as a search: read it directly, no network needed. */
export function parseCoords(q: string): { lat: number; lng: number } | null {
  const m = q.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

interface OMPlace { name: string; latitude: number; longitude: number; admin1?: string; country?: string }

export async function searchPlace(query: string): Promise<{ lat: number; lng: number; foundLocationName: string } | null> {
  const om = await getJSON<{ results?: OMPlace[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(query)}`);
  const p = om.results?.[0];
  if (p) {
    const label = [p.name, p.admin1 && p.admin1 !== p.name ? p.admin1 : undefined, p.country].filter(Boolean).join(', ');
    return { lat: p.latitude, lng: p.longitude, foundLocationName: label };
  }
  // Open-Meteo only knows place names; Nominatim also finds addresses and landmarks. Cached, as its policy asks.
  const key = `geotrace_search_${query.trim().toLowerCase()}`;
  const hit = cacheGet<{ lat: number; lng: number; foundLocationName: string } | 'none'>(key);
  if (hit) return hit === 'none' ? null : hit;
  const nm = await nominatim<{ lat: string; lon: string; display_name: string }[]>(
    `search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`);
  const found = nm[0] ? { lat: +nm[0].lat, lng: +nm[0].lon, foundLocationName: nm[0].display_name.split(', ').slice(0, 3).join(', ') } : null;
  cacheSet(key, found ?? 'none');
  return found;
}

const suggestCache = new Map<string, { name: string; lat: number; lng: number }[]>();

/**
 * Up to 5 place-name suggestions while typing, from the Open-Meteo Geocoding API only (Nominatim's policy does not
 * allow search-as-you-type). Cached for this visit. Callers debounce; queries under 2 letters return nothing.
 */
export async function suggestPlaces(query: string): Promise<{ name: string; lat: number; lng: number }[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  if (suggestCache.has(q)) return suggestCache.get(q)!;
  const om = await getJSON<{ results?: OMPlace[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=${encodeURIComponent(q)}`, {}, 8000);
  const out = (om.results ?? []).map(p => ({
    name: [p.name, p.admin1 && p.admin1 !== p.name ? p.admin1 : undefined, p.country].filter(Boolean).join(', '),
    lat: p.latitude, lng: p.longitude,
  }));
  suggestCache.set(q, out);
  return out;
}

// ---------- Hospitals, clinics and parks (Overpass, Nominatim as a fallback) ----------

export interface OsmPlace { name: string; kind: 'Hospital' | 'Clinic' | 'Park'; lat: number; lng: number }

export const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
export const PLACES_TTL_MS = 7 * 24 * 60 * 60 * 1000; // map data changes slowly
export const PLACES_BUSY = 'The free map servers that list nearby hospitals, clinics and parks are not answering right now. The air report above does not depend on them. Please try again in a few minutes.';

type OverpassRes = { remark?: string; elements?: { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };

/** One Overpass server. Busy servers answer 429/502/504, an HTML error page with status 200, or JSON with a "remark" and no elements. */
async function askOverpass(server: string, query: string): Promise<OverpassRes> {
  if (isOffline()) throw new NetworkError();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(server, { method: 'POST', body: new URLSearchParams({ data: query }), signal: ctrl.signal });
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

/** Last resort: Nominatim's search, limited to a box about 11 km across. Two requests, queued at 1 per second. */
async function nominatimPlaces(lat: number, lng: number): Promise<OsmPlace[]> {
  const dLat = 0.05, dLng = 0.05 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const box = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map(v => v.toFixed(4)).join(',');
  type Hit = { name?: string; category?: string; type?: string; lat: string; lon: string };
  const out: OsmPlace[] = [];
  for (const [word, kind, category] of [['hospital', 'Hospital', 'amenity'], ['park', 'Park', 'leisure']] as const) {
    const hits = await nominatim<Hit[]>(`search?format=jsonv2&limit=10&bounded=1&viewbox=${box}&q=${word}`);
    for (const h of hits) if (h.name && h.category === category && h.type === word) out.push({ name: h.name, kind, lat: +h.lat, lng: +h.lon });
  }
  return out;
}

export type PlacesSource = 'cache' | 'overpass' | 'nominatim';

/** Cached places for a point (about 1 km cells), or null. */
export function cachedPlaces(lat: number, lng: number): OsmPlace[] | null {
  const hit = cacheGet<{ at: number; places: OsmPlace[] }>(`geotrace_places_${lat.toFixed(2)}_${lng.toFixed(2)}`);
  return hit && Date.now() - hit.at < PLACES_TTL_MS ? hit.places : null;
}

/**
 * Named hospitals, clinics and parks near a point. Order: the 7-day cache; each Overpass server in turn; the same
 * round once more after a pause (`backoffMs`); then Nominatim. Throws a NetworkError with an honest message
 * (PLACES_BUSY, or the offline message) when everything fails. Successful answers are cached, empty ones too.
 */
export async function nearbyPlaces(lat: number, lng: number, backoffMs = 1500): Promise<{ places: OsmPlace[]; source: PlacesSource }> {
  const cached = cachedPlaces(lat, lng);
  if (cached) return { places: cached, source: 'cache' };
  const save = (places: OsmPlace[], source: PlacesSource) => {
    cacheSet(`geotrace_places_${lat.toFixed(2)}_${lng.toFixed(2)}`, { at: Date.now(), places });
    return { places, source };
  };
  const a = `${lat.toFixed(5)},${lng.toFixed(5)}`;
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
  const dLat = 0.0135, dLng = 0.024 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const bbox = [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map(v => v.toFixed(5)).join(',');
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=4326&imageSR=3857&size=800,450&format=jpg&f=image`;
}

/** Current US AQI for many points in one request (for the dots on the globe). */
export async function currentAqiMany(points: { lat: number; lng: number }[]): Promise<(number | null)[]> {
  const q = new URLSearchParams({
    latitude: points.map(p => p.lat.toFixed(3)).join(','), longitude: points.map(p => p.lng.toFixed(3)).join(','),
    current: 'us_aqi',
  });
  const r = await getJSON<{ current?: { us_aqi: number | null } } | { current?: { us_aqi: number | null } }[]>(
    `https://air-quality-api.open-meteo.com/v1/air-quality?${q}`);
  return (Array.isArray(r) ? r : [r]).map(x => x.current?.us_aqi ?? null);
}
