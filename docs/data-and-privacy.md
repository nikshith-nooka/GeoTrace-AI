# Data, privacy and offline use

Where the numbers come from and their limits, what each public service receives, what is stored in the browser, and what works offline.

## Data sources and their limits

- **Air values are estimates from a model, not sensors.** They come from the Copernicus Atmosphere Monitoring Service (CAMS) through Open-Meteo, on a grid of about 10 to 40 km. A busy road, a fire or a valley can be worse than shown. Every report names the source and the reading time.
- **Gaps in the model.** On 15 December 2026 the model returned 0 for every pollutant in parts of Europe, London among them. On 17 December London had real values again. When it happens, GeoTrace shows "Data probably missing" with no AQI, advice or forecast, and counts those places separately on the map, rankings, search and saved places.
- **Nearby places** come from OpenStreetMap. The public Overpass servers were often down during testing; a slower, smaller Nominatim search fills in.
- **Free public services with limits.** The free Open-Meteo API is for non-commercial use (up to 10,000 calls a day). Nominatim allows at most one request a second; the app queues and caches its requests.
- **AQI bands, colours and health messages** follow the US EPA tables (EPA-454/B-24-002); guideline checks use the WHO 2021 guidelines.

## How the numbers stay honest

- Air values are Copernicus CAMS model data via Open-Meteo, named on every report together with the reading time. The app says it is a model on a 10 to 40 km grid, not a sensor next to you.
- If the model returns exactly 0 for every main pollutant (this happened for London during testing), the report, dashboard and chat say the data is probably missing, rather than showing it as perfectly clean air: no AQI, advice or forecast, and the pollutant tables show "No data" instead of zeros.
- AQI categories, colours and health messages follow the US EPA AQI tables (EPA-454/B-24-002). With a sensitive group selected, the advice is one step more careful from Moderate up, as the EPA advises.
- "Things to watch" and the pollutant tables compare against the WHO 2021 guidelines.
- The photo haze score is always shown as an estimate from the photo only.
- When a service is busy or you are offline, the screen says so and offers a retry. Nothing is filled in. If an earlier answer is saved, it is shown with its age ("Updated 2 h ago") and a Try again button.
- The briefing skips any place whose readings look missing instead of picking "best hours" from zeros.
- **Browser notifications only work while GeoTrace is open in a tab.** There is no server, so nothing can reach you when it is closed. The app says this next to the switch.

## Privacy

Nothing personal leaves your browser: places, notes, health choices and settings stay on this device. There is no analytics or error reporting. Each public service gets only what it needs (every request also carries your IP address and browser name, as any web request does):

| Service | Receives |
|---|---|
| Open-Meteo air quality | Coordinates rounded to about 1 km |
| Open-Meteo place search | What you type in a search box (at most 120 characters) |
| Nominatim (OpenStreetMap) | Coordinates rounded to about 100 m, or an address search when Open-Meteo finds nothing |
| Overpass (OpenStreetMap) | A search for hospitals, clinics and parks around a point rounded to about 100 m |
| Esri | The map tiles on screen, and a picture of about 3 km around a point |

Your location is asked for only when you press a "Use my location" or "Near me" button. There are no accounts; what is kept is not encrypted and not backed up. **Your data** (`/your-data`) lists it, downloads it and deletes everything. Details and the threat model: [docs/security.md](security.md).

## Accounts, privacy and storage

- **Guest-only, no accounts.** There is no sign-in, no password and no server copy: everything is kept in this browser and is **not encrypted** (anyone who can open the browser's storage tools can read it). Nothing needs to sync between devices, so there is no server account system.
- **Older versions had browser-only accounts.** On first load, a database upgrade (`services/db.ts`, Dexie v4) moves every old account's saved and recent places to the guest (dropping duplicates), keeps the first account's settings if the guest had none, and deletes the accounts table with its password hashes.
- Your location is requested only when you press "Use my location", is never logged, and goes into a share link only as a place you added.
- Services get rough coordinates: 2 decimals (about 1 km) for air data, 3 decimals (about 100 m) for place names, nearby places and the satellite picture. [docs/security.md](security.md) lists exactly what each service receives, with the threat model.
- **Your data** (`/your-data`) lists everything kept (places with names, notes and alert levels, recent places, settings, photo feedback, saved answers), **Download my data** (JSON) and **Delete all GeoTrace data in this browser**, which after a confirm clears all of it, every saved air answer and (unless you untick it) the cached map pictures.
- Public services that fail are retried once after a pause; one that fails 3 times in a row is left alone for a minute, with a plain message, while saved answers are still shown. A screen that cannot load shows a message with a reload, never a blank page.

## Which features need internet

| Needs internet (free public services, no key) | Works offline |
|---|---|
| Fresh air readings, search suggestions, nearby places, new satellite tiles | Every screen, the last air data seen (marked "Updated X ago"), chat notes and safety replies, the photo check once its model has downloaded, satellite tiles already seen, the globe texture, your account, saved places and settings |

**Install and offline.** The production build has a web app manifest and a service worker (`vite-plugin-pwa`). It precaches 86 files, 55.8 MiB: the app, fonts, icons, the welcome poster and the chat model with its precomputed note vectors (the model runtime alone is 26.9 MB, MiniLM 23.7 MB). The photo model (24 MB) is cached the first time it is used, and the welcome video (1.6 MB) is stored once after the service worker is ready, so the welcome screen plays it offline too (`e2e/offline.spec.ts` checks this with the server stopped). Esri tiles are cached as you view them, at most 400 for 7 days, and are never prefetched. The service worker registers only after the intro, and a new version waits for you to press Reload. Browsers that support it show an install card once; dismissing it hides it for good. When offline the map offers the list view, and the chat says plainly when it cannot fetch a live reading.

Every outside request goes through one shared cache (`services/http.ts`) that keeps answers in the browser:

| Source | Fresh for | Then refreshed in the background for | Shown when offline for up to |
|---|---|---|---|
| Air now and next 24 h | 15 min | 45 min | 1 day |
| 30-day history | 1 h | 5 h | 7 days |
| Place names, search | 30 days | | 90 days |
| Nearby places | 7 days | | 30 days |

Cached answers live in IndexedDB, so they survive a reload and a restart. The same request made twice at once is sent once. Nominatim gets at most one request a second. Open-Meteo calls send no referrer; OpenStreetMap calls send only this site's origin, never the page you are on.

In a fixed 11-step session (`scripts/measure_cache.ts`, [before](reports/cache-before.json), [after](reports/cache-after.json)) the app made 19 requests instead of 24 (air quality 6 instead of 11), and the repeat steps went from 5 requests (about 1 s) to none.

Outside requests: `air-quality-api.open-meteo.com`, `geocoding-api.open-meteo.com`, `nominatim.openstreetmap.org`, `overpass-api.de`, `overpass.private.coffee`, `overpass.kumi.systems` and `server.arcgisonline.com`.

**Nearby places** try the cache, then the three Overpass servers in turn, a short pause, a second round, then a bounded Nominatim search that keeps whatever it found even if a later query times out. Over 20 cities (`scripts/places_check.ts`, [report](reports/places.json)) places loaded for 17 (85%), all from the Nominatim fallback: every Overpass server was down or answering with error pages. Median 10.3 s.
