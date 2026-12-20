// Shared set-up for the end-to-end tests. Every test gets:
//  - the seven public services answered by scripts/stubs.mjs (never the real ones), with `net.air` to change the
//    air answer and `net.offline` to make those services unreachable on purpose;
//  - a guard that fails the test on any console error, uncaught page error, CSP violation, dialog, failed
//    same-origin request or HTTP error. Only third-party failures while `net.offline` is set are allowed.
import { test as base, expect, type Page } from '@playwright/test';
import { AIR, STUBBED, stub, zeroed } from '../scripts/stubs.mjs';

export { expect, AIR, zeroed };
export type { Page };
export type Place = { name: string; lat: number; lng: number };
export const DELHI: Place = { name: 'New Delhi', lat: 28.61, lng: 77.21 };

type Net = { air?: (lat: number) => string; offline: boolean };

export const test = base.extend<{ net: Net; problems: string[] }>({
  net: [async ({ context }, use) => {
    const net: Net = { offline: false };
    await context.route(url => STUBBED.includes(url.host), async route => {
      const req = route.request();
      if (net.offline) return route.abort('internetdisconnected');
      const { type, body } = stub(req.url(), req.postData() ?? '', net.air ? { air: net.air } : {});
      await route.fulfill({ status: 200, contentType: type, body, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    await use(net);
  }, { auto: true }],

  problems: [async ({ context, net, baseURL }, use) => {
    const problems: string[] = [];
    const origin = new URL(baseURL!).origin;
    const thirdParty = (url: string) => { try { return new URL(url).origin !== origin; } catch { return false; } };
    const report = (what: string, url = '') => { if (!(net.offline && thirdParty(url))) problems.push(`${what}${url ? ` (${url})` : ''}`); };
    await context.addInitScript(() => addEventListener('securitypolicyviolation', e => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`)));
    context.on('console', m => { if (m.type() === 'error' || m.type() === 'assert') report(`console.${m.type()}: ${m.text()}`, m.location().url); });
    context.on('weberror', e => report(`page error: ${e.error().message}`));
    context.on('dialog', d => { report(`unexpected dialog: ${d.message()}`); d.dismiss().catch(() => {}); });
    context.on('requestfailed', r => { const t = r.failure()?.errorText ?? ''; if (!/ERR_ABORTED/.test(t)) report(`request failed: ${t}`, r.url()); });
    context.on('response', r => { if (r.status() >= 400) report(`HTTP ${r.status()}`, r.url()); });
    await use(problems);
    expect([...new Set(problems)], 'console errors, page errors, CSP violations or failed loads').toEqual([]);
  }, { auto: true }],
});

/**
 * Starts this tab as a guest with a home place (once per tab, so a reload keeps whatever the test changed).
 * `profile` adds settings such as `{ theme: 'dark' }`.
 */
export async function asGuest(page: Page, home: Place = DELHI, profile: Record<string, unknown> = {}) {
  await page.addInitScript(([p]) => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    localStorage.setItem('geotrace_profile_v1:guest', p);
  }, [JSON.stringify({ homeCity: home, setup: 'done', ...profile })]);
}

const splash = (page: Page) => page.locator('[class*="z-[100]"]');

/** Loads the app at a route (`/dashboard`) and waits out the 4.5 s intro. Later routes: use `go`. */
export async function open(page: Page, route: string) {
  await page.goto(route.replace(/^\//, ''));
  await splash(page).waitFor({ state: 'detached', timeout: 15_000 });
}

/** Moves to another route in the same page load (no intro). */
export async function go(page: Page, route: string) {
  const url = new URL(route.replace(/^\//, ''), new URL(process.env.BASE_PATH || '/', page.url())).href;
  await page.evaluate(u => { history.pushState(null, '', u); dispatchEvent(new PopStateEvent('popstate')); }, url);
}
