// Turns live air data into the report shapes the screens show. Pure functions, no network: every number comes
// from the AirData passed in (Open-Meteo / Copernicus CAMS), and the words come from the EPA and WHO tables in aqi.ts.
import type { CityHealthSnapshot, Facility, Hazard, LocationAnalysisResult } from '../types';
import { band, category, level, modelGap, WHO } from './aqi';
import type { AirData, OsmPlace } from './airData';

export const SOURCE_NOTE = 'Data: Copernicus CAMS air quality model via Open-Meteo.';

const r1 = (v: number) => Math.round(v * 10) / 10;
const hourOf = (iso: string) => +iso.slice(11, 13);
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** Index of the hourly entry for the current hour (hourly times are local, like current.time). */
export function nowIndex(air: AirData): number {
  const i = air.hourly.time.findIndex(t => t.slice(0, 13) === air.current.time.slice(0, 13));
  if (i >= 0) return i;
  const next = air.hourly.time.findIndex(t => t > air.current.time);
  return next >= 0 ? next : air.hourly.time.length - 1; // all hours in the past: the latest one, not the first
}

/** The next `hours` of forecast every `step` hours, starting now: [{ time: '14:00', aqi }]. Null hours are skipped. */
export function forecastSeries(air: AirData, hours = 24, step = 3): { time: string; aqi: number }[] {
  const i0 = Math.max(0, nowIndex(air));
  const out: { time: string; aqi: number }[] = [];
  for (let i = i0; i <= i0 + hours && i < air.hourly.time.length; i += step) {
    const v = air.hourly.us_aqi[i];
    if (v != null) out.push({ time: air.hourly.time[i].slice(11, 16), aqi: Math.round(v) });
  }
  return out;
}

/** Highest and lowest AQI in the next 24 h, with their local hour. */
export function next24(air: AirData) {
  const i0 = Math.max(0, nowIndex(air));
  let best = { aqi: Infinity, time: '' }, worst = { aqi: -Infinity, time: '' };
  for (let i = i0; i < Math.min(i0 + 24, air.hourly.time.length); i++) {
    const v = air.hourly.us_aqi[i];
    if (v == null) continue;
    if (v < best.aqi) best = { aqi: Math.round(v), time: air.hourly.time[i].slice(11, 16) };
    if (v > worst.aqi) worst = { aqi: Math.round(v), time: air.hourly.time[i].slice(11, 16) };
  }
  return { best, worst };
}

export function hazardsFor(air: AirData): Hazard[] {
  const c = air.current;
  const out: Hazard[] = [];
  const over = (v: number | null, limit: number) => v != null && v > limit;
  if (over(c.pm2_5, WHO.pm2_5.day)) out.push({ title: 'Fine particles (PM2.5)',
    description: `${r1(c.pm2_5!)} µg/m³ right now, ${(c.pm2_5! / WHO.pm2_5.day).toFixed(1)}× the WHO 24-hour guideline of ${WHO.pm2_5.day} µg/m³. These tiny particles can reach deep into the lungs.` });
  if (over(c.pm10, WHO.pm10.day)) out.push({ title: 'Dust and coarse particles (PM10)',
    description: `${r1(c.pm10!)} µg/m³, above the WHO 24-hour guideline of ${WHO.pm10.day} µg/m³. Often from dust, construction or traffic.` });
  if (over(c.ozone, WHO.ozone.eightHour)) out.push({ title: 'Ozone',
    description: `${r1(c.ozone!)} µg/m³, above the WHO 8-hour guideline of ${WHO.ozone.eightHour} µg/m³. Ozone is usually highest on sunny afternoons and can irritate the airways.` });
  if (over(c.nitrogen_dioxide, WHO.nitrogen_dioxide.day)) out.push({ title: 'Traffic fumes (NO₂)',
    description: `Nitrogen dioxide is ${r1(c.nitrogen_dioxide!)} µg/m³, above the WHO 24-hour guideline of ${WHO.nitrogen_dioxide.day} µg/m³. Busy roads are the main source.` });
  if (over(c.sulphur_dioxide, WHO.sulphur_dioxide.day)) out.push({ title: 'Sulphur dioxide (SO₂)',
    description: `${r1(c.sulphur_dioxide!)} µg/m³, above the WHO 24-hour guideline of ${WHO.sulphur_dioxide.day} µg/m³. Usually from burning coal or oil.` });
  if (c.carbon_monoxide != null && c.carbon_monoxide / 1000 > WHO.carbon_monoxide.day) out.push({ title: 'Carbon monoxide (CO)',
    description: `${r1(c.carbon_monoxide / 1000)} mg/m³, above the WHO 24-hour guideline of ${WHO.carbon_monoxide.day} mg/m³.` });
  const { worst } = next24(air);
  if (worst.time && level(worst.aqi) > level(c.us_aqi!)) out.push({ title: 'Getting worse later',
    description: `The forecast reaches AQI ${worst.aqi} (${category(worst.aqi)}) around ${worst.time} in the next 24 hours.` });
  return out;
}

export function assessment(air: AirData): string {
  const aqi = Math.round(air.current.us_aqi!);
  const b = band(aqi);
  const { best } = next24(air);
  const when = best.time && best.aqi < aqi ? ` The cleanest air in the next 24 hours looks like around ${best.time} (AQI ${best.aqi}).` : '';
  return `${b.meaning} ${b.advice}${when} ${SOURCE_NOTE}`;
}

const distanceKm = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const toR = Math.PI / 180;
  const dLat = (bLat - aLat) * toR, dLng = (bLng - aLng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * toR) * Math.cos(bLat * toR) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

/** The two nearest of each kind, nearest first overall. */
export function pickFacilities(places: OsmPlace[], lat: number, lng: number, perKind = 2): Facility[] {
  const withD = places.map(p => ({ p, d: distanceKm(lat, lng, p.lat, p.lng) })).sort((a, b) => a.d - b.d);
  const seen = new Set<string>(), count: Record<string, number> = {};
  const out: Facility[] = [];
  for (const { p, d } of withD) {
    if (seen.has(p.name) || (count[p.kind] ?? 0) >= perKind) continue;
    seen.add(p.name);
    count[p.kind] = (count[p.kind] ?? 0) + 1;
    out.push({ name: p.name, type: p.kind, lat: p.lat, lng: p.lng, distance: `${d < 1 ? d.toFixed(1) : Math.round(d * 10) / 10} km`, km: Math.round(d * 100) / 100 });
  }
  return out;
}

export { modelGap };

export function buildLocationAnalysis(args: { name: string; air: AirData; places: OsmPlace[]; lat: number; lng: number; imageUrl: string }): LocationAnalysisResult {
  const { air } = args;
  const c = air.current;
  const aqi = Math.round(c.us_aqi!);
  const gap = modelGap(c); // every main pollutant read 0: those zeros are not readings, so no value is given
  const pollutants = ([['PM2.5', c.pm2_5], ['PM10', c.pm10], ['O₃', c.ozone], ['NO₂', c.nitrogen_dioxide], ['SO₂', c.sulphur_dioxide]] as const)
    .filter(([, v]) => v != null).map(([name, v]) => ({ name, value: gap ? null : r1(v!) }));
  const i0 = Math.max(0, nowIndex(air));
  const forecast = [0, 6, 12, 18, 24].flatMap(h => {
    const v = air.hourly.us_aqi[i0 + h];
    return v == null ? [] : [{ hour: h === 0 ? 'Now' : `+${h}h`, val: Math.round(v) }];
  });
  return {
    locationName: args.name, aqi, status: category(aqi), pollutants,
    recommendation: assessment(air), hazards: hazardsFor(air),
    facilities: pickFacilities(args.places, args.lat, args.lng),
    locationImageUrl: args.imageUrl, forecast, hourly: forecastSeries(air, 23, 1), updated: c.time, dataGap: gap,
  };
}

// ---------- City snapshot (last 30 days) ----------

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Daily mean AQI for each complete past day, oldest first. */
export function dailyAqi(air: AirData): number[] {
  const byDay = new Map<string, number[]>();
  const today = air.current.time.slice(0, 10);
  air.hourly.time.forEach((t, i) => {
    const v = air.hourly.us_aqi[i];
    if (v == null || t.slice(0, 10) >= today) return;
    (byDay.get(t.slice(0, 10)) ?? byDay.set(t.slice(0, 10), []).get(t.slice(0, 10))!).push(v);
  });
  return [...byDay.values()].filter(v => v.length >= 12).map(mean);
}

/** Clean-air score: 100 minus half the 30-day average AQI, kept between 0 and 100 (AQI 0 -> 100, 100 -> 50, 200+ -> 0). */
export const cleanAirScore = (avgAqi: number) => Math.max(0, Math.min(100, Math.round(100 - avgAqi / 2)));

export function buildCitySnapshot(cityName: string, air: AirData): CityHealthSnapshot {
  const days = dailyAqi(air);
  if (days.length < 7) throw new Error('not enough history');
  const avg = mean(days);
  const now = Math.round(air.current.us_aqi!);
  const today = air.current.time.slice(0, 10);
  const pastIdx = air.hourly.time.map((t, i) => i).filter(i => air.hourly.time[i].slice(0, 10) < today);
  const vals = (k: 'pm2_5' | 'ozone' | 'nitrogen_dioxide' | 'us_aqi') => pastIdx.map(i => air.hourly[k][i]).filter((v): v is number => v != null);
  const pm = mean(vals('pm2_5'));
  const no2 = mean(vals('nitrogen_dioxide'));
  const o3Max = Math.max(...vals('ozone'));
  // Average PM2.5 by hour of day, to find the usual cleanest and worst hours.
  const byHour = Array.from({ length: 24 }, () => [] as number[]);
  pastIdx.forEach(i => { const v = air.hourly.pm2_5[i]; if (v != null) byHour[hourOf(air.hourly.time[i])].push(v); });
  const hourMeans = byHour.map(v => (v.length ? mean(v) : Infinity));
  const cleanHour = hourMeans.indexOf(Math.min(...hourMeans));
  const worstHour = hourMeans.indexOf(Math.max(...hourMeans.filter(Number.isFinite)));
  const goodDays = days.filter(d => d <= 50).length;
  const badDays = days.filter(d => d > 100).length;
  const n = days.length;

  const highlights = [
    modelGap(air.current) ? 'Right now the model returns 0 for every pollutant. Its data is probably missing, so no AQI is given.' : `Right now the air is ${category(now)} (US AQI ${now}).`,
    `Over the last ${n} days the average US AQI was ${Math.round(avg)} (${category(avg)}).`,
    `${goodDays} of the last ${n} days had good air (daily average AQI 50 or below).`,
    `The air is usually cleanest around ${hh(cleanHour)} local time.`,
    `Average fine particle level (PM2.5) was ${r1(pm)} µg/m³; the WHO yearly guideline is ${WHO.pm2_5.year} µg/m³.`,
  ];

  const risks: { score: number; text: string }[] = [];
  if (pm > WHO.pm2_5.day) risks.push({ score: pm / WHO.pm2_5.day, text: `Fine particles averaged ${r1(pm)} µg/m³, ${(pm / WHO.pm2_5.day).toFixed(1)}× the WHO 24-hour guideline of ${WHO.pm2_5.day} µg/m³.` });
  if (badDays > 0) risks.push({ score: 1 + badDays / n * 3, text: `${badDays} of the last ${n} days averaged above AQI 100 (unhealthy for sensitive groups or worse).` });
  if (o3Max > WHO.ozone.eightHour) risks.push({ score: o3Max / WHO.ozone.eightHour, text: `Ozone peaked at ${Math.round(o3Max)} µg/m³, above the WHO 8-hour guideline of ${WHO.ozone.eightHour} µg/m³, mostly on sunny afternoons.` });
  if (no2 > WHO.nitrogen_dioxide.day) risks.push({ score: no2 / WHO.nitrogen_dioxide.day, text: `Traffic fumes (NO₂) averaged ${r1(no2)} µg/m³, above the WHO 24-hour guideline of ${WHO.nitrogen_dioxide.day} µg/m³.` });
  if (Number.isFinite(hourMeans[worstHour]) && worstHour !== cleanHour) risks.push({ score: 0.9, text: `Fine particles are usually highest around ${hh(worstHour)} local time.` });
  if (pm > WHO.pm2_5.year && pm <= WHO.pm2_5.day) risks.push({ score: 0.8, text: `Fine particles (${r1(pm)} µg/m³ on average) are above the WHO yearly guideline of ${WHO.pm2_5.year} µg/m³.` });
  const fallback = [
    'Air quality can change quickly with wind, wildfire smoke and traffic, so check before long outdoor exercise.',
    'Indoor air can be worse than outdoor air when cooking or burning fuel; open windows when the outdoor air is good.',
    'Busy roads have more traffic fumes; quieter streets and parks are better for walks and runs.',
  ];
  const riskFactors = [...risks.sort((a, b) => b.score - a.score).map(r => r.text), ...fallback].slice(0, 3);
  return { cityName, overallScore: cleanAirScore(avg), highlights, riskFactors };
}
