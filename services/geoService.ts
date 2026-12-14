// The five functions the screens call, with the same names and result shapes as before.
// Live facts (air quality, place names, hospitals and parks) come from free public services (airData.ts);
// the photo check and the chat run on the device.
import type { CityHealthSnapshot, Facility, LocationAnalysisResult, Place } from '../types';
import { loadProfile } from './profile';
import { cachedPlaces, fetchAir, nearbyPlaces, parseCoords, placeName, satelliteImageUrl, searchPlace, NetworkError, type PlacesSource } from './airData';
import { buildCitySnapshot, buildLocationAnalysis, pickFacilities } from './airReport';
import { majorCities } from '../data/cities';

export { NetworkError };

/** Last place looked at, so the dashboard and the chat can talk about it. */
export const LAST_PLACE_KEY = 'geotrace_last_place';
export type { Place };
export function rememberPlace(p: Place) {
  try { localStorage.setItem(LAST_PLACE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}
/** The place to talk about when none is named: the person's home city, then the last place looked at, then New Delhi. */
export function lastPlace(): Place {
  const home = loadProfile().homeCity;
  if (home) return home;
  try {
    const p = JSON.parse(localStorage.getItem(LAST_PLACE_KEY) || 'null');
    if (p && typeof p.lat === 'number') return p;
  } catch { /* ignore */ }
  const c = majorCities[0];
  return { name: c.name, lat: c.lat, lng: c.lng };
}

/** Photo -> haze estimate, on the device. Same fields as before, plus what the feedback log needs. */
export async function analyzeAirQualityImage(base64Image: string) {
  const { analyzePhoto } = await import('./haze');
  const bytes = Uint8Array.from(atob(base64Image), ch => ch.charCodeAt(0));
  return analyzePhoto(new Blob([bytes]));
}

export async function chatWithAI(message: string, _history: unknown[] = []): Promise<string> {
  const { reply } = await import('./chat');
  return reply(message);
}

export async function geocodeLocation(query: string): Promise<{ lat: number; lng: number; foundLocationName: string }> {
  const coords = parseCoords(query);
  if (coords) return { ...coords, foundLocationName: await placeName(coords.lat, coords.lng).catch(() => query) };
  const q = query.trim().toLowerCase();
  const city = majorCities.find(c => c.name.toLowerCase() === q);
  if (city) return { lat: city.lat, lng: city.lng, foundLocationName: `${city.name}, ${city.country}` };
  const hit = await searchPlace(query);
  if (!hit) throw new Error('not found');
  return hit;
}

// Reports opened in the last hour are kept on the device (live air data changes, so they expire).
const REPORTS_KEY = 'geotrace_reports_v3';
export const REPORT_TTL_MS = 60 * 60 * 1000;
function reportGet<T>(key: string): T | null {
  try {
    const hit = JSON.parse(localStorage.getItem(REPORTS_KEY) || '{}')[key];
    return hit && Date.now() - hit.at < REPORT_TTL_MS ? hit.value as T : null;
  } catch { return null; }
}
function reportSet(key: string, value: unknown) {
  try {
    const all = JSON.parse(localStorage.getItem(REPORTS_KEY) || '{}');
    for (const k of Object.keys(all)) if (!all[k] || Date.now() - all[k].at >= REPORT_TTL_MS) delete all[k];
    all[key] = { at: Date.now(), value };
    localStorage.setItem(REPORTS_KEY, JSON.stringify(all));
  } catch { /* storage full: skip caching */ }
}

/**
 * The air report for a point. Nearby places are not waited for: they come from the places cache when there is
 * one, otherwise `facilitiesPending` is set and the screen asks nearbyFacilities() on its own, so a busy places
 * server never delays (or gets cached into) the air report.
 */
export async function analyzeLocationByCoordinates(lat: number, lng: number, _language: string, locationName?: string): Promise<{ analysis: LocationAnalysisResult; imageUrl: string | null }> {
  const key = `loc_${lat.toFixed(2)}_${lng.toFixed(2)}`;
  const hit = reportGet<LocationAnalysisResult>(key);
  let analysis: LocationAnalysisResult;
  if (hit) {
    analysis = hit;
  } else {
    const [air, name] = await Promise.all([
      fetchAir(lat, lng),
      locationName ? Promise.resolve(locationName) : placeName(lat, lng),
    ]);
    analysis = buildLocationAnalysis({ name, air, places: [], lat, lng, imageUrl: satelliteImageUrl(lat, lng) });
    reportSet(key, analysis);
  }
  const places = cachedPlaces(lat, lng);
  analysis = { ...analysis, facilities: places ? pickFacilities(places, lat, lng) : [], facilitiesPending: places === null };
  rememberPlace({ name: analysis.locationName, lat, lng });
  return { analysis, imageUrl: analysis.locationImageUrl ?? null };
}

/** Nearest hospitals, clinics and parks, with retries and fallbacks (airData.nearbyPlaces). Throws a NetworkError with a plain message. */
export async function nearbyFacilities(lat: number, lng: number): Promise<{ facilities: Facility[]; source: PlacesSource }> {
  const { places, source } = await nearbyPlaces(lat, lng);
  return { facilities: pickFacilities(places, lat, lng), source };
}

export async function getCityHealthSnapshot(cityName: string, _country: string, _language: string): Promise<CityHealthSnapshot> {
  const city = majorCities.find(c => c.name === cityName);
  const where = city ?? (await geocodeLocation(cityName));
  rememberPlace({ name: cityName, lat: where.lat, lng: where.lng });
  const key = `city_${cityName}`;
  const hit = reportGet<CityHealthSnapshot>(key);
  if (hit) return hit;
  const snapshot = buildCitySnapshot(cityName, await fetchAir(where.lat, where.lng, 30));
  reportSet(key, snapshot);
  return snapshot;
}
