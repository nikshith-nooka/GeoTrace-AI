# GeoTrace AI

GeoTrace shows how clean the air is right now for any place on Earth on a 3D globe, what it means for you and the people you care about, and when the air will be cleaner in the next 24 hours.

[Live site](https://geotrace.nikshith.cv) · [![CI](https://github.com/nikshith-nooka/GeoTrace-AI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nikshith-nooka/GeoTrace-AI/actions/workflows/ci.yml)

![The GeoTrace dashboard for New Delhi, light theme](docs/screenshots/desktop-light-dashboard.webp)

## What it does

- **Shows the US AQI of any place**, now and for the next 24 hours, with the pollutants behind it and advice for people who need extra care (asthma, heart conditions, children, older adults, pregnancy, outdoor work).
- **Puts live air on a globe**: the AQI of 50 large cities, and a report for any point you tap or search, with the nearest hospitals, clinics and parks.
- **Keeps your places in your browser**, with your own names, alert levels and a daily briefing. There are no accounts and no sign-in, and it keeps working offline with the last data it saw.
- **Compares and looks back**: two to four places side by side, rankings of the tracked cities, and 30 days of history for any place.
- **Checks how hazy a sky photo looks** and **answers plain questions about clean air**, both worked out on your device.
- **Says where each number comes from.** Every value names its source and reading time, old data says how old it is, and when the air model returns zeros the app says the data is probably missing instead of showing clean air.

Health text is general guidance from the US EPA, never a diagnosis.

Every feature and screen is described in [docs/features.md](docs/features.md).

## How it works

| Part | What runs |
|---|---|
| App | React 19, TypeScript, Vite 6, Tailwind CSS 3 and React Router 7, as an installable offline app (`vite-plugin-pwa`) |
| Globe and charts | react-globe.gl with three.js, Recharts |
| Air data | Copernicus CAMS model values through the Open-Meteo Air Quality API, called straight from the browser. AQI bands follow the US EPA tables |
| Places | Open-Meteo geocoding, OpenStreetMap (Nominatim and Overpass), Esri World Imagery |
| Photo haze check | DINOv2-small features plus a logistic-regression head trained in this repository (`ml/train.py`), run in the browser |
| Ask | all-MiniLM-L6-v2 picks the closest of 40 written notes; safety and live answers are written rules. No language model is used |
| Storage | IndexedDB (Dexie) and `localStorage` in the browser. There is no server API and no server database |
| Live hosting | Static files on a Cloudflare Worker, published by hand with `npm run deploy` |

```mermaid
flowchart LR
  subgraph Browser
    UI[React screens] --> HTTP[services/http.ts cache]
    UI --> ML[On-device models: DINOv2 + haze head, MiniLM]
    HTTP --> IDB[(IndexedDB: places, saved answers)]
    UI --> LS[(localStorage: profile)]
    SW[Service worker] -.caches.-> UI
  end
  CF[Cloudflare Worker: static files, 404s, headers] --> UI
  HTTP --> OM[Open-Meteo air + geocoding]
  HTTP --> OSM[OpenStreetMap Nominatim / Overpass]
  HTTP --> ESRI[Esri imagery]
```

More detail: [docs/architecture.md](docs/architecture.md) (diagrams, the AI map, a file map, CI), [docs/data-and-privacy.md](docs/data-and-privacy.md) (data sources, what each service receives, the cache and offline use), [docs/security.md](docs/security.md) (threat model).

## Results

Every number below comes from a script, test or report in this repository, or a dated manual check. The remaining rows, the full tables and the methods are in [docs/results.md](docs/results.md).

| What | Result | Evidence |
|---|---|---|
| Ask: right note first, unseen test questions | 90.0% (27/30), right note in the top 3: 93.3%, off-topic turned away 6/7 | [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md), [ml/reports/chat.json](ml/reports/chat.json) |
| Ask: everyday questions, kept-aside half, right answer | 80.8% before, 96.2% after the V2.2 changes on the 26 note questions; 80.0% → 93.3% on all 30 including routed ones (that half has since been seen while tuning) | [before](ml/reports/chat_realistic-before.json), [after](ml/reports/chat_realistic-after.json), `scripts/eval_chat_realistic.ts` |
| Photo check accuracy | 90.7% on visible haze vs blue sky (97 photos); 69.0% on Good vs Moderate-or-worse air (100 photos), so it is always shown as an estimate. On SAPID always answering "hazy" scores 83.0%, more than the model (macro-F1 0.45 vs 0.59) | [MODEL_CARD_HAZE.md](MODEL_CARD_HAZE.md), [ml/reports/haze.json](ml/reports/haze.json), [ml/reports/metrics.json](ml/reports/metrics.json) |
| Tests | 167 unit tests (23 files), 90.4% of lines in `services/` and `cloudflare/` covered; end-to-end with no retries in CI: desktop Chrome (including axe on every screen in light and dark, and 8 visual screenshot checks), and the key journeys again on a Pixel 7, in Firefox and in WebKit (iPhone 15). JUnit XML is uploaded on every run | `tests/`, `e2e/`, [.github/workflows/ci.yml](.github/workflows/ci.yml) |
| Content Security Policy | 0 violations; every end-to-end test and the smoke test fail on any violation | [docs/security.md](docs/security.md) |
| Lighthouse, mobile, live site | `/dashboard`: performance 97, accessibility 100, best practices 96, SEO 100, LCP 2.1 s, CLS 0.003. Best practices loses 4 points for the protected intro's 10 px text | Manual run, 21 December 2026 (`npx lighthouse@12`, no report file) |
| Security scan | OWASP ZAP baseline on the live site: 0 high, 0 medium after the 21 December 2026 fixes (one low left: no Cross-Origin-Embedder-Policy, which would block the Esri pictures) | [docs/security.md](docs/security.md) |

The photo check against two baselines on the same test photos ([ml/reports/metrics.json](ml/reports/metrics.json)). Majority = always answer "hazy"; colour statistics = logistic regression on 12 colour and brightness numbers:

| Test set | Photos | Majority | Colour statistics | Shipped model |
|---|---|---|---|---|
| Wikimedia Commons, visible haze vs blue sky | 97 | 46.4% (F1 0.32) | 78.3% (F1 0.78) | 90.7% (F1 0.91) |
| SAPID, Good vs Moderate or worse | 100 | 83.0% (F1 0.45) | 38.0% (F1 0.34) | 69.0% (F1 0.59) |

Caveats that matter:

- The photo check cannot reliably tell Good from Moderate air. On the SAPID test set, always answering "hazy" has higher accuracy than the model, so the app always shows an estimate and points to the live AQI.
- The kept-aside half of the everyday chat questions has since been seen while tuning, so it is no longer an unseen test.
- Air values are estimates from a model on a grid of about 10 to 40 km, not sensors.

## Run it locally

Requirements: Node 22 or newer. The app needs no keys and no `.env` file.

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

Docker (build first; the image only copies `dist/`):

```bash
npm run build
docker build -t geotrace .
docker run --rm -p 8080:8080 geotrace   # http://localhost:8080
```

The optional build settings and the deploy steps are in [docs/development.md](docs/development.md) and [docs/deploy.md](docs/deploy.md). See [CONTRIBUTING.md](CONTRIBUTING.md) for the smoke test, commit rules and the protected intro.

## Project layout

```text
App.tsx          routes, theme, the protected splash hand-off
pages/           screens
components/      app shell, design system, charts, search box, briefing
services/        shared request cache, air data and reports, AQI bands, places, chat, photo check, storage
data/            tracked cities, pollutant guides, chat notes
public/models/   DINOv2-small and MiniLM (int8 ONNX), haze-head.json, note-vectors.json
ml/, scripts/    offline training pipeline, evaluation and measurement scripts (reports in ml/reports/)
tests/, e2e/     Vitest unit tests and Playwright journeys
cloudflare/      prepares the build for the live site, and the Worker
deploy/          nginx config for the optional container
docs/            the guides listed below, reports, diagrams and screenshots
```

## More documentation

| File | Contents |
|---|---|
| [docs/features.md](docs/features.md) | Every feature and screen, the screenshot gallery, the protected intro animation |
| [docs/data-and-privacy.md](docs/data-and-privacy.md) | Data sources and their limits, how the numbers stay honest, privacy, storage, what needs internet, the request cache |
| [docs/architecture.md](docs/architecture.md) | Architecture diagrams, the AI map, the file map, bundle sizes, CI |
| [docs/development.md](docs/development.md) | Quick start, settings, deploy |
| [docs/results.md](docs/results.md) | All measured results with methods and caveats |
| [docs/limitations.md](docs/limitations.md) | Full list of limitations, and future work |
| [docs/deploy.md](docs/deploy.md), [docs/security.md](docs/security.md), [docs/AUDIT.md](docs/AUDIT.md) | Deploy guide, threat model, audit |
| [DATASET.md](DATASET.md), [MODEL_CARD_HAZE.md](MODEL_CARD_HAZE.md), [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md) | Dataset sheet and model cards |
| [CHANGELOG.md](CHANGELOG.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) | Change history, how to contribute, how to report a security issue |

## Data and licences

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
- **The model sometimes reads 0 for every pollutant.** GeoTrace then shows "Data probably missing" for those places, with no AQI, advice or forecast.
- **Nearby places can be slow or thin.** The public Overpass servers were down throughout testing, and the Nominatim fallback finds fewer places.
- **Data is kept in this browser only and is not encrypted.** Clearing the browser removes it; there is no sync between devices.
- **The photo check is an estimate**; fog, cloud and sunsets can look like haze.
- **The chat can miss an emergency.** It finds emergencies by fixed word patterns, so the Ask page always says to call the local emergency number for trouble breathing or chest pain.
- **Browser notifications only work while GeoTrace is open in a tab.**
- **The free Open-Meteo API is for non-commercial use only.**

The full list and the planned work are in [docs/limitations.md](docs/limitations.md).

## Team Zencoders

Namburi Rishika (team lead), Nooka Nikshith, Pacha Likhitha Sai, Ambadasu Amshuman.

## Licence

MIT, see [LICENSE](LICENSE). To cite GeoTrace, use [CITATION.cff](CITATION.cff).
