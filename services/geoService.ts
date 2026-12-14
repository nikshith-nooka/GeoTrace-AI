// The five functions the screens call, with the same names and result shapes as before.
// Live facts (air quality, place names, hospitals and parks) come from free public services (airData.ts);
// the photo check and the chat run on the device.
import type { CityHealthSnapshot, LocationAnalysisResult } from '../types';
import { fetchAir, nearbyPlaces, parseCoords, placeName, satelliteImageUrl, searchPlace, NetworkError } from './airData';
import { buildCitySnapshot, buildLocationAnalysis } from './airReport';
import { majorCities } from '../data/cities';

export { NetworkError };

/** Last place looked at, so the dashboard and the chat can talk about it. */
export const LAST_PLACE_KEY = 'geotrace_last_place';
export interface Place { name: string; lat: number; lng: number }
export function rememberPlace(p: Place) {
  try { localStorage.setItem(LAST_PLACE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}
export function lastPlace(): Place {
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

export async function analyzeLocationByCoordinates(lat: number, lng: number, _language: string, locationName?: string): Promise<{ analysis: LocationAnalysisResult; imageUrl: string | null }> {
  const [air, name, places] = await Promise.all([
    fetchAir(lat, lng),
    locationName ? Promise.resolve(locationName) : placeName(lat, lng),
    nearbyPlaces(lat, lng).catch(() => null), // the report still works without the places list
  ]);
  const imageUrl = satelliteImageUrl(lat, lng);
  const analysis = { ...buildLocationAnalysis({ name, air, places: places ?? [], lat, lng, imageUrl }), facilitiesUnavailable: places === null };
  rememberPlace({ name, lat, lng });
  return { analysis, imageUrl };
}

export async function getCityHealthSnapshot(cityName: string, _country: string, _language: string): Promise<CityHealthSnapshot> {
  const city = majorCities.find(c => c.name === cityName);
  const where = city ?? (await geocodeLocation(cityName));
  const air = await fetchAir(where.lat, where.lng, 30);
  rememberPlace({ name: cityName, lat: where.lat, lng: where.lng });
  return buildCitySnapshot(cityName, air);
}
