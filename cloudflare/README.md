# Publishing to Cloudflare

The live site is https://geotrace.nikshith.cv, a Cloudflare Workers static site named `nikshith-geotrace`.

```bash
npm install
npx wrangler@4 login     # once per computer, opens the browser
npm run deploy
```

`deploy` builds the app, prepares `.cloudflare/` and publishes it with the message `commit <hash>`. Pushing to GitHub does not publish anything.
To look before publishing, run `npm run build`, `node cloudflare/prepare.mjs`, then `npx wrangler@4 dev --config .cloudflare/wrangler.json`.

| File | What it does |
|---|---|
| `prepare.mjs` | Copies `dist/`, splits files Cloudflare would refuse (over 25 MiB), writes the security and cache headers and the Wrangler settings |
| `worker.js` | Joins the split files again when a browser asks for one. Answers a plain 404 for `/api/*` and missing files, the app's page for the screens in `routes.js`, and the app's not-found page with status 404 for any other address. Files that exist are served by Cloudflare without it |
| `routes.js` | The screens' paths (same list as `services/pages.ts` and `public/sitemap.xml`, checked by `tests/routes.test.ts`) |

**Domain:** the `geotrace` DNS record must be set to **Proxied** in Cloudflare; the site is attached to `geotrace.nikshith.cv/*`.

**Undo a bad release:** `npx wrangler@4 rollback --name nikshith-geotrace`.
