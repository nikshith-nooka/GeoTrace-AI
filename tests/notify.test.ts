import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alertForPlace, notifyOnce, placesToWatch } from '../services/notify';
import { createAccount, resetSessionCache, savePlace, updatePlace } from '../services/accounts';
import { DEFAULT_PROFILE } from '../services/profile';
import { db } from '../services/db';
import type { AirLite } from '../services/airData';

beforeEach(async () => { localStorage.clear(); resetSessionCache(); await db.accounts.clear(); await db.places.clear(); });
afterEach(() => vi.unstubAllGlobals());

const lite = (now: number | null, later: number[]): AirLite => {
  const time = later.map((_, i) => `2026-12-15T${String(i).padStart(2, '0')}:00`);
  return { current: { time: time[0], us_aqi: now, pm2_5: 10, pm10: 10, nitrogen_dioxide: 10, ozone: 10 }, hourly: { time, us_aqi: later }, timezone: 'UTC' };
};

describe('forecast alerts per place', () => {
  it('watches home first, then saved places, each with its own alert level', async () => {
    await createAccount('a@example.com', 'A', 'password-1');
    const home = await savePlace({ name: 'Home town', lat: 10, lng: 10 });
    const work = await savePlace({ name: 'Office', lat: 20, lng: 20 });
    await updatePlace(work.id, { alertAt: 51, label: 'Work' });
    await updatePlace(home.id, { note: 'flat' });
    const list = await placesToWatch({ ...DEFAULT_PROFILE, alertAt: 151, homeCity: { name: 'Home town', lat: 10.001, lng: 10 } });
    expect(list.map(w => [w.name, w.alertAt, w.home])).toEqual([['Home town', 151, true], ['Work', 51, false]]); // home is not listed twice
  });
  it('alerts when the forecast crosses the level, and never on a missing value', () => {
    expect(alertForPlace(lite(40, [40, 45, 60, 55]), 51)).toEqual({ when: 'later', aqi: 60, time: '02:00' });
    expect(alertForPlace(lite(120, [120, 90]), 101)).toMatchObject({ when: 'now', aqi: 120 });
    expect(alertForPlace(lite(40, [40, 45]), 51)).toBeNull();
    expect(alertForPlace(lite(null, [200, 200]), 51)).toBeNull();
  });
  it('shows each notification once, and only with permission', () => {
    const shown: string[] = [];
    class N { static permission = 'granted'; constructor(t: string) { shown.push(t); } }
    vi.stubGlobal('window', { Notification: N });
    vi.stubGlobal('Notification', N);
    expect(notifyOnce('home-2026-12-15-14', 'Air alert', 'AQI 160')).toBe(true);
    expect(notifyOnce('home-2026-12-15-14', 'Air alert', 'AQI 160')).toBe(false);
    N.permission = 'denied';
    expect(notifyOnce('p1-2026-12-15-15', 'Air alert', 'AQI 170')).toBe(false);
    expect(shown).toEqual(['Air alert']);
  });
});
