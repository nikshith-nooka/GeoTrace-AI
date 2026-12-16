import { describe, expect, it } from 'vitest';
import delhi from './fixtures/air-new-delhi.json';
import sydney from './fixtures/air-sydney.json';
import type { AirData } from '../services/airData';
import { buildCitySnapshot, buildLocationAnalysis, cleanAirScore, dailyAqi, forecastSeries, hazardsFor, modelGap, next24, nowIndex, pickFacilities } from '../services/airReport';
import { category } from '../services/aqi';

// Real Open-Meteo responses saved on 2026-12-14 (Copernicus CAMS data, CC BY 4.0).
const D = delhi as unknown as AirData, S = sydney as unknown as AirData;

describe('location report', () => {
  const r = buildLocationAnalysis({ name: 'New Delhi, India', air: D, places: [], lat: 28.61, lng: 77.21, imageUrl: 'img' });
  it('has the same fields the report screen reads', () => {
    expect(Object.keys(r).sort()).toEqual(['aqi', 'dataGap', 'facilities', 'forecast', 'hazards', 'hourly', 'locationImageUrl', 'locationName', 'pollutants', 'recommendation', 'status', 'updated']);
    expect(r.aqi).toBe(Math.round(D.current.us_aqi!));
    expect(r.status).toBe(category(r.aqi));
    expect(r.pollutants.map(p => p.name)).toEqual(['PM2.5', 'PM10', 'O₃', 'NO₂', 'SO₂']);
    expect(r.pollutants[0].value).toBeCloseTo(D.current.pm2_5!, 1);
  });
  it('has every forecast hour for the next day, starting now', () => {
    expect(r.hourly!.length).toBeGreaterThanOrEqual(20);
    expect(r.hourly![0].time).toBe(D.current.time.slice(11, 13) + ':00'); // the hour slot that holds the reading (India is UTC+5:30)
    expect(r.updated).toBe(D.current.time);
  });
  it('uses the real forecast, not a made-up curve', () => {
    expect(r.forecast!.map(f => f.hour)).toEqual(['Now', '+6h', '+12h', '+18h', '+24h']);
    expect(r.forecast![0].val).toBe(Math.round(D.hourly.us_aqi[D.hourly.time.findIndex(t => t.slice(0, 13) === D.current.time.slice(0, 13))]!));
  });
  it('flags pollutants above WHO guidelines and credits the data source', () => {
    if (D.current.pm2_5! > 15) expect(hazardsFor(D).some(h => h.title.startsWith('Fine particles'))).toBe(true);
    expect(r.recommendation).toContain('Copernicus');
  });
  it('says nothing is a hazard when values are low', () => {
    const clean = structuredClone(S);
    Object.assign(clean.current, { us_aqi: 20, pm2_5: 3, pm10: 8, ozone: 40, nitrogen_dioxide: 5, sulphur_dioxide: 1, carbon_monoxide: 100 });
    clean.hourly.us_aqi = clean.hourly.us_aqi.map(() => 20);
    expect(hazardsFor(clean)).toEqual([]);
  });
});

describe('missing model data', () => {
  it('flags a reading where every main pollutant is exactly 0, and not a real one', () => {
    expect(modelGap(D.current)).toBe(false);
    const empty = structuredClone(D);
    Object.assign(empty.current, { pm2_5: 0, pm10: 0, nitrogen_dioxide: 0, ozone: 0 });
    expect(modelGap(empty.current)).toBe(true);
    expect(buildLocationAnalysis({ name: 'x', air: empty, places: [], lat: 0, lng: 0, imageUrl: '' }).dataGap).toBe(true);
  });
  it('gives the report no pollutant values, never zeros, when the data is probably missing', () => {
    const empty = structuredClone(D);
    Object.assign(empty.current, { pm2_5: 0, pm10: 0, nitrogen_dioxide: 0, ozone: 0 });
    const rows = buildLocationAnalysis({ name: 'x', air: empty, places: [], lat: 0, lng: 0, imageUrl: '' }).pollutants;
    expect(rows.map(r => r.name)).toEqual(['PM2.5', 'PM10', 'O₃', 'NO₂', 'SO₂']);
    expect(rows.every(r => r.value === null)).toBe(true);
    expect(buildLocationAnalysis({ name: 'x', air: D, places: [], lat: 0, lng: 0, imageUrl: '' }).pollutants.every(r => typeof r.value === 'number')).toBe(true);
  });
});

describe('forecast helpers', () => {
  it('gives 3-hourly points for the next 24 hours', () => {
    const f = forecastSeries(S, 24, 3);
    expect(f.length).toBe(9);
    expect(f[0].time).toBe(S.current.time.slice(11, 16));
  });
  it('starts from the latest hour, not the first, when every hour is already past', () => {
    const late = structuredClone(S);
    late.current.time = '2027-01-01T05:00';
    expect(nowIndex(late)).toBe(late.hourly.time.length - 1);
  });
  it('finds the cleanest and worst hour ahead', () => {
    const { best, worst } = next24(S);
    expect(best.aqi).toBeLessThanOrEqual(worst.aqi);
  });
});

describe('city snapshot', () => {
  it('has a score, 5 highlights and 3 things to watch', () => {
    for (const air of [D, S]) {
      const s = buildCitySnapshot('X', air);
      expect(s.cityName).toBe('X');
      expect(s.highlights).toHaveLength(5);
      expect(s.riskFactors).toHaveLength(3);
      expect(s.overallScore).toBeGreaterThanOrEqual(0);
      expect(s.overallScore).toBeLessThanOrEqual(100);
    }
  });
  it('scores from the 30-day average AQI', () => {
    const avg = dailyAqi(S).reduce((a, b) => a + b, 0) / dailyAqi(S).length;
    expect(buildCitySnapshot('Sydney', S).overallScore).toBe(cleanAirScore(avg));
    expect([cleanAirScore(0), cleanAirScore(100), cleanAirScore(250)]).toEqual([100, 50, 0]);
  });
  it('gives no AQI for right now when the data is probably missing', () => {
    const gap = structuredClone(S);
    Object.assign(gap.current, { us_aqi: 0, pm2_5: 0, pm10: 0, ozone: 0, nitrogen_dioxide: 0 });
    expect(buildCitySnapshot('Sydney', gap).highlights[0]).toMatch(/probably missing, so no AQI/);
  });
  it('refuses to build a snapshot without history', () => {
    const short = structuredClone(S);
    short.hourly.time = short.hourly.time.slice(-48);
    short.hourly.us_aqi = short.hourly.us_aqi.slice(-48);
    expect(() => buildCitySnapshot('X', short)).toThrow();
  });
});

describe('nearby places', () => {
  it('keeps the two nearest of each kind and adds the distance', () => {
    const places = [
      { name: 'Far Hospital', kind: 'Hospital' as const, lat: 28.7, lng: 77.2 },
      { name: 'Near Hospital', kind: 'Hospital' as const, lat: 28.611, lng: 77.21 },
      { name: 'Mid Hospital', kind: 'Hospital' as const, lat: 28.63, lng: 77.21 },
      { name: 'Park A', kind: 'Park' as const, lat: 28.612, lng: 77.211 },
      { name: 'Park A', kind: 'Park' as const, lat: 28.612, lng: 77.211 },
    ];
    const f = pickFacilities(places, 28.61, 77.21);
    expect(f.map(x => x.name)).toEqual(['Near Hospital', 'Park A', 'Mid Hospital']);
    expect(f[0].distance).toMatch(/km$/);
  });
});
