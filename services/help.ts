// App help on the About page: questions about GeoTrace itself (not about air; that is Ask). Word TF-IDF
// (services/retrieval.ts) over short answers written from the README and the About, Settings and Your data screens.
// Runs on the device, so it works offline. Below the threshold it says it does not know, never guesses.
import { buildIndex, search } from './retrieval';

export const REPORT_URL = 'https://github.com/nikshith-nooka/GeoTrace-AI/issues/new';

export const HELP: { id: string; ask: string; answer: string }[] = [
  { id: 'what', ask: 'what is geotrace what does this app do features',
    answer: 'GeoTrace shows the air quality (US AQI) of any place on a 3D globe, what it means for your health, the next 24 hours, 30 days of history, rankings, comparisons, pollutant guides, a photo haze check and Ask.' },
  { id: 'accounts', ask: 'do i need an account create account sign in login sign up register password',
    answer: 'No. GeoTrace has no accounts and no sign-in. Everything you set up stays in this browser.' },
  { id: 'privacy', ask: 'privacy what data do you collect send server tracking analytics my information',
    answer: 'Your places, notes, health choices and settings stay in this browser. There is no analytics. The air and map services get only the coordinates (rounded) or the name of the place you look at.' },
  { id: 'your-data', ask: 'delete my data export download backup erase wipe clear remove everything stored your data',
    answer: 'Open Your data (in More, or /your-data). It lists everything GeoTrace keeps, downloads it as a JSON file, and deletes all of it from this browser.' },
  { id: 'sync', ask: 'sync another device phone computer transfer move my places backup cloud',
    answer: 'There is no sync between devices: places live only in this browser. Your data can download them as a JSON file.' },
  { id: 'offline', ask: 'does it work offline without internet no connection',
    answer: 'Yes. After a first visit the app opens offline and shows the last air data it saw, marked with its age. General Ask questions work offline; live answers and new places need a connection.' },
  { id: 'install', ask: 'install app home screen download app pwa',
    answer: 'GeoTrace installs like an app: use your browser\'s Install or Add to Home Screen option. It then opens in its own window and works offline.' },
  { id: 'source', ask: 'where does the air data come from source sensors accurate accuracy model reliable',
    answer: 'Air values are model estimates from the Copernicus Atmosphere Monitoring Service (CAMS) through Open-Meteo, on a grid about 10 to 40 km wide, not sensors. A busy road, a fire or a valley can be worse than shown.' },
  { id: 'missing', ask: 'data probably missing zero no aqi blank why is there no reading',
    answer: 'When the air model returns 0 for every pollutant, the data is probably missing, so GeoTrace shows "Data probably missing" with no AQI or advice instead of showing clean air.' },
  { id: 'photo', ask: 'photo haze check camera picture image how does it work upload',
    answer: 'The photo check estimates how hazy the sky in a photo looks, on your device; the photo never leaves it. The first check downloads 24 MB once. It is an estimate, not a measurement.' },
  { id: 'photo-accuracy', ask: 'how accurate is the photo check photo model accuracy test results right wrong',
    answer: 'On test photos it never saw: 90.7% on visible haze vs blue sky (Wikimedia Commons). On SAPID it scores below always answering "hazy" on accuracy, so it is always shown as an estimate. Details are on this page.' },
  { id: 'ask', ask: 'how does ask work chatbot ai language model chat gpt',
    answer: 'Ask answers with written rules, live data put into fixed sentences, and a pretrained sentence encoder (MiniLM) that picks the closest of 40 written notes. No language model writes any answer.' },
  { id: 'saved', ask: 'save a place saved places favourite rename note',
    answer: 'Open a place and press Save place. On the Saved page you can give it your own name, a note and its own alert level, move it, set it as home, compare or remove it.' },
  { id: 'home', ask: 'change my home place city set home location dashboard',
    answer: 'Choose "Run the setup again" in Settings, or choose "Set as home" on a saved place. The dashboard shows your home place.' },
  { id: 'alerts', ask: 'alerts notifications warning alert level notify me',
    answer: 'Set an alert level in Settings (each saved place can have its own). A warning shows when the air now or in the next 24 hours reaches it. Browser notifications work only while GeoTrace is open in a tab.' },
  { id: 'compare', ask: 'compare places side by side share link',
    answer: 'Compare shows two to four places side by side: now, the next 24 hours, the last 30 days and each pollutant. The share link holds only the place names and coordinates.' },
  { id: 'rankings', ask: 'rankings cleanest most polluted cities near me list',
    answer: 'Rankings lists the cleanest and most polluted of 50 tracked cities right now, by region, or the 10 nearest you when you press Near me.' },
  { id: 'location', ask: 'location gps does it track where i am permission',
    answer: 'Your location is asked for only when you press "Use my location" or "Near me", and it is not stored or sent anywhere except as rounded coordinates to the air service.' },
  { id: 'history', ask: 'history past 30 days trends chart last month',
    answer: 'Data and trends shows the last 30 days for any place: daily AQI, days in each category, the usual day, and averages by weekday and hour.' },
  { id: 'guides', ask: 'pollutant guides pm2.5 pm10 ozone no2 so2 co explained',
    answer: 'The pollutant guides explain PM2.5, PM10, ozone, NO2, SO2 and CO: what each is, where it comes from, health effects and the WHO guideline. Every pollutant name in the app links to its guide.' },
  { id: 'settings', ask: 'switch change dark mode theme light units miles km 12 hour clock settings',
    answer: 'Settings has the theme (light, dark or follow the system), units (km or miles, 24 or 12-hour clock) and your alert level.' },
  { id: 'cost', ask: 'is it free cost price pay subscription api key',
    answer: 'GeoTrace is free, needs no key and has no paid service. It uses free public services (Open-Meteo, OpenStreetMap, Esri).' },
  { id: 'map', ask: 'map globe 3d slow does not load list view satellite',
    answer: 'The Map is a 3D globe with the live AQI of 50 cities. If the globe is slow on your device, switch to the list view, which shows the same data.' },
  { id: 'medical', ask: 'medical advice diagnosis doctor health advice',
    answer: 'Health text is general guidance from the US EPA, not medical advice. For trouble breathing or chest pain, call your local emergency number.' },
  { id: 'report', ask: 'report a problem bug contact feedback issue help support',
    answer: 'Please report it on GitHub with the "Report a problem" link below. There is no support team or chat.' },
];

export const HELP_THRESHOLD = 0.12;
export const NOT_KNOWN = 'I can only answer questions about using GeoTrace, and I could not find that. For questions about air and health, try Ask. If something is wrong, use "Report a problem".';

const STOP = /\b(what|is|the|a|an|of|to|i|do|does|how|can|my|it|in|on|for|and|are|me|you|this|who|which|be|with|there|about|use|have|get|will|write)\b/g;
let index: ReturnType<typeof buildIndex> | null = null;

/** The best help answer for a question, or null when nothing matches well enough. */
export function helpFor(question: string): { id: string; answer: string } | null {
  index ??= buildIndex(HELP.map(h => `${h.ask} ${h.answer}`));
  // Question words alone ("what is the ...") must not match anything.
  const scores = search(index, question.toLowerCase().replace(STOP, ' '));
  let best = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
  return scores[best] >= HELP_THRESHOLD ? HELP[best] : null;
}
