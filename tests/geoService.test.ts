import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeLocationByCoordinates, geocodeLocation, getCityHealthSnapshot, lastPlace, nearbyFacilities } from '../services/geoService';
import delhi from './fixtures/air-new-delhi.json';

// One fake network for all the public services the five functions use.
function fakeNet() {
  return vi.fn(async (url: string) => {
    const body = url.includes('air-quality-api') ? delhi
      : url.includes('nominatim') ? { address: { suburb: 'Connaught Place', city: 'New Delhi', country: 'India' } }
      : url.includes('overpass') ? { elements: [{ lat: 28.62, lon: 77.21, tags: { amenity: 'hospital', name: 'Lady Hardinge Hospital' } }] }
      : url.includes('geocoding') ? { results: [{ name: 'Lucknow', latitude: 26.85, longitude: 80.95, admin1: 'Uttar Pradesh', country: 'India' }] }
      : {};
    return { ok: true, status: 200, json: async () => body } as Response;
  });
}
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe('the five screen functions keep their shapes', () => {
  it('analyzeLocationByCoordinates -> { analysis, imageUrl }, without waiting for nearby places', async () => {
    const net = fakeNet();
    vi.stubGlobal('fetch', net);
    const { analysis, imageUrl } = await analyzeLocationByCoordinates(28.6315, 77.2167, 'English');
    expect(analysis.locationName).toBe('Connaught Place, New Delhi, India');
    expect(analysis.facilities).toEqual([]);
    expect(analysis.facilitiesPending).toBe(true);
    expect(net.mock.calls.some(c => String(c[0]).includes('overpass'))).toBe(false);
    expect(imageUrl).toContain('World_Imagery');
    expect(analysis.locationImageUrl).toBe(imageUrl);
    expect(lastPlace().name).toBe('Connaught Place, New Delhi, India');
    // The screen then loads the places; afterwards the report has them straight away.
    const { facilities } = await nearbyFacilities(28.6315, 77.2167);
    expect(facilities[0]).toMatchObject({ name: 'Lady Hardinge Hospital', type: 'Hospital' });
    const again = await analyzeLocationByCoordinates(28.6315, 77.2167, 'English');
    expect(again.analysis.facilitiesPending).toBe(false);
    expect(again.analysis.facilities[0].name).toBe('Lady Hardinge Hospital');
  });
  it('keeps a report for an hour, but never caches a places failure into it', async () => {
    const net = fakeNet() as unknown as (u: string, i?: RequestInit) => Promise<Response>;
    let placesUp = false;
    const f = vi.fn(async (url: string, init?: RequestInit) => (url.includes('overpass') && !placesUp ? Promise.reject(new TypeError('x')) : net(url, init)));
    vi.stubGlobal('fetch', f);
    const first = await analyzeLocationByCoordinates(28.6, 77.2, 'English', 'Somewhere');
    expect(first.analysis.locationName).toBe('Somewhere');
    await expect(nearbyFacilities(28.6, 77.2)).rejects.toThrow(/not answering/);
    placesUp = true;
    const airCalls = f.mock.calls.filter(c => String(c[0]).includes('air-quality')).length;
    const second = await analyzeLocationByCoordinates(28.6, 77.2, 'English', 'Somewhere');
    expect(f.mock.calls.filter(c => String(c[0]).includes('air-quality')).length).toBe(airCalls); // report from the cache
    expect(second.analysis.facilitiesPending).toBe(true); // places are asked again, not remembered as failed
    expect((await nearbyFacilities(28.6, 77.2)).facilities).toHaveLength(1);
  }, 30000);
  it('geocodeLocation -> { lat, lng, foundLocationName }', async () => {
    vi.stubGlobal('fetch', fakeNet());
    expect(await geocodeLocation('Lucknow')).toEqual({ lat: 26.85, lng: 80.95, foundLocationName: 'Lucknow, Uttar Pradesh, India' });
    expect(await geocodeLocation('tokyo')).toMatchObject({ foundLocationName: 'Tokyo, Japan' }); // built-in city, no network
  });
  it('getCityHealthSnapshot -> { cityName, overallScore, highlights, riskFactors }', async () => {
    vi.stubGlobal('fetch', fakeNet());
    const s = await getCityHealthSnapshot('New Delhi', 'India', 'English');
    expect(Object.keys(s).sort()).toEqual(['cityName', 'highlights', 'overallScore', 'riskFactors']);
    expect(s.highlights).toHaveLength(5);
    expect(s.riskFactors).toHaveLength(3);
  });
});
