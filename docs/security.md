# Security notes

## Content Security Policy

The production build carries this policy as a `<meta http-equiv="Content-Security-Policy">` tag. It is added at build time by the `geotrace-csp` plugin in `vite.config.ts` (the `csp()` function), so the development server is not affected.

| Directive | Value | Why |
|---|---|---|
| `default-src` | `'self'` | Anything not listed below may only come from this site |
| `script-src` | `'self' 'wasm-unsafe-eval' blob:` and one `sha256-` hash | App code; the on-device models run as WebAssembly; the model runtime starts a helper from a `blob:` URL; the hash allows the one inline script in `index.html` (it sets the theme before first paint) and nothing else |
| `style-src` | `'self' 'unsafe-inline'` | React and the charts set `style` attributes |
| `img-src` | `'self' data: blob: https://server.arcgisonline.com` | Bundled images, chart and globe canvases, Esri satellite tiles |
| `connect-src` | `'self' data: blob:` and the seven services below | Only the services the app calls |
| `font-src` | `'self' data:` | Bundled fonts |
| `media-src` | `'self'` | The welcome video |
| `worker-src` | `'self' blob:` | Service worker and the model runtime's workers |
| `manifest-src` | `'self'` | Web app manifest |
| `object-src` | `'none'` | No plugins |
| `base-uri`, `form-action` | `'self'` | No base-tag or form redirection |

Allowed services: `air-quality-api.open-meteo.com`, `geocoding-api.open-meteo.com`, `nominatim.openstreetmap.org`, `overpass-api.de`, `overpass.private.coffee`, `overpass.kumi.systems`, `server.arcgisonline.com`.

`frame-ancestors` cannot be set from a meta tag. A host that serves the site should send it as a header (`frame-ancestors 'none'`). The live Cloudflare site sends `Content-Security-Policy: frame-ancestors 'none'`, `Strict-Transport-Security: max-age=31536000`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` (`cloudflare/prepare.mjs`; seen on the live site on 17 December 2026). GitHub Pages cannot send headers; the optional container (`Dockerfile`, `deploy/nginx.conf`) sends `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` (see [deploy.md](deploy.md)).

The policy holds under a sub-path such as `/GeoTrace-AI/`: every directive uses `'self'` or a full origin, never a path. The headless smoke test (`scripts/smoke.mjs`) and every end-to-end test (`e2e/fixtures.ts`) fail on any violation, and both run in CI against the `/GeoTrace-AI/` build.

**Checked** on the production build (Chrome, 15 December 2026) with a `securitypolicyviolation` listener: zero violations on the intro, welcome page, dashboard, map with satellite tiles, search, saved places, rankings, compare, data and trends, guides, photo check (online and offline) and chat (online and offline).

If you add a service, add its origin to `CONNECT` in `vite.config.ts`. If you change the inline script in `index.html`, the hash updates on the next build.

## Offline storage

- The service worker precaches the app shell, fonts, icons, the welcome poster and the chat model. The photo model is cached the first time it is used. Esri tiles are cached up to 400 tiles for 7 days, satellite pictures up to 30. The welcome video is stored once in its own cache (`intro-video`) so the welcome screen plays offline; it holds no personal data.
- Air answers are kept in IndexedDB (`geotrace` database, `http` table) with their time, and shown with their age when offline.
- Nothing personal is sent anywhere: accounts, places and settings stay in this browser.

## Threat model

GeoTrace is a static site with no app server. Everything personal stays in the browser; the only network traffic is to the public services below, plus the site itself. This section lists what is worth protecting, who receives what, and what could go wrong.

### Assets

| Asset | Where it is kept | Why it matters |
|---|---|---|
| Home place | Profile in `localStorage` (`geotrace_profile_v1:<owner>`) | It is where the person lives or works |
| Saved places, with own names, notes and alert levels | IndexedDB `places` table, one owner per row | A list of places someone cares about; notes are free text |
| Recent places (last 20) and the last place looked at | IndexedDB `places`; `localStorage` `geotrace_last_place` | Shows where someone has been looking |
| Who needs extra care (asthma, heart condition, pregnancy and so on) | Profile | Health-related information |
| Alert settings and which alerts were sent | Profile; `localStorage` `geotrace_notified` | Shows which places are watched |
| Accounts: email, name, salt, PBKDF2 hash | IndexedDB `accounts` | Email is personal; the hash must not reveal the password |
| Photo check feedback | IndexedDB `scans` (image features, never the photo) | Low; kept per device |
| Saved public answers | IndexedDB `http`, keyed by request (so they contain rounded coordinates) | Indirectly shows places looked at |
| Cached map pictures | Cache Storage `esri-tiles`, `esri-pictures` | Shows which areas were viewed close up |

### Third parties and exactly what each receives

Every request also carries what any browser request carries: the device's IP address and the browser's own User-Agent string. Scripts cannot change either. No cookies, account details, emails, notes, health choices or settings are sent to anyone.

| Service | When | What it receives | Referer |
|---|---|---|---|
| Open-Meteo Air Quality (`air-quality-api.open-meteo.com`) | Opening a place, the dashboard, saved places, compare, rankings, the map's city dots, alert checks every 30 minutes while the app is open | Latitude and longitude rounded to 2 decimals (about 1 km; the model grid is 10 to 40 km), the list of pollutants, `timezone=auto`, number of days | None (`no-referrer`) |
| Open-Meteo Geocoding (`geocoding-api.open-meteo.com`) | Typing in a search box (after 2 letters, debounced) or pressing search | The search text, lower-cased, at most 120 characters | None |
| Nominatim (`nominatim.openstreetmap.org`) | The name of a point (map tap, "use my location"); an address search only when Open-Meteo finds nothing; the nearby-places fallback | Coordinates rounded to 3 decimals (about 100 m); or the search text (at most 120 characters); or a box about 11 km across around a point rounded to 3 decimals; `Accept-Language: en` | This site's origin only (`strict-origin-when-cross-origin`), never the page path |
| Overpass (`overpass-api.de`, `overpass.private.coffee`, `overpass.kumi.systems`) | Nearby hospitals, clinics and parks in a report | A query for named hospitals, clinics and parks within a few km of a point rounded to 3 decimals | Origin only |
| Esri World Imagery (`server.arcgisonline.com`) | Zooming in on the globe; the picture in a report | Tile numbers of the area on screen; for the picture, a box about 3 km across around a point rounded to 3 decimals | Browser default for images (origin only across sites) |

Nominatim's usage policy asks for at most 1 request per second, an identifying User-Agent or Referer, caching and no autocomplete. Browsers do not let scripts set the User-Agent, and a custom header would add a CORS preflight to every request, so the site identifies itself by its origin in the Referer. Requests go through one queue at least 1.1 s apart (retries included), answers are cached for 30 days, and search-as-you-type uses Open-Meteo only. These are checked in `tests/airData.test.ts` and `tests/resilience.test.ts`.

### Location privacy

The rule: never expose private location data without the person's action.

- **Asked only on a button press.** The browser location is requested only from the two "Use my location" buttons (search box and Rankings), never at start-up, in an effect or in the background, and `watchPosition` is never used. `tests/privacy.test.ts` checks the source for this.
- **Rounded before it leaves.** The position itself is never sent. Its name is looked up at 3 decimals, its air at 2 decimals (table above).
- **Never in a share link unless chosen.** The compare link holds only the places the person added (the compare screen's search has no location button), as `p=lat,lng,name`. Map and data links hold only the place on screen.
- **Never logged.** The app code has no `console` calls (checked by a test), and there is no analytics or error-reporting service.
- **Kept on the device only.** A located place becomes the last place looked at and a recent place, both cleared by Delete my data.

### Risks and mitigations

| Risk | Mitigation | Left over |
|---|---|---|
| Someone else using the same browser reads saved places or the home place | Places and settings are scoped to the signed-in owner; Delete my data clears them | Data is **not encrypted**. Anyone with the browser's storage tools (or the device) can read it. Accounts separate people on a shared browser; they do not protect against the device owner |
| Password guessing on a shared device | PBKDF2-SHA256, 210,000 iterations, 16-byte random salt per account, constant-time compare, the same work for an unknown email; after 3 wrong tries each try waits 5 s, doubling to 5 minutes | The wait is kept in memory, so a reload resets it; the hash can be copied out of IndexedDB and attacked offline, which only a strong password slows |
| A missing file is answered with the app's page and then kept in a cache | The Cloudflare worker answers 404 for any missing path with a file extension | None known |
| Plain password stored somewhere | Only the salt and hash are stored; the export leaves them out; a test searches all storage for the password | None known |
| A crafted share link injects script | Coordinates must be plain decimals within range, rounded to 4 decimals; names lose control characters and angle brackets and are cut to 80 characters; React renders names as text; no screen uses `innerHTML`; the CSP allows no inline script but one hashed theme script | None known |
| Very long search text sent to services | Cut to 120 characters, and the box itself is limited | None |
| A third party learns where someone looks | Coordinates rounded (table above); no Referer to Open-Meteo, origin only to the others | Each service still sees the device IP and the rounded point. A VPN is the only fix for the IP |
| A public service is down or slow | 12 s limit (6 s for Overpass, 8 s for suggestions), one retry after a growing pause for timeouts, lost connections, 429 and 5xx, a circuit breaker that stops asking a service for a minute after 3 failures in a row, saved answers shown with their age, and a plain message instead of a blank screen (each screen has an error boundary with a reload) | Without a saved answer, a down service means no data for that part, said plainly |
| Data stays after someone leaves | Delete my data removes the account, its places, settings, alert history, the last place, photo feedback, every saved answer and, unless unticked, the cached map pictures; a test walks `localStorage` and every IndexedDB table afterwards | Other accounts on the same browser are kept, as they belong to other people. The install-prompt dismissal flag (no personal data) is kept |
| Dependencies with known vulnerabilities | `npm audit` in CI fails on high or critical findings in runtime dependencies | See the list below |

### Dependency audit

`npm audit` on 17 December 2026: 0 critical, 0 high, 4 moderate. The 4 are one chain of build-time packages (`glob`, `minimatch`, `workbox-build`, `vite-plugin-pwa`), none shipped to the browser:

- `glob` up to 14.0.5 (GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g) and `minimatch` 7.0.0 to 11.0.7 (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4), pulled in by `workbox-build`, which `vite-plugin-pwa` uses to write the service worker at build time. The offered fix downgrades `vite-plugin-pwa` to 1.1.0, a breaking change, so it is left until `workbox-build` updates its dependencies.

`npm audit --omit=dev` (what the browser gets) reports 0 vulnerabilities.
