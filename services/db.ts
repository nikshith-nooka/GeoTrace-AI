// The app's IndexedDB database (Dexie). Everything here stays in this browser.
//   v1 scans:    photo check feedback (services/feedback.ts)
//   v2 accounts: local accounts (email, name, salted PBKDF2 password hash; services/accounts.ts)
//      places:   saved places and search history, each row owned by one account or the guest
//   v3 http:     saved answers from the public services (services/http.ts), so the last data survives a reload
//   v4           guest-only: every old account's places move to the guest and the accounts table (with its
//                password hashes) is dropped; see migrateAccountSettings for the settings in localStorage
import Dexie, { type Table, type Transaction } from 'dexie';

export type HazeLabel = 'clear' | 'hazy';

export interface ScanFeedback {
  id?: number;
  at: string;
  predicted: HazeLabel;
  riskScore: number;
  label: HazeLabel;
  features: number[];
}

export interface PlaceRow {
  id?: number;
  owner: string; // always 'guest' since v4 (older rows: 'a:<account id>')
  kind: 'saved' | 'history';
  name: string;
  lat: number;
  lng: number;
  at: string;
  // Saved places only, all optional (not indexed, so no schema change):
  label?: string;   // the person's own name for the place
  note?: string;    // a short note
  alertAt?: number; // this place's alert level; the profile's level when missing
  order?: number;   // position in the person's list; newest first when missing
}

/** One saved public-service answer. `size` is the JSON length, for "Your data". */
export interface HttpRow { key: string; at: number; expires: number; size: number; data: unknown }

/** v4 upgrade: every old account's places become the guest's, without duplicates of a place the guest already has. */
export async function accountsToGuest(tx: Transaction) {
  const places = tx.table<PlaceRow, number>('places');
  const rows = await places.toArray();
  const kept = rows.filter(r => r.owner === 'guest');
  for (const r of rows.filter(r => r.owner !== 'guest')) {
    if (kept.some(k => k.kind === r.kind && Math.abs(k.lat - r.lat) < 0.005 && Math.abs(k.lng - r.lng) < 0.005)) await places.delete(r.id!);
    else { await places.update(r.id!, { owner: 'guest' }); kept.push(r); }
  }
}

class GeoTraceDB extends Dexie {
  scans!: Table<ScanFeedback, number>;
  places!: Table<PlaceRow, number>;
  http!: Table<HttpRow, string>;
  constructor() {
    super('geotrace');
    this.version(1).stores({ scans: '++id, at' });
    this.version(2).stores({ scans: '++id, at', accounts: '++id, &email', places: '++id, owner, [owner+kind]' });
    this.version(3).stores({ scans: '++id, at', accounts: '++id, &email', places: '++id, owner, [owner+kind]', http: 'key, expires' });
    this.version(4).stores({ accounts: null }).upgrade(accountsToGuest);
  }
}

export const db = new GeoTraceDB();

/**
 * Settings from the old accounts (localStorage `geotrace_profile_v1:a:<id>`): the guest keeps its own settings, or
 * takes the first account's if it had none. The old session key goes. Runs once at start-up (index.tsx).
 */
export function migrateAccountSettings(store: Storage = localStorage) {
  const prefix = 'geotrace_profile_v1:';
  const old = storageKeys(store).filter(k => k.startsWith(`${prefix}a:`)).sort();
  if (old.length && store.getItem(`${prefix}guest`) == null) store.setItem(`${prefix}guest`, store.getItem(old[0])!);
  for (const k of [...old, 'geotrace_session', 'geotrace_signed_in']) store.removeItem(k);
}

/** Every key in a Storage (Object.keys does not work on every Storage implementation). */
export const storageKeys = (store: Storage = localStorage) => Array.from({ length: store.length }, (_, i) => store.key(i)!);
