// The person's settings, chosen in the optional setup (/welcome) and changed in Settings. Stored on this device
// only (localStorage). Every screen reads them through useProfile():
//   homeCity      -> the place the Today screen shows and the chat's default place
//   sensitivities -> the "For you" guidance on Today and in every location report (personalAdvice)
//   alertAt       -> the alert banner when the air now, or in the next 24 hours, reaches this AQI (alertFor)
//   distance      -> km or miles for nearby places; clock -> 24-hour or 12-hour times everywhere
//   theme         -> light, dark or follow the system; mapTheme -> day or night globe imagery (auto follows theme)
//   activity      -> what the person does outdoors (optional): the dashboard briefing finds the best window for it
//   notify        -> browser notifications when a forecast reaches the alert level, only while the app is open
// Settings belong to the signed-in owner (an account or the guest). With nobody signed in, the defaults apply.
// Health text is general public guidance (US EPA AQI guidance, EPA-454/B-24-002), never a diagnosis.
import { useSyncExternalStore } from 'react';
import type { Place } from '../types';
import { band, level } from './aqi';
import { currentOwner, PROFILE_PREFIX, subscribeSession } from './accounts';

export type Sensitivity = 'asthma' | 'heart' | 'children' | 'older' | 'pregnant' | 'outdoor';
export type Theme = 'system' | 'light' | 'dark';
export type Activity = 'run' | 'cycle' | 'kids' | 'commute';

export interface Profile {
  homeCity: Place | null;
  sensitivities: Sensitivity[];
  distance: 'km' | 'mi';
  clock: '24h' | '12h';
  alertAt: number;
  theme: Theme;
  mapTheme: 'auto' | 'day' | 'night';
  setup: 'done' | 'skipped' | null; // null: the setup has not been offered yet
  activity: Activity | null;
  notify: boolean;
}

export const SENSITIVITIES: { id: Sensitivity; label: string; hint: string }[] = [
  { id: 'asthma', label: 'Asthma or another lung condition', hint: 'Includes COPD' },
  { id: 'heart', label: 'A heart condition', hint: 'Heart or blood vessel disease' },
  { id: 'children', label: 'Children at home', hint: 'Children breathe more air for their size' },
  { id: 'older', label: 'Older adults', hint: 'Aged 65 or over' },
  { id: 'pregnant', label: 'Pregnancy', hint: 'Listed by the EPA as a sensitive group' },
  { id: 'outdoor', label: 'Exercise or work outdoors', hint: 'Long or hard effort outside' },
];

/** What people do outdoors, with the hours it usually happens and how long a window to look for. */
export const ACTIVITIES: { id: Activity; label: string; noun: string; ranges: [number, number][]; length: number }[] = [
  { id: 'run', label: 'Run', noun: 'your run', ranges: [[5, 22]], length: 2 },
  { id: 'cycle', label: 'Cycle', noun: 'your ride', ranges: [[5, 22]], length: 2 },
  { id: 'kids', label: 'Walk or play with children', noun: 'time outside with the children', ranges: [[7, 20]], length: 2 },
  { id: 'commute', label: 'Walk or cycle to work', noun: 'your commute', ranges: [[6, 10], [16, 20]], length: 1 },
];

export const ALERT_LEVELS = [
  { aqi: 51, label: 'Moderate or worse', hint: 'AQI above 50' },
  { aqi: 101, label: 'Unhealthy for sensitive groups or worse', hint: 'AQI above 100' },
  { aqi: 151, label: 'Unhealthy or worse', hint: 'AQI above 150' },
  { aqi: 201, label: 'Very unhealthy or worse', hint: 'AQI above 200' },
] as const;

export const DEFAULT_PROFILE: Profile = { homeCity: null, sensitivities: [], distance: 'km', clock: '24h', alertAt: 101, theme: 'system', mapTheme: 'auto', setup: null, activity: null, notify: false };

export const ALERT_VALUES: number[] = ALERT_LEVELS.map(a => a.aqi);

/** Reads stored settings, dropping anything malformed or unknown, so a bad value can never break a screen. */
export function parseProfile(raw: unknown): Profile {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const city = p.homeCity as Place | null | undefined;
  const validCity = city && typeof city.name === 'string' && Number.isFinite(city.lat) && Number.isFinite(city.lng)
    && Math.abs(city.lat) <= 90 && Math.abs(city.lng) <= 180 ? { name: city.name.slice(0, 120), lat: city.lat, lng: city.lng } : null;
  const ids = SENSITIVITIES.map(s => s.id) as string[];
  return {
    homeCity: validCity,
    sensitivities: Array.isArray(p.sensitivities) ? [...new Set(p.sensitivities.filter((s): s is Sensitivity => ids.includes(s as string)))] : [],
    distance: p.distance === 'mi' ? 'mi' : 'km',
    clock: p.clock === '12h' ? '12h' : '24h',
    alertAt: ALERT_VALUES.includes(p.alertAt as number) ? p.alertAt as number : DEFAULT_PROFILE.alertAt,
    theme: p.theme === 'light' || p.theme === 'dark' ? p.theme : 'system',
    mapTheme: p.mapTheme === 'day' || p.mapTheme === 'night' ? p.mapTheme : 'auto',
    setup: p.setup === 'done' || p.setup === 'skipped' ? p.setup : null,
    activity: ACTIVITIES.some(a => a.id === p.activity) ? p.activity as Activity : null,
    notify: p.notify === true,
  };
}

let current: { owner: string | null; profile: Profile } | null = null;
const listeners = new Set<() => void>();

export function loadProfile(): Profile {
  const owner = currentOwner();
  if (!current || current.owner !== owner) {
    let profile = { ...DEFAULT_PROFILE };
    if (owner) {
      try { profile = parseProfile(JSON.parse(localStorage.getItem(PROFILE_PREFIX + owner) || 'null')); } catch { /* defaults */ }
    }
    current = { owner, profile };
  }
  return current.profile;
}

/** Saves changes for the signed-in owner. With nobody signed in, changes last for this visit only. */
export function saveProfile(patch: Partial<Profile>): Profile {
  const owner = currentOwner();
  const profile = parseProfile({ ...loadProfile(), ...patch });
  current = { owner, profile };
  if (owner) {
    try { localStorage.setItem(PROFILE_PREFIX + owner, JSON.stringify(profile)); } catch { /* storage full or blocked: keep it for this visit */ }
  }
  listeners.forEach(l => l());
  return profile;
}

/** For tests: forget the in-memory copy so the next read comes from storage. */
export function resetProfileCache() { current = null; }

const subscribe = (l: () => void) => {
  listeners.add(l);
  const off = subscribeSession(l); // a different person signing in means different settings
  return () => { listeners.delete(l); off(); };
};
export const useProfile = () => useSyncExternalStore(subscribe, loadProfile, loadProfile);

// ---------- Guidance for the person ----------

const isSensitive = (s: Sensitivity[]) => s.length > 0;

const GROUP_NOTES: Record<Sensitivity, string> = {
  asthma: 'With asthma or a lung condition, follow your action plan and keep your quick-relief medicine with you.',
  heart: 'With a heart condition, palpitations, shortness of breath or unusual tiredness can be a sign to stop; contact your doctor if they happen.',
  children: 'Children breathe more air for their size: plan shorter, calmer outdoor play with more breaks.',
  older: 'Older adults are more likely to feel effects: take it easier outdoors.',
  pregnant: 'The EPA lists pregnant people as a sensitive group: take it easier outdoors.',
  outdoor: 'For outdoor work or exercise, plan the hardest effort for the cleaner hours.',
};

export const HEALTH_NOTE = 'General guidance from the US EPA, not medical advice. If you have symptoms, talk to a doctor.';

/**
 * What the air means for this person. Without sensitivities it is the EPA advice for everyone. With any, it uses
 * the EPA advice for sensitive groups, one level stricter at Moderate, plus a short note per group from Moderate up.
 */
export function personalAdvice(aqi: number, sensitivities: Sensitivity[]): { headline: string; notes: string[] } {
  const lvl = level(aqi);
  if (!isSensitive(sensitivities)) return { headline: band(aqi).advice, notes: [] };
  const headline = [
    'A good day to be active outside, for you too.',
    'You may be more sensitive than most: keep long or hard outdoor activity shorter and watch for coughing or shortness of breath.',
    'This level affects your group: make outdoor activity shorter and less intense, and take more breaks.',
    'Avoid long or hard outdoor activity. Move it indoors or to another day.',
    'Avoid all physical activity outdoors and keep windows closed if the air indoors is cleaner.',
    'Stay indoors with windows closed and avoid all physical activity outdoors.',
  ][lvl];
  return { headline, notes: lvl === 0 ? [] : sensitivities.map(s => GROUP_NOTES[s]) };
}

/** Does the air reach the person's alert level now, or later in the hours given? Hours are [{ time: 'HH:MM', aqi }], now first. */
export function alertFor(nowAqi: number, hours: { time: string; aqi: number }[], alertAt: number): { when: 'now' | 'later'; aqi: number; time: string } | null {
  if (Math.round(nowAqi) >= alertAt) return { when: 'now', aqi: Math.round(nowAqi), time: '' };
  const first = hours.slice(1).find(h => h.aqi >= alertAt);
  return first ? { when: 'later', aqi: first.aqi, time: first.time } : null;
}

// ---------- Units ----------

export const formatDistance = (km: number, unit: Profile['distance']) => {
  const v = unit === 'mi' ? km * 0.621371 : km;
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${unit}`;
};

/** '14:00' -> '14:00' or '2 pm'; '00:30' -> '12:30 am'. */
export function formatHour(hhmm: string, clock: Profile['clock']): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m || clock === '24h') return hhmm;
  const h = +m[1], ap = h < 12 ? 'am' : 'pm', h12 = h % 12 || 12;
  return `${h12}${m[2] === '00' ? '' : `:${m[2]}`} ${ap}`;
}

/** Converts the HH:MM times inside report sentences to the chosen clock. */
export const localiseTimes = (text: string, clock: Profile['clock']) =>
  clock === '24h' ? text : text.replace(/\b([01]\d|2[0-3]):([0-5]\d)\b/g, t => formatHour(t, clock));
