import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { addHistory, clearHistory, deleteMyData, exportMyData, HISTORY_LIMIT, listPlaces, removePlace, savePlace, movePlace, updatePlace, displayName, findSaved } from '../services/accounts';
import { accountsToGuest, db, migrateAccountSettings, storageKeys } from '../services/db';
import { recordScanFeedback } from '../services/feedback';

beforeEach(async () => { localStorage.clear(); await db.places.clear(); await db.scans.clear(); });

describe('guest-only places and history', () => {
  it('saves without any sign-in, with no duplicate of the same spot', async () => {
    const mine = await savePlace({ name: 'Pune', lat: 18.52, lng: 73.86 });
    expect(await savePlace({ name: 'Pune again', lat: 18.521, lng: 73.861 })).toEqual(mine);
    expect((await listPlaces('saved')).map(p => p.name)).toEqual(['Pune']);
    expect(await removePlace(mine.id)).toBe(true);
    expect(await listPlaces('saved')).toEqual([]);
  });
  it('history moves repeats to the top and keeps only the latest entries', async () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) await addHistory({ name: `P${i}`, lat: i, lng: i });
    await addHistory({ name: 'P3 again', lat: 3, lng: 3 });
    const h = await listPlaces('history');
    expect(h).toHaveLength(HISTORY_LIMIT);
    expect(h[0].name).toBe('P3 again');
    expect(h.filter(p => p.lat === 3)).toHaveLength(1);
    await clearHistory();
    expect(await listPlaces('history')).toEqual([]);
  });
  it('exports everything, and "delete everything" leaves nothing of GeoTrace in the browser', async () => {
    await savePlace({ name: 'Mine', lat: 1, lng: 1 });
    await recordScanFeedback({ riskScore: 50, predicted: 'hazy', features: [1] }, 'hazy');
    localStorage.setItem('geotrace_profile_v1:guest', '{"alertAt":51}');
    localStorage.setItem('geotrace_last_place', '{"name":"Mine","lat":1,"lng":1}');
    localStorage.setItem('other_site_key', 'kept');
    const data = JSON.parse(await exportMyData());
    expect(data.saved.map((p: { name: string }) => p.name)).toEqual(['Mine']);
    expect(data.photoFeedback).toHaveLength(1);
    expect(data.profile).toEqual({ alertAt: 51 });
    expect(JSON.stringify(data)).not.toMatch(/hash|salt|password|email/);
    await deleteMyData();
    expect(await db.places.count()).toBe(0);
    expect(await db.scans.count()).toBe(0);
    expect(storageKeys().filter(k => k.startsWith('geotrace_'))).toEqual([]);
    expect(localStorage.getItem('other_site_key')).toBe('kept');
  });
  it('keeps a custom name, a note, an alert level and the order of saved places', async () => {
    const a = await savePlace({ name: 'A', lat: 1, lng: 1 });
    const b = await savePlace({ name: 'B', lat: 2, lng: 2 });
    const c = await savePlace({ name: 'C', lat: 3, lng: 3 });
    expect((await listPlaces('saved')).map(p => p.name)).toEqual(['C', 'B', 'A']); // newest first until reordered
    await movePlace(a.id, -1);
    expect((await listPlaces('saved')).map(p => p.name)).toEqual(['C', 'A', 'B']);
    await movePlace(c.id, -1); // already first: nothing changes
    expect((await listPlaces('saved')).map(p => p.name)).toEqual(['C', 'A', 'B']);
    expect(await updatePlace(b.id, { label: '  Mum\'s flat ', note: 'Window faces the main road', alertAt: 51 })).toBe(true);
    const saved = (await listPlaces('saved')).find(p => p.id === b.id)!;
    expect(saved).toMatchObject({ label: "Mum's flat", note: 'Window faces the main road', alertAt: 51 });
    expect(displayName(saved)).toBe("Mum's flat");
    await updatePlace(b.id, { label: '', alertAt: null });
    expect(displayName((await listPlaces('saved')).find(p => p.id === b.id)!)).toBe('B');
    expect(await findSaved({ lat: 3.001, lng: 3.001 })).toMatchObject({ id: c.id });
    expect(await findSaved({ lat: 9, lng: 9 })).toBeNull();
  });
});

describe('old browser accounts become guest data', () => {
  it('moves every account’s places to the guest, drops duplicates and the password hashes', async () => {
    const name = 'geotrace-migration-test';
    const old = new Dexie(name);
    old.version(3).stores({ scans: '++id, at', accounts: '++id, &email', places: '++id, owner, [owner+kind]', http: 'key, expires' });
    await old.table('accounts').add({ email: 'a@example.com', name: 'A', salt: 's', hash: 'h', createdAt: '2026-12-01' });
    await old.table('places').bulkAdd([
      { owner: 'a:1', kind: 'saved', name: 'Pune', lat: 18.52, lng: 73.86, at: '2026-12-01', note: 'flat' },
      { owner: 'a:2', kind: 'saved', name: 'Pune twice', lat: 18.521, lng: 73.861, at: '2026-12-02' },
      { owner: 'guest', kind: 'saved', name: 'Delhi', lat: 28.61, lng: 77.21, at: '2026-12-03' },
      { owner: 'a:1', kind: 'history', name: 'Lima', lat: -12, lng: -77, at: '2026-12-04' },
    ]);
    old.close();
    const fresh = new Dexie(name); // the old database opened by this version of the app
    fresh.version(3).stores({ scans: '++id, at', accounts: '++id, &email', places: '++id, owner, [owner+kind]', http: 'key, expires' });
    fresh.version(4).stores({ accounts: null }).upgrade(accountsToGuest);
    await fresh.open();
    expect(fresh.tables.map(t => t.name)).not.toContain('accounts');
    const rows = await fresh.table('places').toArray();
    expect(rows.every(r => r.owner === 'guest')).toBe(true);
    expect(rows.map(r => r.name).sort()).toEqual(['Delhi', 'Lima', 'Pune']);
    expect(rows.find(r => r.name === 'Pune')).toMatchObject({ note: 'flat' });
    fresh.close();
    await Dexie.delete(name);
  });
  it('the guest keeps its settings, or takes the first account’s', () => {
    localStorage.setItem('geotrace_profile_v1:a:2', '{"alertAt":151}');
    localStorage.setItem('geotrace_profile_v1:a:1', '{"alertAt":51}');
    localStorage.setItem('geotrace_session', '{"kind":"account","id":1}');
    migrateAccountSettings();
    expect(localStorage.getItem('geotrace_profile_v1:guest')).toBe('{"alertAt":51}');
    expect(storageKeys().sort()).toEqual(['geotrace_profile_v1:guest']);
    localStorage.setItem('geotrace_profile_v1:a:3', '{"alertAt":201}');
    migrateAccountSettings();
    expect(localStorage.getItem('geotrace_profile_v1:guest')).toBe('{"alertAt":51}');
  });
});
