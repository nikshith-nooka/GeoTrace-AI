import { afterEach, describe, expect, it, vi } from 'vitest';
import { cached, clearHttpCache, httpCacheStats, peek, prune, timeAgo } from '../services/http';

const policy = { ttl: 1000, swr: 1000, maxStale: 10_000 };
afterEach(() => { vi.useRealTimers(); clearHttpCache(); localStorage.clear(); });

describe('the shared request cache', () => {
  it('answers from the cache while fresh', async () => {
    const load = vi.fn(async () => 42);
    expect(await cached('a', policy, load)).toMatchObject({ data: 42, stale: false, fromCache: false });
    expect(await cached('a', policy, load)).toMatchObject({ data: 42, stale: false, fromCache: true });
    expect(load).toHaveBeenCalledTimes(1);
    expect(peek('a', policy)).toBe(42);
  });
  it('shares one request between identical calls made at the same time', async () => {
    let calls = 0;
    const load = () => new Promise<number>(r => { calls++; setTimeout(() => r(7), 20); });
    const [x, y, z] = await Promise.all([cached('b', policy, load), cached('b', policy, load), cached('b', policy, load)]);
    expect([x.data, y.data, z.data]).toEqual([7, 7, 7]);
    expect(calls).toBe(1);
  });
  it('uses a slightly old answer at once and refreshes it in the background', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await cached('c', policy, async () => 1);
    vi.setSystemTime(Date.now() + 1500); // past ttl, inside swr
    const fresh = new Promise(r => cached('c', policy, async () => 2, r).then(res => expect(res.data).toBe(1)));
    expect(await fresh).toMatchObject({ data: 2, stale: false });
    expect(peek('c', policy)).toBe(2);
  });
  it('shows an old answer marked stale when the network fails, and never caches a failure', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await cached('d', policy, async () => 'saved');
    vi.setSystemTime(Date.now() + 5000); // past ttl + swr, inside maxStale
    const r = await cached('d', policy, async () => { throw new Error('offline'); });
    expect(r).toMatchObject({ data: 'saved', stale: true, fromCache: true });
    vi.setSystemTime(Date.now() + 20_000); // too old to show
    await expect(cached('d', policy, async () => { throw new Error('offline'); })).rejects.toThrow('offline');
    await expect(cached('e', policy, async () => { throw new Error('down'); })).rejects.toThrow('down');
    expect(await cached('e', policy, async () => 'up')).toMatchObject({ data: 'up', fromCache: false });
  });
  it('removes expired answers and the caches older versions kept', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    localStorage.setItem('geotrace_reports_v3', '{}');
    localStorage.setItem('geotrace_session', '{"kind":"guest"}');
    await cached('f', policy, async () => 'x');
    expect(httpCacheStats().entries).toBe(1);
    vi.setSystemTime(Date.now() + 60_000);
    prune();
    expect(httpCacheStats().entries).toBe(0);
    expect(localStorage.getItem('geotrace_reports_v3')).toBeNull();
    expect(localStorage.getItem('geotrace_session')).not.toBeNull(); // not a cache: kept
  });
  it('says how old an answer is in plain words', () => {
    const now = 1_000_000_000;
    expect(timeAgo(now - 20_000, now)).toBe('just now');
    expect(timeAgo(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(timeAgo(now - 2 * 3600_000, now)).toBe('2 h ago');
    expect(timeAgo(now - 3 * 86400_000, now)).toBe('3 days ago');
  });
});
