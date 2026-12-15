// Location privacy, local accounts and "Delete my data". See docs/security.md for the threat model.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../services/db';
import {
  addHistory, continueAsGuest, createAccount, deleteMyData, FREE_TRIES, MAP_CACHES, resetSessionCache, resetSignInTries,
  savePlace, signIn, signInWait, signOut, updatePlace,
} from '../services/accounts';
import { saveProfile } from '../services/profile';
import { rememberPlace } from '../services/geoService';
import { compareQuery } from '../services/discover';
import { fetchAir, nearbyPlaces, placeName, satelliteImageUrl } from '../services/airData';
import { cached, httpCacheStats, persisted } from '../services/http';
import sydney from './fixtures/air-sydney.json';

const root = resolve(__dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const appFiles = ['services', 'pages', 'components'].flatMap(d => readdirSync(join(root, d)).map(f => `${d}/${f}`)).concat('App.tsx', 'index.tsx');

beforeEach(async () => { localStorage.clear(); resetSessionCache(); resetSignInTries(); await Promise.all([db.accounts.clear(), db.places.clear(), db.scans.clear()]); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); signOut(); });

describe('location', () => {
  it('is asked for only from the two "use my location" buttons, never at start-up or in the background', () => {
    const users = appFiles.filter(f => /geolocation\./.test(read(f)));
    expect(users.sort()).toEqual(['components/PlaceSearch.tsx', 'pages/RankingsPage.tsx']);
    expect(appFiles.filter(f => /watchPosition/.test(read(f)))).toEqual([]);
    // Each call sits in a handler that only a button click runs.
    expect(read('components/PlaceSearch.tsx')).toMatch(/const useLocation = \(\) => \{\s*if \(!\('geolocation' in navigator\)\)/);
    expect(read('components/PlaceSearch.tsx')).toMatch(/onClick=\{useLocation\}/);
    expect(read('pages/RankingsPage.tsx')).toMatch(/const locate = useCallback\(\(\) => \{\s*if \(!\('geolocation' in navigator\)\)/);
    expect(read('pages/RankingsPage.tsx')).toMatch(/onClick=\{near \? \(\) => setNear\(null\) : locate\}/);
    expect(read('pages/RankingsPage.tsx').match(/locate\(\)/g)).toBeNull(); // not called from an effect
  });
  it('is never logged', () => {
    for (const f of appFiles) expect(read(f), f).not.toMatch(/\bconsole\.(log|info|debug|warn|error|trace|table)\b/);
  });
  it('goes into a share link only as a place the person added', () => {
    expect(read('pages/ComparePage.tsx')).toMatch(/<PlaceSearch onPick=\{add\} locate=\{false\}/);
    const q = compareQuery([{ name: 'Home', lat: 12.9716, lng: 77.5946 }]);
    expect([...new URLSearchParams(q).keys()]).toEqual(['p']);
  });
  it('is sent to services only as precisely as they need', async () => {
    const urls: string[] = [];
    const inits: RequestInit[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      urls.push(url); inits.push(init);
      const body = url.includes('open-meteo') ? sydney : url.includes('overpass') ? { elements: [] } : { address: { city: 'Sydney', country: 'Australia' } };
      return { ok: true, status: 200, json: async () => body } as Response;
    }));
    const [lat, lng] = [-33.868812, 151.209295];
    await fetchAir(lat, lng);
    await placeName(lat, lng);
    await nearbyPlaces(lat, lng, 0);
    const air = new URL(urls[0]);
    expect([air.searchParams.get('latitude'), air.searchParams.get('longitude')]).toEqual(['-33.87', '151.21']);
    expect(urls[1]).toContain('lat=-33.869&lon=151.209');
    expect(String(inits[2].body)).toContain('-33.869%2C151.209');
    for (const u of [...urls, satelliteImageUrl(lat, lng)]) expect(u).not.toMatch(/868812|209295|\.8688|\.2093/);
    expect(inits[0].referrerPolicy).toBe('no-referrer'); // Open-Meteo: no Referer
    expect(inits[1].referrerPolicy).toBe('strict-origin-when-cross-origin'); // Nominatim: this site's origin, never the page path
  });
});

describe('local accounts', () => {
  it('give every account its own salt and never store the password', async () => {
    await createAccount('a@example.com', 'A', 'same password 1');
    await createAccount('b@example.com', 'B', 'same password 1');
    const [a, b] = await db.accounts.toArray();
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    const everything = JSON.stringify([await db.accounts.toArray(), await db.places.toArray(), Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => [localStorage.key(i), localStorage.getItem(localStorage.key(i)!)]))]);
    expect(everything).not.toContain('same password 1');
  });
  it('make people wait after 3 wrong passwords, even when the next one is right', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await createAccount('c@example.com', 'C', 'right password');
    signOut();
    for (let i = 0; i < FREE_TRIES; i++) await expect(signIn('c@example.com', 'wrong')).rejects.toThrow(/do not match/);
    await expect(signIn('c@example.com', 'right password')).rejects.toThrow(/wait 5 seconds/);
    vi.setSystemTime(Date.now() + 5000);
    expect(await signIn('C@example.com ', 'right password')).toMatchObject({ kind: 'account', email: 'c@example.com' });
    expect([1, 2, 3, 4, 5, 20].map(signInWait)).toEqual([0, 0, 5000, 10_000, 20_000, 300_000]);
  });
});

describe('Delete my data', () => {
  it('leaves nothing of the person behind: account, places, alerts, settings, saved answers and map pictures', async () => {
    const deleted: string[] = [];
    vi.stubGlobal('caches', { delete: vi.fn(async (n: string) => { deleted.push(n); return true; }) });
    // Someone else on this device, who must be left alone.
    await createAccount('other@example.com', 'Other', 'password-other');
    await savePlace({ name: 'Their place', lat: 1, lng: 1 });
    signOut();
    // The person, with one of everything.
    await createAccount('me@example.com', 'Me', 'password-me');
    const home = { name: 'Home street', lat: 12.9716, lng: 77.5946 };
    saveProfile({ homeCity: home, alertAt: 151, notify: true, sensitivities: ['asthma'] });
    const p = await savePlace(home);
    await updatePlace(p.id, { note: 'my flat', alertAt: 101 });
    await addHistory({ name: 'Office', lat: 12.93, lng: 77.62 });
    rememberPlace(home);
    localStorage.setItem('geotrace_notified', JSON.stringify({ [`${p.id}:2026-12-15`]: Date.now() }));
    await db.scans.add({ at: new Date().toISOString(), predicted: 'clear', riskScore: 0.1, label: 'clear', features: [0] });
    await cached('air?latitude=12.97&longitude=77.59', { ttl: 60_000 }, async () => ({ aqi: 80 }));
    await persisted();

    await deleteMyData();
    await persisted();

    // Walk all of localStorage: nothing personal may remain.
    const left = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!);
    const text = left.map(k => `${k}=${localStorage.getItem(k)}`).join('\n');
    expect(left.filter(k => !['geotrace_install_dismissed'].includes(k))).toEqual([]);
    expect(text).not.toMatch(/Home street|Office|12\.97|me@example/);
    // Walk every IndexedDB table.
    const tables = Object.fromEntries(await Promise.all(db.tables.map(async t => [t.name, await t.toArray()] as const)));
    expect(Object.keys(tables).sort()).toEqual(['accounts', 'http', 'places', 'scans']);
    expect(tables.accounts.map(a => (a as { email: string }).email)).toEqual(['other@example.com']);
    expect(tables.places.map(r => (r as { name: string }).name)).toEqual(['Their place']);
    expect(tables.scans).toEqual([]);
    expect(tables.http).toEqual([]);
    expect(httpCacheStats().entries).toBe(0);
    expect(JSON.stringify(tables)).not.toMatch(/Home street|Office|me@example|my flat/);
    expect(deleted.sort()).toEqual([...MAP_CACHES].sort());
  });
  it('can keep the map pictures, and clears a guest the same way', async () => {
    const del = vi.fn(async () => true);
    vi.stubGlobal('caches', { delete: del });
    continueAsGuest();
    await savePlace({ name: 'Guest spot', lat: 5, lng: 5 });
    saveProfile({ homeCity: { name: 'Guest home', lat: 5, lng: 5 } });
    await deleteMyData({ keepMapPictures: true });
    expect(del).not.toHaveBeenCalled();
    expect(await db.places.count()).toBe(0);
    expect(localStorage.length).toBe(0);
  });
});
