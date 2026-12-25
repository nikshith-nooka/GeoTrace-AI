# Running, settings and deploying

The full guide to running GeoTrace locally, its optional settings and how it is deployed. The short version is in the [README](../README.md#run-it-locally).

## Quick start

Requirements: Node 22 or newer.

```bash
npm ci
npm run dev        # http://localhost:3000
```

Production build and checks:

```bash
npx tsc --noEmit                   # type check
npm test                           # unit tests, including the intro guard
npm run build                      # static site in dist/
node scripts/size-budget.mjs       # precache and largest-file budgets
npx playwright install chromium    # once
npm run e2e                        # end-to-end tests on desktop and a Pixel 7
```

**Settings.** The app needs no keys and no `.env` file. These optional variables are read by the build and the tests:

| Variable | Used by | Meaning |
|---|---|---|
| `BASE_PATH` | `vite.config.ts`, end-to-end tests, `Dockerfile` (build argument) | Path the site is served from, with a slash at both ends. Default `/` |
| `CHROME_PATH` | `scripts/smoke.mjs` | Chrome to use for the smoke test |
| `CI` | `playwright.config.ts`, `scripts/smoke.mjs` | Set by GitHub: HTML report, no browser sandbox |
| `ONNXRUNTIME_NODE_INSTALL=skip` | `npm ci` on Linux | Skips a CUDA download that only the tests' model runtime would make |

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the smoke test, commit rules and the protected intro.

## Deploy

The build is a static site. The live site runs on Cloudflare Workers static files (worker `nikshith-geotrace`). The owner publishes it by hand:

```bash
npx wrangler@4 login   # once per computer
npm run deploy         # builds, prepares .cloudflare/ and publishes
```

`npm run deploy` stamps the deployment with the commit (`npx wrangler@4 deployments list --name nikshith-geotrace` shows `commit <hash>`). Every screen has its own address (`/dashboard`, `/map`, `/guides/pm25`, ...); the Worker answers any other path with the app's not-found screen and status **404**, and `/api/*` and missing files with a plain 404. `public/sitemap.xml` and `public/robots.txt` list the screens. The app needs no keys or secrets (the map is three-globe with keyless Esri tiles); if one is ever needed it goes in with `npx wrangler@4 secret put`, never in the code.

`cloudflare/prepare.mjs` writes the security and cache headers and splits the 25.6 MiB model runtime, because Cloudflare refuses files over 25 MiB. `cloudflare/worker.js` joins the parts again and answers 404 for missing files. See [cloudflare/README.md](../cloudflare/README.md), which also covers rollback.

To run it in Docker, build first; the image only copies `dist/`:

```bash
npm run build
docker build -t geotrace .
docker run --rm -p 8080:8080 geotrace   # http://localhost:8080
```

[docs/deploy.md](deploy.md) also covers GitHub Pages under `/GeoTrace-AI/` (`BASE_PATH=/GeoTrace-AI/ npm run build`), the optional nginx container (`Dockerfile`, `deploy/nginx.conf`, which also sends the security headers Pages cannot), sizes, limits and rollback. Nothing is deployed automatically.
