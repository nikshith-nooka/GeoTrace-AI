// Every screen has its own address, title and description, so a reload or a shared link opens the same screen.
// cloudflare/routes.js lists the same paths for the Worker and public/sitemap.xml for search engines;
// tests/routes.test.ts fails if the three differ.
export const PAGES: Record<string, { title: string; description: string }> = {
  '/': { title: 'GeoTrace: live air quality on a globe', description: 'Live air quality for any place on Earth, on a 3D globe, with forecasts, 30-day history, a photo haze check and plain health guidance.' },
  '/setup': { title: 'Set up', description: 'Choose a home place, who needs extra care, units and an alert level.' },
  '/dashboard': { title: 'Dashboard', description: 'The air at your home place now, advice for your groups and the next 24 hours.' },
  '/map': { title: 'Map', description: 'A 3D globe with the live AQI of 50 cities; tap anywhere for a report.' },
  '/search': { title: 'Search', description: 'Find any place and see its air now, and the world right now worst first.' },
  '/saved': { title: 'Saved places', description: 'Your saved places with live AQI, your own names, notes and alert levels.' },
  '/data': { title: 'Data and trends', description: 'The last 30 days of air for any place: trend, categories, the usual day and weekday patterns.' },
  '/rankings': { title: 'Rankings', description: 'The cleanest and most polluted of 50 tracked cities right now.' },
  '/compare': { title: 'Compare', description: 'Two to four places side by side: now, next 24 hours and last 30 days.' },
  '/guides': { title: 'Pollutant guides', description: 'What PM2.5, PM10, ozone, NO2, SO2 and CO are, where they come from and how to cut exposure.' },
  '/guides/pm25': { title: 'PM2.5 guide', description: 'Fine particles: sources, health effects, the WHO guideline and how to cut exposure.' },
  '/guides/pm10': { title: 'PM10 guide', description: 'Coarse particles and dust: sources, health effects and the WHO guideline.' },
  '/guides/o3': { title: 'Ozone guide', description: 'Ground-level ozone: sources, health effects and the WHO guideline.' },
  '/guides/no2': { title: 'NO2 guide', description: 'Nitrogen dioxide: sources, health effects and the WHO guideline.' },
  '/guides/so2': { title: 'SO2 guide', description: 'Sulphur dioxide: sources, health effects and the WHO guideline.' },
  '/guides/co': { title: 'CO guide', description: 'Carbon monoxide: sources, health effects and the WHO guideline.' },
  '/photo': { title: 'Photo haze check', description: 'A trained model on your device estimates how hazy the sky in a photo looks.' },
  '/ask': { title: 'Ask about clean air', description: 'Plain answers about clean air and live answers for a place, worked out on your device.' },
  '/profile': { title: 'Profile', description: 'Your home place, who needs extra care and what you do outdoors.' },
  '/settings': { title: 'Settings', description: 'Theme, globe imagery, units, alert level and notifications.' },
  '/about': { title: 'About and sources', description: 'Where every number comes from, how the models were tested, and the limits.' },
  '/more': { title: 'More', description: 'Every GeoTrace screen.' },
  '/your-data': { title: 'Your data', description: 'Everything GeoTrace keeps in this browser: see it, download it, delete it.' },
};

/** The path without a trailing slash, if it is a screen; null otherwise. */
export function pageOf(pathname: string): string | null {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return p in PAGES ? p : null;
}

/** Tab title: "Screen · GeoTrace", the home title, or "Page not found · GeoTrace". */
export function titleOf(pathname: string): string {
  const p = pageOf(pathname);
  if (p === '/') return PAGES['/'].title;
  return `${p ? PAGES[p].title : 'Page not found'} · GeoTrace`;
}
