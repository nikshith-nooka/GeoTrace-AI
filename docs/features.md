# Features and screens

Every feature and screen of GeoTrace, the screenshot gallery, and the protected intro animation. The short version is in the [README](../README.md).

![GeoTrace: live air quality for any place on Earth](banner.svg)

See the air you breathe, anywhere on Earth. GeoTrace shows how clean the air is right now on a 3D globe, what it means for you and the people you care about, and when the air will be cleaner in the next 24 hours.

Search for a city or tap the globe to see the US Air Quality Index (AQI), the pollutants behind it, simple advice for groups who need extra care (asthma, heart conditions, children, older adults, pregnancy, outdoor work), and the nearest hospitals, clinics and parks. Save your places, get a daily briefing, compare places side by side, look back over 30 days, read short guides to each pollutant, check how hazy a sky photo looks and ask plain questions about clean air.

Live site: **https://geotrace.nikshith.cv**

It is free, has no accounts or sign-in and no app server: it runs in your browser, keeps your places in your browser, and keeps working offline with the last data it saw. Health text is general guidance from the US EPA, never a diagnosis.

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

## Screenshots

Captured on 15 December 2026 from the production build with **live data** from the public services at that moment (no stubbed readings). The London "Data probably missing" rows are real: the air model returned 0 for every pollutant there at the time.

| Desktop | Phone |
|---|---|
| ![Dashboard, dark](screenshots/desktop-dark-dashboard.webp) Dashboard, dark | ![Dashboard, light](screenshots/phone-light-dashboard.webp) Dashboard, light |
| ![Map with a report for Mumbai](screenshots/desktop-light-map-report.webp) Map and a place report | ![Dashboard, dark](screenshots/phone-dark-dashboard.webp) Dashboard, dark |
| ![Globe at night with live city dots](screenshots/desktop-dark-map.webp) Globe, night imagery | ![Globe on a phone](screenshots/phone-dark-map.webp) Globe on a phone |
| ![Rankings](screenshots/desktop-light-rankings.webp) Rankings | ![Rankings, dark](screenshots/phone-dark-rankings.webp) Rankings, dark |
| ![Compare three places](screenshots/desktop-dark-compare.webp) Compare | ![Compare two places](screenshots/phone-light-compare.webp) Compare |
| ![30 days of data](screenshots/desktop-light-history.webp) Data and trends | ![Ask](screenshots/phone-light-ask.webp) Ask |
| ![PM2.5 guide](screenshots/desktop-light-guide.webp) Pollutant guide | ![Welcome screen](screenshots/desktop-dark-welcome.webp) Welcome screen (original design) |

## The intro animation

The intro splash and the welcome page are kept exactly as they were. These files are protected and must not change:

| File | Role |
|---|---|
| `components/IntroSplash.tsx` | The splash animation |
| `pages/HomePage.tsx` | The welcome page and its hero |
| `components/Navbar.tsx` | The welcome page navigation |
| `public/video/temelin.webm`, `temelin.mov`, `temelin.jpg` | Hero video and poster |

`tests/intro.test.ts` checks the SHA-256 of each file, the 4,500 ms splash timing and hand-off in `App.tsx`, and the original fonts and global styles the intro relies on (scoped to `.intro-legacy` in `index.css`). Frames captured at 0, 1, 2, 3, 4.2 and 4.6 s before and after the redesign match in layout, text and timing.
