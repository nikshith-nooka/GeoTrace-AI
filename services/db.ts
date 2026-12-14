// The app's IndexedDB database (Dexie). Everything here stays in this browser.
//   v1 scans:    photo check feedback (services/feedback.ts)
//   v2 accounts: local accounts (email, name, salted PBKDF2 password hash; services/accounts.ts)
//      places:   saved places and search history, each row owned by one account or the guest
import Dexie, { type Table } from 'dexie';

export type HazeLabel = 'clear' | 'hazy';

export interface ScanFeedback {
  id?: number;
  at: string;
  predicted: HazeLabel;
  riskScore: number;
  label: HazeLabel;
  features: number[];
}

export interface AccountRow {
  id?: number;
  email: string; // lower-case, unique
  name: string;
  salt: string;  // base64
  hash: string;  // base64 PBKDF2-SHA256
  createdAt: string;
}

export interface PlaceRow {
  id?: number;
  owner: string; // 'a:<account id>' or 'guest'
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

class GeoTraceDB extends Dexie {
  scans!: Table<ScanFeedback, number>;
  accounts!: Table<AccountRow, number>;
  places!: Table<PlaceRow, number>;
  constructor() {
    super('geotrace');
    this.version(1).stores({ scans: '++id, at' });
    this.version(2).stores({ scans: '++id, at', accounts: '++id, &email', places: '++id, owner, [owner+kind]' });
  }
}

export const db = new GeoTraceDB();
