// One list of screens: services/pages.ts (titles), cloudflare/routes.js (the Worker) and public/sitemap.xml.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAGES, pageOf, titleOf } from '../services/pages';
import { APP_PATHS, isAppPath } from '../cloudflare/routes.js';

const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const sitemap = [...readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8').matchAll(/<loc>https:\/\/geotrace\.nikshith\.cv(\/[^<]*)<\/loc>/g)].map(m => m[1]);

describe('routes', () => {
  it('the Worker, the sitemap and the titles list the same screens', () => {
    expect([...APP_PATHS].sort()).toEqual(Object.keys(PAGES).sort());
    expect([...sitemap].sort()).toEqual(Object.keys(PAGES).sort());
  });
  it('every screen has a route in the app, a title and a description', () => {
    for (const [path, p] of Object.entries(PAGES)) {
      const route = path.startsWith('/guides/') ? '/guides/:id' : path;
      expect(app, path).toContain(`<Route path="${route}"`);
      expect(p.title.length, path).toBeGreaterThan(2);
      expect(p.description.length, path).toBeGreaterThan(20);
    }
  });
  it('anything else is not a screen, including old sign-in and admin pages', () => {
    for (const path of ['/admin', '/login', '/signin', '/signup', '/explore', '/no-such-page', '/guides/xyz', '/about/x', '/api/x']) {
      expect(isAppPath(path), path).toBe(false);
      expect(pageOf(path), path).toBeNull();
    }
  });
  it('a trailing slash opens the same screen', () => {
    expect(isAppPath('/map/')).toBe(true);
    expect(pageOf('/guides/pm25/')).toBe('/guides/pm25');
  });
  it('tab titles', () => {
    expect(titleOf('/')).toBe('GeoTrace: live air quality on a globe');
    expect(titleOf('/your-data')).toBe('Your data · GeoTrace');
    expect(titleOf('/admin')).toBe('Page not found · GeoTrace');
  });
});

describe('live security headers', () => {
  it('include the ones ZAP checks for (Permissions-Policy, CORP, COOP) besides HSTS, nosniff, referrer and frame-ancestors', async () => {
    const { HEADERS } = await import('../cloudflare/headers.js');
    for (const h of ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'Cross-Origin-Resource-Policy', 'Cross-Origin-Opener-Policy']) expect(HEADERS, h).toHaveProperty(h);
    expect(HEADERS['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(HEADERS['Permissions-Policy']).toContain('geolocation=(self)'); // "Near me" and "Use my location" need it
  });
});
