// Numbers behind the charts and tables. Pure functions over data the app fetched (Open-Meteo / Copernicus CAMS):
// nothing here invents or smooths a value; missing hours are skipped and counts say how many days were used.
import type { AirData } from './airData';
import { category, level, modelGap, WHO, type AqiCategory } from './aqi';
import type { City, Region } from '../data/cities';

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** A ratio to a guideline, always with one decimal: 1.0×, 2.4×. */
export const timesGuideline = (ratio: number) => `${ratio.toFixed(1)}×`;

export const CATEGORY_NAMES: AqiCategory[] = ['Good', 'Moderate', 'Unhealthy for Sensitive Groups', 'Unhealthy', 'Very Unhealthy', 'Hazardous'];

// ---------- World list (the 50 globe cities, one live request) ----------

export interface WorldRow { city: City; aqi: number; level: number; category: AqiCategory }

/** Joins the cities with their live AQI, drops cities with no value, worst first. */
export function worldRows(cities: City[], aqis: (number | null)[]): WorldRow[] {
  return cities.flatMap((city, i) => {
    const v = aqis[i];
    return v == null ? [] : [{ city, aqi: Math.round(v), level: level(v), category: category(v) }];
  }).sort((a, b) => b.aqi - a.aqi);
}

/** Region filter and hidden AQI levels (from the legend). */
export const filterWorld = (rows: WorldRow[], region: Region | 'All', hiddenLevels: number[]) =>
  rows.filter(r => (region === 'All' || r.city.region === region) && !hiddenLevels.includes(r.level));

/** How many values fall in each of the six EPA categories. */
export function categoryCounts(aqis: number[]): number[] {
  const out = [0, 0, 0, 0, 0, 0];
  for (const a of aqis) out[level(a)]++;
  return out;
}

// ---------- One place, last 30 days ----------

/** Complete past days (12 or more hourly values) with their mean AQI, oldest first. */
export function dailySeries(air: { current: { time: string }; hourly: { time: string[]; us_aqi: (number | null)[] } }): { date: string; aqi: number }[] {
  const today = air.current.time.slice(0, 10);
  const byDay = new Map<string, number[]>();
  air.hourly.time.forEach((t, i) => {
    const v = air.hourly.us_aqi[i];
    const d = t.slice(0, 10);
    if (v == null || d >= today) return;
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d)!.push(v);
  });
  return [...byDay].filter(([, v]) => v.length >= 12).map(([date, v]) => ({ date, aqi: Math.round(mean(v)) }));
}

/** The usual day: mean AQI and PM2.5 for each local hour over the past days. Hours with no data are null. */
export function hourProfile(air: AirData): { hour: number; aqi: number | null; pm25: number | null }[] {
  const today = air.current.time.slice(0, 10);
  const a = Array.from({ length: 24 }, () => [] as number[]), p = Array.from({ length: 24 }, () => [] as number[]);
  air.hourly.time.forEach((t, i) => {
    if (t.slice(0, 10) >= today) return;
    const h = +t.slice(11, 13);
    if (air.hourly.us_aqi[i] != null) a[h].push(air.hourly.us_aqi[i]!);
    if (air.hourly.pm2_5[i] != null) p[h].push(air.hourly.pm2_5[i]!);
  });
  return a.map((v, hour) => ({ hour, aqi: v.length ? Math.round(mean(v)) : null, pm25: p[hour].length ? r1(mean(p[hour])) : null }));
}

/** 30-day pollutant levels against the WHO 2021 guidelines, with what each number is. */
export function pollutantSummary(air: AirData): { name: string; value: number; guideline: number; measure: string; ratio: number }[] {
  const today = air.current.time.slice(0, 10);
  const vals = (k: 'pm2_5' | 'ozone' | 'nitrogen_dioxide') =>
    air.hourly.time.flatMap((t, i) => (t.slice(0, 10) < today && air.hourly[k][i] != null ? [air.hourly[k][i]!] : []));
  const out = [];
  const pm = vals('pm2_5'), no2 = vals('nitrogen_dioxide'), o3 = vals('ozone');
  if (pm.length) out.push({ name: 'PM2.5', value: r1(mean(pm)), guideline: WHO.pm2_5.day, measure: 'average' });
  if (no2.length) out.push({ name: 'NO₂', value: r1(mean(no2)), guideline: WHO.nitrogen_dioxide.day, measure: 'average' });
  if (o3.length) out.push({ name: 'O₃', value: Math.round(Math.max(...o3)), guideline: WHO.ozone.eightHour, measure: 'highest hour' });
  return out.map(o => ({ ...o, ratio: r1(o.value / o.guideline) }));
}

// ---------- Right now ----------

/**
 * Current pollutant values with the WHO guideline each is compared with. Missing values are left out. When every
 * main pollutant read 0 (aqi.modelGap, "Data probably missing") the rows stay but their values are null: the zeros
 * are not real readings, so they are shown as "No data", never as 0.
 */
export function currentPollutants(air: AirData): { name: string; value: number | null; unit: string; guideline: number; ratio: number | null }[] {
  const c = air.current;
  const gap = modelGap(c);
  const rows: [string, number | null, number, string][] = [
    ['PM2.5', c.pm2_5, WHO.pm2_5.day, 'µg/m³'],
    ['PM10', c.pm10, WHO.pm10.day, 'µg/m³'],
    ['O₃', c.ozone, WHO.ozone.eightHour, 'µg/m³'],
    ['NO₂', c.nitrogen_dioxide, WHO.nitrogen_dioxide.day, 'µg/m³'],
    ['SO₂', c.sulphur_dioxide, WHO.sulphur_dioxide.day, 'µg/m³'],
    ['CO', c.carbon_monoxide == null ? null : c.carbon_monoxide / 1000, WHO.carbon_monoxide.day, 'mg/m³'],
  ];
  return rows.flatMap(([name, v, guideline, unit]) => (v == null ? [] : gap ? [{ name, value: null, unit, guideline, ratio: null }] : [{ name, value: r1(v), unit, guideline, ratio: r1(v / guideline) }]));
}
