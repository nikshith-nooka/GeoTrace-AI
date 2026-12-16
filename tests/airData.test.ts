import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentAqiManyWithTime, dropEmptyHours, fetchAirMany, liteAqi, suggestPlaces, fetchAir, formatCoords, nearbyPlaces, NetworkError, OVERPASS_SERVERS, parseCoords, placeName, PLACES_BUSY, satelliteImageUrl, searchPlace } from '../services/airData';
import sydney from './fixtures/air-sydney.json';

const respond = (body: unknown, ok = true, status = 200) => vi.fn(async () => ({ ok, status, json: async () => body }) as Response);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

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

describe('many places at once (Saved and Search)', () => {
  it('hides the AQI and flags missing data when every main pollutant reads exactly 0', async () => {
    const zero = { time: '2026-12-15T10:00', us_aqi: 12, pm2_5: 0, pm10: 0, nitrogen_dioxide: 0, ozone: 0 };
    const real = { time: '2026-12-15T15:30', us_aqi: 160, pm2_5: 70, pm10: 90, nitrogen_dioxide: 30, ozone: 0 };
    expect(liteAqi(zero)).toEqual({ aqi: null, missing: true });
    expect(liteAqi(real)).toEqual({ aqi: 160, missing: false });
    expect(liteAqi(undefined)).toEqual({ aqi: null, missing: false });
    const f = respond([{ current: zero }, { current: real }, {}]);
    vi.stubGlobal('fetch', f);
    const r = await currentAqiManyWithTime([{ lat: 51.5, lng: -0.1 }, { lat: 28.6, lng: 77.2 }, { lat: 0, lng: 0 }]);
    expect(r.aqis).toEqual([null, 160, null]);
    expect(r.missing).toEqual([true, false, false]);
    expect(r.times).toEqual(['2026-12-15T10:00', '2026-12-15T15:30', null]);
    expect(new URL((f.mock.calls[0] as unknown[])[0] as string).searchParams.get('current')).toBe('us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone');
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
  it('never keeps hours where every pollutant reads 0: they are missing data, not clean air', async () => {
    const air = structuredClone(sydney) as unknown as Parameters<typeof dropEmptyHours>[0];
    for (const k of ['us_aqi', 'pm2_5', 'ozone', 'nitrogen_dioxide'] as const) air.hourly[k][3] = 0;
    air.hourly.pm2_5[4] = 0; // one pollutant at 0 is a real reading
    const before = air.hourly.us_aqi[4];
    const h = dropEmptyHours(air).hourly;
    expect([h.us_aqi[3], h.pm2_5[3], h.ozone[3]]).toEqual([null, null, null]);
    expect([h.us_aqi[4], h.pm2_5[4]]).toEqual([before, 0]);
    vi.stubGlobal('fetch', respond([{ current: {}, hourly: { time: ['a', 'b'], us_aqi: [0, 40] } }]));
    expect((await fetchAirMany([{ lat: 5, lng: 5 }])).places[0].hourly.us_aqi).toEqual([null, 40]);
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

describe('search suggestions', () => {
  it('asks Open-Meteo for 5 names, never Nominatim, and caches each query', async () => {
    const f = respond({ results: [{ name: 'Paris', latitude: 48.85, longitude: 2.35, admin1: 'Île-de-France', country: 'France' }] });
    vi.stubGlobal('fetch', f);
    expect(await suggestPlaces('Par')).toEqual([{ name: 'Paris, Île-de-France, France', lat: 48.85, lng: 2.35 }]);
    expect(await suggestPlaces(' par ')).toHaveLength(1);
    expect(f).toHaveBeenCalledTimes(1);
    const url = new URL(String((f.mock.calls[0] as unknown[])[0]));
    expect(url.hostname).toBe('geocoding-api.open-meteo.com');
    expect(url.searchParams.get('count')).toBe('5');
    expect(await suggestPlaces('p')).toEqual([]);
  });
});

describe('Nominatim usage policy', () => {
  it('sends lookups started together at least 1.1 s apart', async () => {
    const at: number[] = [];
    vi.stubGlobal('fetch', vi.fn(async () => { at.push(Date.now()); return { ok: true, status: 200, json: async () => ({ address: { city: 'X', country: 'Y' } }) } as Response; }));
    await placeName(10.1, 10.1);
    await Promise.all([placeName(20.2, 20.2), placeName(30.3, 30.3)]); // both have to wait for the first
    expect(at).toHaveLength(3);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(1050);
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(1050);
  });
  it('caches address searches and place-name searches, including ones that found nothing', async () => {
    const f = vi.fn()
      .mockResolvedValue({ ok: true, json: async () => ({}) }); // Open-Meteo finds nothing, Nominatim returns {}
    f.mockResolvedValueOnce({ ok: true, json: async () => ({}) }).mockResolvedValueOnce({ ok: true, json: async () => ([]) });
    vi.stubGlobal('fetch', f);
    expect(await searchPlace('Nowhere Street 99')).toBeNull();
    const calls = f.mock.calls.length;
    f.mockResolvedValue({ ok: true, json: async () => ({}) });
    expect(await searchPlace('nowhere street 99')).toBeNull();
    expect(f.mock.calls.filter(c => String(c[0]).includes('nominatim'))).toHaveLength(1);
    expect(f.mock.calls.length).toBe(calls); // both answers came from the cache
  });
});

const hospital = { elements: [{ lat: 1, lon: 2, tags: { amenity: 'hospital', name: 'City Hospital' } }] };
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
const htmlError = { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } } as unknown as Response;

describe('Overpass places', () => {
  it('reads hospitals, clinics and parks', async () => {
    vi.stubGlobal('fetch', respond({ elements: [
      { lat: 1, lon: 2, tags: { amenity: 'hospital', name: 'City Hospital' } },
      { center: { lat: 3, lon: 4 }, tags: { leisure: 'park', name: 'Lodhi Garden' } },
      { lat: 5, lon: 6, tags: { amenity: 'clinic' } },
    ] }));
    expect(await nearbyPlaces(0, 0)).toEqual({ source: 'overpass', places: [
      { name: 'City Hospital', kind: 'Hospital', lat: 1, lng: 2 },
      { name: 'Lodhi Garden', kind: 'Park', lat: 3, lng: 4 },
    ] });
  });
  it('tries the servers in turn: a 502, then an HTML error page with status 200, then an answer', async () => {
    const f = vi.fn(async (url: string) =>
      url === OVERPASS_SERVERS[0] ? ({ ok: false, status: 502, json: async () => ({}) } as Response)
      : url === OVERPASS_SERVERS[1] ? htmlError
      : ok(hospital));
    vi.stubGlobal('fetch', f);
    expect((await nearbyPlaces(0, 0, 0)).places).toEqual([{ name: 'City Hospital', kind: 'Hospital', lat: 1, lng: 2 }]);
    expect(f.mock.calls.map(c => c[0])).toEqual(OVERPASS_SERVERS);
  });
  it('waits and retries the round when every server is busy', async () => {
    let n = 0;
    const f = vi.fn(async () => (++n <= OVERPASS_SERVERS.length ? ok({ elements: [], remark: 'runtime error: Query timed out' }) : ok(hospital)));
    vi.stubGlobal('fetch', f);
    const t0 = Date.now();
    expect((await nearbyPlaces(0, 0, 200)).source).toBe('overpass');
    expect(Date.now() - t0).toBeGreaterThanOrEqual(190);
    expect(f).toHaveBeenCalledTimes(OVERPASS_SERVERS.length + 1);
  });
  it('falls back to Nominatim search when every Overpass server fails twice', async () => {
    const f = vi.fn(async (url: string) => {
      if (url.includes('overpass')) return { ok: false, status: 504, json: async () => ({}) } as Response;
      return ok(url.includes('q=hospital')
        ? [{ name: 'Kurla Hospital', category: 'amenity', type: 'hospital', lat: '19.07', lon: '72.88' }, { name: '', category: 'amenity', type: 'hospital', lat: '0', lon: '0' }]
        : [{ name: 'N Ward Park', category: 'leisure', type: 'park', lat: '19.08', lon: '72.89' }, { name: 'Bus stop', category: 'highway', type: 'bus_stop', lat: '0', lon: '0' }]);
    });
    vi.stubGlobal('fetch', f);
    const r = await nearbyPlaces(19.076, 72.878, 0);
    expect(r.source).toBe('nominatim');
    expect(r.places).toEqual([
      { name: 'Kurla Hospital', kind: 'Hospital', lat: 19.07, lng: 72.88 },
      { name: 'N Ward Park', kind: 'Park', lat: 19.08, lng: 72.89 },
    ]);
    expect(f.mock.calls.filter(c => String(c[0]).includes('overpass'))).toHaveLength(OVERPASS_SERVERS.length * 2);
    const nm = new URL(String(f.mock.calls.find(c => String(c[0]).includes('nominatim'))![0]));
    expect(nm.searchParams.get('bounded')).toBe('1');
  });
  it('keeps the hospitals when only the Nominatim parks search fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('overpass')) return { ok: false, status: 502, json: async () => ({}) } as Response;
      if (url.includes('q=park')) throw new TypeError('timed out');
      return ok([{ name: 'St Thomas Hospital', category: 'amenity', type: 'hospital', lat: '51.49', lon: '-0.12' }]);
    }));
    const r = await nearbyPlaces(51.5, -0.12, 0);
    expect(r).toEqual({ source: 'nominatim', places: [{ name: 'St Thomas Hospital', kind: 'Hospital', lat: 51.49, lng: -0.12 }] });
  });
  it('says plainly that the places servers are busy when everything fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    const err = await nearbyPlaces(5, 5, 0).catch(e => e);
    expect(err).toBeInstanceOf(NetworkError);
    expect(err.message).toBe(PLACES_BUSY);
  });
  it('keeps answers for a week, so the same spot asks no server again', async () => {
    const f = vi.fn(async () => ok(hospital));
    vi.stubGlobal('fetch', f);
    await nearbyPlaces(28.6111, 77.2111);
    expect(await nearbyPlaces(28.6149, 77.2149)).toMatchObject({ source: 'cache' }); // same ~1 km cell
    expect(f).toHaveBeenCalledTimes(1);
  });
});
