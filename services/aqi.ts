// US EPA Air Quality Index categories and health messages, and WHO 2021 air quality guideline values.
// Sources:
//   EPA, "Technical Assistance Document for the Reporting of Daily Air Quality – the Air Quality Index (AQI)",
//   EPA-454/B-24-002, May 2024 (category bands, cautionary statements, sensitive groups).
//   WHO global air quality guidelines, 2021 (guideline levels below).
// Health text here is general public guidance, not medical advice.

export type AqiCategory = 'Good' | 'Moderate' | 'Unhealthy for Sensitive Groups' | 'Unhealthy' | 'Very Unhealthy' | 'Hazardous';

interface Band { max: number; name: AqiCategory; color: string; meaning: string; advice: string }

export const BANDS: Band[] = [
  { max: 50, name: 'Good', color: '#00e400', meaning: 'Air quality is satisfactory, and air pollution poses little or no risk.',
    advice: 'It is a good day to be active outside.' },
  { max: 100, name: 'Moderate', color: '#ffff00', meaning: 'Air quality is acceptable, but there may be a risk for people who are unusually sensitive to air pollution.',
    advice: 'Unusually sensitive people should consider reducing long or intense outdoor activity.' },
  { max: 150, name: 'Unhealthy for Sensitive Groups', color: '#ff7e00', meaning: 'People in sensitive groups may feel health effects. Most people are less likely to be affected.',
    advice: 'People with heart or lung conditions, older adults, children, teens and people who exercise outdoors should make long or intense outdoor activity shorter and less intense, and take more breaks.' },
  { max: 200, name: 'Unhealthy', color: '#ff0000', meaning: 'Some people may feel health effects, and people in sensitive groups may feel more serious effects.',
    advice: 'Everyone should cut back on long or intense outdoor activity. Sensitive groups should avoid it and move activities indoors or reschedule.' },
  { max: 300, name: 'Very Unhealthy', color: '#8f3f97', meaning: 'Health alert: the risk of health effects is higher for everyone.',
    advice: 'Everyone should avoid long or intense outdoor activity. Sensitive groups should avoid all outdoor physical activity.' },
  { max: Infinity, name: 'Hazardous', color: '#7e0023', meaning: 'Health warning of emergency conditions: everyone is more likely to be affected.',
    advice: 'Everyone should avoid all outdoor physical activity and stay indoors with windows closed if possible.' },
];

export function band(aqi: number): Band {
  return BANDS.find(b => Math.round(aqi) <= b.max)!;
}

export const category = (aqi: number): AqiCategory => band(aqi).name;

/** The official EPA colour for the AQI's category (green, yellow, orange, red, purple, maroon). */
export const aqiColor = (aqi: number) => band(aqi).color;

/** Index 0 (Good) to 5 (Hazardous). */
export const level = (aqi: number) => BANDS.indexOf(band(aqi));

/** WHO 2021 guideline levels, µg/m³ (CO in mg/m³). */
export const WHO = {
  pm2_5: { day: 15, year: 5 },
  pm10: { day: 45, year: 15 },
  ozone: { eightHour: 100, season: 60 },
  nitrogen_dioxide: { day: 25, year: 10 },
  sulphur_dioxide: { day: 40 },
  carbon_monoxide: { day: 4 },
} as const;

type Main = { pm2_5?: number | null; pm10?: number | null; nitrogen_dioxide?: number | null; ozone?: number | null };

/** True when PM2.5, PM10, NO2 and ozone are all exactly 0: the model's data is missing, not the air perfectly clean. */
export const modelGap = (c: Main) => [c.pm2_5, c.pm10, c.nitrogen_dioxide, c.ozone].every(v => v === 0);

/** "Unhealthy for Sensitive Groups" is long for a chart label; the app shows the short form where space is tight. */
export const shortName = (c: AqiCategory) => (c === 'Unhealthy for Sensitive Groups' ? 'Unhealthy (Sensitive)' : c);
