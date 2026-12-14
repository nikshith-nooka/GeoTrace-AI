// The personal daily briefing: for each place, the AQI now, the cleanest and worst hour of the day and the best
// window for the person's outdoor activity, all read from the live hourly forecast (Open-Meteo / Copernicus CAMS).
// Pure functions, no network. Missing hours are skipped, never filled in; if the forecast has too few hours, the
// answer is null and the screen says so.
import { level } from './aqi';
import { ACTIVITIES, formatHour, type Activity, type Profile, type Sensitivity } from './profile';

/** The parts of an Open-Meteo answer the briefing reads. Times are local to the place ("2026-12-15T06:00"). */
export interface HourlyAqi { current: { time: string }; hourly: { time: string[]; us_aqi: (number | null)[] } }
export interface Hour { time: string; aqi: number }
export interface Window { start: string; end: string; aqi: number } // 'HH:MM'; aqi = the highest hour inside

const hourOf = (t: string) => +t.slice(11, 13);
const hhmm = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

/** Index of the current hour in the hourly list (or the next one after it). */
function nowIdx(air: HourlyAqi): number {
  const i = air.hourly.time.findIndex(t => t.slice(0, 13) === air.current.time.slice(0, 13));
  if (i >= 0) return i;
  const next = air.hourly.time.findIndex(t => t > air.current.time);
  return next >= 0 ? next : air.hourly.time.length;
}

/** Hours with a value from index `from` on, for `count` hours. */
function hoursFrom(air: HourlyAqi, from: number, count: number): Hour[] {
  const out: Hour[] = [];
  for (let i = Math.max(0, from); i < Math.min(from + count, air.hourly.time.length); i++) {
    const v = air.hourly.us_aqi[i];
    if (v != null) out.push({ time: air.hourly.time[i], aqi: Math.round(v) });
  }
  return out;
}

/** The hours left today (from now). Late in the evening, when fewer than 3 are left, tomorrow's hours instead. */
export function dayHours(air: HourlyAqi): { day: 'today' | 'tomorrow'; hours: Hour[] } {
  const i0 = nowIdx(air);
  const today = air.current.time.slice(0, 10);
  const all = hoursFrom(air, i0, air.hourly.time.length);
  const left = all.filter(h => h.time.slice(0, 10) === today);
  if (left.length >= 3) return { day: 'today', hours: left };
  const tomorrow = all.find(h => h.time.slice(0, 10) > today)?.time.slice(0, 10);
  return { day: 'tomorrow', hours: tomorrow ? all.filter(h => h.time.slice(0, 10) === tomorrow) : [] };
}

/** The next 24 hours from now as { time: 'HH:MM', aqi }, now first (for alerts). */
export const next24Hours = (air: HourlyAqi) => hoursFrom(air, nowIdx(air), 24).map(h => ({ time: h.time.slice(11, 16), aqi: h.aqi }));

/** Cleanest and worst hour (the earliest one on a tie). Null without hours. */
export function bestWorst(hours: Hour[]): { best: Hour; worst: Hour } | null {
  if (!hours.length) return null;
  let best = hours[0], worst = hours[0];
  for (const h of hours) { if (h.aqi < best.aqi) best = h; if (h.aqi > worst.aqi) worst = h; }
  return { best, worst };
}

/**
 * The best `length`-hour window that fits inside one of `ranges` ([fromHour, toHour), local time), using only
 * consecutive hours that have a value. Windows are compared by their worst hour, then their average, then the
 * earliest start. Null when no window fits (for example late in the day, or hours missing).
 */
export function bestWindow(hours: Hour[], length: number, ranges: [number, number][]): Window | null {
  let best: { i: number; max: number; mean: number } | null = null;
  for (let i = 0; i + length <= hours.length; i++) {
    const w = hours.slice(i, i + length);
    const h0 = hourOf(w[0].time);
    const consecutive = w.every((h, k) => k === 0 || (Date.parse(`${h.time}:00Z`) - Date.parse(`${w[k - 1].time}:00Z`)) === 3_600_000);
    if (!consecutive || !ranges.some(([a, b]) => h0 >= a && h0 + length <= b)) continue;
    const max = Math.max(...w.map(h => h.aqi)), mean = w.reduce((s, h) => s + h.aqi, 0) / length;
    if (!best || max < best.max || (max === best.max && mean < best.mean)) best = { i, max, mean };
  }
  if (!best) return null;
  const start = hourOf(hours[best.i].time);
  return { start: hhmm(start), end: hhmm(start + length), aqi: best.max };
}

/** What the window means for this person: EPA levels, one step more careful for sensitive groups. */
export function windowAdvice(aqi: number, sensitivities: Sensitivity[]): string {
  const lvl = level(aqi) + (sensitivities.length && aqi > 50 ? 1 : 0);
  if (lvl === 0) return 'Good air: go ahead.';
  if (lvl === 1) return 'Fine for most people. If you are unusually sensitive, keep it shorter or easier.';
  if (lvl === 2) return sensitivities.length ? 'Even the best hours reach a level that affects your group: keep it short and easy, or move it indoors.' : 'Fine for most people, but sensitive groups should keep it short and easy.';
  return `Even the best hours are unhealthy${sensitivities.length && level(aqi) === 2 ? ' for your group' : ''}: move it indoors or to another day.`;
}

export interface Briefing {
  aqi: number | null;
  day: 'today' | 'tomorrow';
  best: Hour | null;
  worst: Hour | null;
  window: Window | null;
  line: string | null; // "Best window for your run: 06:00–08:00 (AQI 41 or lower)."
  advice: string | null;
}

/** The briefing for one place. `currentAqi` is the model's current value (null when missing). */
export function briefingFor(air: HourlyAqi, currentAqi: number | null, profile: Pick<Profile, 'activity' | 'sensitivities' | 'clock'>): Briefing {
  const { day, hours } = dayHours(air);
  const bw = bestWorst(hours);
  const act = ACTIVITIES.find(a => a.id === profile.activity);
  const window = act ? bestWindow(hours, act.length, act.ranges) : null;
  const t = (s: string) => formatHour(s, profile.clock);
  return {
    aqi: currentAqi == null ? null : Math.round(currentAqi), day,
    best: bw?.best ?? null, worst: bw?.worst ?? null, window,
    line: act && window ? `Best window for ${act.noun}${day === 'tomorrow' ? ' tomorrow' : ''}: ${t(window.start)}–${t(window.end)} (AQI ${window.aqi} or lower).` : null,
    advice: window ? windowAdvice(window.aqi, profile.sensitivities) : null,
  };
}

export const activityLabel = (a: Activity | null) => ACTIVITIES.find(x => x.id === a)?.label ?? null;
