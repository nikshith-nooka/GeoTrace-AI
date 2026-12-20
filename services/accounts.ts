// Saved places, search history and "Your data". GeoTrace is guest-only: everything is stored in this browser
// (IndexedDB, see db.ts) and nothing is sent to a server. There are no accounts and no passwords.
// Older versions had browser-only accounts; db.ts moves their places to the guest and drops the account rows.
import { db, storageKeys, type PlaceRow } from './db';
import { clearHttpCache, httpCacheStats } from './http';
import type { Place } from '../types';

export const PROFILE_PREFIX = 'geotrace_profile_v1:';
export const HISTORY_LIMIT = 20;
/** Every row and setting belongs to the one guest of this browser. */
export const OWNER = 'guest';

/** The service worker's caches of map pictures (vite.config.ts). They show which areas someone looked at. */
export const MAP_CACHES = ['esri-tiles', 'esri-pictures'];

/** Deletes everything GeoTrace keeps in this browser: places, settings, photo feedback, saved answers and, unless
 * `keepMapPictures`, the cached map pictures. */
export async function deleteMyData({ keepMapPictures = false } = {}): Promise<void> {
  await Promise.all([db.places.clear(), db.scans.clear()]);
  try {
    for (const k of storageKeys()) if (k.startsWith('geotrace_')) localStorage.removeItem(k);
  } catch { /* ignore */ }
  clearHttpCache();
  if (!keepMapPictures && typeof caches !== 'undefined') await Promise.all(MAP_CACHES.map(n => caches.delete(n).catch(() => false)));
}

// ---------- Saved places and search history (owner-scoped) ----------

/** Other things kept on this device for whoever uses it: the last place looked at and which alerts were sent. */
export const DEVICE_KEYS = ['geotrace_last_place', 'geotrace_notified'];

export type SavedPlace = Place & { id: number; at: string; label?: string; note?: string; alertAt?: number; order?: number };

const toPlace = (r: PlaceRow): SavedPlace => ({ id: r.id!, name: r.name, lat: r.lat, lng: r.lng, at: r.at, label: r.label, note: r.note, alertAt: r.alertAt, order: r.order });
/** The name to show: the person's own name for the place, or the place name. */
export const displayName = (p: { name: string; label?: string }) => p.label || p.name;
const samePlace = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.abs(a.lat - b.lat) < 0.005 && Math.abs(a.lng - b.lng) < 0.005;

/** The owner's places of one kind: saved ones in the person's order (new ones first), history newest first. */
export async function listPlaces(kind: PlaceRow['kind']): Promise<SavedPlace[]> {
  const rows = await db.places.where('[owner+kind]').equals([OWNER, kind]).toArray();
  return rows.sort((a, b) => (a.order ?? -1) - (b.order ?? -1) || b.at.localeCompare(a.at) || b.id! - a.id!).map(toPlace); // same millisecond: newest id first
}

/** Is this place saved? Returns the saved row, or null. */
export async function findSaved(p: { lat: number; lng: number }): Promise<SavedPlace | null> {
  return (await listPlaces('saved')).find(s => samePlace(s, p)) ?? null;
}

const LIMITS = { label: 60, note: 280 };

/** Changes the person's name, note or alert level for one of their saved places. Empty text clears it. */
export async function updatePlace(id: number, patch: { label?: string; note?: string; alertAt?: number | null }): Promise<boolean> {
  const row = await db.places.get(id);
  if (!row || row.owner !== OWNER || row.kind !== 'saved') return false;
  const next: Partial<PlaceRow> = {};
  if (patch.label !== undefined) next.label = patch.label.trim().slice(0, LIMITS.label) || undefined;
  if (patch.note !== undefined) next.note = patch.note.trim().slice(0, LIMITS.note) || undefined;
  if (patch.alertAt !== undefined) next.alertAt = patch.alertAt ?? undefined;
  await db.places.put({ ...row, ...next });
  return true;
}

/** Moves a saved place one step up (-1) or down (+1) in the person's list. */
export async function movePlace(id: number, step: -1 | 1): Promise<void> {
  const list = await listPlaces('saved');
  const i = list.findIndex(p => p.id === id), j = i + step;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db.transaction('rw', db.places, () => Promise.all(list.map((p, order) => db.places.update(p.id, { order }))));
}

export async function savePlace(p: Place): Promise<SavedPlace> {
  const existing = (await listPlaces('saved')).find(s => samePlace(s, p));
  if (existing) return existing;
  const row: PlaceRow = { owner: OWNER, kind: 'saved', name: p.name.slice(0, 120), lat: p.lat, lng: p.lng, at: new Date().toISOString() };
  return toPlace({ ...row, id: await db.places.add(row) });
}

/** Removes one of the owner's places. A place that belongs to someone else is left alone. */
export async function removePlace(id: number): Promise<boolean> {
  const row = await db.places.get(id);
  if (!row || row.owner !== OWNER) return false;
  await db.places.delete(id);
  return true;
}

/** Remembers a place the person looked at. Repeats move to the top; only the latest HISTORY_LIMIT are kept. */
export async function addHistory(p: Place): Promise<void> {
  const rows = await db.places.where('[owner+kind]').equals([OWNER, 'history']).toArray();
  const dupes = rows.filter(r => samePlace(r, p)).map(r => r.id!);
  await db.places.bulkDelete(dupes);
  await db.places.add({ owner: OWNER, kind: 'history', name: p.name.slice(0, 120), lat: p.lat, lng: p.lng, at: new Date().toISOString() });
  const all = (await db.places.where('[owner+kind]').equals([OWNER, 'history']).toArray()).sort((a, b) => b.at.localeCompare(a.at) || b.id! - a.id!);
  await db.places.bulkDelete(all.slice(HISTORY_LIMIT).map(r => r.id!));
}

export async function clearHistory(): Promise<void> {
  await db.places.where('[owner+kind]').equals([OWNER, 'history']).delete();
}

const readJSON = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

/** A summary of everything stored, for the Your data page. */
export async function myDataSummary() {
  const saved = await listPlaces('saved');
  return {
    saved: saved.length, notes: saved.filter(p => p.note).length, customNames: saved.filter(p => p.label).length, placeAlerts: saved.filter(p => p.alertAt).length,
    history: (await listPlaces('history')).length,
    photoFeedback: await db.scans.count(),
    lastPlace: readJSON('geotrace_last_place') as Place | null,
    alertsSent: Object.keys(readJSON('geotrace_notified') ?? {}).length,
    cache: httpCacheStats(),
    hasProfile: localStorage.getItem(PROFILE_PREFIX + OWNER) != null,
  };
}

/** Everything GeoTrace keeps in this browser, as one file. */
export async function exportMyData(): Promise<string> {
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    profile: readJSON(PROFILE_PREFIX + OWNER),
    saved: await listPlaces('saved'),
    history: await listPlaces('history'),
    lastPlace: readJSON('geotrace_last_place'),
    alertsSent: readJSON('geotrace_notified'),
    photoFeedback: await db.scans.toArray(),
    savedAnswers: { ...httpCacheStats(), note: 'Copies of public air, place-name and map answers, kept to load faster and work offline. Not personal; not included.' },
  }, null, 2);
}
