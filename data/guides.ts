// Short guides to the six pollutants the app shows. Written for this app in plain words, summarising public
// material from the US EPA and the World Health Organization (linked from each guide, not copied). General
// information, not medical advice. Guideline numbers come from services/aqi.ts (WHO 2021).
import { WHO } from '../services/aqi';

export type GuideId = 'pm25' | 'pm10' | 'o3' | 'no2' | 'so2' | 'co';

export interface Guide {
  id: GuideId;
  short: string;     // as the app writes it: PM2.5, O₃
  name: string;      // in words
  what: string;
  sources: string[];
  health: string[];
  reduce: string[];
  guideline: string; // the WHO 2021 level, in words
  links: { label: string; href: string }[];
}

const WHO_FACTS = { label: 'WHO: ambient (outdoor) air quality and health', href: 'https://www.who.int/news-room/fact-sheets/detail/ambient-(outdoor)-air-quality-and-health' };
const WHO_2021 = { label: 'WHO global air quality guidelines (2021)', href: 'https://www.who.int/publications/i/item/9789240034228' };
const EPA_PM = { label: 'US EPA: particulate matter basics', href: 'https://www.epa.gov/pm-pollution/particulate-matter-pm-basics' };
const EPA_PM_HEALTH = { label: 'US EPA: health effects of particulate matter', href: 'https://www.epa.gov/pm-pollution/health-and-environmental-effects-particulate-matter-pm' };

export const GUIDES: Guide[] = [
  {
    id: 'pm25', short: 'PM2.5', name: 'Fine particles',
    what: 'Specks of soot, smoke, dust and droplets no wider than 2.5 micrometres, far thinner than a human hair. They are small enough to travel deep into the lungs, and the smallest can pass into the blood.',
    sources: ['Vehicle exhaust, especially diesel', 'Burning wood, coal, crops or rubbish', 'Power plants and industry', 'Wildfire smoke, which can travel hundreds of kilometres', 'Gases from these sources that turn into particles in the air'],
    health: ['Short term: coughing, a sore throat, stinging eyes and shortness of breath, and asthma attacks in people who have asthma', 'Long term: linked with heart disease, strokes, lung disease and lung cancer', 'Children, older adults, pregnant people and people with heart or lung conditions are affected most'],
    reduce: ['Check the AQI and plan hard exercise for cleaner hours', 'Keep windows closed when outdoor air is worse than indoors', 'Run a HEPA air purifier sized for the room', 'Wear a well-fitting N95, KN95 or FFP2 mask if you must be outside on a bad day', 'Avoid burning candles, incense or wood indoors on polluted days'],
    guideline: `WHO 2021: ${WHO.pm2_5.day} µg/m³ averaged over 24 hours, ${WHO.pm2_5.year} µg/m³ averaged over a year. No level is completely without risk.`,
    links: [EPA_PM, EPA_PM_HEALTH, WHO_FACTS, WHO_2021],
  },
  {
    id: 'pm10', short: 'PM10', name: 'Coarse particles and dust',
    what: 'Particles up to 10 micrometres wide. This includes the fine particles above plus larger ones such as dust, pollen and mould. The larger ones mostly stop in the nose, throat and upper airways.',
    sources: ['Road dust stirred up by traffic', 'Construction, demolition and quarries', 'Farming and dry, bare soil', 'Dust storms', 'Smoke, which adds the fine part'],
    health: ['Irritates the nose, throat and eyes', 'Can make asthma and other lung conditions worse', 'High levels are linked with more hospital visits for breathing problems'],
    reduce: ['Stay indoors with windows closed during dust storms', 'Walk or cycle away from building sites and busy, dusty roads', 'Damp-dust and vacuum with a HEPA filter at home', 'A well-fitting mask helps outdoors on very dusty days'],
    guideline: `WHO 2021: ${WHO.pm10.day} µg/m³ averaged over 24 hours, ${WHO.pm10.year} µg/m³ averaged over a year.`,
    links: [EPA_PM, WHO_FACTS, WHO_2021],
  },
  {
    id: 'o3', short: 'O₃', name: 'Ground-level ozone',
    what: 'A gas that forms near the ground when sunlight acts on fumes from traffic, industry and solvents. It is the same gas as the protective ozone layer high up, but at breathing height it is harmful.',
    sources: ['Not released directly: made in the air from vehicle and industrial fumes on sunny days', 'Highest on hot, sunny afternoons and early evenings', 'Can be higher outside cities, downwind of them'],
    health: ['Irritates the airways and can cause coughing and chest tightness', 'Makes breathing harder during exercise', 'Can set off asthma attacks', 'People who exercise or work outdoors feel it most'],
    reduce: ['On high-ozone days, exercise in the morning, before levels build', 'Make outdoor workouts shorter and easier on sunny afternoons', 'Ordinary masks do not filter ozone; being indoors helps more'],
    guideline: `WHO 2021: ${WHO.ozone.eightHour} µg/m³ averaged over 8 hours, ${WHO.ozone.season} µg/m³ in the peak season.`,
    links: [{ label: 'US EPA: ground-level ozone basics', href: 'https://www.epa.gov/ground-level-ozone-pollution/ground-level-ozone-basics' }, WHO_FACTS, WHO_2021],
  },
  {
    id: 'no2', short: 'NO₂', name: 'Nitrogen dioxide',
    what: 'A reddish-brown gas made when fuel burns at high temperature. Busy roads are the main source in cities, so levels are highest near traffic and at rush hour.',
    sources: ['Car, lorry and bus exhaust', 'Power plants and industrial boilers', 'Gas stoves and heaters indoors'],
    health: ['Irritates the airways and can worsen asthma', 'Long exposure is linked with children developing asthma', 'It also helps form ozone and fine particles'],
    reduce: ['Walk or cycle one street away from heavy traffic', 'Avoid main roads at rush hour when you can', 'In traffic jams, close the car windows and recirculate the air', 'Use the extractor fan or open a window when cooking on gas'],
    guideline: `WHO 2021: ${WHO.nitrogen_dioxide.day} µg/m³ averaged over 24 hours, ${WHO.nitrogen_dioxide.year} µg/m³ averaged over a year.`,
    links: [{ label: 'US EPA: basic information about NO₂', href: 'https://www.epa.gov/no2-pollution/basic-information-about-no2' }, WHO_FACTS, WHO_2021],
  },
  {
    id: 'so2', short: 'SO₂', name: 'Sulphur dioxide',
    what: 'A sharp-smelling gas from burning fuels that contain sulphur. Levels are usually highest close to the source.',
    sources: ['Coal and oil power plants', 'Metal smelting and other heavy industry', 'Ships and some diesel engines', 'Volcanoes'],
    health: ['Irritates the nose, throat and airways within minutes', 'People with asthma are especially sensitive, above all during exercise', 'It also forms fine particles in the air'],
    reduce: ['If you live near a plant or port, check the AQI before exercising outside', 'Keep windows closed when the plume blows your way', 'Follow local alerts during volcanic activity'],
    guideline: `WHO 2021: ${WHO.sulphur_dioxide.day} µg/m³ averaged over 24 hours.`,
    links: [{ label: 'US EPA: sulfur dioxide basics', href: 'https://www.epa.gov/so2-pollution/sulfur-dioxide-basics' }, WHO_FACTS, WHO_2021],
  },
  {
    id: 'co', short: 'CO', name: 'Carbon monoxide',
    what: 'A gas with no colour or smell, made when fuel does not burn completely. Outdoors it rarely reaches harmful levels; indoors, faulty heaters and engines can make it deadly.',
    sources: ['Vehicle exhaust, especially in tunnels and car parks', 'Faulty boilers, gas heaters and stoves', 'Generators and charcoal grills used indoors or in garages', 'Fires'],
    health: ['Reduces how much oxygen the blood can carry', 'Headache, dizziness and tiredness at lower levels; confusion and fainting at high levels', 'People with heart disease are affected first'],
    reduce: ['Fit a carbon monoxide alarm at home', 'Have boilers and heaters serviced', 'Never run a generator, grill or engine indoors or in a closed garage', 'Get to fresh air and call emergency services if several people feel unwell at once'],
    guideline: `WHO 2021: ${WHO.carbon_monoxide.day} mg/m³ averaged over 24 hours.`,
    links: [{ label: 'US EPA: carbon monoxide outdoors', href: 'https://www.epa.gov/co-pollution/basic-information-about-carbon-monoxide-co-outdoor-air-pollution' }, { label: 'US EPA: carbon monoxide indoors', href: 'https://www.epa.gov/indoor-air-quality-iaq/carbon-monoxides-impact-indoor-air-quality' }, WHO_FACTS, WHO_2021],
  },
];

/** The guide for a pollutant as the app writes it ("PM2.5", "O₃", "NO2", "Ozone"...), or null. */
export function guideFor(name: string): Guide | null {
  const k = name.toLowerCase().replace(/[₀-₉]/g, d => String(d.charCodeAt(0) - 0x2080)).replace(/[\s.]/g, '');
  const id: Record<string, GuideId> = { pm25: 'pm25', pm10: 'pm10', o3: 'o3', ozone: 'o3', no2: 'no2', so2: 'so2', co: 'co' };
  const hit = id[k];
  return hit ? GUIDES.find(g => g.id === hit)! : null;
}
