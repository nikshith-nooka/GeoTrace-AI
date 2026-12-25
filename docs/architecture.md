# Architecture

How the app is put together, which parts use a model, what each file holds, and what CI runs.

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

![GeoTrace architecture: the React screens, request layer, on-device models, IndexedDB and service worker run in the browser; Cloudflare serves the files; air data comes from Open-Meteo, places from OpenStreetMap and pictures from Esri](architecture.svg)

There is no server API and no server database. The app calls the public services listed above straight from the browser. Its own data is in one IndexedDB database, `geotrace`, with three tables (`services/db.ts`): `places`, `scans` (photo feedback) and `http` (saved answers). The profile is in `localStorage`.

### Opening a place report

![Sequence: a place is tapped, a saved answer is used if it is under 15 minutes old, otherwise Open-Meteo and OpenStreetMap are asked, the answer is saved and the report shown; nearby places load after it](place-report.svg)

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

Main bundle: 458 kB (149 kB gzip), down from 464 kB. The globe (1,845 kB), charts (433 kB) and the on-device models load only on the screens that use them. Setup, Saved, Profile, Settings, About and More load on first visit, and the saved-place comparison only when asked for. While the intro plays the app already fetches the dashboard's air data, or the map's code and city values. Measured ([perf.json](reports/perf.json)): the dashboard's AQI is on screen 4.6 s after opening instead of 4.7 to 5.2 s (4,500 ms of that is the intro); the map was unchanged within noise (about 5.1 s at full CPU speed).

## Continuous integration

CI (`.github/workflows/ci.yml`) runs on every push to `main` and on pull requests, in separate jobs: the type check with `npm audit --omit=dev --audit-level=high`; the unit tests (including the intro guard) and the Ledger colour check (`scripts/ledger_contrast.py`); a build for `/` with the size budget, uploaded as the `dist` artifact; a smoke test of that build in headless Chrome (every screen at 390 px, no overflow, then an offline reload); and the end-to-end tests on desktop and a Pixel 7 with a cached Chromium (Playwright 1.66.0, no retries), whose report is uploaded only when a test fails. The smoke and end-to-end tests answer the public services themselves (`scripts/stubs.mjs`) and fail on any console error, CSP violation or failed load. Dependabot opens grouped weekly updates for npm and GitHub Actions against `main`.
