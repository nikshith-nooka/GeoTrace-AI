import { describe, expect, it } from 'vitest';
import { bestWindow, bestWorst, briefingFor, dayHours, next24Hours, windowAdvice, type HourlyAqi } from '../services/briefing';
import delhi from './fixtures/air-new-delhi.json';

/** Two days of hourly values from midnight, local time, with "now" at the given hour. */
function air(values: (number | null)[], nowHour: number): HourlyAqi {
  const time = values.map((_, i) => `2026-12-${15 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
  return { current: { time: time[nowHour] }, hourly: { time, us_aqi: values } };
}
const flat = (v: number) => Array.from({ length: 48 }, () => v);

describe('daily briefing', () => {
  it('uses the hours left today, and tomorrow when fewer than 3 are left', () => {
    expect(dayHours(air(flat(50), 5))).toMatchObject({ day: 'today' });
    expect(dayHours(air(flat(50), 5)).hours).toHaveLength(19); // 05:00 to 23:00
    const late = dayHours(air(flat(50), 22));
    expect(late.day).toBe('tomorrow');
    expect(late.hours[0].time).toBe('2026-12-16T00:00');
    expect(late.hours).toHaveLength(24);
  });
  it('finds the cleanest and worst hour, earliest on a tie', () => {
    const v = flat(60); v[9] = 30; v[14] = 30; v[18] = 120;
    const r = bestWorst(dayHours(air(v, 5)).hours)!;
    expect(r.best).toEqual({ time: '2026-12-15T09:00', aqi: 30 });
    expect(r.worst).toEqual({ time: '2026-12-15T18:00', aqi: 120 });
    expect(bestWorst([])).toBeNull();
  });
  it('picks the window with the lowest worst hour inside the allowed hours', () => {
    const v = flat(80); v[6] = 41; v[7] = 39; v[3] = 10; v[4] = 10; // 03-05 is cleaner but outside 05-22
    const w = bestWindow(dayHours(air(v, 0)).hours, 2, [[5, 22]]);
    expect(w).toEqual({ start: '06:00', end: '08:00', aqi: 41 });
  });
  it('breaks ties on the average, then the earliest start, and respects split ranges', () => {
    const v = flat(70); v[7] = 50; v[8] = 50; v[17] = 50; v[18] = 40;
    expect(bestWindow(dayHours(air(v, 0)).hours, 2, [[5, 22]])).toEqual({ start: '17:00', end: '19:00', aqi: 50 });
    expect(bestWindow(dayHours(air(flat(70), 0)).hours, 1, [[6, 10], [16, 20]])).toEqual({ start: '06:00', end: '07:00', aqi: 70 });
    expect(bestWindow(dayHours(air(v, 0)).hours, 1, [[16, 20]])).toEqual({ start: '18:00', end: '19:00', aqi: 40 });
  });
  it('never bridges a missing hour and returns null when nothing fits', () => {
    const v: (number | null)[] = flat(80); v[6] = 20; v[7] = null; v[8] = 20;
    const w = bestWindow(dayHours(air(v, 0)).hours, 2, [[5, 22]]);
    expect(w?.start).not.toBe('06:00');
    expect(w?.aqi).toBe(80);
    expect(bestWindow(dayHours(air(flat(50), 21)).hours, 2, [[6, 10]])).toBeNull(); // tomorrow's 06-10 fits instead
    expect(bestWindow(dayHours(air(flat(50), 20)).hours, 2, [[6, 10]])).toBeNull(); // 20:00-23:00 left today
  });
  it('words the advice one step more carefully for sensitive groups', () => {
    expect(windowAdvice(40, [])).toMatch(/go ahead/);
    expect(windowAdvice(40, ['asthma'])).toMatch(/go ahead/);
    expect(windowAdvice(80, [])).toMatch(/most people/);
    expect(windowAdvice(80, ['asthma'])).toMatch(/affects your group/);
    expect(windowAdvice(160, [])).toMatch(/indoors/);
    expect(windowAdvice(123, ['asthma'])).toBe('Even the best hours are unhealthy for your group: move it indoors or to another day.');
    expect(windowAdvice(160, [])).toBe('Even the best hours are unhealthy: move it indoors or to another day.');
  });
  it('builds the sentence from the real forecast', () => {
    const v = flat(90); v[6] = 41; v[7] = 38;
    const b = briefingFor(air(v, 5), 95, { activity: 'run', sensitivities: [], clock: '24h' });
    expect(b.line).toBe('Best window for your run: 06:00–08:00 (AQI 41 or lower).');
    expect(b.best?.aqi).toBe(38);
    expect(b.worst?.aqi).toBe(90);
    expect(briefingFor(air(v, 5), 95, { activity: 'run', sensitivities: [], clock: '12h' }).line).toContain('6 am–8 am');
    expect(briefingFor(air(v, 5), null, { activity: null, sensitivities: [], clock: '24h' })).toMatchObject({ aqi: null, line: null, window: null });
  });
  it('works on a recorded Open-Meteo answer', () => {
    const real = delhi as unknown as HourlyAqi;
    const b = briefingFor(real, delhi.current.us_aqi, { activity: 'cycle', sensitivities: ['children'], clock: '24h' });
    const hours = dayHours(real).hours;
    expect(hours.length).toBeGreaterThan(0);
    expect(b.best!.aqi).toBe(Math.min(...hours.map(h => h.aqi)));
    if (b.window) expect(b.window.aqi).toBeGreaterThanOrEqual(b.best!.aqi);
    expect(next24Hours(real)[0].time).toBe(delhi.current.time.slice(11, 13) + ':00');
  });
});
