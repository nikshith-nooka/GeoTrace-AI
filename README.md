# GeoTrace AI

![GeoTrace: live air quality for any place on Earth](docs/banner.svg)

[![CI](https://github.com/nikshith-nooka/GeoTrace-AI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nikshith-nooka/GeoTrace-AI/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Live](https://img.shields.io/badge/live-geotrace.nikshith.cv-0b7285.svg)](https://geotrace.nikshith.cv)

See the air you breathe, anywhere on Earth. GeoTrace shows how clean the air is right now on a 3D globe, what it means for you and the people you care about, and when the air will be cleaner in the next 24 hours.

Search for a city or tap the globe to see the US Air Quality Index (AQI), the pollutants behind it, simple advice for groups who need extra care (asthma, heart conditions, children, older adults, pregnancy, outdoor work), and the nearest hospitals, clinics and parks. Save your places, get a daily briefing, compare places side by side, look back over 30 days, read short guides to each pollutant, check how hazy a sky photo looks and ask plain questions about clean air.

Live site: **https://geotrace.nikshith.cv**

It is free, has no accounts or sign-in and no app server: it runs in your browser, keeps your places in your browser, and keeps working offline with the last data it saw. Health text is general guidance from the US EPA, never a diagnosis.

![The GeoTrace dashboard for New Delhi, light theme](docs/screenshots/desktop-light-dashboard.webp)

## What it does

- Shows the US AQI of any place on Earth, now and for the next 24 hours, with what it means for people who need extra care.
- Keeps your places, alerts and a daily briefing in your browser, with no account, and keeps working offline.
- Checks how hazy a sky photo looks and answers plain questions about clean air, both on your device.

## Features

- **Live air on a globe**: the AQI of 50 large cities, filters by category and region, satellite close-ups, and a report for any point you tap or search.
- **A dashboard for your home**: the AQI now with its EPA colour, advice for your groups, an alert when the air reaches your level, the next 24 hours with the cleanest and worst hour, and each pollutant against the WHO guideline.
- **Your daily briefing** for home and every saved place, with the best window for your usual activity (a run, a ride, a walk, play with children, the commute).
- **Saved places** with your own names, notes and alert levels, and a side-by-side comparison now and over 30 days.
- **Rankings** of the cleanest and most polluted tracked cities, by region or near you (your location is asked for only when you press Near me).
- **Compare** two to four places, and share the comparison as a link that holds only the place names and coordinates.
- **Data and trends**: 30 days of history, days in each category, the usual day, and averages by weekday and hour.
- **Pollutant guides** to PM2.5, PM10, ozone, NO₂, SO₂ and CO, linked from every pollutant name.
- **Photo check**: an estimate of how hazy the sky in a photo looks, worked out on your device.
- **Ask**: plain answers about clean air, and live answers for a named place, worked out on your device.
- **Honest numbers**: every value names its source and reading time; old data says how old it is; when the air model returns zeros the app says the data is probably missing instead of showing clean air.
- **Works offline and installs like an app**; light and dark themes; from 390 px phones to wide screens.

## Screenshots

Captured on 15 December 2026 from the production build with **live data** from the public services at that moment (no stubbed readings). The London "Data probably missing" rows are real: the air model returned 0 for every pollutant there at the time.

| Desktop | Phone |
|---|---|
| ![Dashboard, dark](docs/screenshots/desktop-dark-dashboard.webp) Dashboard, dark | ![Dashboard, light](docs/screenshots/phone-light-dashboard.webp) Dashboard, light |
| ![Map with a report for Mumbai](docs/screenshots/desktop-light-map-report.webp) Map and a place report | ![Dashboard, dark](docs/screenshots/phone-dark-dashboard.webp) Dashboard, dark |
| ![Globe at night with live city dots](docs/screenshots/desktop-dark-map.webp) Globe, night imagery | ![Globe on a phone](docs/screenshots/phone-dark-map.webp) Globe on a phone |
| ![Rankings](docs/screenshots/desktop-light-rankings.webp) Rankings | ![Rankings, dark](docs/screenshots/phone-dark-rankings.webp) Rankings, dark |
| ![Compare three places](docs/screenshots/desktop-dark-compare.webp) Compare | ![Compare two places](docs/screenshots/phone-light-compare.webp) Compare |
| ![30 days of data](docs/screenshots/desktop-light-history.webp) Data and trends | ![Ask](docs/screenshots/phone-light-ask.webp) Ask |
| ![PM2.5 guide](docs/screenshots/desktop-light-guide.webp) Pollutant guide | ![Welcome screen](docs/screenshots/desktop-dark-welcome.webp) Welcome screen (original design) |

## Measured, not claimed

Every number below comes from a script, test or report in this repository, or a dated manual check.

| What | Result | Evidence |
|---|---|---|
| Ask: right note first, unseen test questions | 90.0% (27/30), right note in the top 3: 93.3%, off-topic turned away 6/7 | [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md), [ml/reports/chat.json](ml/reports/chat.json) |
| Ask: everyday questions, kept-aside half, right answer | 80.8% before, 96.2% after the V2.2 changes on the 26 note questions; 80.0% → 93.3% on all 30 including routed ones (that half has since been seen while tuning) | [before](ml/reports/chat_realistic-before.json), [after](ml/reports/chat_realistic-after.json), `scripts/eval_chat_realistic.ts` |
| Photo check accuracy | 90.7% on visible haze vs blue sky (97 photos); 69.0% on Good vs Moderate-or-worse air (100 photos), so it is always shown as an estimate. On SAPID always answering "hazy" scores 83.0%, more than the model (macro-F1 0.45 vs 0.59) | [MODEL_CARD_HAZE.md](MODEL_CARD_HAZE.md), [ml/reports/haze.json](ml/reports/haze.json), [ml/reports/metrics.json](ml/reports/metrics.json) |
| Requests in a fixed 11-step session | 19 instead of 24 after the shared cache | [cache-before](docs/reports/cache-before.json), [cache-after](docs/reports/cache-after.json), `scripts/measure_cache.ts` |
| Nearby places found, 20 cities | 17 of 20 (all from the Nominatim fallback; the Overpass servers were down), median 10.3 s | [docs/reports/places.json](docs/reports/places.json), `scripts/places_check.ts` |
| Dashboard AQI on screen after opening | 4.6 s, of which 4.5 s is the intro | [docs/reports/perf.json](docs/reports/perf.json) |
| Offline download (service worker precache) | 86 files, 55.8 MiB, within a 60 MiB budget checked in CI | `scripts/size-budget.mjs` |
| Tests | 167 unit tests (23 files), 90.4% of lines in `services/` and `cloudflare/` covered; end-to-end with no retries in CI: desktop Chrome (including axe on every screen in light and dark, and 8 visual screenshot checks), and the key journeys again on a Pixel 7, in Firefox and in WebKit (iPhone 15). JUnit XML is uploaded on every run | `tests/`, `e2e/`, [.github/workflows/ci.yml](.github/workflows/ci.yml) |
| Content Security Policy | 0 violations; every end-to-end test and the smoke test fail on any violation | [docs/security.md](docs/security.md) |
| Lighthouse, mobile, live site | `/dashboard`: performance 97, accessibility 100, best practices 96, SEO 100, LCP 2.1 s, CLS 0.003. Best practices loses 4 points for the protected intro's 10 px text | Manual run, 21 December 2026 (`npx lighthouse@12`, no report file) |
| App help on the About page | 20/20 app questions after tuning (17/20 on the first run); 7/10 on 10 questions written afterwards and never tuned on; off-topic turned away 3/3 | [tests/help.test.ts](tests/help.test.ts) |
| Security scan | OWASP ZAP baseline on the live site: 0 high, 0 medium after the 21 December 2026 fixes (one low left: no Cross-Origin-Embedder-Policy, which would block the Esri pictures) | [docs/security.md](docs/security.md) |
| Dependency audit | 0 vulnerabilities in what the browser gets; 4 moderate in build-time tooling | [docs/security.md](docs/security.md#dependency-audit) |

## Data sources and their limits

- **Air values are estimates from a model, not sensors.** They come from the Copernicus Atmosphere Monitoring Service (CAMS) through Open-Meteo, on a grid of about 10 to 40 km. A busy road, a fire or a valley can be worse than shown. Every report names the source and the reading time.
- **Gaps in the model.** On 15 December 2026 the model returned 0 for every pollutant in parts of Europe, London among them. On 17 December London had real values again. When it happens, GeoTrace shows "Data probably missing" with no AQI, advice or forecast, and counts those places separately on the map, rankings, search and saved places.
- **Nearby places** come from OpenStreetMap. The public Overpass servers were often down during testing; a slower, smaller Nominatim search fills in.
- **Free public services with limits.** The free Open-Meteo API is for non-commercial use (up to 10,000 calls a day). Nominatim allows at most one request a second; the app queues and caches its requests.
- **AQI bands, colours and health messages** follow the US EPA tables (EPA-454/B-24-002); guideline checks use the WHO 2021 guidelines.

## Privacy

Nothing personal leaves your browser: places, notes, health choices and settings stay on this device. There is no analytics or error reporting. Each public service gets only what it needs (every request also carries your IP address and browser name, as any web request does):

| Service | Receives |
|---|---|
| Open-Meteo air quality | Coordinates rounded to about 1 km |
| Open-Meteo place search | What you type in a search box (at most 120 characters) |
| Nominatim (OpenStreetMap) | Coordinates rounded to about 100 m, or an address search when Open-Meteo finds nothing |
| Overpass (OpenStreetMap) | A search for hospitals, clinics and parks around a point rounded to about 100 m |
| Esri | The map tiles on screen, and a picture of about 3 km around a point |

Your location is asked for only when you press a "Use my location" or "Near me" button. There are no accounts; what is kept is not encrypted and not backed up. **Your data** (`/your-data`) lists it, downloads it and deletes everything. Details and the threat model: [docs/security.md](docs/security.md).

## Quick start

Requirements: Node 22 or newer.

```bash
npm ci
npm run dev        # http://localhost:3000
```

Production build and checks:

```bash
npx tsc --noEmit                   # type check
npm test                           # unit tests, including the intro guard
npm run build                      # static site in dist/
node scripts/size-budget.mjs       # precache and largest-file budgets
npx playwright install chromium    # once
npm run e2e                        # end-to-end tests on desktop and a Pixel 7
```

**Settings.** The app needs no keys and no `.env` file. These optional variables are read by the build and the tests:

| Variable | Used by | Meaning |
|---|---|---|
| `BASE_PATH` | `vite.config.ts`, end-to-end tests, `Dockerfile` (build argument) | Path the site is served from, with a slash at both ends. Default `/` |
| `CHROME_PATH` | `scripts/smoke.mjs` | Chrome to use for the smoke test |
| `CI` | `playwright.config.ts`, `scripts/smoke.mjs` | Set by GitHub: HTML report, no browser sandbox |
| `ONNXRUNTIME_NODE_INSTALL=skip` | `npm ci` on Linux | Skips a CUDA download that only the tests' model runtime would make |

See [CONTRIBUTING.md](CONTRIBUTING.md) for the smoke test, commit rules and the protected intro.

## Deploy

The build is a static site. The live site runs on Cloudflare Workers static files (worker `nikshith-geotrace`). The owner publishes it by hand:

```bash
npx wrangler@4 login   # once per computer
npm run deploy         # builds, prepares .cloudflare/ and publishes
```

`npm run deploy` stamps the deployment with the commit (`npx wrangler@4 deployments list --name nikshith-geotrace` shows `commit <hash>`). Every screen has its own address (`/dashboard`, `/map`, `/guides/pm25`, ...); the Worker answers any other path with the app's not-found screen and status **404**, and `/api/*` and missing files with a plain 404. `public/sitemap.xml` and `public/robots.txt` list the screens. The app needs no keys or secrets (the map is three-globe with keyless Esri tiles); if one is ever needed it goes in with `npx wrangler@4 secret put`, never in the code.

`cloudflare/prepare.mjs` writes the security and cache headers and splits the 25.6 MiB model runtime, because Cloudflare refuses files over 25 MiB. `cloudflare/worker.js` joins the parts again and answers 404 for missing files. See [cloudflare/README.md](cloudflare/README.md), which also covers rollback.

To run it in Docker, build first; the image only copies `dist/`:

```bash
npm run build
docker build -t geotrace .
docker run --rm -p 8080:8080 geotrace   # http://localhost:8080
```

[docs/deploy.md](docs/deploy.md) also covers GitHub Pages under `/GeoTrace-AI/` (`BASE_PATH=/GeoTrace-AI/ npm run build`), the optional nginx container (`Dockerfile`, `deploy/nginx.conf`, which also sends the security headers Pages cannot), sizes, limits and rollback. Nothing is deployed automatically.

## Screens

| Screen | What it shows | Data behind it |
|---|---|---|
| **Welcome** | The original intro animation and home page (kept exactly as they were) | Bundled video and text |
| **Setup** (optional, 4 steps) | Home place, who needs extra care (asthma or lung condition, heart condition, children, older adults, pregnancy, outdoor work or exercise), units (km or miles, 24 or 12-hour clock), alert level | Saved per account; used by the dashboard, every report, the map and the data page |
| **Dashboard** | Your home place now: AQI, advice for your groups, an alert banner when the air reaches your level, the next 24 hours with the cleanest and worst hour, pollutants against WHO guidelines. **Your briefing**: for home and each saved place, today's cleanest and worst hours and, if you pick an activity (run, cycle, walk or play with children, walk or cycle to work), the best window for it; alerts for any place at or forecast to reach its own level | Open-Meteo Air Quality (Copernicus CAMS), EPA AQI tables, WHO 2021 guidelines |
| **Map** | Full-screen globe: live AQI of 50 cities, filter by category or region, layer switches, city labels, zoom and reset, day or night-lights imagery; tap or search to open a report in a side panel (bottom sheet on phones). A list view gives the same data without the 3D globe | Open-Meteo, Esri World Imagery, NASA Blue Marble and Black Marble textures, OpenStreetMap |
| **Report** | AQI, advice, alert, 24 hours, pollutants, things to watch, nearby hospitals, clinics and parks with distances, a satellite picture | Open-Meteo, OpenStreetMap (Overpass, with Nominatim as the fallback), Esri |
| **Search** | Suggestions while you type (saved, recent, built-in cities, then Open-Meteo), "use my location" (asked only when pressed), recent searches (remove one or clear all), and the world right now: a chart and a table of 50 cities, worst first | Open-Meteo Geocoding and Air Quality |
| **Saved** | Saved places with live AQI; your own name, a note and an alert level for each, move up or down, open on the map, see history, set as home, remove; compare all of them now and over 30 days (table and chart); recently viewed places, remove one or clear all | This browser, plus Open-Meteo |
| **Data and trends** | The last 30 days for any place: summary, daily AQI trend with an optional second place, days in each category, the usual day (PM2.5 by hour), 30-day levels against WHO guidelines, and **trends**: average AQI by weekday and by hour, with how many readings each bar is based on. Every chart has a table for screen readers | Open-Meteo 30-day hourly history |
| **Rankings** | The cleanest and most polluted of the 50 tracked cities right now, by region or the 10 nearest you (location asked only when you press Near me). Each row shows its local reading time and source; cities with no data are left out and counted | Open-Meteo |
| **Compare** | Two to four places side by side: now, the next 24 hours, the last 30 days and each pollutant. The share link holds only place names and coordinates | Open-Meteo |
| **Pollutant guides** | PM2.5, PM10, ozone, NO₂, SO₂ and CO: what each is, where it comes from, health effects, how to cut exposure and the WHO guideline, written in our own words with links to the EPA and WHO pages. Every pollutant name in the app links to its guide | US EPA, WHO |
| **Photo check** | A haze score from a sky photo, always labelled an estimate, with a link to the live AQI | On-device DINOv2-small and a small trained head |
| **Ask** | Plain answers about clean air and live answers for a place | On-device MiniLM over 40 written notes, live data from Open-Meteo, written safety rules |
| **Profile, settings and Your data** | Home place, groups, usual outdoor activity; theme (auto, light, dark), globe imagery, units, alert level, browser notifications; **Your data** (`/your-data`: everything kept, download it, delete everything) | This browser |

Light and dark themes follow the system unless you pick one. The layout works from 390 px phones (bottom tab bar, bottom sheet on the map) through tablets to wide screens (side rail).

## How the numbers stay honest

- Air values are Copernicus CAMS model data via Open-Meteo, named on every report together with the reading time. The app says it is a model on a 10 to 40 km grid, not a sensor next to you.
- If the model returns exactly 0 for every main pollutant (this happened for London during testing), the report, dashboard and chat say the data is probably missing, rather than showing it as perfectly clean air: no AQI, advice or forecast, and the pollutant tables show "No data" instead of zeros.
- AQI categories, colours and health messages follow the US EPA AQI tables (EPA-454/B-24-002). With a sensitive group selected, the advice is one step more careful from Moderate up, as the EPA advises.
- "Things to watch" and the pollutant tables compare against the WHO 2021 guidelines.
- The photo haze score is always shown as an estimate from the photo only.
- When a service is busy or you are offline, the screen says so and offers a retry. Nothing is filled in. If an earlier answer is saved, it is shown with its age ("Updated 2 h ago") and a Try again button.
- The briefing skips any place whose readings look missing instead of picking "best hours" from zeros.
- **Browser notifications only work while GeoTrace is open in a tab.** There is no server, so nothing can reach you when it is closed. The app says this next to the switch.

## Accounts, privacy and storage

- **Guest-only, no accounts.** There is no sign-in, no password and no server copy: everything is kept in this browser and is **not encrypted** (anyone who can open the browser's storage tools can read it). Nothing needs to sync between devices, so there is no server account system.
- **Older versions had browser-only accounts.** On first load, a database upgrade (`services/db.ts`, Dexie v4) moves every old account's saved and recent places to the guest (dropping duplicates), keeps the first account's settings if the guest had none, and deletes the accounts table with its password hashes.
- Your location is requested only when you press "Use my location", is never logged, and goes into a share link only as a place you added.
- Services get rough coordinates: 2 decimals (about 1 km) for air data, 3 decimals (about 100 m) for place names, nearby places and the satellite picture. [docs/security.md](docs/security.md) lists exactly what each service receives, with the threat model.
- **Your data** (`/your-data`) lists everything kept (places with names, notes and alert levels, recent places, settings, photo feedback, saved answers), **Download my data** (JSON) and **Delete all GeoTrace data in this browser**, which after a confirm clears all of it, every saved air answer and (unless you untick it) the cached map pictures.
- Public services that fail are retried once after a pause; one that fails 3 times in a row is left alone for a minute, with a plain message, while saved answers are still shown. A screen that cannot load shows a message with a reload, never a blank page.

## The intro animation

The intro splash and the welcome page are kept exactly as they were. These files are protected and must not change:

| File | Role |
|---|---|
| `components/IntroSplash.tsx` | The splash animation |
| `pages/HomePage.tsx` | The welcome page and its hero |
| `components/Navbar.tsx` | The welcome page navigation |
| `public/video/temelin.webm`, `temelin.mov`, `temelin.jpg` | Hero video and poster |

`tests/intro.test.ts` checks the SHA-256 of each file, the 4,500 ms splash timing and hand-off in `App.tsx`, and the original fonts and global styles the intro relies on (scoped to `.intro-legacy` in `index.css`). Frames captured at 0, 1, 2, 3, 4.2 and 4.6 s before and after the redesign match in layout, text and timing.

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

In a fixed 11-step session (`scripts/measure_cache.ts`, [before](docs/reports/cache-before.json), [after](docs/reports/cache-after.json)) the app made 19 requests instead of 24 (air quality 6 instead of 11), and the repeat steps went from 5 requests (about 1 s) to none.

Outside requests: `air-quality-api.open-meteo.com`, `geocoding-api.open-meteo.com`, `nominatim.openstreetmap.org`, `overpass-api.de`, `overpass.private.coffee`, `overpass.kumi.systems` and `server.arcgisonline.com`.

**Nearby places** try the cache, then the three Overpass servers in turn, a short pause, a second round, then a bounded Nominatim search that keeps whatever it found even if a later query times out. Over 20 cities (`scripts/places_check.ts`, [report](docs/reports/places.json)) places loaded for 17 (85%), all from the Nominatim fallback: every Overpass server was down or answering with error pages. Median 10.3 s.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React screens] --> HTTP[services/http.ts cache]
    UI --> ML[On-device models: DINOv2 + haze head, MiniLM]
    UI --> HELP[App help: TF-IDF over written help]
    HTTP --> IDB[(IndexedDB: places, saved answers)]
    UI --> LS[(localStorage: profile)]
    SW[Service worker] -.caches.-> UI
  end
  CF[Cloudflare Worker: static files, 404s, headers] --> UI
  HTTP --> OM[Open-Meteo air + geocoding]
  HTTP --> OSM[OpenStreetMap Nominatim / Overpass]
  HTTP --> ESRI[Esri imagery]
```

### AI map

| Feature | What actually runs | Kind | Online or offline |
|---|---|---|---|
| Photo haze check | DINOv2-small (pretrained) features + a logistic-regression head we trained (`ml/train.py`) | Ours on pretrained | Offline after a one-time 24 MB download |
| Ask: clean-air notes | all-MiniLM-L6-v2 (pretrained) picks the closest of 40 written notes; TF-IDF if it cannot load | Pretrained, nothing trained | Offline |
| Ask: safety, live answers | Written rules; live Open-Meteo data put into fixed sentences | Rules | Live answers need internet |
| App help (About page) | Word TF-IDF over written help entries (`services/help.ts`) | Rules and retrieval | Offline |
| Gemini or any language model | Not used | - | - |

**Stack:** React 19, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, Dexie (IndexedDB), Recharts, react-globe.gl with three.js, `@huggingface/transformers` (ONNX models in WebAssembly), `vite-plugin-pwa`; Vitest and Playwright for tests.

![GeoTrace architecture: the React screens, request layer, on-device models, IndexedDB and service worker run in the browser; Cloudflare serves the files; air data comes from Open-Meteo, places from OpenStreetMap and pictures from Esri](docs/architecture.svg)

There is no server API and no server database. The app calls the public services listed above straight from the browser. Its own data is in one IndexedDB database, `geotrace`, with three tables (`services/db.ts`): `places`, `scans` (photo feedback) and `http` (saved answers). The profile is in `localStorage`.

### Opening a place report

![Sequence: a place is tapped, a saved answer is used if it is under 15 minutes old, otherwise Open-Meteo and OpenStreetMap are asked, the answer is saved and the report shown; nearby places load after it](docs/place-report.svg)

### Repository layout

| Path | Contents |
|---|---|
| `App.tsx` | Routes, theme, the protected splash hand-off, lazy loading of heavy screens |
| `components/AppShell.tsx` | Side rail, phone tab bar, theme switch |
| `components/ui.tsx`, `components/icons.tsx`, `components/Toast.tsx`, `index.css`, `tailwind.config.js` | The design system: colour and type tokens for light and dark, buttons, panels, fields, badges, skeletons, empty and error states, alerts, toasts, icons |
| `components/PlaceSearch.tsx` | Search box with suggestions (keyboard and screen-reader friendly) |
| `components/charts.tsx` | Recharts charts that read the theme colours, each with a hidden data table |
| `pages/` | Screens |
| `services/http.ts` | Shared cache: time limits per source, one request at a time per key, stale answers when offline, request spacing |
| `services/geoService.ts` | Report, city snapshot, search |
| `services/airData.ts` | Open-Meteo, Nominatim and Overpass calls, retries and fallbacks |
| `services/briefing.ts`, `services/notify.ts`, `components/Briefing.tsx`, `components/AlertWatcher.tsx` | Daily briefing, best windows per activity, per-place alerts, notifications while open |
| `services/airReport.ts`, `services/aqi.ts`, `services/explore.ts` | Report builders, EPA bands, WHO levels, chart data |
| `services/accounts.ts`, `services/profile.ts`, `services/db.ts` | Saved and recent places, Your data, the profile and its guidance, IndexedDB tables and the old-accounts migration |
| `services/pages.ts`, `cloudflare/routes.js`, `public/sitemap.xml` | Every screen's address, title and description; the Worker's list of screens; the sitemap (kept in step by `tests/routes.test.ts`) |
| `services/haze.ts`, `services/chat.ts`, `data/notes.ts` | Photo check and chat |
| `services/discover.ts`, `data/guides.ts` | Rankings, compare links, trend patterns, pollutant guides |
| `components/PwaPrompts.tsx`, `vite.config.ts` | Update and install cards, service worker, manifest, Content Security Policy |
| `public/models/` | DINOv2-small and MiniLM (int8 ONNX), `haze-head.json`, `note-vectors.json` (built by `scripts/build_note_vectors.ts`) |
| `ml/`, `scripts/` | Offline training pipeline |

Main bundle: 458 kB (149 kB gzip), down from 464 kB. The globe (1,845 kB), charts (433 kB) and the on-device models load only on the screens that use them. Setup, Saved, Profile, Settings, About and More load on first visit, and the saved-place comparison only when asked for. While the intro plays the app already fetches the dashboard's air data, or the map's code and city values. Measured ([perf.json](docs/reports/perf.json)): the dashboard's AQI is on screen 4.6 s after opening instead of 4.7 to 5.2 s (4,500 ms of that is the intro); the map was unchanged within noise (about 5.1 s at full CPU speed).

## Continuous integration

CI (`.github/workflows/ci.yml`) runs on every push to `main` and on pull requests, in separate jobs: the type check with `npm audit --omit=dev --audit-level=high`; the unit tests (including the intro guard) and the Ledger colour check (`scripts/ledger_contrast.py`); a build for `/` with the size budget, uploaded as the `dist` artifact; a smoke test of that build in headless Chrome (every screen at 390 px, no overflow, then an offline reload); and the end-to-end tests on desktop and a Pixel 7 with a cached Chromium (Playwright 1.66.0, no retries), whose report is uploaded only when a test fails. The smoke and end-to-end tests answer the public services themselves (`scripts/stubs.mjs`) and fail on any console error, CSP violation or failed load. Dependabot opens grouped weekly updates for npm and GitHub Actions against `main`.

## Results

Measured on 14 December 2026 on an Apple Silicon Mac. Reports: [ml/reports/](ml/reports/).

**Photo haze check** ([MODEL_CARD_HAZE.md](MODEL_CARD_HAZE.md)). Settings chosen on val, test split scored once:

| Test set | Photos | Accuracy | Macro-F1 | ROC AUC |
|---|---|---|---|---|
| Wikimedia Commons, visible haze vs blue sky | 97 | 90.7% | 0.906 | 0.980 |
| SAPID, Good vs Moderate or worse (AQI above 50) | 100 | 69.0% | 0.592 | 0.722 |

**Against baselines** ([ml/reports/metrics.json](ml/reports/metrics.json), `ml/metrics.py`, re-run on 20 December 2026 from a fresh download of the data: same splits and counts, the shipped head reproduces 90.7% and 69.0%). Majority = always answer "hazy" (the most common training label); colour statistics = logistic regression on 12 colour and brightness numbers, trained on the same split:

| Test set | Photos | Majority | Colour statistics | Shipped model |
|---|---|---|---|---|
| Wikimedia Commons, visible haze vs blue sky | 97 | 46.4% (F1 0.32) | 78.3% (F1 0.78) | 90.7% (F1 0.91) |
| SAPID, Good vs Moderate or worse | 100 | 83.0% (F1 0.45) | 38.0% (F1 0.34) | 69.0% (F1 0.59) |

On SAPID, always answering "hazy" has higher accuracy (83%) than the model, because 83 of its 100 test photos are hazy; the model's macro-F1 is higher. It cannot reliably tell Good from Moderate air, which is why the app shows an estimate and points to the live AQI.

On SAPID it calls 41% of Good-air photos, 67% of Moderate and 100% of Unhealthy photos hazy. It sees obvious haze well and cannot tell Good from Moderate air, which is why it always shows an estimate and points to the live AQI. Trained on SAPID alone it scored no better than chance on the Commons photos (ROC AUC 0.45).

**Clean-air chat** ([MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md)). 60 reworded questions (30 val, 30 test) and 15 off-topic ones:

| Method | Split | Right note first | Right note in top 3 | Off-topic turned away |
|---|---|---|---|---|
| MiniLM embeddings, threshold 0.30 (chosen) | val | 90.0% | 100% | 8/8 |
| TF-IDF, threshold 0.525 (kept as fallback) | val | 46.7% | 90.0% | 7/8 |
| MiniLM embeddings, threshold 0.30 | **test, once** | **90.0% (27/30)** | **93.3%** | **6/7** |

Routing (safety, live questions, place names, forecasts): 20/20 written cases.

A second set of 60 everyday questions labelled with the expected note or route (`scripts/eval_chat_realistic.ts`, [before](ml/reports/chat_realistic-before.json), [after](ml/reports/chat_realistic-after.json)), half used to tune the wording rules and half kept aside:

| Split | Right note first | In top 3 | Right answer (note questions) | Right answer overall (incl. routed) |
|---|---|---|---|---|
| tuning half, before | 84% | 92% | 64% | 70.0% |
| tuning half, after | 96% | 100% | 96% | 96.7% |
| kept-aside half, before | 96.2% | 96.2% | 80.8% | 80.0% |
| kept-aside half, after | 100% | 100% | 96.2% | 93.3% |

A second round of general fixes (outdoor plans for a place go to the live answer, "WHO" and "EPA" are spelled out before matching, place names no longer swallow phrases like "a run when...") was measured on the same set ([before](ml/reports/chat_realistic-v23-before.json), [after](ml/reports/chat_realistic-v23-after.json)). The kept-aside half went from 93.3% to 100% right answers overall (routing 3/4 to 4/4); the tuning half stayed at 96.7%. **The kept-aside half has now been seen while tuning**, so it is no longer an unseen test. The one remaining miss, "what does an aqi of 60 mean" getting the general AQI note, is fixed in V2.5 by a rule that sends a question about one AQI value to its band's note (51 to 100 Moderate, 151 to 200 Unhealthy, above 200 Hazardous). The first set above is unchanged (test 90.0% first, 93.3% top 3, 6/7 off-topic, 20/20 routing). A small language model (Qwen2.5-0.5B, 8-bit) was tried first: it made up AQI values, called AQI 160 safe, gave wrong WHO levels, told a user "Yes, you do have asthma" and missed an emergency. So the chat uses retrieval and written safety rules.

Photo haze numbers above are from the existing report; the labelled photos are not in the repository (1.3 GB, downloaded by `ml/`), so they were not re-run.

**Checks** (run again on 17 December 2026): 154 Vitest tests in 19 files and 23 Playwright end-to-end runs pass, `tsc --noEmit` is clean, `npm run build` succeeds. `npm audit --omit=dev` finds 0 vulnerabilities; the full `npm audit` finds 0 critical, 0 high and 4 moderate, all in the build-time service worker tooling (listed in [docs/security.md](docs/security.md)).

**Lighthouse** (production build, mobile and desktop, re-checked 15 December 2026): accessibility 100, best practices 100, SEO 100 after adding `robots.txt` (91 before). The manifest has 192, 512 and maskable 512 px icons, standalone display and a start URL, and the service worker controls the page.

**Map start-up** (production build, cold load of `/map`, Chrome with Fast 4G throttling): the Earth picture used to finish downloading 1.22 s after the intro ended; it is now fetched during the intro and is ready before it ends, so the globe draws about 0.35 s after the intro. Unthrottled, the globe draws about 0.33 s after the intro in both versions. The 4.5 s intro itself is unchanged.

**Content Security Policy:** set on the production build, zero violations across every screen online and offline. See [docs/security.md](docs/security.md).

**In the browser** (production and development builds, Chrome, at 1440, 768 and 390 px, light and dark): every screen was walked with a real account, setup, saved places, a two-place comparison, a photo check and a chat question. The only console errors were 502 responses from the public Overpass servers, which were down during testing; reports then listed places from the Nominatim fallback.

## Licences and credits

| Source | Used for | Licence and terms |
|---|---|---|
| [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api), data from the [Copernicus Atmosphere Monitoring Service](https://atmosphere.copernicus.eu/) | Current AQI, pollutants, forecast, 30-day history | Data CC BY 4.0 (contains modified Copernicus information). **The free API is for non-commercial use only** (up to 10,000 calls a day). A commercial launch needs an Open-Meteo plan or a self-hosted server. |
| [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) (GeoNames) | Search suggestions | CC BY 4.0, same non-commercial terms |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) and [Overpass](https://overpass-api.de/) | Place names, address search, hospitals, clinics, parks | ODbL, © OpenStreetMap contributors. Nominatim policy: at most 1 request per second, results cached, no bulk use, no autocomplete. |
| [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Close-up globe tiles and the report picture | Esri terms of use; attribution shown on the map |
| US EPA, [AQI basics](https://www.airnow.gov/aqi/aqi-basics/) and EPA-454/B-24-002 | AQI categories, colours, health messages | US government work |
| WHO global air quality guidelines (2021) | Guideline levels | Cited |
| three-globe example textures (Blue Marble, Black Marble night lights, night sky) | Globe textures | MIT (three-globe); imagery by NASA |
| [SAPID](https://data.mendeley.com/datasets/j654cspb6r/2), Mendeley Data, DOI 10.17632/j654cspb6r.2 | Photo check training and test | CC BY 4.0 |
| Wikimedia Commons smog, haze and blue-sky photos | Photo check training and test | Per photo (CC BY, CC BY-SA, CC0, public domain), listed in [ml/data_manifest.json](ml/data_manifest.json) |
| DINOv2-small (Meta), all-MiniLM-L6-v2 (sentence-transformers), ONNX exports | Image features, chat matching | Apache-2.0 |
| [Temelin.ogv](https://commons.wikimedia.org/wiki/File:Temelin.ogv) by Rkocman, Wikimedia Commons | Welcome page video | CC BY-SA 4.0 |
| [Playwright](https://playwright.dev/) | End-to-end tests (development only) | Apache-2.0 |
| IBM Plex Sans and IBM Plex Mono (the app), Plus Jakarta Sans and Space Grotesk (the original intro) via Fontsource | Type | SIL Open Font License |

## Limitations

- **Model data, not a sensor next to you.** A busy road, a fire or a valley can be worse than shown.
- **The model sometimes reads 0 for every pollutant**, as it did in parts of Europe on 15 December 2026. GeoTrace shows "Data probably missing" for those places (no AQI, advice or forecast) and counts them separately on the map, rankings, search and saved places.
- **The public Overpass servers were down** (502 errors or HTML error pages) throughout testing on 14 and 15 December 2026. Nearby places then come from a bounded Nominatim search, which finds fewer places.
- **Data is kept in this browser only and is not encrypted.** Clearing the browser removes it; there is no sync between devices.
- **The protected welcome navbar still says "Login".** That file is guarded unchanged (see the intro section); the button now opens the app, there is no sign-in.
- **The photo check is an estimate** ([MODEL_CARD_HAZE.md](MODEL_CARD_HAZE.md)); fog, cloud and sunsets can look like haze.
- **The chat** knows 40 notes and live data for one place per message ([MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md)).
- **The chat can miss an emergency.** It finds emergencies by fixed word patterns. Wordings it had not seen were often missed in testing, so the Ask page and the "not sure" reply always say to call the local emergency number for trouble breathing or chest pain.
- **One button on the protected welcome page** (white text on sky blue) is below the WCAG AA contrast level. It is part of the original design and was left alone.
- **The intro splash plays for 4.5 seconds** on the welcome page, as in the original design.

## Future work (roadmap)

- Test the chat's emergency wording on a new, larger set written by other people.
- Show readings from real sensors next to the model values where they exist.
- Update `vite-plugin-pwa` when `workbox-build` fixes the four build-time audit findings.

## Team Zencoders

Namburi Rishika (team lead), Nooka Nikshith, Pacha Likhitha Sai, Ambadasu Amshuman.

## License

MIT, see [LICENSE](LICENSE). To cite GeoTrace, use [CITATION.cff](CITATION.cff).
