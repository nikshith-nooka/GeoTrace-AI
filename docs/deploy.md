# Deploying GeoTrace

GeoTrace is a static site: `npm run build` writes everything to `dist/`, and any static host can serve it. The live site, https://geotrace.nikshith.cv, runs on Cloudflare: see [cloudflare/README.md](../cloudflare/README.md). This page covers two other ways to host it: GitHub Pages at `https://nikshith-nooka.github.io/GeoTrace-AI/` and an optional self-hosted container. Nothing here is deployed automatically: the repository has **no** Pages workflow and needs **no** secrets. Steps marked **[You]** are done by the repository owner in the GitHub web interface.

## What the build needs

- Node 22 and `npm ci`. Set `ONNXRUNTIME_NODE_INSTALL=skip` on Linux so `onnxruntime-node` (used only by the tests) does not download CUDA files.
- `BASE_PATH`: the path the site is served from, with a slash at both ends. Default `/`. For Pages it is **`/GeoTrace-AI/`**. Every asset URL, the service worker and its scope follow it, and the manifest's `start_url`, `scope` and `id` are relative, so they follow it too. The app uses real paths (`/dashboard`). The Cloudflare Worker serves every screen's path; GitHub Pages and other plain static hosts need a fallback that serves `index.html` for those paths (Pages: copy `index.html` to `404.html`, which then answers with status 404).
- The model files are committed in `public/models/` (no download step), so a clean clone builds as is. Sizes against GitHub's 100 MB per-file limit:

| File | Size |
|---|---|
| `public/models/dinov2-small/onnx/model_quantized.onnx` (photo check) | 24.4 MB |
| `public/models/minilm/onnx/model_quantized.onnx` (chat) | 23.0 MB |
| `public/models/minilm/tokenizer.json` | 0.7 MB |
| Largest other file, `public/img/earth-blue-marble.jpg` | 1.5 MB |

The largest built file is the ONNX runtime, `assets/ort-wasm-simd-threaded.asyncify-*.wasm`, 25.6 MiB (comes from `onnxruntime-web` in `node_modules`).

Build and check locally exactly as Pages would serve it:

```sh
BASE_PATH=/GeoTrace-AI/ npm run build
node scripts/size-budget.mjs
BASE_PATH=/GeoTrace-AI/ npx vite preview --port 4173 &
node scripts/smoke.mjs http://localhost:4173/GeoTrace-AI/
```

CI (`.github/workflows/ci.yml`) does the same for `/` on every push to `main`: type check, tests (including the intro guard), a build, the size budget, the headless smoke test, and uploads the built site as the `dist` artifact (kept 7 days).

## Size of a first visit

- The page itself: about 0.5 MB of HTML, CSS and JavaScript (main script 475 kB, 155 kB gzip), plus fonts and the 1.6 MB intro video (`temelin.webm`) on the welcome page.
- After the intro the service worker downloads its precache in the background: **86 files, 55.8 MiB** (the ONNX runtime 25.6 MiB, the chat model 23 MB, the app, fonts, icons, globe pictures). This is what makes the app work offline. Pages serves it gzip-compressed where that helps (the runtime shrinks to about 6.4 MB).
- The photo model (24.4 MB) downloads only when the photo check is first used. Satellite tiles are fetched only for the area on screen.
- The whole built site is 124 files, 82.7 MiB. Budgets (checked in CI): precache at most 60 MiB, largest file at most 28 MiB.

## GitHub Pages

### 1. Settings

1. **[You]** Repository → Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. **[You]** Settings → Environments → `github-pages` (created by step 1) → Deployment branches and tags: add **`dev`** if you deploy from `dev` (by default only the default branch may deploy). Leave protection rules otherwise as they are.

### 2. The workflow

**[You]** Create `.github/workflows/pages.yml` with the content below and push it to the branch you deploy from. It is shown here and deliberately **not** committed. It builds with `BASE_PATH=/GeoTrace-AI/` and deploys only when started by hand (Actions → Deploy to Pages → Run workflow); add `push:` under `on:` later if you want every push deployed.

```yaml
name: Deploy to Pages

on:
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      ONNXRUNTIME_NODE_INSTALL: skip
      BASE_PATH: /GeoTrace-AI/
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx vitest run
      - run: npm run build
      - run: node scripts/size-budget.mjs
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist/

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

If the repository is renamed, change `BASE_PATH` to the new name (with both slashes). For a custom domain at the root, use `BASE_PATH: /`.

### 3. After the first deploy

**[You]** Open `https://nikshith-nooka.github.io/GeoTrace-AI/`, wait for the intro, open the dashboard and the map, then reload once with the network off (DevTools → Network → Offline): the app should come back from the service worker. Check the types Pages serves:

```sh
for f in manifest.webmanifest sw.js video/temelin.webm; do curl -sI "https://nikshith-nooka.github.io/GeoTrace-AI/$f" | grep -i content-type; done
```

### Nominatim

Nominatim's usage policy asks for an identifying User-Agent or Referer. Browsers do not let scripts set the User-Agent, so the app sends its origin as the Referer on Nominatim and Overpass requests (`strict-origin-when-cross-origin` on each request). On Pages that is **`https://nikshith-nooka.github.io`**: the origin only, never the path, so `/GeoTrace-AI/` is not sent. Requests are queued at least 1.1 s apart, cached for 30 days, and search-as-you-type never uses Nominatim (see [security.md](security.md)). If the site ever gets heavy use, Nominatim may block that origin; search still works through Open-Meteo, and a tapped point is named "Near <coordinates>" instead of a place name.

### What Pages cannot do

- **No custom headers.** The Content-Security-Policy is in a `<meta>` tag, which works, but `frame-ancestors` (no framing), `X-Frame-Options` and a strict `Referrer-Policy` header cannot be set, so the site can be put in a frame on another site. The Cloudflare site and the container (below) do send them.
- **No server.** No API keys, server-side caching or rate limiting; every visitor calls Open-Meteo, Nominatim, Overpass and Esri from their own browser.
- **Caching is fixed** at about 10 minutes (`max-age=600`) for every file. A new version is found by the service worker on the next visit and offered with a Reload button.
- **Limits:** 1 GB per site, 100 MB per file, about 100 GB a month of traffic (soft), 10 deploys an hour. At 56 MB of precache per new visitor, 100 GB is roughly 1,700 first visits a month; returning visitors cost little.
- **Public only** on free plans, and served from `github.io` unless a custom domain is set.

### Rollback

- **Quickest:** Actions → Deploy to Pages → pick the last good run → Re-run all jobs. It rebuilds that run's commit and deploys it.
- **Or:** revert the bad commit on the deploy branch (`git revert <sha>`, push) and run the workflow again.
- **Take the site down:** Settings → Pages → Unpublish site (or disable the workflow).
- Visitors with the old version installed keep it until the service worker finds the new one and they press Reload; nothing has to be cleared by hand.

## Optional: self-hosted container

`Dockerfile` serves the built site with `nginx-unprivileged` (non-root, port 8080) from `ghcr.io/nginx/nginx-unprivileged`, pinned by digest, with an `apk upgrade` layer. `deploy/nginx.conf` adds the types the stock list lacks (`.mjs` as `text/javascript`, `.onnx`, `.webmanifest`; `.wasm` and `.mp4` are already right), range requests for the intro video, gzip for scripts, styles and WebAssembly, long caching for hashed `assets/`, and these headers, which Pages cannot send:

- `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer` (the app still sends its origin to Nominatim and Overpass, because it sets the policy on those requests itself)

```sh
# at the root
npm run build
docker build -t geotrace .
docker run --rm -p 8080:8080 geotrace          # http://localhost:8080/

# under a sub-path, like Pages
BASE_PATH=/GeoTrace-AI/ npm run build
docker build --build-arg BASE_PATH=/GeoTrace-AI/ -t geotrace .
docker run --rm -p 8080:8080 geotrace          # http://localhost:8080/GeoTrace-AI/
node scripts/smoke.mjs http://localhost:8080/GeoTrace-AI/
```

Checked on 15 December 2026: the image is 78 MB compressed (nginx 1.31.11 on Alpine 3.24.4, plus the 87 MB site). The smoke test passes against it, ranges return `206 Partial Content`, and Trivy 0.77.0 (`ghcr.io/aquasecurity/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36`) found 0 vulnerabilities of any severity in the image and 0 misconfigurations in the Dockerfile:

```sh
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
  ghcr.io/aquasecurity/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36 image geotrace
```

To update the base image, look up the new digest (`docker buildx imagetools inspect ghcr.io/nginx/nginx-unprivileged:alpine`), change the `FROM` line, rebuild and rerun the smoke test and Trivy.
