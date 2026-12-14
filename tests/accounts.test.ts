import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { AccountError, addHistory, clearHistory, continueAsGuest, createAccount, currentSession, deleteMyData, exportMyData, HISTORY_LIMIT, listPlaces, removePlace, resetSessionCache, savePlace, signIn, signOut, movePlace, updatePlace, displayName, findSaved } from '../services/accounts';
import { db } from '../services/db';
import { recordScanFeedback } from '../services/feedback';

beforeEach(async () => { localStorage.clear(); resetSessionCache(); await db.accounts.clear(); await db.places.clear(); await db.scans.clear(); });

describe('local accounts', () => {
  it('stores a salted hash, never the password, and signs in with it', async () => {
    await createAccount('Asha@Example.com ', 'Asha', 'correct horse');
    const [row] = await db.accounts.toArray();
    expect(row.email).toBe('asha@example.com');
    expect(JSON.stringify(row)).not.toContain('correct horse');
    expect(row.hash).toMatch(/^[A-Za-z0-9+/]{43}=$/);
    signOut();
    expect(currentSession()).toBeNull();
    expect(await signIn('asha@example.com', 'correct horse')).toMatchObject({ kind: 'account', name: 'Asha' });
    resetSessionCache();
    expect(currentSession()).toMatchObject({ kind: 'account', email: 'asha@example.com' }); // remembered across reloads
  });
  it('rejects a wrong password, bad input and a second account for the same email', async () => {
    await createAccount('b@example.com', 'Ben', 'password-1');
    await expect(signIn('b@example.com', 'password-2')).rejects.toThrow(/do not match/);
    await expect(signIn('nobody@example.com', 'password-1')).rejects.toThrow(/do not match/);
    await expect(createAccount('not-an-email', 'X', 'password-1')).rejects.toMatchObject({ field: 'email' });
    await expect(createAccount('c@example.com', '', 'password-1')).rejects.toMatchObject({ field: 'name' });
    await expect(createAccount('c@example.com', 'C', 'short')).rejects.toMatchObject({ field: 'password' });
    await expect(createAccount('B@example.com', 'Ben 2', 'password-1')).rejects.toBeInstanceOf(AccountError);
  });
});

describe('saved places and history belong to one person', () => {
  it('needs someone signed in to save, and shows nothing to nobody', async () => {
    await expect(savePlace({ name: 'X', lat: 1, lng: 1 })).rejects.toThrow(/Sign in/);
    expect(await listPlaces('saved')).toEqual([]);
    await addHistory({ name: 'X', lat: 1, lng: 1 }); // silently not kept
    expect(await db.places.count()).toBe(0);
  });
  it('one account cannot see or remove another account’s places', async () => {
    await createAccount('a@example.com', 'A', 'password-1');
    const mine = await savePlace({ name: 'Pune', lat: 18.52, lng: 73.86 });
    expect(await savePlace({ name: 'Pune again', lat: 18.521, lng: 73.861 })).toEqual(mine); // same spot: no duplicate
    await createAccount('b@example.com', 'B', 'password-1');
    expect(await listPlaces('saved')).toEqual([]);
    expect(await removePlace(mine.id)).toBe(false);
    continueAsGuest();
    expect(await listPlaces('saved')).toEqual([]);
    await signIn('a@example.com', 'password-1');
    expect((await listPlaces('saved')).map(p => p.name)).toEqual(['Pune']);
    expect(await removePlace(mine.id)).toBe(true);
  });
  it('history moves repeats to the top and keeps only the latest entries', async () => {
    continueAsGuest();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) await addHistory({ name: `P${i}`, lat: i, lng: i });
    await addHistory({ name: 'P3 again', lat: 3, lng: 3 });
    const h = await listPlaces('history');
    expect(h).toHaveLength(HISTORY_LIMIT);
    expect(h[0].name).toBe('P3 again');
    expect(h.filter(p => p.lat === 3)).toHaveLength(1);
    await clearHistory();
    expect(await listPlaces('history')).toEqual([]);
  });
  it('exports everything except the password hash, and deletes only the signed-in person’s data', async () => {
    await createAccount('keep@example.com', 'Keep', 'password-1');
    await savePlace({ name: 'Keep this', lat: 5, lng: 5 });
    await recordScanFeedback({ riskScore: 50, predicted: 'hazy', features: [1] }, 'hazy');
    await createAccount('gone@example.com', 'Gone', 'password-1');
    await savePlace({ name: 'Mine', lat: 1, lng: 1 });
    const data = JSON.parse(await exportMyData());
    expect(data.account).toMatchObject({ email: 'gone@example.com', name: 'Gone' });
    expect(JSON.stringify(data)).not.toMatch(/hash|salt/);
    expect(data.saved.map((p: { name: string }) => p.name)).toEqual(['Mine']);
    expect(data.photoFeedback).toHaveLength(1); // device-wide photo feedback is included
    localStorage.setItem('geotrace_last_place', '{"name":"Mine","lat":1,"lng":1}');
    await deleteMyData();
    expect(currentSession()).toBeNull();
    expect((await db.accounts.toArray()).map(a => a.email)).toEqual(['keep@example.com']);
    expect((await db.places.toArray()).map(p => p.name)).toEqual(['Keep this']);
    expect(await db.scans.count()).toBe(0); // photo feedback is kept per device, so it goes too
    expect(localStorage.getItem('geotrace_last_place')).toBeNull();
  });
  it('keeps a custom name, a note, an alert level and the order of saved places', async () => {
    await createAccount('order@example.com', 'Order', 'password-1');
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
    expect(await findSaved({ name: 'x', lat: 3.001, lng: 3.001 })).toMatchObject({ id: c.id });
    expect(await findSaved({ name: 'x', lat: 9, lng: 9 })).toBeNull();
    await createAccount('other@example.com', 'Other', 'password-1');
    expect(await updatePlace(b.id, { note: 'not mine' })).toBe(false); // another account's place is left alone
  });
});
