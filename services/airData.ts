// Live data from free public services that need no key or account. Every call here needs internet; when it
// fails, the caller gets a NetworkError with a friendly message to show.
//   Air quality:   Open-Meteo Air Quality API (Copernicus CAMS model data), CC BY 4.0. Free for non-commercial use.
//   Place search:  Open-Meteo Geocoding API (GeoNames), CC BY 4.0; OpenStreetMap Nominatim as a fallback.
//   Place names:   OpenStreetMap Nominatim reverse geocoding, ODbL. At most 1 request per second, results cached.
//   Hospitals, clinics, parks: OpenStreetMap via the Overpass API (overpass-api.de and overpass.kumi.systems, first answer wins), ODbL.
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

let lastNominatim = 0;
async function nominatim<T>(path: string): Promise<T> {
  const wait = lastNominatim + 1100 - Date.now(); // usage policy: at most 1 request per second
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastNominatim = Date.now();
  return getJSON<T>(`https://nominatim.openstreetmap.org/${path}`, { headers: { 'Accept-Language': 'en' } });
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
  // Open-Meteo only knows place names; Nominatim also finds addresses and landmarks.
  const nm = await nominatim<{ lat: string; lon: string; display_name: string }[]>(
    `search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`);
  if (!nm[0]) return null;
  return { lat: +nm[0].lat, lng: +nm[0].lon, foundLocationName: nm[0].display_name.split(', ').slice(0, 3).join(', ') };
}

// ---------- Hospitals, clinics and parks (Overpass) ----------

export interface OsmPlace { name: string; kind: 'Hospital' | 'Clinic' | 'Park'; lat: number; lng: number }

export async function nearbyPlaces(lat: number, lng: number): Promise<OsmPlace[]> {
  const a = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const query = `[out:json][timeout:10];(nwr["amenity"="hospital"]["name"](around:6000,${a});nwr["amenity"="clinic"]["name"](around:4000,${a});nwr["leisure"="park"]["name"](around:3000,${a}););out center tags 80;`;
  type Res = { remark?: string; elements?: { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags: Record<string, string> }[] };
  const ask = (server: string) => getJSON<Res>(server, { method: 'POST', body: new URLSearchParams({ data: query }) }, 5000)
    .then(r => (r.remark && !r.elements?.length ? Promise.reject(new NetworkError()) : r)); // busy: "remark", no elements
  // Public Overpass servers are often busy: ask two instances at once and take the first answer (at most 5 s).
  const r = await Promise.any([ask('https://overpass-api.de/api/interpreter'), ask('https://overpass.kumi.systems/api/interpreter')])
    .catch((e: AggregateError) => { throw e.errors[0]; });
  return (r.elements ?? []).flatMap(e => {
    if (!e.tags) return [];
    const p = e.center ?? (e.lat != null ? { lat: e.lat, lon: e.lon! } : null);
    if (!p || !e.tags.name) return [];
    const kind = e.tags.amenity === 'hospital' ? 'Hospital' : e.tags.amenity === 'clinic' ? 'Clinic' : 'Park';
    return [{ name: e.tags['name:en'] || e.tags.name, kind, lat: p.lat, lng: p.lon } as OsmPlace];
  });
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
