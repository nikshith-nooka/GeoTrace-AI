# Model card: photo haze check

The "Scan" tab on the dashboard takes a photo of the sky or skyline and says how hazy it looks. It returns the same fields as before (`riskScore`, `pollutant`, `recommendation`, `insights`).

## What it is

- **Features:** DINOv2-small (Meta, Apache-2.0), int8 ONNX export by onnx-community, frozen. The 384-number CLS token and the mean of the patch tokens are joined into 768 numbers. It runs in the browser with transformers.js; the same code (`services/haze.ts`, `pool`) computes the training features (`scripts/extract_features.ts`).
- **Head:** logistic regression, clear vs hazy, trained in `ml/train.py` (scikit-learn, balanced class weights, the standard scaler folded into the weights). Stored in `public/models/haze-head.json` (9 KB).
- **Output:** the haze probability p. `riskScore` = round(100 x p). Under 0.35 "No Visible Haze", under 0.65 "Some Haze", otherwise "Visible Haze". The first insight always says the score is an estimate from the photo and not a measurement, and the advice points to the live AQI for the place.

## Data

See [DATASET.md](DATASET.md). Two sources, labelled "clear" or "hazy":

- **SAPID** (Mendeley Data, CC BY 4.0): 456 phone photos sorted into 5 AQI classes. Class 1 (Good) is "clear"; classes 2 to 5 (AQI above 50) are "hazy".
- **Wikimedia Commons**: 261 blue-sky photos and 225 smog and haze photos, each looked at by hand ([ml/commons_review.json](ml/commons_review.json)).

Splits are by group so near-copies stay on one side: SAPID by shooting day (or run of file numbers), Commons by uploader. StratifiedGroupKFold (5 folds, seed 42): one fold test, one fold val, three folds train.

| | train clear / hazy | val clear / hazy | test clear / hazy |
|---|---|---|---|
| SAPID | 72 / 207 | 46 / 31 | 17 / 83 |
| Commons | 157 / 135 | 52 / 45 | 52 / 45 |

## How settings were chosen

On val only: training set ("SAPID only" or "SAPID + Commons") and regularisation C (0.001 to 1), by mean macro-F1 over the two sources. SAPID only reached 0.61 to 0.63 on val at every C; SAPID + Commons reached 0.78 to 0.80. Chosen: SAPID + Commons, C = 0.03 (val macro-F1 0.798). The test split was then scored once. The app ships exactly that head (trained on the train split only).

## Test results (scored once, `ml/reports/haze.json`)

| Test set | Photos | Accuracy | Macro-F1 | ROC AUC | Clear called clear | Hazy called hazy |
|---|---|---|---|---|---|---|
| Commons (visible haze vs blue sky) | 97 | 90.7% | 0.906 | 0.980 | 50 / 52 | 38 / 45 |
| SAPID (Good vs Moderate or worse) | 100 | 69.0% | 0.592 | 0.722 | 10 / 17 | 59 / 83 |

Share of SAPID test photos called hazy, by the AQI class they were taken in:

| AQI class | Photos | Called hazy |
|---|---|---|
| 1 Good | 17 | 41% |
| 2 Moderate | 73 | 67% |
| 4 Unhealthy | 10 | 100% |

(The test fold has no class 3 or 5 photos; SAPID has only 2 sessions of class 3 and 1 of class 5.)

For comparison, the head trained on SAPID alone scored ROC AUC 0.45 on the Commons test photos, no better than chance: SAPID by itself does not teach haze in general.

## Against baselines (`ml/reports/metrics.json`, `ml/metrics.py`)

Re-run on 20 December 2026 from a fresh download (SAPID checksums verified; 97 Commons thumbnails had been re-rendered by Wikimedia, so their bytes differ). Same splits and counts; the shipped head scores 90.7% (Commons) and 69.0% (SAPID) again. A retrain on the fresh download picked the same setting (SAPID + Commons, C = 0.03) and scored 90.7% and 70.0% (`ml/reports/haze_rerun_2026-12-20.json`); the shipped head was kept.

| Test set | Majority ("hazy") | Colour statistics (12 numbers) | Shipped head |
|---|---|---|---|
| Commons, 97 photos | 46.4%, macro-F1 0.32 | 78.3%, macro-F1 0.78 | 90.7%, macro-F1 0.91 |
| SAPID, 100 photos | 83.0%, macro-F1 0.45 | 38.0%, macro-F1 0.34 | 69.0%, macro-F1 0.59 |

On SAPID the majority baseline has the higher accuracy because 83 of 100 test photos are hazy; the head has the higher macro-F1. All data is real photos (SAPID CC BY 4.0; Commons per-file free licences); nothing synthetic or generated.

## What this means

- On photos where haze is clearly visible or clearly absent, the check is right about 9 times in 10.
- It cannot tell Good from Moderate air reliably (AQI 51 to 100 is often not visible), and it flags about 4 in 10 Good-air SAPID photos as hazy. This is why the result is never shown as an AQI and always points to the live data.
- **SAPID is confounded with place and session.** Its Good photos were taken in one region in February and March; its Moderate photos come from just two days with grey skies; classes 3 to 5 have no capture dates and include some blue-sky photos. A model can learn "this place and this camera" instead of "this air". Grouping by session keeps that out of the scores but cannot remove it from the data.
- **Commons labels were checked by hand but are still judgement calls.** Fog, mist, cloud and sunsets look like haze; they were left out of the hazy set where obvious, so the model has seen few of them and may call them hazy.

**Earlier runs, kept for honesty.** The test split was scored three times, each time after fixing a problem in the data or the split, never to tune settings:

1. The first split grouped and stratified by clear/hazy only. Its test fold held only Good and Moderate SAPID photos (no class 3 to 5), so it could not show whether the model sees unhealthy air at all. Test: Commons accuracy 91.8% (ROC AUC 0.979); SAPID Good vs Moderate ROC AUC 0.47, every photo called clear. The split was changed to also stratify by AQI class.
2. Second run: Commons accuracy 88.7% (ROC AUC 0.961), SAPID accuracy 70.0% (ROC AUC 0.766). Then a download bug was found: 20 Commons titles (mostly in non-Latin scripts) had been saved under a file name another title also used, so some photos carried another photo's title and licence. The names were made unique, those photos were downloaded again and looked at again, and the review list was updated (`ml/download.py`).
3. Third run: the tables above.

## Feedback and retraining

After a scan you can tap "Looked clear" or "Looked hazy". The app stores the 768 features, its score and your answer in IndexedDB on your device (`services/feedback.ts`, no photo is stored) and "Download my feedback" exports them as JSON. `ml/.venv/bin/python ml/train.py --feedback geotrace-photo-feedback.json` adds those rows to the training split only, so test scores stay comparable between versions.

## Limits

Not a sensor and not a diagnosis. Night photos, indoor photos, close-ups and heavily filtered photos are outside what it was trained on. It looks at the whole picture, so a grey building or a white wall can raise the score.
