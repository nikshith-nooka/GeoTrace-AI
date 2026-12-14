import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { AccountError, addHistory, clearHistory, continueAsGuest, createAccount, currentSession, deleteMyData, exportMyData, HISTORY_LIMIT, listPlaces, removePlace, resetSessionCache, savePlace, signIn, signOut } from '../services/accounts';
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
    await deleteMyData();
    expect(currentSession()).toBeNull();
    expect((await db.accounts.toArray()).map(a => a.email)).toEqual(['keep@example.com']);
    expect((await db.places.toArray()).map(p => p.name)).toEqual(['Keep this']);
    expect(await db.scans.count()).toBe(1); // photo feedback is not account data
  });
});
