import { describe, expect, it } from 'vitest';
import { compareQuery, hourPattern, parseCompare, patternStrength, rankCities, weekdayPattern } from '../services/discover';
import { guideFor, GUIDES } from '../data/guides';
import type { City } from '../data/cities';

const cities: City[] = [
  { name: 'A', country: 'X', lat: 0, lng: 0, region: 'Asia' },
  { name: 'B', country: 'X', lat: 0, lng: 1, region: 'Asia' },
  { name: 'C', country: 'Y', lat: 50, lng: 0, region: 'Europe' },
  { name: 'D', country: 'Y', lat: 51, lng: 0, region: 'Europe' },
];

describe('rankings', () => {
  const live = { aqis: [80, 20, null, 40], missing: [false, false, false, false], times: ['t0', 't1', null, 't3'] };
  it('ranks cleanest first and counts cities with no data', () => {
    const r = rankCities(cities, live, { region: 'All' });
    expect(r.rows.map(x => x.city.name)).toEqual(['B', 'D', 'A']);
    expect(r.rows[0].time).toBe('t1');
    expect(r.noData).toBe(1);
  });
  it('leaves out missing data (every pollutant at 0) and counts it', () => {
    const r = rankCities(cities, { ...live, aqis: [80, 20, 30, 40], missing: [false, true, false, false] }, { region: 'Asia' });
    expect(r.rows.map(x => x.city.name)).toEqual(['A']);
    expect(r.noData).toBe(1);
  });
  it('near me keeps the nearest cities with their distance', () => {
    const r = rankCities(cities, live, { near: { lat: 50.5, lng: 0 }, count: 2 });
    expect(r.rows.map(x => x.city.name)).toEqual(['D']);
    expect(r.rows[0].km).toBe(56);
    expect(r.noData).toBe(1); // C is near but has no value
  });
});

describe('compare link', () => {
  it('round-trips names and coordinates and nothing else', () => {
    const q = compareQuery([{ name: 'São Paulo, Brazil', lat: -23.55052, lng: -46.63331 }, { name: 'Delhi', lat: 28.6139, lng: 77.209 }]);
    expect(q).not.toMatch(/email|owner|note/);
    expect(parseCompare(new URLSearchParams(q))).toEqual([{ name: 'São Paulo, Brazil', lat: -23.5505, lng: -46.6333 }, { name: 'Delhi', lat: 28.6139, lng: 77.209 }]);
  });
  it('skips bad, repeated and extra entries', () => {
    const p = new URLSearchParams();
    ['1,2,One', '1,2,Again', '999,0,Bad', 'x,y,z', '3,4,<b>Three</b>', '5,6,Five', '7,8,Seven', '9,10,Nine'].forEach(v => p.append('p', v));
    expect(parseCompare(p).map(x => x.name)).toEqual(['One', 'bThree/b', 'Five', 'Seven']);
  });
});

describe('trends', () => {
  // 14 past days from Monday 2026-11-30, AQI = 10 × weekday number + 10, PM2.5 = the hour; then today.
  const time: string[] = [], us_aqi: (number | null)[] = [], pm2_5: (number | null)[] = [];
  for (let d = 0; d < 15; d++) for (let h = 0; h < 24; h++) {
    const date = new Date(Date.UTC(2026, 10, 30 + d)).toISOString().slice(0, 10);
    time.push(`${date}T${String(h).padStart(2, '0')}:00`);
    us_aqi.push(d === 3 && h < 14 ? null : (d % 7) * 10 + 10);
    pm2_5.push(h);
  }
  const air = { current: { time: '2026-12-14T09:00' } as never, hourly: { time, us_aqi, pm2_5, ozone: [], nitrogen_dioxide: [] } };
  it('averages complete days by weekday and says how many days each rests on', () => {
    const w = weekdayPattern(air);
    expect(w[0]).toEqual({ day: 'Monday', aqi: 10, days: 2 });
    expect(w[3]).toEqual({ day: 'Thursday', aqi: 40, days: 1 }); // one Thursday had too few hours
    expect(w[6]).toEqual({ day: 'Sunday', aqi: 70, days: 2 });
  });
  it('averages PM2.5 by hour from past days only', () => {
    const h = hourPattern(air);
    expect(h[5]).toEqual({ hour: 5, pm25: 5, n: 14 });
  });
  it('calls small differences no clear pattern', () => {
    expect(patternStrength([20, 21, 22, 20])).toBe('none');
    expect(patternStrength([20, 30, 40])).toBe('clear');
    expect(patternStrength([20, null])).toBe('none');
  });
});

describe('pollutant guides', () => {
  it('covers all six pollutants, each sourced from the EPA and the WHO', () => {
    expect(GUIDES.map(g => g.id)).toEqual(['pm25', 'pm10', 'o3', 'no2', 'so2', 'co']);
    for (const g of GUIDES) {
      expect(g.links.some(l => l.href.startsWith('https://www.epa.gov/'))).toBe(true);
      expect(g.links.some(l => l.href.startsWith('https://www.who.int/'))).toBe(true);
      expect(g.sources.length && g.health.length && g.reduce.length).toBeTruthy();
    }
  });
  it('finds a guide from the way the app writes a pollutant', () => {
    expect(guideFor('PM2.5')?.id).toBe('pm25');
    expect(guideFor('O₃')?.id).toBe('o3');
    expect(guideFor('NO₂')?.id).toBe('no2');
    expect(guideFor('Ozone')?.id).toBe('o3');
    expect(guideFor('pollen')).toBeNull();
  });
});
