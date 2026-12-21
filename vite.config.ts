import path from 'path';
import { createHash } from 'crypto';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_PATHS } from './cloudflare/routes.js';

// Content Security Policy for the production build (see docs/security.md). Only the services the app calls are
// allowed; the one inline script in index.html (the theme before first paint) is allowed by its hash.
const CONNECT = [
  'https://air-quality-api.open-meteo.com', 'https://geocoding-api.open-meteo.com', 'https://nominatim.openstreetmap.org',
  'https://overpass-api.de', 'https://overpass.private.coffee', 'https://overpass.kumi.systems', 'https://server.arcgisonline.com',
];
const GLOBE_STYLES = [
  "'sha256-9xjtvxMT1ApHlgn9ohbh2FNfvK5Tqtzy94BjfXBeMSY='", // .float-tooltip-kap
  "'sha256-yfc2FhpkFR0EAy3T+zDsaAFGXSP9B3ELNvaJKDzNhkk='", // .scene-nav-info
  "'sha256-GRFgt45UbKYCV14/Fqy6H9EB3zlAwSnH4xbsYt03Q6M='", // .scene-container .clickable
  "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='", // the empty <style> style-inject adds before its text (seen on touch devices)
];
export function csp(inlineScripts: string[]): string {
  const hashes = inlineScripts.map(s => `'sha256-${createHash('sha256').update(s).digest('base64')}'`);
  return [
    "default-src 'self'",
    // blob: the on-device model runtime starts its helper from a blob URL
    `script-src 'self' 'wasm-unsafe-eval' blob: ${hashes.join(' ')}`.trim(),
    // React and the charts set styles through the DOM (not governed by CSP), so no 'unsafe-inline'. The globe's three
    // libraries inject one small <style> each (float-tooltip, three-render-objects); they are allowed by hash. A
    // dependency update that changes them fails the smoke and end-to-end tests with a CSP violation on /map.
    `style-src 'self' ${GLOBE_STYLES.join(' ')}`,
    "img-src 'self' data: blob: https://server.arcgisonline.com",
    `connect-src 'self' data: blob: ${CONNECT.join(' ')}`,
    "font-src 'self' data:",
    "media-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
const contentSecurityPolicy = (): Plugin => ({
  name: 'geotrace-csp',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
      return html.replace('<meta charset="UTF-8">', `<meta charset="UTF-8">\n    <meta http-equiv="Content-Security-Policy" content="${csp(inline)}">`);
    },
  },
});

const DAY = 24 * 60 * 60;

export default defineConfig({
  // Where the site is served from: '/' locally, '/GeoTrace-AI/' on GitHub Pages (see docs/deploy.md). Every asset
  // URL, the service worker and its scope follow it; the manifest's start_url, scope and id are relative to it.
  base: process.env.BASE_PATH || '/',
  server: { port: 3000, host: '0.0.0.0' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // a new version waits until the person chooses to reload
      injectRegister: false,  // registered by components/PwaPrompts.tsx after the intro, never during it
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'GeoTrace: live air quality',
        short_name: 'GeoTrace',
        description: 'Live air quality for any place on Earth, with forecasts, 30-day history, a photo haze check and plain health guidance.',
        id: './',
        start_url: './dashboard',
        scope: './',
        display: 'standalone',
        background_color: '#111317',
        theme_color: '#111317',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app shell, fonts, icons, globe textures, the intro poster, the chat model with its note vectors and
        // the runtime the models need. Not the photo model (cached when first used) or the welcome video (kept in
        // its own cache, see below).
        globPatterns: ['**/*.{html,js,mjs,css,woff2,png,svg,wasm}', 'img/*', 'video/temelin.jpg', 'models/minilm/**/*', 'models/note-vectors.json'],
        globIgnores: ['models/dinov2-small/**'],
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024, // the model runtime is 27 MB
        navigateFallback: 'index.html',
        // Only the app's own screens get the cached page; any other address goes to the network, so it gets the
        // Worker's real 404 status (not a cached 200), also for people who have visited before.
        navigateFallbackAllowlist: APP_PATHS.map((p) => new RegExp(`^${p === '/' ? '/' : p + '/?'}$`)),
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          { // Satellite tiles: recently viewed ones only, a small and short-lived cache as normal browser caching.
            urlPattern: ({ url }) => url.origin === 'https://server.arcgisonline.com' && url.pathname.includes('/tile/'),
            handler: 'CacheFirst',
            options: { cacheName: 'esri-tiles', expiration: { maxEntries: 400, maxAgeSeconds: 7 * DAY, purgeOnQuotaError: true }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://server.arcgisonline.com' && url.pathname.endsWith('/export'),
            handler: 'CacheFirst',
            options: { cacheName: 'esri-pictures', expiration: { maxEntries: 30, maxAgeSeconds: 7 * DAY, purgeOnQuotaError: true }, cacheableResponse: { statuses: [0, 200] } },
          },
          { // The welcome video (1.6 to 1.8 MB): components/PwaPrompts.tsx stores the whole file once, then the player's
            // range requests are answered from it, so the welcome screen plays it offline too. Online and not yet
            // stored, the request goes to the network exactly as before (a partial 206 answer is never stored).
            urlPattern: ({ url }) => /\/video\/temelin\.(webm|mov)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'intro-video', rangeRequests: true, cacheableResponse: { statuses: [200] } },
          },
          { // The photo model (24 MB): kept after its first use, so the photo check then works offline.
            urlPattern: ({ url }) => url.pathname.includes('/models/dinov2-small/') || url.pathname.endsWith('/models/haze-head.json'),
            handler: 'CacheFirst',
            options: { cacheName: 'photo-model', expiration: { maxEntries: 10 } },
          },
        ],
      },
    }),
    contentSecurityPolicy(),
  ],
  // transformers.js loads its WASM runtime from the bundle (see services/runtime.ts).
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 60000,
    // Logic files only (services and the Worker); screens are covered by the end-to-end tests.
    coverage: { provider: 'v8', include: ['services/**', 'cloudflare/*.js'], reporter: ['text-summary', 'json-summary'] },
  },
});
