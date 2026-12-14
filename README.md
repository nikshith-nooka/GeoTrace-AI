# GeoTrace AI

Live air quality on a 3D globe. Tap anywhere on Earth (or search a place) to see the current US AQI, the pollutants behind it, a 24-hour forecast, what to watch out for, and the nearest hospitals, clinics and parks. Tap one of ten city names for a 30-day air snapshot. The dashboard adds a photo haze check, an AQI forecast for the last place you looked at, healthy-route tips and a clean-air chat.

There is no API key, no paid service, no account server and no app server. The app is a static site that runs in your browser. Live facts come from free public services that need no key; the photo check and the chat run on your device.

## What each feature uses

| Feature | Before | Now |
|---|---|---|
| **Location report** (tap the globe or search) | Cloud language model with web search, which wrote the AQI, pollutants, hazards and hospitals as text | Current AQI and pollutants from the **Open-Meteo Air Quality API** (Copernicus CAMS model data). Category and health message from the **US EPA AQI** tables. "Things to watch" lists each pollutant above its **WHO 2021** guideline, plus a warning if the forecast gets worse. Place name from **OpenStreetMap Nominatim**. Hospitals, clinics and parks from **OpenStreetMap via Overpass**. The picture is real **Esri World Imagery** of the spot. Same `{ analysis, imageUrl }` shape. |
| **24-hour trend** in the report | Made up from the current AQI (x1.05, x0.95, ...) | The real hourly forecast for now, +6 h, +12 h, +18 h, +24 h |
| **City snapshot** (tap a city name) | Cloud model wrote a score, 5 highlights and 3 risks | The last 30 days of hourly data from Open-Meteo: clean-air score (100 minus half the 30-day average AQI), 5 highlights (AQI now, 30-day average, good-air days, usual cleanest hour, average PM2.5) and the 3 most serious concerns (PM2.5, ozone and NO2 against WHO guidelines, unhealthy days, worst hour). Same shape. |
| **Search** | Cloud model guessed coordinates | Built-in city list, typed coordinates ("28.61, 77.21"), then the **Open-Meteo Geocoding API**, then Nominatim for addresses and landmarks. Same shape. |
| **Photo haze check** | Cloud vision model gave a "risk index", pollutant and advice | A frozen **DINOv2-small** image model and a small logistic-regression head trained here, run on your device. Returns a haze score from 0 to 100 that is always labelled as an estimate, what the photo shows ("No visible haze", "Some haze", "Visible haze") and advice that points to the live AQI. Same fields. You can say whether the photo looked clear or hazy; that is stored on your device and can be exported for retraining. |
| **Clean-air chat** | Cloud chat model | Safety rules first (emergencies, no diagnoses), then live answers for a named place ("Is it safe to run in London?"), then 40 written notes matched with **MiniLM** sentence embeddings. Returns a string as before. |
| **Dashboard forecast and greeting** | Fixed numbers and "Optimal" written into the page | The real 24-hour forecast, current category and cleanest hour for the last place you looked at (New Delhi by default) |
| **Coloured dots on the globe** | 120 random dots in random colours | The current AQI of 50 world cities, in one request, cached for an hour |
| **Login** | A switch in memory | The same switch, remembered on this device (no account, no password) |

The look, layout and colours are the same as the original app. Wording was changed to plain language, and a few bugs were fixed (listed at the end). The app has one (dark) theme, as before; it looks the same with the system set to light or dark.

## Which features need internet

| Needs internet (free public services, no key) | Works offline |
|---|---|
| Location report, city snapshot, search, globe dots, dashboard forecast, live chat answers, satellite pictures and zoomed-in globe imagery | Photo haze check, chat notes, safety replies and tips, the globe itself (bundled texture), all pages and fonts |

When a live service cannot be reached, the app says so in plain words ("You seem to be offline. Live air data needs an internet connection...") instead of failing silently. Reports opened in the last hour are cached on the device and still show.

Outside requests the app makes: `air-quality-api.open-meteo.com`, `geocoding-api.open-meteo.com`, `nominatim.openstreetmap.org`, `overpass-api.de` and `overpass.kumi.systems` (both asked at once, first answer used), `server.arcgisonline.com`, and the home page background video from `media.istockphoto.com`, as in the original (see Limitations).

## Architecture

![Architecture: the React app in the browser calls geoService, the photo haze check and the clean-air chat. geoService fetches Open-Meteo and OpenStreetMap data and the report builder turns it into the report shapes. The haze check uses DINOv2-small with a trained head; the chat uses MiniLM. Feedback is stored in IndexedDB and exported to the offline ML pipeline, which downloads open photo data and ships the haze head.](docs/architecture.svg)

| Path | Contents |
|---|---|
| `pages/`, `components/`, `App.tsx` | Screens (React 19, React Router, Tailwind, react-globe.gl, Recharts) |
| `services/geoService.ts` | The five functions the screens call, same names and shapes as before |
| `services/airData.ts` | Calls to Open-Meteo, Nominatim and Overpass; friendly network errors; Nominatim limited to 1 request per second and cached |
| `services/airReport.ts`, `services/aqi.ts` | Report and snapshot builders; EPA AQI bands and WHO guideline levels |
| `services/haze.ts` | Photo haze check (DINOv2 features + head) |
| `services/chat.ts`, `data/notes.ts` | Chat routing, live answers, note retrieval; the 40 notes |
| `services/feedback.ts` | Photo feedback in IndexedDB (Dexie), export |
| `public/models/` | DINOv2-small and MiniLM (int8 ONNX), `haze-head.json` |
| `ml/`, `scripts/` | Offline pipeline: download with checksums, prepare and split, extract features, train and test, chat checks |

## Run it

Requirements: Node 20+.

```bash
npm install
npm run dev            # http://localhost:3000
```

```bash
npm test               # Vitest: AQI rules, live-data layer, reports, chat, photo check, feedback, the five functions
npm run lint           # TypeScript check
npm run build          # static site in dist/
```

The models the app needs (about 46 MB) are in the repository. Retraining needs Python 3.12 and about 1.4 GB of raw photos; see [DATASET.md](DATASET.md).

## Results

All numbers below were measured on 14 December 2026 on an Apple Silicon Mac. Reports: [ml/reports/](ml/reports/).

**Photo haze check** ([MODEL_CARD_HAZE.md](MODEL_CARD_HAZE.md)). Settings chosen on val, test split scored once:

| Test set | Photos | Accuracy | Macro-F1 | ROC AUC |
|---|---|---|---|---|
| Wikimedia Commons, visible haze vs blue sky | 97 | 90.7% | 0.906 | 0.980 |
| SAPID, Good vs Moderate or worse (AQI above 50) | 100 | 69.0% | 0.592 | 0.722 |

On SAPID it calls 41% of Good-air photos, 67% of Moderate and 100% of Unhealthy photos hazy. It sees obvious haze well and cannot tell Good from Moderate air, which is why it always shows an estimate and points to the live AQI. Trained on SAPID alone it scored no better than chance on the Commons photos (ROC AUC 0.45).

**Clean-air chat** ([MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md)). 60 reworded questions (30 val, 30 test) and 15 off-topic ones:

| Method | Split | Right note first | Right note in top 3 | Off-topic turned away |
|---|---|---|---|---|
| MiniLM embeddings, threshold 0.30 (chosen) | val | 90.0% | 100% | 8/8 |
| TF-IDF, threshold 0.525 (kept as fallback) | val | 46.7% | 90.0% | 7/8 |
| MiniLM embeddings, threshold 0.30 | **test, once** | **90.0% (27/30)** | **93.3%** | **6/7** |

Routing (safety, live questions, place names, forecasts): 20/20 written cases. A small language model (Qwen2.5-0.5B, 8-bit) was tried first: it made up AQI values, called AQI 160 safe, gave wrong WHO levels, told a user "Yes, you do have asthma" and missed an emergency. So the chat uses retrieval and written safety rules.

**Checks:** 42 Vitest tests in 7 files pass (`npm test`), `tsc --noEmit` is clean, `npm run build` succeeds.

**In the browser** (production build, headless Chrome, 1440 px and 390 px wide, light and dark system theme; every screen walked):

| Step | Time |
|---|---|
| Photo check, first photo (loads the 23 MB image model) | 2.0 to 2.7 s |
| Chat, live answer ("Is it safe to run?") | 0.2 to 0.5 s |
| Chat, first note answer (loads the 23 MB text model) | 2.1 to 2.4 s |
| Location report (tap or search) | about 1 s; up to 5 s when the public places service is busy |
| City snapshot (30 days of hourly data) | 0.3 s |

Outside requests seen: only the services listed above (Open-Meteo, Nominatim, Overpass, Esri) plus the iStock video. The original build also loaded the Tailwind CDN, Google Fonts, unpkg and Unsplash, and logged "An API Key must be set when running in a browser" on every screen that used the cloud model; its location report, search, photo check and chat produced nothing without a key. Remaining console messages in the new build: a 502 from the busy public Overpass server (the report then says the places service is busy) and WebGL performance warnings from the software renderer used in the headless test.

## Data sources and licences

| Source | Used for | Licence |
|---|---|---|
| [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api), data from the [Copernicus Atmosphere Monitoring Service](https://atmosphere.copernicus.eu/) | Current AQI, pollutants, hourly forecast, 30-day history | Data CC BY 4.0 (Open-Meteo; contains modified Copernicus information). The free API is for non-commercial use, up to 10,000 calls a day. |
| [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) (GeoNames) | Place search | CC BY 4.0 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) and [Overpass](https://overpass-api.de/) | Place names, address search, hospitals, clinics, parks | ODbL, © OpenStreetMap contributors. Nominatim policy: at most 1 request per second, cache results, no bulk use. |
| [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Zoomed-in globe tiles (as before) and the report picture | Esri terms of use; attribution "Esri, Maxar, Earthstar Geographics" shown on the globe |
| US EPA, Technical Assistance Document for the AQI (EPA-454/B-24-002, May 2024) | AQI categories, health messages | US government work |
| WHO global air quality guidelines (2021) | Guideline levels | Cited |
| [SAPID](https://data.mendeley.com/datasets/j654cspb6r/2) by Ruikuan Zhu, Mendeley Data, DOI 10.17632/j654cspb6r.2 | Photo haze check training and test | CC BY 4.0 |
| Wikimedia Commons photos from the smog, haze and blue-sky categories | Photo haze check training and test | Per photo: CC BY, CC BY-SA, CC0 or public domain, listed in [ml/data_manifest.json](ml/data_manifest.json) |
| DINOv2-small (Meta), ONNX export by onnx-community | Image features | Apache-2.0 |
| all-MiniLM-L6-v2 (sentence-transformers), ONNX export by Xenova | Chat note matching | Apache-2.0 |
| three-globe example textures (Blue Marble, night sky) | Globe texture and background, now bundled | MIT (three-globe); Blue Marble imagery by NASA |
| Unsplash photos on the dashboard and about page, now bundled | Decoration | Unsplash License |

Versions and checksums: [DATASET.md](DATASET.md) and [ml/data_manifest.json](ml/data_manifest.json).

## Limitations

- **Live values come from a model, not a sensor next to you.** Copernicus CAMS runs on a grid roughly 10 to 40 km wide. A busy road, a fire or a valley can be worse than shown, and the numbers can differ from your local government station. The app always names the source.
- **Narrower than a cloud language model.** The location report and city snapshot are built from fixed rules and only cover what the data contains (pollutants, forecast, nearby places). The old cloud model could also mention local news, industry or traffic patterns found by web search (and could also make numbers up). The chat knows 40 notes and live data for one place per message, keeps no conversation context, and cannot discuss other topics.
- **The photo check is an estimate.** See [MODEL_CARD_HAZE.md](MODEL_CARD_HAZE.md). Pollution is not always visible, and fog, cloud and sunsets can look like haze.
- **Public services can be slow or busy.** The free Overpass servers that list nearby hospitals, clinics and parks were overloaded during every browser test on 14 December 2026 (502 errors, or no answer within 5 seconds), so no places list appeared in those runs; the report then says the places service is busy. The rest of the report does not depend on it. A self-hosted Overpass server, or a paid one, would fix this.
- **Open-Meteo's free API is for non-commercial use.** A commercial launch needs an Open-Meteo plan, or a self-hosted copy of their open-source server.
- **The home page video** is an iStock preview clip loaded from iStock's servers, as in the original. It carries a Getty Images watermark and is not licensed for redistribution, so it was not bundled. Replace it with a licensed clip before a public launch.
- **Data stays on one device.** Login, cached reports and photo feedback live in this browser only.

## Bugs fixed

Only clear bugs were fixed; the layout was not changed.

1. **The location report never opened.** The globe saved the result as `{ analysis }` but the report read `.result`, so it showed nothing. It now saves `{ result, imageUrl }`.
2. **Search errors were never shown.** The message was set but not rendered; it now appears under the search box.
3. **The 24-hour trend was made up** from the current AQI times fixed multipliers. It is now the real forecast.
4. **Dashboard numbers were fixed in the page** (forecast values, "Optimal", the advisory). They now come from live data for the last place you looked at.
5. **Globe dots were random** positions and colours. They are now real cities coloured by their current AQI.
6. **The report cache never expired.** It now keeps a report for one hour.
7. **The navbar Contact link opened a blank page** (a `#contact` link under the hash router). It now scrolls to the contact section.
8. **The dashboard jumped down to the chat when it opened.** It now only scrolls the chat box, and only after a message.
9. **Signing in was forgotten on reload.** It is now remembered on this device.
10. **Photo check and chat errors were swallowed.** They now show a plain message.
11. **Picking the same photo twice did nothing.** The file input is now reset after each pick.
12. **`/index.css` returned 404** on every page load. Styles are now built with the app.
13. **An empty hazards list showed an empty box.** It now says nothing is above the WHO guidelines.
14. **The map tab showed a loading spinner that never stopped.** It is now an "Open the Globe" button.

## Team Zencoders

Namburi Rishika (team lead), Nooka Nikshith, Pacha Likhitha Sai, Ambadasu Amshuman.

## License

MIT.
