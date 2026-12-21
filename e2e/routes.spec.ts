import { test, expect, asGuest, open, go } from './fixtures';

// Deep links open their own screen with its own title; anything else shows the not-found screen.
// (vite preview answers 200 for every address: the 404 status is checked on the live Worker with curl.)
const screens: [string, string][] = [
  ['/dashboard', 'Dashboard · GeoTrace'],
  ['/rankings', 'Rankings · GeoTrace'],
  ['/guides/pm25', 'PM2.5 guide · GeoTrace'],
  ['/your-data', 'Your data · GeoTrace'],
  ['/about', 'About and sources · GeoTrace'],
];

for (const [path, title] of screens) {
  test(`deep link ${path} opens its own screen, also after a reload`, async ({ page }) => {
    await asGuest(page);
    await open(page, path);
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole('heading', { name: "There's nothing on this page" })).toHaveCount(0);
    await page.reload();
    await page.locator('[class*="z-[100]"]').waitFor({ state: 'detached', timeout: 15_000 });
    await expect(page).toHaveTitle(title);
  });
}

for (const path of ['/admin', '/login', '/signin', '/no-such-page', '/guides/xyz']) {
  test(`${path} is not a screen`, async ({ page }) => {
    await open(page, path);
    await expect(page).toHaveTitle('Page not found · GeoTrace');
    await expect(page.getByRole('heading', { name: "There's nothing on this page" })).toBeVisible();
  });
}

test('an old /#/ link opens the same screen at its real address', async ({ page }) => {
  await asGuest(page);
  await open(page, '/#/rankings');
  await expect(page).toHaveURL(/\/rankings$/);
  await expect(page).toHaveTitle('Rankings · GeoTrace');
});

test('menu links change the address @key', async ({ page, isMobile }) => {
  await asGuest(page);
  await open(page, '/dashboard');
  if (isMobile) await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).click();
  const link = page.getByRole('link', { name: 'Your data' }).filter({ visible: true }).first();
  if (isMobile) { await link.focus(); await page.keyboard.press('Enter'); } else await link.click(); // on phones the tab bar covers the end of the list
  await expect(page).toHaveURL(/\/your-data$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Your data' })).toBeVisible();
  await go(page, '/settings');
  await expect(page).toHaveTitle('Settings · GeoTrace');
});

test('no screen is wider than a 320 px phone (Galaxy S9+)', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 320, height: 658 });
  await asGuest(page);
  await open(page, '/dashboard');
  const wide: string[] = [];
  for (const path of ['/dashboard', '/search', '/saved', '/data', '/rankings', '/compare', '/guides', '/guides/pm25', '/photo', '/ask', '/profile', '/settings', '/about', '/more', '/your-data']) {
    await go(page, path);
    await page.locator('h1').first().waitFor();
    await page.waitForTimeout(800);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 1) wide.push(`${path}: ${over}px`);
  }
  expect(wide).toEqual([]);
});
