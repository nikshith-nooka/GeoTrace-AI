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

`frame-ancestors` cannot be set from a meta tag. A host that serves the site should send it as a header (`frame-ancestors 'none'`), together with the same policy.

**Checked** on the production build (Chrome, 15 December 2026) with a `securitypolicyviolation` listener: zero violations on the intro, welcome page, dashboard, map with satellite tiles, search, saved places, rankings, compare, data and trends, guides, photo check (online and offline) and chat (online and offline).

If you add a service, add its origin to `CONNECT` in `vite.config.ts`. If you change the inline script in `index.html`, the hash updates on the next build.

## Offline storage

- The service worker precaches the app shell, fonts, icons, the welcome poster and the chat model. The photo model is cached the first time it is used. Esri tiles are cached up to 400 tiles for 7 days, satellite pictures up to 30.
- Air answers are kept in IndexedDB (`geotrace` database, `http` table) with their time, and shown with their age when offline.
- Nothing personal is sent anywhere: accounts, places and settings stay in this browser.
