// Numbers behind Rankings, Compare and Trends. Pure functions over data the app fetched (Open-Meteo / Copernicus
// CAMS): places with no value or missing data are left out and counted, never filled in, and every pattern says how
// many days or hours it rests on.
import type { City, Region } from '../data/cities';
import type { AirData } from './airData';
import type { Place } from '../types';

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const r1 = (v: number) => Math.round(v * 10) / 10;

export const distanceKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

// ---------- Rankings ----------

export interface RankRow { city: City; aqi: number; time: string | null; km?: number }
export type Scope = { region: Region | 'All' } | { near: { lat: number; lng: number }; count: number };

/**
 * The tracked cities in scope with a usable value, cleanest first, and how many in scope had none (no value, or
 * every main pollutant at 0). "Near" keeps the `count` nearest cities, whatever their data, before dropping gaps.
 */
export function rankCities(cities: City[], live: { aqis: (number | null)[]; missing: boolean[]; times: (string | null)[] }, scope: Scope): { rows: RankRow[]; noData: number } {
  let picked = cities.map((city, i) => ({ city, i, km: 'near' in scope ? distanceKm(scope.near, city) : undefined }));
  picked = 'near' in scope
    ? picked.sort((a, b) => a.km! - b.km!).slice(0, scope.count)
    : picked.filter(p => scope.region === 'All' || p.city.region === scope.region);
  const rows: RankRow[] = [];
  let noData = 0;
  for (const p of picked) {
    const v = live.aqis[p.i];
    if (v == null || live.missing[p.i]) { noData++; continue; }
    rows.push({ city: p.city, aqi: Math.round(v), time: live.times[p.i] ?? null, ...(p.km != null ? { km: Math.round(p.km) } : {}) });
  }
  rows.sort((a, b) => a.aqi - b.aqi || a.city.name.localeCompare(b.city.name));
  return { rows, noData };
}

// ---------- Compare (shareable link) ----------

export const MAX_COMPARE = 4;

/** The compare link's query: place names and coordinates only, nothing about the person. */
export function compareQuery(places: Place[]): string {
  const q = new URLSearchParams();
  for (const p of places.slice(0, MAX_COMPARE)) q.append('p', `${p.lat.toFixed(4)},${p.lng.toFixed(4)},${cleanName(p.name)}`);
  return q.toString();
}

const NAME_MAX = 80;

/**
 * A place name from a link, made safe to show: control characters and angle brackets removed, cut to 80
 * characters. Names are always rendered as text by React, never as HTML; this is a second line of defence.
 */
export const cleanName = (raw: string) => raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, NAME_MAX).trim();

/** A coordinate from a link: a plain decimal number within the range, rounded to 4 decimals (about 11 m). */
function coord(raw: string | null, max: number): number | null {
  if (!raw || !/^-?\d{1,3}(\.\d{1,12})?$/.test(raw.trim())) return null;
  const v = Number(raw);
  return Math.abs(v) <= max ? Math.round(v * 1e4) / 1e4 : null;
}

/** Places read back from a compare link (`p=lat,lng,name`). Bad entries are skipped; at most four, no repeats. */
export function parseCompare(params: URLSearchParams): Place[] {
  const out: Place[] = [];
  for (const raw of params.getAll('p').slice(0, 20)) {
    const [la, ln, ...rest] = raw.split(',');
    const lat = coord(la, 90), lng = coord(ln ?? null, 180), name = cleanName(rest.join(','));
    if (lat == null || lng == null || !name) continue;
    if (out.some(p => Math.abs(p.lat - lat) < 0.005 && Math.abs(p.lng - lng) < 0.005)) continue;
    out.push({ name, lat, lng });
    if (out.length === MAX_COMPARE) break;
  }
  return out;
}

/** One place from a map or data link (`lat=..&lng=..&name=..`), or null. The name may be empty. */
export function parsePoint(params: URLSearchParams): Place | null {
  const lat = coord(params.get('lat'), 90), lng = coord(params.get('lng'), 180);
  return lat == null || lng == null ? null : { name: cleanName(params.get('name') ?? ''), lat, lng };
}

// ---------- Trends (30 days, by weekday and by hour) ----------

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Day of the week (0 = Monday) of a local date "2026-12-15". */
const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

/**
 * Daily average AQI grouped by weekday, from complete past days (12 or more hourly values). `days` is how many
 * days each average rests on (about 4 in 30 days), so one smoky day can move it.
 */
export function weekdayPattern(air: Pick<AirData, 'current' | 'hourly'>): { day: string; aqi: number | null; days: number }[] {
  const today = air.current.time.slice(0, 10);
  const byDate = new Map<string, number[]>();
  air.hourly.time.forEach((t, i) => {
    const v = air.hourly.us_aqi[i];
    const d = t.slice(0, 10);
    if (v == null || d >= today) return;
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d)!.push(v);
  });
  const groups = WEEKDAYS.map(() => [] as number[]);
  for (const [d, v] of byDate) if (v.length >= 12) groups[weekday(d)].push(mean(v));
  return groups.map((g, i) => ({ day: WEEKDAYS[i], aqi: g.length ? Math.round(mean(g)) : null, days: g.length }));
}

/** Average PM2.5 (µg/m³) for each local hour over the past days, with how many hourly values each rests on. */
export function hourPattern(air: Pick<AirData, 'current' | 'hourly'>): { hour: number; pm25: number | null; n: number }[] {
  const today = air.current.time.slice(0, 10);
  const groups = Array.from({ length: 24 }, () => [] as number[]);
  air.hourly.time.forEach((t, i) => {
    const v = air.hourly.pm2_5[i];
    if (v != null && t.slice(0, 10) < today) groups[+t.slice(11, 13)].push(v);
  });
  return groups.map((g, hour) => ({ hour, pm25: g.length ? r1(mean(g)) : null, n: g.length }));
}

/**
 * Whether a pattern is worth reading: the gap between the highest and lowest group compared with the typical
 * group. Weekday groups rest on about 4 days each, so a small gap is called "no clear pattern".
 */
export function patternStrength(values: (number | null)[]): 'clear' | 'weak' | 'none' {
  const v = values.filter((x): x is number => x != null);
  if (v.length < 3) return 'none';
  const spread = (Math.max(...v) - Math.min(...v)) / Math.max(1, mean(v));
  return spread >= 0.3 ? 'clear' : spread >= 0.12 ? 'weak' : 'none';
}
