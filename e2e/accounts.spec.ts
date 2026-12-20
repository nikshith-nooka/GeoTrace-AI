import { test, expect, asGuest, open, go, type Page } from './fixtures';

/** What this site keeps in the browser: localStorage keys and the IndexedDB tables with their row counts. */
const stored = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((ok, fail) => { const r = indexedDB.open('geotrace'); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
  const count = (t: string) => new Promise<number>(ok => { const r = db.transaction(t).objectStore(t).count(); r.onsuccess = () => ok(r.result); });
  const names = [...db.objectStoreNames];
  const rows = Object.fromEntries(await Promise.all(names.map(async t => [t, await count(t)])));
  db.close();
  return { keys: Object.keys(localStorage).filter(k => k.startsWith('geotrace_')).sort(), rows };
});

test('no sign-in: save a place, see it on Your data, delete everything @key', async ({ page }) => {
  await asGuest(page);
  await open(page, '/map?lat=41.1496&lng=-8.6110&name=Porto%2C%20Portugal');
  await page.getByRole('button', { name: 'Save place' }).click();
  await expect(page.getByRole('button', { name: 'Saved', pressed: true })).toBeVisible();
  expect(Object.keys((await stored(page)).rows).sort()).toEqual(['http', 'places', 'scans']); // no accounts table

  await go(page, '/your-data');
  await expect(page).toHaveTitle('Your data · GeoTrace');
  await expect(page.getByText(/log ?in|sign ?in|password:/i)).toHaveCount(0);
  await expect(page.locator('dd', { hasText: /^1/ }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Delete all GeoTrace data in this browser' }).click();
  await page.getByRole('button', { name: 'Yes, delete everything' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Deleted' })).toBeVisible();
  await expect.poll(() => stored(page)).toEqual({ keys: [], rows: { http: 0, places: 0, scans: 0 } });
});

test('a setup screen that cannot download says so instead of going blank', async ({ page, problems }) => {
  await page.route(/SetupPage-/, r => r.abort());
  await asGuest(page);
  await open(page, '/setup');
  await expect(page.getByRole('alert')).toContainText('This screen could not be shown');
  problems.length = 0; // the failed download was the point of this test
});
