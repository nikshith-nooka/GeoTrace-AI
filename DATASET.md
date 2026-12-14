# Data

What the app shows comes live from public services (see the README). This file covers what was downloaded to build the photo haze check and the chat. Raw downloads live in `ml/data/` (git-ignored, about 1.3 GB). What the app needs at runtime is small and committed: `public/models/` (DINOv2-small, MiniLM, `haze-head.json`) and `data/notes.ts`.

## Sources

| Source | Used for | Size used | Licence | Version |
|---|---|---|---|---|
| [SAPID: Smartphone-based Air Pollution Image Dataset](https://data.mendeley.com/datasets/j654cspb6r/2), Ruikuan Zhu, Mendeley Data | Haze check training and test | 456 photos (all) | CC BY 4.0 | version 2, DOI 10.17632/j654cspb6r.2 |
| [Wikimedia Commons](https://commons.wikimedia.org/) categories Smog, Smog by country, Haze by country, Haze in Southeast Asia (hazy) and Blue sky, Blue sky by city, Blue sky by country, Blue sky in unidentified locations, Clouds and blue sky (clear) | Haze check training and test | 486 photos: 261 clear, 225 hazy | Per photo, recorded in the manifest: CC BY-SA 340, CC BY 77, public domain 38, CC0 31 | crawled 2026-12-14 |
| [onnx-community/dinov2-small](https://huggingface.co/onnx-community/dinov2-small) | Image features | int8 ONNX, 23 MB | Apache-2.0 | revision `8b1f705a3a7f6f062f6bdd21986c1583d3ef105d` |
| [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) | Chat note matching | int8 ONNX, 23 MB | Apache-2.0 | revision `751bff37182d3f1213fa05d7196b954e230abad9` |
| US EPA AQI technical document (EPA-454/B-24-002, May 2024), WHO global air quality guidelines (2021), AirNow guidance | AQI bands, health messages, guideline levels, the 40 chat notes (written for this app from these) | | US government work; WHO cited | `services/aqi.ts`, `data/notes.ts` |

Checksums of every downloaded file are in [ml/data_manifest.json](ml/data_manifest.json), written by `ml/download.py`. SAPID files are checked against the SHA-256 that Mendeley publishes; the licence is checked before downloading.

## SAPID

Phone photos of the sky and skyline, each sorted into the US AQI class measured when it was taken: 1 Good 135, 2 Moderate 188, 3 Unhealthy for Sensitive Groups 29, 4 Unhealthy 78, 5 Very Unhealthy 26. Label used here: Good = "clear", any other class = "hazy".

Known problems, checked by looking at the photos and their EXIF data:

- **Few sessions.** Grouped by capture day (or, for photos without a date, runs of consecutive file numbers), the 456 photos are only 18 groups: Good 7, Moderate 2, class 3 2, class 4 6, class 5 1.
- **Place and season go with the class.** The Good photos come from one region in February and March. The Moderate photos come from two days (27 and 28 March) with grey skies. Classes 3 to 5 have no capture dates, and some class 4 photos show blue sky.
- So a model can learn the place, day and camera instead of the air. Splitting by group keeps that out of the test scores, but the small number of groups makes the SAPID test numbers noisy.

## Wikimedia Commons

`ml/download.py` walks the categories above two levels deep (at most 600 files per side, gently: a 2-second pause between API calls, `maxlag`, backoff), keeps JPEGs at least 640 px wide with a free licence, and downloads a 500 px thumbnail. For the clear side it keeps every second title of the crawl (300), because blue sky is easy to find and this halves the download time.

The haze categories are noisy (fireworks, sunsets, satellite images, lab photos, posters), so every downloaded photo was looked at by hand:

- **Hazy:** only the 227 titles in `hazy_keep` of [ml/commons_review.json](ml/commons_review.json) are used: outdoor scenes with visible haze or smog. Fog-only scenes, sunsets, fireworks, satellite images and indoor photos were left out.
- **Clear:** the 33 titles in `clear_drop` were removed (dusk, overcast, indoor, close-ups).
- Titles that name a chart, map, sensor and so on are also dropped by a pattern in `ml/prepare.py`.

After the review, 261 clear and 225 hazy photos from 287 uploaders remain. This is a judgement on what the photo shows, not a measurement of the air.

## Splits

`ml/prepare.py` resizes every photo so its shorter side is 256 px and writes `ml/data/labels.csv` (source, label, AQI class, group, split, path). Groups keep near-copies together: SAPID by capture day or file-number run, Commons by uploader. `StratifiedGroupKFold(5, shuffle, seed 42)`, stratified by source and AQI class: fold 0 is test, fold 1 is val, folds 2 to 4 are train.

| | train clear / hazy | val clear / hazy | test clear / hazy |
|---|---|---|---|
| SAPID | 72 / 207 | 46 / 31 | 17 / 83 |
| Commons | 157 / 135 | 52 / 45 | 52 / 45 |

Settings are chosen on val; the test split is scored once per training run (see [MODEL_CARD_HAZE.md](MODEL_CARD_HAZE.md) for the runs and why there were three).

## Feedback

Photo feedback given in the app (the 768 image features, the app's answer and the person's answer; never the photo) is exported as `geotrace-photo-feedback.json` and added to the training split only with `ml/train.py --feedback`.

## Rebuilding

```bash
uv venv ml/.venv --python 3.12 && uv pip install --python ml/.venv/bin/python -r ml/requirements.txt
ml/.venv/bin/python ml/download.py          # SAPID + Commons + models (resumable, about 1.3 GB), writes ml/data_manifest.json
ml/.venv/bin/python ml/prepare.py           # labels.csv, splits, resized photos
node scripts/extract_features.ts            # DINOv2 features, same code as the app (about 1 minute)
ml/.venv/bin/python ml/train.py             # choose on val, test once, write public/models/haze-head.json
node scripts/eval_chat.ts                   # chat retrieval check, ml/reports/chat.json
```

`ml/download.py` reads the file list from `ml/data_manifest.json` when it exists, so a rebuild downloads exactly the titles used here (uploader, licence and checksum included) and stops on a checksum mismatch. Delete the `commons` section to crawl again; the categories may have changed since 2026-12-14.
