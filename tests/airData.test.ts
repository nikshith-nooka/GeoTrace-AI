import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAir, formatCoords, nearbyPlaces, NetworkError, parseCoords, placeName, satelliteImageUrl, searchPlace } from '../services/airData';
import sydney from './fixtures/air-sydney.json';

const respond = (body: unknown, ok = true, status = 200) => vi.fn(async () => ({ ok, status, json: async () => body }) as Response);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('reading coordinates', () => {
  it('parses "lat, lng" and rejects nonsense', () => {
    expect(parseCoords('28.61, 77.21')).toEqual({ lat: 28.61, lng: 77.21 });
    expect(parseCoords('-33.87 151.2')).toEqual({ lat: -33.87, lng: 151.2 });
    expect(parseCoords('95, 10')).toBeNull();
    expect(parseCoords('London')).toBeNull();
    expect(formatCoords(-33.87, 151.2)).toBe('33.87°S, 151.20°E');
  });
  it('builds a satellite picture URL centred on the point', () => {
    const u = new URL(satelliteImageUrl(28.61, 77.21));
    const [x1, y1, x2, y2] = u.searchParams.get('bbox')!.split(',').map(Number);
    expect((x1 + x2) / 2).toBeCloseTo(77.21, 3);
    expect((y1 + y2) / 2).toBeCloseTo(28.61, 3);
    expect(u.searchParams.get('size')).toBe('800,450');
  });
});

describe('Open-Meteo air quality', () => {
  it('asks for the pollutants the report shows', async () => {
    const f = respond(sydney);
    vi.stubGlobal('fetch', f);
    const air = await fetchAir(-33.87, 151.21);
    expect(air.current.us_aqi).toBe(sydney.current.us_aqi);
    const url = new URL((f.mock.calls[0] as unknown[])[0] as string);
    expect(url.hostname).toBe('air-quality-api.open-meteo.com');
    expect(url.searchParams.get('current')).toContain('pm2_5');
    expect(url.searchParams.get('timezone')).toBe('auto');
  });
  it('turns a failed request into a friendly NetworkError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(fetchAir(0, 0)).rejects.toBeInstanceOf(NetworkError);
    vi.stubGlobal('fetch', respond({}, false, 429));
    await expect(fetchAir(0, 0)).rejects.toThrow(/busy/);
  });
  it('says so when offline, without calling the network', async () => {
    const f = respond(sydney);
    vi.stubGlobal('fetch', f);
    vi.stubGlobal('navigator', { onLine: false });
    await expect(fetchAir(0, 0)).rejects.toThrow(/offline/);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('place names and search', () => {
  it('builds a short name from a Nominatim address and caches it', async () => {
    const f = respond({ address: { suburb: 'Bandra West', city: 'Mumbai', state: 'Maharashtra', country: 'India' } });
    vi.stubGlobal('fetch', f);
    expect(await placeName(19.06, 72.83)).toBe('Bandra West, Mumbai, Maharashtra');
    expect(await placeName(19.06, 72.83)).toBe('Bandra West, Mumbai, Maharashtra');
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('names open water by its coordinates', async () => {
    vi.stubGlobal('fetch', respond({ error: 'Unable to geocode' }));
    expect(await placeName(-30.5, -20.25)).toBe('Open water near 30.50°S, 20.25°W');
  });
  it('uses Open-Meteo first and Nominatim only when it finds nothing', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, json: async () => ([{ lat: '48.8584', lon: '2.2945', display_name: 'Eiffel Tower, Avenue Gustave Eiffel, Paris, France' }]) });
    vi.stubGlobal('fetch', f);
    expect(await searchPlace('Eiffel Tower')).toEqual({ lat: 48.8584, lng: 2.2945, foundLocationName: 'Eiffel Tower, Avenue Gustave Eiffel, Paris' });
    expect(String(f.mock.calls[0][0])).toContain('geocoding-api.open-meteo.com');
    expect(String(f.mock.calls[1][0])).toContain('nominatim.openstreetmap.org');
  });
});

describe('Overpass places', () => {
  it('reads hospitals, clinics and parks', async () => {
    vi.stubGlobal('fetch', respond({ elements: [
      { lat: 1, lon: 2, tags: { amenity: 'hospital', name: 'City Hospital' } },
      { center: { lat: 3, lon: 4 }, tags: { leisure: 'park', name: 'Lodhi Garden' } },
      { lat: 5, lon: 6, tags: { amenity: 'clinic' } },
    ] }));
    expect(await nearbyPlaces(0, 0)).toEqual([
      { name: 'City Hospital', kind: 'Hospital', lat: 1, lng: 2 },
      { name: 'Lodhi Garden', kind: 'Park', lat: 3, lng: 4 },
    ]);
  });
  it('uses the other server when one is busy, and fails when both are', async () => {
    const busy = { elements: [], remark: 'runtime error: Query timed out' };
    const f = vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () =>
      url.includes('kumi') ? { elements: [{ lat: 1, lon: 2, tags: { amenity: 'hospital', name: 'City Hospital' } }] } : busy }) as Response);
    vi.stubGlobal('fetch', f);
    expect(await nearbyPlaces(0, 0)).toEqual([{ name: 'City Hospital', kind: 'Hospital', lat: 1, lng: 2 }]);
    vi.stubGlobal('fetch', respond(busy));
    await expect(nearbyPlaces(0, 0)).rejects.toBeInstanceOf(NetworkError);
  });
});
