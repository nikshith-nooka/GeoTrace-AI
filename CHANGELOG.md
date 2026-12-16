# Changelog

All notable changes to GeoTrace AI are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Version numbers are the project's milestone names; the app is not published as a package.

## [Unreleased]

### Fixed
- Ask: many more ways to describe an emergency now get the emergency reply, and the "not sure" reply names the emergency number. An empty forecast no longer gives "AQI Infinity".
- Air data: single hours where every pollutant is 0 are treated as missing, not as clean air. A city snapshot with missing data no longer says "Good".
- Photo check: photos over 25 MB are refused, and a failed model download is no longer reported as an unreadable photo.
- Setup: a message with a Reload button instead of a blank page when the screen cannot download.
- Cloudflare: missing files answer 404 instead of the app's page, which was cached for a year under `/assets/`.
- Accessibility: keyboard focus no longer lands in charts that are hidden from screen readers, and the comparison list's label is read.

### Changed
- README, deploy and security notes describe the live Cloudflare site. New architecture diagram, and a diagram of how a place report is made.

## [3.0] - 2026-12-15

End-to-end tests, documentation and release readiness.

### Added
- End-to-end tests with Playwright (`e2e/`), run against the production build served by `vite preview`, on desktop Chrome and on a Pixel 7. Eleven journeys: the intro and its 4.5 s hand-off, the dashboard reading, the all-zero "Data probably missing" case, search to report, saving places and comparing them, rankings with a region filter and Near me, a compare share link (with a script tag in a name shown as text), pollutant guides, Ask, sign up to delete my data, and offline reloads after the server is stopped.
- A shared fixture that answers all seven public services with stubbed data and fails a test on any console error, page error, CSP violation, dialog or failed load.
- Stubbed service answers shared by the smoke test and the end-to-end tests (`scripts/stubs.mjs`).
- An `e2e` CI job with a cached Chromium; reports are uploaded only when a test fails.
- The welcome video now plays offline: the app stores the whole file once after the service worker is ready, and the service worker answers the player's range requests from it. The intro and its timing are unchanged.
- `CHANGELOG.md`, `SECURITY.md`, `CONTRIBUTING.md`, 15 screenshots in `docs/screenshots/`, and a regenerated `docs/architecture.svg`.

### Changed
- README: plain product description, features, a "Measured, not claimed" table, data sources and their limits, a privacy summary, quick start, deploy pointers, credits and a screenshot gallery.

### Removed
- An unused map icon and an unused activity label helper.

## [2.6] - 2026-12-15

DevOps.

### Added
- A configurable base path (`BASE_PATH`) for hosting under a sub-path such as GitHub Pages.
- Separate CI jobs for the type check, tests, build and a headless Chrome smoke test of the built site, with a size budget for the service worker precache and the largest file.
- Weekly grouped Dependabot updates for npm and GitHub Actions on `dev`.
- An optional self-hosted nginx container, pinned by digest, and a deploy guide (`docs/deploy.md`).

### Fixed
- Pollutant tables show "No data" instead of zeros when the model's data is probably missing, on the dashboard, the report and the chat.

## [2.5] - 2026-12-15

Security.

### Added
- A threat model with a list of exactly what each public service receives (`docs/security.md`).
- Retries with backoff and a circuit breaker per public service.
- Validation of places read from share links and deep links.
- Wrong-password backoff for local accounts.
- Delete my data also removes the cached map pictures.

### Changed
- Locations are rounded before they leave the device: about 1 km for air data, about 100 m for place names and nearby places.
- CI actions moved to v7.

## [2.4] - 2026-12-15

Offline.

### Added
- Installable app with a service worker: the app, fonts, icons and the chat model are precached; recently viewed satellite tiles are cached.
- Saved public-service answers are kept in IndexedDB and shown with their age when offline.
- The chat answers general questions offline.
- A Content Security Policy on the production build.
- Lighthouse accessibility, best practices and SEO at 100 (SEO after adding `robots.txt`).

## [2.3] - 2026-12-15

Discovery.

### Added
- Rankings of the 50 tracked cities by region or near you.
- Compare two to four places, with a share link.
- Guides to the six pollutants, linked from every pollutant name.
- Weekday and hour trends with sample sizes.

### Changed
- One shared missing-data rule for the report, briefing, map and search.

### Fixed
- The search box no longer takes focus on load.
- Chat routing for outdoor plans, place names, and "WHO" and "EPA".

## [2.2] - 2026-12-15

Engine.

### Added
- One cached request layer for every public service. In a fixed 11-step session the app made 19 requests instead of 24.
- A 20-city nearby places check: places loaded for 17 of 20 cities.
- The architecture diagram.

### Changed
- Chat: right answers on the kept-aside half of the everyday question set went from 80.8% to 96.2%.

## [2.1] - 2026-12-15

Personalisation.

### Added
- A daily briefing with the cleanest and worst hours and the best window for an activity.
- Browser notifications while the app is open, and an alert watcher for every watched place.
- Saved places with your own names, notes, alert levels and order, and a saved-places comparison.

## [2.0] - 2026-12-15

Stage 1: audit, stabilise and CI (V1.0), then the redesign (V2.0).

### Added
- Official EPA colours for each AQI band and the forecast starting at the right hour.
- A Nominatim request queue and cache; Overpass mirrors with a Nominatim fallback.
- The redesign: side rail, phone tab bar, light and dark themes, new report and dashboard.
- Local accounts with saved and recent places.
- A guard test that keeps the intro files and the 4.5 s splash hand-off unchanged.
- CI with a type check, tests, build and audit.

### Changed
- When the model returns 0 for every pollutant, the app says the data is probably missing instead of showing clean air.

### Removed
- A file of hard-coded team phone numbers, and `metadata.json` with its unused camera and microphone permission request.

## [1.0-offline] - 2026-12-14

Offline rebuild.

### Changed
- The Gemini calls were replaced with on-device models (a sentence model for the chat, an image model for the photo check) and open data (Open-Meteo, OpenStreetMap, Esri imagery).

## [0.1] - 2026-10-14

### Added
- The initial version: a Google AI Studio app built on Gemini, with the intro splash, welcome page and globe.

[3.0]: https://github.com/nikshith-nooka/GeoTrace-AI/commits/dev
