// Timeouts, retries and circuit breakers, all with a fake fetch: no test here touches the network.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAir, nearbyPlaces, NetworkError, OVERPASS_SERVERS, placeName, RETRY, suggestPlaces } from '../services/airData';
import { clearHttpCache } from '../services/http';
import sydney from './fixtures/air-sydney.json';

const answer = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;
const base = RETRY.baseMs;
beforeEach(() => { RETRY.baseMs = 5; });
afterEach(() => { RETRY.baseMs = base; vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('retries', () => {
  it('tries a busy service once more and uses the second answer', async () => {
    const f = vi.fn().mockResolvedValueOnce(answer({}, 503)).mockResolvedValueOnce(answer(sydney));
    vi.stubGlobal('fetch', f);
    expect((await fetchAir(-33.87, 151.21)).current.us_aqi).toBe(sydney.current.us_aqi);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('retries a timeout or a lost connection, but not an answer like 404', async () => {
    const abort = vi.fn(async () => { throw new DOMException('The operation was aborted.', 'AbortError'); });
    vi.stubGlobal('fetch', abort);
    await expect(fetchAir(1, 1)).rejects.toThrow(/could not reach/);
    expect(abort).toHaveBeenCalledTimes(RETRY.attempts);
    const notFound = vi.fn(async () => answer({}, 404));
    vi.stubGlobal('fetch', notFound);
    await expect(fetchAir(2, 2)).rejects.toBeInstanceOf(NetworkError);
    expect(notFound).toHaveBeenCalledTimes(1);
  });
  it('waits longer before each retry', async () => {
    RETRY.baseMs = 40;
    const at: number[] = [];
    vi.stubGlobal('fetch', vi.fn(async () => { at.push(Date.now()); return answer({}, 502); }));
    await expect(fetchAir(3, 3)).rejects.toThrow(/busy/);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(25); // 40 ms with up to 25% randomness either way
  });
  it('keeps Nominatim at one request per second, retries included', async () => {
    const at: number[] = [];
    vi.stubGlobal('fetch', vi.fn(async () => { at.push(Date.now()); return at.length === 1 ? answer({}, 503) : answer({ address: { city: 'Pune', country: 'India' } }); }));
    await Promise.all([placeName(18.52, 73.85), placeName(19.99, 73.78)]);
    expect(at).toHaveLength(3);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(1090); // the retry
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(1090); // the next lookup in the queue
  });
});

describe('circuit breaker', () => {
  it('stops asking a service that failed 3 times in a row, says so, and tries again after a minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const f = vi.fn(async () => answer({}, 500));
    vi.stubGlobal('fetch', f);
    for (const q of ['aa', 'bb', 'cc']) await expect(suggestPlaces(q)).rejects.toThrow(/busy/);
    expect(f).toHaveBeenCalledTimes(3 * RETRY.attempts);
    await expect(suggestPlaces('dd')).rejects.toThrow(/giving it a minute/);
    expect(f).toHaveBeenCalledTimes(3 * RETRY.attempts); // no request while open
    vi.setSystemTime(Date.now() + 61_000);
    f.mockImplementation(async () => answer({ results: [{ name: 'Delhi', latitude: 28.6, longitude: 77.2, country: 'India' }] }));
    expect(await suggestPlaces('de')).toHaveLength(1);
  });
  it('is kept per service: a failing place search does not block air data', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('geocoding') ? answer({}, 503) : answer(sydney))));
    for (const q of ['aa', 'bb', 'cc', 'dd']) await expect(suggestPlaces(q)).rejects.toBeInstanceOf(NetworkError);
    expect((await fetchAir(-33.87, 151.21)).current.us_aqi).toBe(sydney.current.us_aqi);
  });
  it('shows the last saved answer, marked old, while the breaker is open', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.stubGlobal('fetch', vi.fn(async () => answer(sydney)));
    await fetchAir(-33.87, 151.21);
    vi.setSystemTime(Date.now() + 2 * 3600_000); // older than the fresh and background-refresh limits
    const f = vi.fn(async () => answer({}, 503));
    vi.stubGlobal('fetch', f);
    for (const p of [1, 2, 3]) await expect(fetchAir(p, p)).rejects.toThrow();
    const calls = f.mock.calls.length;
    const r = await fetchAir(-33.87, 151.21);
    expect(r).toMatchObject({ stale: true });
    expect(f.mock.calls.length).toBe(calls);
  });
  it('skips an Overpass server whose breaker is open', async () => {
    const f = vi.fn(async (url: string) => (url === OVERPASS_SERVERS[0] ? answer({}, 504) : answer({ elements: [] })));
    vi.stubGlobal('fetch', f);
    for (const [lat, lng] of [[1, 1], [2, 2], [3, 3]]) await nearbyPlaces(lat, lng, 0);
    const first = () => f.mock.calls.filter(c => c[0] === OVERPASS_SERVERS[0]).length;
    expect(first()).toBe(3);
    clearHttpCache();
    await nearbyPlaces(4, 4, 0);
    expect(first()).toBe(3); // skipped, the next server answered
  });
});
