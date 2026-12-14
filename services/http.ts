// One cached request layer for every public service the app calls (see airData.ts for the services).
//   Fresh:  an answer younger than the policy's `ttl` is used as it is, with no request.
//   Stale-while-revalidate: up to `ttl + swr` old, the saved answer is used at once and a new one is fetched
//          in the background for next time.
//   Stale-if-error: when the network fails, an answer up to `maxStale` old is returned marked `stale`, so the
//          screen can say "Updated 2 h ago" and offer a retry. Nothing is ever made up: no saved answer, no data.
//   In flight: identical requests made at the same time share one network call.
// Answers are kept in localStorage (key prefix geotrace_http:) so they survive a reload and work offline.
// Each value is stored as "<saved at> <expires at>\n<json>", so old entries can be removed without parsing them.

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

const PREFIX = 'geotrace_http:';
const LEGACY = /^geotrace_(reports_v3|places_|place_|search_|city_dots)/;
type Entry = { at: number; data: unknown };

const parsed = new Map<string, { raw: string | null; entry: Entry }>(); // avoids parsing the same JSON twice
const inflight = new Map<string, Promise<Result<unknown>>>();

const storage = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const keys = (s: Storage) => { const out: string[] = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k) out.push(k); } return out; };

function read(key: string): Entry | null {
  const s = storage();
  let raw: string | null = null;
  try { raw = s?.getItem(PREFIX + key) ?? null; } catch { /* blocked */ }
  const mem = parsed.get(key);
  if (mem && mem.raw === raw) return mem.entry; // raw null with a memory entry: storage was full, keep it for this visit
  if (!raw) { parsed.delete(key); return null; }
  try {
    const nl = raw.indexOf('\n');
    const entry = { at: Number(raw.slice(0, raw.indexOf(' '))), data: JSON.parse(raw.slice(nl + 1)) };
    parsed.set(key, { raw, entry });
    return entry;
  } catch { return null; }
}

function write(key: string, entry: Entry, policy: Policy) {
  const expires = entry.at + Math.max(policy.ttl + (policy.swr ?? 0), policy.maxStale ?? 0);
  const raw = `${entry.at} ${expires}\n${JSON.stringify(entry.data)}`;
  const s = storage();
  try { s?.setItem(PREFIX + key, raw); parsed.set(key, { raw, entry }); return; } catch { /* full: make room below */ }
  if (s) {
    prune(true);
    try { s.setItem(PREFIX + key, raw); parsed.set(key, { raw, entry }); return; } catch { /* still full */ }
  }
  parsed.set(key, { raw: null, entry }); // memory only for this visit
}

/** Removes expired answers and the caches older versions of the app kept. With `hard`, also the oldest half. */
export function prune(hard = false) {
  const s = storage();
  if (!s) return;
  const now = Date.now();
  const mine: { k: string; at: number }[] = [];
  for (const k of keys(s)) {
    if (LEGACY.test(k)) { s.removeItem(k); continue; }
    if (!k.startsWith(PREFIX)) continue;
    const head = (s.getItem(k) ?? '').slice(0, 40).split('\n')[0].split(' ').map(Number);
    if (!(head[1] > now)) s.removeItem(k); else mine.push({ k, at: head[0] });
  }
  if (hard) mine.sort((a, b) => a.at - b.at).slice(0, Math.ceil(mine.length / 2)).forEach(e => s.removeItem(e.k));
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
      write(key, { at, data }, policy);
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
  const hit = read(key);
  const age = hit ? Date.now() - hit.at : Infinity;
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
  parsed.clear();
  const s = storage();
  if (s) for (const k of keys(s)) if (k.startsWith(PREFIX) || LEGACY.test(k)) s.removeItem(k);
}

/** How many answers are saved and roughly how much space they take, for "Your data". */
export function httpCacheStats(): { entries: number; kb: number } {
  const s = storage();
  let entries = 0, chars = 0;
  if (s) for (const k of keys(s)) if (k.startsWith(PREFIX)) { entries++; chars += (s.getItem(k) ?? '').length; }
  return { entries, kb: Math.round((chars * 2) / 1024) };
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

try { prune(); } catch { /* storage blocked */ }
