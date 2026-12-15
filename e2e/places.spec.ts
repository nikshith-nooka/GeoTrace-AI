import { test, expect, asGuest, open, go } from './fixtures';

// Search answers come from scripts/stubs.mjs: "Porto" is found by the place-name search; places north of the
// equator get the New Delhi air answer (AQI 148) and places south of it the Sydney answer (AQI 73).

test('searching for a city opens its location report @key', async ({ page }) => {
  await asGuest(page);
  await open(page, '/search');
  const box = page.getByRole('combobox', { name: 'Search for a place' });
  await box.fill('Porto');
  await page.getByRole('option', { name: /Porto, Portugal/ }).click();

  await expect(page).toHaveURL(/#\/map\?lat=41\.1496&lng=-8\.6110&name=Porto/);
  const report = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Porto, Portugal' }) });
  await expect(report.getByLabel('US AQI 148')).toBeVisible();
  await expect(report.getByRole('heading', { name: 'For you' })).toBeVisible();
  await expect(report.getByRole('row').filter({ hasText: 'PM2.5' })).toContainText('21.2');
  await expect(report.getByText('Example General Hospital')).toBeVisible();
  await expect(report.getByText('Example Riverside Park')).toBeVisible();
  // The search is remembered as a recent place.
  await go(page, '/search');
  await expect(page.getByRole('link', { name: 'Porto, Portugal' })).toBeVisible();
});

test('saved places show on the Saved page and can be compared @key', async ({ page }) => {
  await asGuest(page);
  await open(page, '/map?lat=41.1496&lng=-8.6110&name=Porto%2C%20Portugal');
  await page.getByRole('button', { name: 'Save place' }).click();
  await expect(page.getByRole('button', { name: 'Saved', pressed: true })).toBeVisible();

  await go(page, '/search');
  await page.getByRole('button', { name: 'Save Sydney' }).click();
  await expect(page.getByRole('button', { name: 'Sydney is saved. Remove it' })).toBeVisible();

  await go(page, '/saved');
  const list = page.getByRole('list').filter({ hasText: 'Porto, Portugal' }).first();
  const porto = list.getByRole('listitem').filter({ hasText: 'Porto, Portugal' });
  const sydney = list.getByRole('listitem').filter({ hasText: 'Sydney, Australia' });
  await expect(porto).toContainText('148');
  await expect(porto).toContainText('Unhealthy for Sensitive Groups');
  await expect(sydney).toContainText('73');
  await expect(sydney).toContainText('Moderate');

  await page.getByRole('button', { name: 'Compare' }).click();
  const table = page.getByRole('table', { name: 'Your saved places now and over the last 30 days' });
  await expect(table.getByRole('row').filter({ hasText: 'Porto, Portugal' })).toContainText(/148\s*Unhealthy \(Sensitive\)/);
  await expect(table.getByRole('row').filter({ hasText: 'Sydney, Australia' })).toContainText(/73\s*Moderate/);
  await expect(table.getByRole('row').filter({ hasText: 'Porto, Portugal' })).toContainText(/\d+ of \d+/);
  await expect(page.getByRole('heading', { name: 'Daily average AQI, last 30 days' })).toBeVisible();
});
