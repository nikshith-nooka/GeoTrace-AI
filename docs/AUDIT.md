# GeoTrace audit, 20 December 2026

Scope: the December 2026 finish (model, routing, accounts, Ledger theme, security, deploy, free-only).
Baseline: `main` at `cb56e0b`. Live site at the start: https://geotrace.nikshith.cv (Worker `nikshith-geotrace`,
last deployed 17 December 2026 with no commit in its message).

## Claims vs evidence (README, About)

| Claim | Evidence found | Verdict |
|---|---|---|
| Photo check: DINOv2-small with a trained head | `services/haze.ts` loads `public/models/haze-head.json` (logistic regression written by `ml/train.py`) on top of DINOv2-small features | True: a trained model is used |
| Photo check 90.7% (Commons) and 69.0% (SAPID) | `ml/reports/haze.json` | Numbers match the report. **No majority-class baseline was reported.** SAPID test is 83 hazy / 17 clear, so always answering "hazy" scores 83% accuracy there, above the model's 69% (macro-F1 0.59 vs 0.45 for the baseline). The README did not say this |
| Chat 90.0% right note first (test) | `ml/reports/chat.json`, `scripts/eval_chat.ts` | Matches. Pretrained MiniLM encoder + written notes + rules; nothing trained |
| "Accounts ... password hashed with PBKDF2" | `services/accounts.ts`, IndexedDB `accounts` table | True, but these are browser-only accounts with stored password hashes: to be removed (I-3) |
| 154 unit tests, 23 e2e runs | `npx vitest run`: 154 passed | True |
| `npm audit --omit=dev` 0 vulnerabilities | Run 20 Dec: 0 | True |
| Every screen has its own address | `HashRouter`: addresses are `/#/map`; the Worker answered 200 for `/admin` | Not real URLs; no 404 status; no sitemap |

## AI path (UI → code → output)

| Screen | Code | What produces the answer | Source label to show |
|---|---|---|---|
| Photo check (`/photo`) | `PhotoPage` → `geoService.analyzeAirQualityImage` → `haze.analyzePhoto` | DINOv2-small (pretrained encoder, int8 ONNX in the browser) → 768 features → **trained logistic-regression head** (`haze-head.json`) → probability → fixed wording (`describe`) | Trained model |
| Ask (`/ask`) | `AskPage` → `geoService.chatWithAI` → `chat.reply` | 1) written regex rules (emergency, diagnosis, greetings, tip) 2) live Open-Meteo data for a named place (rules build the sentence) 3) **pretrained MiniLM encoder** matching the question to 40 written notes (TF-IDF fallback) 4) "not sure" rule | Rules / Live data + rules / Pretrained encoder (or TF-IDF fallback) |
| Dashboard, reports, briefing | `airReport.ts`, `aqi.ts`, `briefing.ts` | EPA AQI tables and WHO guideline rules on Open-Meteo model data | Rules on live data (already named on every report) |

No LLM is used (a small LLM was tried and rejected, `ml/reports/llm_trial.json`). No synthetic or LLM-generated data in training or evaluation; the chat's question sets were written by the team and are labelled as such in `MODEL_CARD_CHAT.md`.

Plan: keep the trained head; add `ml/reports/metrics.json` (majority-class baseline, SAPID-only head as the comparison, chosen head) produced by `ml/metrics.py` from `ml/data` and checked by a test; re-run the eval if the data can be downloaded (1.3 GB SAPID, free); show the source on every result.

## Routes

`HashRouter`; screens: `/`, `/signin`, `/signup`, `/setup`, `/dashboard`, `/map`, `/explore` (redirect), `/search`, `/saved`, `/data`, `/rankings`, `/compare`, `/guides`, `/guides/:id`, `/photo`, `/ask`, `/profile`, `/settings`, `/about`, `/more`; anything else redirects to `/`.
The Worker sends the app page with 200 for every address; only `/api/*` and missing files are 404. No `sitemap.xml`; one `<title>` for all screens.

Plan: `BrowserRouter` (old `/#/x` links are moved to `/x` on load); one table `services/pages.ts` (path, title, description); `cloudflare/routes.js` for the Worker; not-found screen with a real 404 status; `public/sitemap.xml`; `tests/routes.test.ts` keeps the three in step. `/signin`, `/signup`, `/explore` go.

## Accounts

Browser-only accounts (IndexedDB `accounts`: email, name, salt, PBKDF2 hash) plus a guest mode. Nothing needs cross-device sync (no server data at all), so no D1 accounts.
Plan: guest-only. A Dexie upgrade (v4) moves every old account's saved and recent places to the guest, keeps an account's settings if the guest has none, and drops the `accounts` table (and with it every stored password hash). Sign-in, sign-up, sign-out and the session go. A new **Your data** page (`/your-data`) lists what is kept, downloads it, and deletes everything after a confirm.
Exception: the protected welcome navbar (`components/Navbar.tsx`, SHA-256 guarded by `tests/intro.test.ts`) keeps its original "Login" button; it now opens the dashboard.

## UI

Own palette (spruce/atmos blue), Bricolage Grotesque + Atkinson Hyperlegible, 14 px cards, `rounded-xl` buttons and fields, a light/dark switch (system only in Settings). Errors: mostly red text without an icon (`text-danger`), some toasts.
Plan: Ledger neutrals and accent `#1C64C8` / `#6AA0EA` through the existing CSS variables, IBM Plex Sans (Plex Mono for numbers), square-ish corners, a three-way Auto/Light/Dark switch in the shell, `ErrorText` (icon + words) for every error, `ledger_contrast.py` with the GeoTrace row and `tests/contrast.test.ts`. The intro and welcome screen keep their original look (protected).

## Security

- No secrets: no keys in the code or the bundle; the app needs none (Open-Meteo, OpenStreetMap and Esri tiles are keyless). Maps: three-globe + Esri World Imagery tiles, keyless; no Google Maps anywhere.
- No API of our own: the Worker only serves files, so there is no input to validate server-side and no CORS to set (`/api/*` is a plain 404 with no CORS header). Input is validated in the browser (search length, profile parser, photo type and size).
- `npm audit --omit=dev`: 0. No Python is shipped (ml/ is offline tooling).
- Fake features: none found. Photo feedback is stored locally and is honestly described as data for a manual retrain (`ml/train.py --feedback`).

## Deploy and CI

`npm run deploy` existed but did not stamp the commit. CI ran on `main` and `dev` and built for the GitHub Pages sub-path. Dependabot targeted `dev`. Playwright was `^1.66.0`; retries were not set (default 0).
Plan: deploy message `commit <hash>`, CI builds for `/`, Dependabot to `main`, Playwright pinned to 1.66.0 with `retries: 0`.

## Results (20 December 2026)

- Model: shipped head re-scored on a fresh download (`ml/metrics.py` → `ml/reports/metrics.json`): Commons 90.7% (majority 46.4%, colour statistics 78.4%), SAPID 69.0% (majority 83.0%, colour statistics 38.0%; macro-F1 0.59 vs 0.45 / 0.34). A retrain picked the same setting (`ml/reports/haze_rerun_2026-12-20.json`); the shipped head was kept. Source labels shown on Photo check and on every Ask answer; About lists them with the baselines (numbers imported from the report, README checked by `tests/about.test.ts`).
- Routes, accounts, UI, deploy: done as planned above. Screenshots of every screen (desktop + Pixel 7, light + dark) were reviewed; one real bug found and fixed (More page icons had no size and filled the screen).
- Not changed: the protected intro, welcome page and its navbar ("Login" button now opens the app).
