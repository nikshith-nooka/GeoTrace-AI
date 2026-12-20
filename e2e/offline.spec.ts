import { spawn, type ChildProcess } from 'node:child_process';
import { test, expect, asGuest, open, go, type Page } from './fixtures';

// Offline for real: these tests start their own `vite preview` of the build, visit once so the service worker
// installs, then stop that server, so nothing but the service worker and the browser's storage can answer.
const PORT = 4174;
const BASE = process.env.BASE_PATH || '/';
test.use({ serviceWorkers: 'allow', baseURL: `http://localhost:${PORT}${BASE}` });
test.describe.configure({ mode: 'serial' }); // one server port

let server: ChildProcess | null = null;
test.beforeEach(async () => {
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { detached: true, stdio: 'ignore', env: process.env });
  for (let i = 0; i < 60; i++) {
    if (await fetch(`http://localhost:${PORT}${BASE}`).then(r => r.ok, () => false)) return;
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('preview server did not start');
});
const stopServer = async () => {
  if (server?.pid) { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone */ } }
  server = null;
  for (let i = 0; i < 40 && await fetch(`http://localhost:${PORT}${BASE}`).then(() => true, () => false); i++) await new Promise(r => setTimeout(r, 250));
};
test.afterEach(stopServer);

/** Waits until the service worker has installed (the whole app precached) and controls this page. */
async function installed(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.locator('[class*="z-[100]"]').waitFor({ state: 'detached', timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

test('after a first visit, an offline reload shows the dashboard with the last data and its age', async ({ page, context, net }) => {
  await asGuest(page);
  await open(page, '/dashboard');
  await expect(page.locator('section[aria-labelledby="now-h"]').getByLabel('US AQI 148')).toBeVisible();
  await installed(page);

  // Make the saved answers two hours old, as if the device had been put away since.
  await page.evaluate(() => new Promise<void>((ok, fail) => {
    const r = indexedDB.open('geotrace');
    r.onerror = () => fail(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('http', 'readwrite'), store = tx.objectStore('http');
      store.openCursor().onsuccess = e => {
        const c = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (c) { c.update({ ...c.value, at: c.value.at - 2 * 3600_000 }); c.continue(); }
      };
      tx.oncomplete = () => { r.result.close(); ok(); };
    };
  }));

  await stopServer();
  net.offline = true;
  await context.setOffline(true);
  await page.reload();
  await page.locator('[class*="z-[100]"]').waitFor({ state: 'detached', timeout: 15_000 });
  await expect(page).toHaveURL(/\/dashboard$/);
  const now = page.locator('section[aria-labelledby="now-h"]');
  await expect(now.getByRole('heading', { name: 'New Delhi' })).toBeVisible();
  await expect(now.getByLabel('US AQI 148')).toBeVisible();
  await expect(now.getByRole('status').filter({ hasText: 'Updated' })).toContainText('Updated 2 h ago. You seem to be offline, so these are the last saved numbers.');
  // The 50-city values were never fetched on that visit, so none are made up: the page says so.
  await go(page, '/rankings');
  await expect(page.getByText('The live city values could not be loaded. Check your connection and try again.')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('offline, the welcome screen still plays its video after the unchanged 4.5 s intro', async ({ page, net }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __splash: { shown?: number; gone?: number } };
    w.__splash = {};
    new MutationObserver(() => {
      const el = document.querySelector('[class*="z-[100]"]');
      if (el && w.__splash.shown == null) w.__splash.shown = performance.now();
      if (!el && w.__splash.shown != null && w.__splash.gone == null) w.__splash.gone = performance.now();
    }).observe(document, { childList: true, subtree: true });
  });
  await asGuest(page);
  await open(page, '/dashboard');
  await installed(page);
  // The app keeps the whole video file the first time the service worker is ready.
  await expect.poll(() => page.evaluate(() => caches.open('intro-video').then(c => c.keys()).then(k => k.map(r => new URL(r.url).pathname))), { timeout: 30_000 })
    .toEqual([expect.stringMatching(/\/video\/temelin\.webm$/)]);

  await stopServer(); // the server is gone; only the service worker can answer
  net.offline = true;
  await go(page, '/');
  await page.reload();
  await expect(page.locator('.intro-legacy > [class*="z-[100]"] h1')).toHaveText('GEOTRACE AI');
  const video = page.locator('.intro-legacy video');
  await expect(video).toBeAttached({ timeout: 10_000 });
  const t = await page.evaluate(() => (window as unknown as { __splash: { shown: number; gone: number } }).__splash);
  expect(t.gone - t.shown, `splash shown for ${Math.round(t.gone - t.shown)} ms`).toBeGreaterThan(4300);
  expect(t.gone - t.shown).toBeLessThan(4900);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => ({ playing: !v.paused && v.readyState >= 3 && v.currentTime > 0.5, src: v.currentSrc.replace(/^.*\//, '') })), { timeout: 15_000 })
    .toEqual({ playing: true, src: 'temelin.webm' });
});

test('a returning visitor still gets unknown addresses from the server (so its 404 status), app screens from the cache', async ({ page }) => {
  await asGuest(page);
  await open(page, '/dashboard');
  await installed(page);
  const unknown = await page.goto(`${BASE}no-such-page`.replace('//', '/'));
  expect(unknown?.fromServiceWorker()).toBe(false);
  const screen = await page.goto(`${BASE}map`.replace('//', '/'));
  expect(screen?.fromServiceWorker()).toBe(true);
});
