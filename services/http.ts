// One cached request layer for every public service the app calls (see airData.ts for the services).
//   Fresh:  an answer younger than the policy's `ttl` is used as it is, with no request.
//   Stale-while-revalidate: up to `ttl + swr` old, the saved answer is used at once and a new one is fetched
//          in the background for next time.
//   Stale-if-error: when the network fails, an answer up to `maxStale` old is returned marked `stale`, so the
//          screen can say "Updated 2 h ago" and offer a retry. Nothing is ever made up: no saved answer, no data.
//   In flight: identical requests made at the same time share one network call.
// Answers are kept in IndexedDB (the `http` table in db.ts), so the last data survives a reload and works offline.
// All saved answers are read into memory once at start-up; after that reads are instant and writes go to both.
// While offline, every saved answer that is not too old is returned marked `stale`, so the screen says how old it is.
import { db, type HttpRow } from './db';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

export interface Policy { ttl: number; swr?: number; maxStale?: number }

/** Time limits per source, chosen for how often each source changes. */
export const POLICIES = {
  air: { ttl: 15 * MIN, swr: 45 * MIN, maxStale: DAY },          // CAMS current values update about hourly
  history: { ttl: HOUR, swr: 5 * HOUR, maxStale: 7 * DAY },       // 30 days of hours: the last hour changes, the rest does not
  geocode: { ttl: 30 * DAY, maxStale: 90 * DAY },                 // place names barely change
  names: { ttl: 30 * DAY, maxStale: 90 * DAY },                   // Nominatim asks for caching
  places: { ttl: 7 * DAY, maxStale: 30 * DAY },                   // hospitals and parks change slowly
} satisfies Record<string, Policy>;

export interface Result<T> { data: T; at: number; stale: boolean; fromCache: boolean }

const PREFIX = 'geotrace_http:'; // where earlier versions kept answers, in localStorage
const LEGACY = /^geotrace_(reports_v3|places_|place_|search_|city_dots)/;

const mem = new Map<string, HttpRow>();
const inflight = new Map<string, Promise<Result<unknown>>>();
let writes: Promise<unknown> = Promise.resolve();

const storage = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const keys = (s: Storage) => { const out: string[] = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k) out.push(k); } return out; };
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
const save = (job: () => Promise<unknown>) => { writes = writes.then(job).catch(() => { /* IndexedDB blocked or full: memory only */ }); };

/** Moves answers older versions kept in localStorage ("<saved at> <expires at>\n<json>") into IndexedDB. */
function moveLegacy(now: number): HttpRow[] {
  const s = storage();
  const rows: HttpRow[] = [];
  if (!s) return rows;
  for (const k of keys(s)) {
    if (!k.startsWith(PREFIX) && !LEGACY.test(k)) continue;
    const raw = s.getItem(k) ?? '';
    s.removeItem(k);
    if (!k.startsWith(PREFIX)) continue;
    const [at, expires] = raw.slice(0, raw.indexOf('\n')).split(' ').map(Number);
    try { if (expires > now) rows.push({ key: k.slice(PREFIX.length), at, expires, size: raw.length, data: JSON.parse(raw.slice(raw.indexOf('\n') + 1)) }); } catch { /* unreadable: dropped */ }
  }
  return rows;
}

/** Reads every saved answer that has not expired into memory (once, at start-up). */
const ready: Promise<void> = (async () => {
  const now = Date.now();
  try {
    const old = moveLegacy(now);
    if (old.length) await db.http.bulkPut(old);
    for (const r of await db.http.where('expires').above(now).toArray()) if (!mem.has(r.key)) mem.set(r.key, r);
    await db.http.where('expires').belowOrEqual(now).delete();
  } catch { /* IndexedDB blocked: answers are kept in memory for this visit */ }
})();

/** Resolves when every answer saved so far has reached IndexedDB (for tests). */
export const persisted = () => ready.then(() => writes);

const read = (key: string) => mem.get(key) ?? null;

function write(key: string, at: number, data: unknown, policy: Policy) {
  const json = JSON.stringify(data);
  const row: HttpRow = { key, at, expires: at + Math.max(policy.ttl + (policy.swr ?? 0), policy.maxStale ?? 0), size: json.length, data };
  mem.set(key, row);
  save(() => db.http.put(row));
}

/** Removes expired answers and the caches older versions of the app kept. */
export function prune() {
  const now = Date.now();
  for (const [k, r] of mem) if (r.expires <= now) mem.delete(k);
  const s = storage();
  if (s) for (const k of keys(s)) if (k.startsWith(PREFIX) || LEGACY.test(k)) s.removeItem(k);
  save(() => db.http.where('expires').belowOrEqual(now).delete());
}

/** The saved answer if it is still fresh (no request is made), else null. */
export function peek<T>(key: string, policy: Policy): T | null {
  const hit = read(key);
  return hit && Date.now() - hit.at < policy.ttl ? hit.data as T : null;
}

function revalidate<T>(key: string, policy: Policy, load: () => Promise<T>): Promise<Result<T>> {
  let p = inflight.get(key) as Promise<Result<T>> | undefined;
  if (!p) {
    p = load().then(data => {
      const at = Date.now();
      write(key, at, data, policy);
      return { data, at, stale: false, fromCache: false };
    }).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/**
 * The answer for `key`: from the cache when fresh enough, otherwise from `load()`. `load` should throw on any
 * failure (failures are never cached). `onUpdate` receives the background refresh, if one runs.
 */
export async function cached<T>(key: string, policy: Policy, load: () => Promise<T>, onUpdate?: (r: Result<T>) => void): Promise<Result<T>> {
  await ready;
  const hit = read(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && offline() && age < Math.max(policy.ttl, policy.maxStale ?? 0)) return { data: hit.data as T, at: hit.at, stale: true, fromCache: true };
  if (hit && age < policy.ttl) return { data: hit.data as T, at: hit.at, stale: false, fromCache: true };
  if (hit && age < policy.ttl + (policy.swr ?? 0)) {
    revalidate(key, policy, load).then(r => onUpdate?.(r), () => { /* keep the saved answer */ });
    return { data: hit.data as T, at: hit.at, stale: false, fromCache: true };
  }
  try {
    return await revalidate(key, policy, load);
  } catch (e) {
    if (hit && age < (policy.maxStale ?? 0)) return { data: hit.data as T, at: hit.at, stale: true, fromCache: true };
    throw e;
  }
}

/** Forgets every saved answer (Settings, and when someone deletes their data). */
export function clearHttpCache() {
  mem.clear();
  const s = storage();
  if (s) for (const k of keys(s)) if (k.startsWith(PREFIX) || LEGACY.test(k)) s.removeItem(k);
  save(() => db.http.clear());
}

/** How many answers are saved and roughly how much space they take, for "Your data". */
export function httpCacheStats(): { entries: number; kb: number } {
  let chars = 0;
  for (const r of mem.values()) chars += r.size;
  return { entries: mem.size, kb: Math.round((chars * 2) / 1024) };
}

/** "just now", "5 min ago", "2 h ago", "3 days ago". */
export function timeAgo(at: number, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - at) / MIN));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

