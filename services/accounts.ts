// Local accounts, saved places and search history. Everything is stored in this browser only (IndexedDB, see db.ts);
// server accounts come later. Passwords are never stored: only a random salt and a PBKDF2-SHA256 hash.
// Every read and write of places is scoped to the signed-in owner (an account, or the guest on this device), so
// one account never sees or changes another account's places. Note: this protects against other app users on a
// shared device, not against someone who can open the browser's storage tools.
import { useSyncExternalStore } from 'react';
import { db, type AccountRow, type PlaceRow } from './db';
import type { Place } from '../types';

export type Session = { kind: 'account'; id: number; name: string; email: string } | { kind: 'guest' };

const SESSION_KEY = 'geotrace_session';
export const PROFILE_PREFIX = 'geotrace_profile_v1:';
const ITERATIONS = 210_000;
export const HISTORY_LIMIT = 20;

// ---------- Session ----------

let session: Session | null | undefined;
const listeners = new Set<() => void>();

export function currentSession(): Session | null {
  if (session === undefined) {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      session = s && (s.kind === 'guest' || (s.kind === 'account' && Number.isInteger(s.id))) ? s : null;
    } catch { session = null; }
  }
  return session ?? null;
}

function setSession(s: Session | null) {
  session = s;
  try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch { /* keep in memory */ }
  listeners.forEach(l => l());
}

export const subscribeSession = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useSession = () => useSyncExternalStore(subscribeSession, currentSession, currentSession);

/** 'a:<id>' for an account, 'guest' for the guest, null when nobody is signed in. */
export const ownerOf = (s: Session | null) => (s ? (s.kind === 'account' ? `a:${s.id}` : 'guest') : null);
export const currentOwner = () => ownerOf(currentSession());

/** For tests: forget the in-memory session so the next read comes from storage. */
export function resetSessionCache() { session = undefined; }

// ---------- Passwords ----------

const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: ITERATIONS }, key, 256);
  return b64(bits);
}

/** Same-length comparison that does not stop at the first different character. */
function sameText(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export class AccountError extends Error {
  constructor(message: string, public field: 'email' | 'name' | 'password' | 'form' = 'form') { super(message); this.name = 'AccountError'; }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function createAccount(email: string, name: string, password: string): Promise<Session> {
  const e = email.trim().toLowerCase(), n = name.trim();
  if (!EMAIL.test(e)) throw new AccountError('Enter an email address like name@example.com.', 'email');
  if (!n || n.length > 60) throw new AccountError('Enter a name of 1 to 60 characters.', 'name');
  if (password.length < 8) throw new AccountError('Use at least 8 characters for the password.', 'password');
  if (await db.accounts.where('email').equals(e).count()) throw new AccountError('An account with this email already exists on this device. Sign in instead.', 'email');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const id = await db.accounts.add({ email: e, name: n, salt: b64(salt), hash: await derive(password, salt), createdAt: new Date().toISOString() });
  const s: Session = { kind: 'account', id, name: n, email: e };
  setSession(s);
  return s;
}

export async function signIn(email: string, password: string): Promise<Session> {
  const row = await db.accounts.where('email').equals(email.trim().toLowerCase()).first();
  const hash = row ? await derive(password, unb64(row.salt)) : await derive(password, new Uint8Array(16)); // same work either way
  if (!row || !sameText(hash, row.hash)) throw new AccountError('That email and password do not match an account on this device.');
  const s: Session = { kind: 'account', id: row.id!, name: row.name, email: row.email };
  setSession(s);
  return s;
}

export const continueAsGuest = () => setSession({ kind: 'guest' });
export const signOut = () => setSession(null);

export async function accountDetails(): Promise<Pick<AccountRow, 'email' | 'name' | 'createdAt'> | null> {
  const s = currentSession();
  if (s?.kind !== 'account') return null;
  const row = await db.accounts.get(s.id);
  return row ? { email: row.email, name: row.name, createdAt: row.createdAt } : null;
}

/** Deletes the signed-in account (or the guest's data) with its places and settings, then signs out. */
export async function deleteMyData(): Promise<void> {
  const owner = requireOwner();
  const s = currentSession()!;
  await db.places.where('owner').equals(owner).delete();
  if (s.kind === 'account') await db.accounts.delete(s.id);
  try { localStorage.removeItem(PROFILE_PREFIX + owner); } catch { /* ignore */ }
  setSession(null);
}

// ---------- Saved places and search history (owner-scoped) ----------

function requireOwner(): string {
  const owner = currentOwner();
  if (!owner) throw new AccountError('Sign in or continue as a guest to keep places.');
  return owner;
}

export type SavedPlace = Place & { id: number; at: string };

const toPlace = (r: PlaceRow): SavedPlace => ({ id: r.id!, name: r.name, lat: r.lat, lng: r.lng, at: r.at });
const samePlace = (a: Place, b: Place) => Math.abs(a.lat - b.lat) < 0.005 && Math.abs(a.lng - b.lng) < 0.005;

/** The owner's places of one kind, newest first. Empty when nobody is signed in. */
export async function listPlaces(kind: PlaceRow['kind']): Promise<SavedPlace[]> {
  const owner = currentOwner();
  if (!owner) return [];
  const rows = await db.places.where('[owner+kind]').equals([owner, kind]).toArray();
  return rows.sort((a, b) => b.at.localeCompare(a.at) || b.id! - a.id!).map(toPlace); // same millisecond: newest id first
}

export async function savePlace(p: Place): Promise<SavedPlace> {
  const owner = requireOwner();
  const existing = (await listPlaces('saved')).find(s => samePlace(s, p));
  if (existing) return existing;
  const row: PlaceRow = { owner, kind: 'saved', name: p.name.slice(0, 120), lat: p.lat, lng: p.lng, at: new Date().toISOString() };
  return toPlace({ ...row, id: await db.places.add(row) });
}

/** Removes one of the owner's places. A place that belongs to someone else is left alone. */
export async function removePlace(id: number): Promise<boolean> {
  const owner = requireOwner();
  const row = await db.places.get(id);
  if (!row || row.owner !== owner) return false;
  await db.places.delete(id);
  return true;
}

/** Remembers a place the person looked at. Repeats move to the top; only the latest HISTORY_LIMIT are kept. */
export async function addHistory(p: Place): Promise<void> {
  const owner = currentOwner();
  if (!owner) return; // nobody signed in: nothing is kept
  const rows = await db.places.where('[owner+kind]').equals([owner, 'history']).toArray();
  const dupes = rows.filter(r => samePlace(r, p)).map(r => r.id!);
  await db.places.bulkDelete(dupes);
  await db.places.add({ owner, kind: 'history', name: p.name.slice(0, 120), lat: p.lat, lng: p.lng, at: new Date().toISOString() });
  const all = (await db.places.where('[owner+kind]').equals([owner, 'history']).toArray()).sort((a, b) => b.at.localeCompare(a.at) || b.id! - a.id!);
  await db.places.bulkDelete(all.slice(HISTORY_LIMIT).map(r => r.id!));
}

export async function clearHistory(): Promise<void> {
  const owner = requireOwner();
  await db.places.where('[owner+kind]').equals([owner, 'history']).delete();
}

/** Everything stored for the signed-in person, without the password hash or salt. */
export async function exportMyData(): Promise<string> {
  const owner = requireOwner();
  const account = await accountDetails();
  let profile: unknown = null;
  try { profile = JSON.parse(localStorage.getItem(PROFILE_PREFIX + owner) || 'null'); } catch { /* ignore */ }
  return JSON.stringify({ exportedAt: new Date().toISOString(), account, profile, saved: await listPlaces('saved'), history: await listPlaces('history') }, null, 2);
}
