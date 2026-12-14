// Forecast alerts for the home place and saved places, in the app and (if the person allows it) as browser
// notifications. GeoTrace has no server, so notifications can only be checked and shown while the app is open in
// a browser tab; the screens say so.
import { alertFor, type Profile } from './profile';
import { displayName, listPlaces } from './accounts';
import type { AirLite } from './airData';
import { next24Hours } from './briefing';

export interface Watched { key: string; name: string; lat: number; lng: number; alertAt: number; home: boolean; id?: number; note?: string }

const near = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lng - b.lng) < 0.01;

/** The home place first, then saved places in the person's order. A saved place's own alert level wins. */
export async function placesToWatch(profile: Profile): Promise<Watched[]> {
  const saved = await listPlaces('saved');
  const out: Watched[] = [];
  const home = profile.homeCity;
  const homeSaved = home ? saved.find(s => near(s, home)) : undefined;
  if (home) out.push({ key: 'home', name: homeSaved ? displayName(homeSaved) : home.name, lat: home.lat, lng: home.lng, alertAt: homeSaved?.alertAt ?? profile.alertAt, home: true, id: homeSaved?.id, note: homeSaved?.note });
  for (const s of saved) if (s !== homeSaved) out.push({ key: `p${s.id}`, name: displayName(s), lat: s.lat, lng: s.lng, alertAt: s.alertAt ?? profile.alertAt, home: false, id: s.id, note: s.note });
  return out;
}

/** Does this place's forecast reach its alert level now or in the next 24 hours? */
export function alertForPlace(air: AirLite, alertAt: number) {
  return air.current.us_aqi == null ? null : alertFor(air.current.us_aqi, next24Hours(air), alertAt);
}

// ---------- Browser notifications ----------

const SENT = 'geotrace_notified';

export const notifySupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const notifyPermission = (): NotificationPermission | 'unsupported' => (notifySupported() ? Notification.permission : 'unsupported');

/** Asks the browser for permission (only call this from a button press). */
export async function askNotifyPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notifySupported()) return 'unsupported';
  return Notification.requestPermission();
}

/** Shows a notification once per key (place, day and hour), so the same alert is not repeated. */
export function notifyOnce(key: string, title: string, body: string): boolean {
  if (notifyPermission() !== 'granted') return false;
  let sent: Record<string, number> = {};
  try { sent = JSON.parse(localStorage.getItem(SENT) || '{}'); } catch { /* start again */ }
  if (sent[key]) return false;
  const now = Date.now();
  for (const k of Object.keys(sent)) if (now - sent[k] > 2 * 86_400_000) delete sent[k];
  sent[key] = now;
  try { localStorage.setItem(SENT, JSON.stringify(sent)); } catch { /* ignore */ }
  try { new Notification(title, { body, tag: key }); } catch { return false; } // some phones only allow it from a service worker
  return true;
}
