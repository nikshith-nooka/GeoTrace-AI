# Results

Every measured number, how it was measured and what it does not show. The summary is in the [README](../README.md#results).

## Measured, not claimed

Every number below comes from a script, test or report in this repository, or a dated manual check.

| What | Result | Evidence |
|---|---|---|
| Ask: right note first, unseen test questions | 90.0% (27/30), right note in the top 3: 93.3%, off-topic turned away 6/7 | [MODEL_CARD_CHAT.md](../MODEL_CARD_CHAT.md), [ml/reports/chat.json](../ml/reports/chat.json) |
| Ask: everyday questions, kept-aside half, right answer | 80.8% before, 96.2% after the V2.2 changes on the 26 note questions; 80.0% → 93.3% on all 30 including routed ones (that half has since been seen while tuning) | [before](../ml/reports/chat_realistic-before.json), [after](../ml/reports/chat_realistic-after.json), `scripts/eval_chat_realistic.ts` |
| Photo check accuracy | 90.7% on visible haze vs blue sky (97 photos); 69.0% on Good vs Moderate-or-worse air (100 photos), so it is always shown as an estimate. On SAPID always answering "hazy" scores 83.0%, more than the model (macro-F1 0.45 vs 0.59) | [MODEL_CARD_HAZE.md](../MODEL_CARD_HAZE.md), [ml/reports/haze.json](../ml/reports/haze.json), [ml/reports/metrics.json](../ml/reports/metrics.json) |
| Requests in a fixed 11-step session | 19 instead of 24 after the shared cache | [cache-before](reports/cache-before.json), [cache-after](reports/cache-after.json), `scripts/measure_cache.ts` |
| Nearby places found, 20 cities | 17 of 20 (all from the Nominatim fallback; the Overpass servers were down), median 10.3 s | [docs/reports/places.json](reports/places.json), `scripts/places_check.ts` |
| Dashboard AQI on screen after opening | 4.6 s, of which 4.5 s is the intro | [docs/reports/perf.json](reports/perf.json) |
| Offline download (service worker precache) | 86 files, 55.8 MiB, within a 60 MiB budget checked in CI | `scripts/size-budget.mjs` |
| Tests | 167 unit tests (23 files), 90.4% of lines in `services/` and `cloudflare/` covered; end-to-end with no retries in CI: desktop Chrome (including axe on every screen in light and dark, and 8 visual screenshot checks), and the key journeys again on a Pixel 7, in Firefox and in WebKit (iPhone 15). JUnit XML is uploaded on every run | `tests/`, `e2e/`, [.github/workflows/ci.yml](../.github/workflows/ci.yml) |
| Content Security Policy | 0 violations; every end-to-end test and the smoke test fail on any violation | [docs/security.md](security.md) |
| Lighthouse, mobile, live site | `/dashboard`: performance 97, accessibility 100, best practices 96, SEO 100, LCP 2.1 s, CLS 0.003. Best practices loses 4 points for the protected intro's 10 px text | Manual run, 21 December 2026 (`npx lighthouse@12`, no report file) |
| App help on the About page | 20/20 app questions after tuning (17/20 on the first run); 7/10 on 10 questions written afterwards and never tuned on; off-topic turned away 3/3 | [tests/help.test.ts](../tests/help.test.ts) |
| Security scan | OWASP ZAP baseline on the live site: 0 high, 0 medium after the 21 December 2026 fixes (one low left: no Cross-Origin-Embedder-Policy, which would block the Esri pictures) | [docs/security.md](security.md) |
| Dependency audit | 0 vulnerabilities in what the browser gets; 4 moderate in build-time tooling | [docs/security.md](security.md#dependency-audit) |

Measured on 14 December 2026 on an Apple Silicon Mac. Reports: [ml/reports/](../ml/reports/).

**Photo haze check** ([MODEL_CARD_HAZE.md](../MODEL_CARD_HAZE.md)). Settings chosen on val, test split scored once:

| Test set | Photos | Accuracy | Macro-F1 | ROC AUC |
|---|---|---|---|---|
| Wikimedia Commons, visible haze vs blue sky | 97 | 90.7% | 0.906 | 0.980 |
| SAPID, Good vs Moderate or worse (AQI above 50) | 100 | 69.0% | 0.592 | 0.722 |

**Against baselines** ([ml/reports/metrics.json](../ml/reports/metrics.json), `ml/metrics.py`, re-run on 20 December 2026 from a fresh download of the data: same splits and counts, the shipped head reproduces 90.7% and 69.0%). Majority = always answer "hazy" (the most common training label); colour statistics = logistic regression on 12 colour and brightness numbers, trained on the same split:

| Test set | Photos | Majority | Colour statistics | Shipped model |
|---|---|---|---|---|
| Wikimedia Commons, visible haze vs blue sky | 97 | 46.4% (F1 0.32) | 78.3% (F1 0.78) | 90.7% (F1 0.91) |
| SAPID, Good vs Moderate or worse | 100 | 83.0% (F1 0.45) | 38.0% (F1 0.34) | 69.0% (F1 0.59) |

On SAPID, always answering "hazy" has higher accuracy (83%) than the model, because 83 of its 100 test photos are hazy; the model's macro-F1 is higher. It cannot reliably tell Good from Moderate air, which is why the app shows an estimate and points to the live AQI.

On SAPID it calls 41% of Good-air photos, 67% of Moderate and 100% of Unhealthy photos hazy. It sees obvious haze well and cannot tell Good from Moderate air, which is why it always shows an estimate and points to the live AQI. Trained on SAPID alone it scored no better than chance on the Commons photos (ROC AUC 0.45).

**Clean-air chat** ([MODEL_CARD_CHAT.md](../MODEL_CARD_CHAT.md)). 60 reworded questions (30 val, 30 test) and 15 off-topic ones:

| Method | Split | Right note first | Right note in top 3 | Off-topic turned away |
|---|---|---|---|---|
| MiniLM embeddings, threshold 0.30 (chosen) | val | 90.0% | 100% | 8/8 |
| TF-IDF, threshold 0.525 (kept as fallback) | val | 46.7% | 90.0% | 7/8 |
| MiniLM embeddings, threshold 0.30 | **test, once** | **90.0% (27/30)** | **93.3%** | **6/7** |

Routing (safety, live questions, place names, forecasts): 20/20 written cases.

A second set of 60 everyday questions labelled with the expected note or route (`scripts/eval_chat_realistic.ts`, [before](../ml/reports/chat_realistic-before.json), [after](../ml/reports/chat_realistic-after.json)), half used to tune the wording rules and half kept aside:

| Split | Right note first | In top 3 | Right answer (note questions) | Right answer overall (incl. routed) |
|---|---|---|---|---|
| tuning half, before | 84% | 92% | 64% | 70.0% |
| tuning half, after | 96% | 100% | 96% | 96.7% |
| kept-aside half, before | 96.2% | 96.2% | 80.8% | 80.0% |
| kept-aside half, after | 100% | 100% | 96.2% | 93.3% |

A second round of general fixes (outdoor plans for a place go to the live answer, "WHO" and "EPA" are spelled out before matching, place names no longer swallow phrases like "a run when...") was measured on the same set ([before](../ml/reports/chat_realistic-v23-before.json), [after](../ml/reports/chat_realistic-v23-after.json)). The kept-aside half went from 93.3% to 100% right answers overall (routing 3/4 to 4/4); the tuning half stayed at 96.7%. **The kept-aside half has now been seen while tuning**, so it is no longer an unseen test. The one remaining miss, "what does an aqi of 60 mean" getting the general AQI note, is fixed in V2.5 by a rule that sends a question about one AQI value to its band's note (51 to 100 Moderate, 151 to 200 Unhealthy, above 200 Hazardous). The first set above is unchanged (test 90.0% first, 93.3% top 3, 6/7 off-topic, 20/20 routing). A small language model (Qwen2.5-0.5B, 8-bit) was tried first: it made up AQI values, called AQI 160 safe, gave wrong WHO levels, told a user "Yes, you do have asthma" and missed an emergency. So the chat uses retrieval and written safety rules.

Photo haze numbers above are from the existing report; the labelled photos are not in the repository (1.3 GB, downloaded by `ml/`), so they were not re-run.

**Checks** (run again on 17 December 2026): 154 Vitest tests in 19 files and 23 Playwright end-to-end runs pass, `tsc --noEmit` is clean, `npm run build` succeeds. `npm audit --omit=dev` finds 0 vulnerabilities; the full `npm audit` finds 0 critical, 0 high and 4 moderate, all in the build-time service worker tooling (listed in [docs/security.md](security.md)).

**Lighthouse** (production build, mobile and desktop, re-checked 15 December 2026): accessibility 100, best practices 100, SEO 100 after adding `robots.txt` (91 before). The manifest has 192, 512 and maskable 512 px icons, standalone display and a start URL, and the service worker controls the page.

**Map start-up** (production build, cold load of `/map`, Chrome with Fast 4G throttling): the Earth picture used to finish downloading 1.22 s after the intro ended; it is now fetched during the intro and is ready before it ends, so the globe draws about 0.35 s after the intro. Unthrottled, the globe draws about 0.33 s after the intro in both versions. The 4.5 s intro itself is unchanged.

**Content Security Policy:** set on the production build, zero violations across every screen online and offline. See [docs/security.md](security.md).

**In the browser** (production and development builds, Chrome, at 1440, 768 and 390 px, light and dark): every screen was walked with a real account, setup, saved places, a two-place comparison, a photo check and a chat question. The only console errors were 502 responses from the public Overpass servers, which were down during testing; reports then listed places from the Nominatim fallback.
