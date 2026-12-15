import { describe, expect, it } from 'vitest';
import delhi from './fixtures/air-new-delhi.json';
import sydney from './fixtures/air-sydney.json';
import type { AirData } from '../services/airData';
import { timesGuideline, categoryCounts, currentPollutants, dailySeries, filterWorld, hourProfile, pollutantSummary, worldRows } from '../services/explore';
import { dailyAqi } from '../services/airReport';
import { dotCities, majorCities } from '../data/cities';

const D = delhi as unknown as AirData, S = sydney as unknown as AirData;

describe('world list', () => {
  const aqis = dotCities.map((_, i) => (i === 3 ? null : i * 7));
  const rows = worldRows(dotCities, aqis);
  it('drops cities without a value and sorts worst first', () => {
    expect(rows).toHaveLength(dotCities.length - 1);
    expect(rows[0].aqi).toBeGreaterThanOrEqual(rows[1].aqi);
    expect(rows.some(r => r.city.name === majorCities[3].name)).toBe(false);
  });
  it('filters by region and by the levels hidden in the legend', () => {
    expect(filterWorld(rows, 'Europe', []).every(r => r.city.region === 'Europe')).toBe(true);
    expect(filterWorld(rows, 'All', [0, 1]).every(r => r.level >= 2)).toBe(true);
  });
  it('every globe city has a name, country and region', () => {
    expect(dotCities).toHaveLength(50);
    for (const c of dotCities) expect(c.name && c.country && c.region).toBeTruthy();
  });
  it('counts values per EPA category', () => {
    expect(categoryCounts([10, 50, 51, 120, 160, 250, 400, 0])).toEqual([3, 1, 1, 1, 1, 1]);
  });
});

describe('30-day exploration', () => {
  it('daily means match the snapshot calculation, with dates', () => {
    const d = dailySeries(D);
    expect(d.map(x => x.aqi)).toEqual(dailyAqi(D).map(Math.round));
    expect(d[0].date < d[d.length - 1].date).toBe(true);
    expect(d.every(x => x.date < D.current.time.slice(0, 10))).toBe(true);
  });
  it('the usual day has 24 hours from past data only', () => {
    const h = hourProfile(S);
    expect(h).toHaveLength(24);
    expect(h.every(x => x.aqi == null || x.aqi >= 0)).toBe(true);
    const past = S.hourly.time.map((t, i) => [t, S.hourly.pm2_5[i]] as const).filter(([t, v]) => t.slice(0, 10) < S.current.time.slice(0, 10) && t.slice(11, 13) === '05' && v != null);
    expect(h[5].pm25).toBeCloseTo(past.reduce((a, [, v]) => a + v!, 0) / past.length, 1);
  });
  it('compares 30-day levels with WHO guidelines and says what each number is', () => {
    const p = pollutantSummary(D);
    expect(p.map(x => x.name)).toEqual(['PM2.5', 'NO₂', 'O₃']);
    expect(p.find(x => x.name === 'O₃')!.measure).toBe('highest hour');
    for (const x of p) expect(x.ratio).toBeCloseTo(x.value / x.guideline, 1);
  });
  it('current pollutants convert CO to mg/m³ and skip missing values', () => {
    const air = structuredClone(S);
    air.current.sulphur_dioxide = null;
    const rows = currentPollutants(air);
    expect(rows.find(r => r.name === 'SO₂')).toBeUndefined();
    const co = rows.find(r => r.name === 'CO')!;
    expect(co.unit).toBe('mg/m³');
    expect(co.value).toBeCloseTo(S.current.carbon_monoxide! / 1000, 1);
  });
  it('current pollutants have no value, never 0, when the data is probably missing', () => {
    const air = structuredClone(S);
    Object.assign(air.current, { pm2_5: 0, pm10: 0, nitrogen_dioxide: 0, ozone: 0 });
    const rows = currentPollutants(air);
    expect(rows.map(r => r.name)).toEqual(['PM2.5', 'PM10', 'O₃', 'NO₂', 'SO₂', 'CO']);
    expect(rows.every(r => r.value === null && r.ratio === null)).toBe(true);
    expect(currentPollutants(S).every(r => typeof r.value === 'number')).toBe(true);
  });
  it('always shows a guideline ratio with one decimal', () => {
    expect(timesGuideline(1)).toBe('1.0×');
    expect(timesGuideline(45 / 45)).toBe('1.0×');
    expect(timesGuideline(2.44)).toBe('2.4×');
  });
});
