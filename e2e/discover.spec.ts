import { test, expect, asGuest, open, go } from './fixtures';
import { dotCities } from '../data/cities';

test.describe('rankings', () => {
  // A position in Sydney; the browser asks nothing until the page calls for it.
  test.use({ geolocation: { latitude: -33.87, longitude: 151.21 }, permissions: ['geolocation'] });

  test('filter by region, and "Near me" asks for the location only when pressed @key', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __geoCalls: number };
      w.__geoCalls = 0;
      const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      navigator.geolocation.getCurrentPosition = (...a: Parameters<typeof real>) => { w.__geoCalls++; real(...a); };
    });
    await asGuest(page);
    await open(page, '/rankings');
    const status = page.getByRole('status').filter({ hasText: 'cities ranked' });
    await expect(status).toContainText(`${dotCities.length} cities ranked in the whole world`);

    await page.getByLabel('Region').selectOption('Europe');
    const europe = dotCities.filter(c => c.region === 'Europe');
    await expect(status).toContainText(`${europe.length} cities ranked in Europe`);
    const cities = page.getByRole('table', { name: /Cleanest cities now, Europe/ }).getByRole('row');
    await expect(cities.filter({ hasText: 'London' })).toHaveCount(1);
    await expect(cities.filter({ hasText: 'New Delhi' })).toHaveCount(0);
    for (const name of await cities.locator('td:nth-child(2) a').allTextContents()) expect(europe.map(c => c.name)).toContain(name);

    expect(await page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls)).toBe(0);
    await page.getByRole('button', { name: 'Near me' }).click();
    await expect(status).toContainText('10 cities ranked, from the 10 tracked cities nearest you');
    expect(await page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls)).toBe(1);
    const near = page.getByRole('table', { name: /Cleanest cities now/ }).getByRole('row').filter({ hasText: 'Sydney' });
    await expect(near).toContainText(/km away/);
    await expect(page.getByRole('button', { name: 'Stop using my location', pressed: true })).toBeVisible();
  });
});

test.describe('compare', () => {
  test.beforeEach(async ({ page }) => {
    // Capture what "Share this comparison" hands to the clipboard or the share sheet.
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: string[] };
      w.__shared = [];
      Clipboard.prototype.writeText = async (t: string) => { w.__shared.push(t); };
      (navigator as { share?: unknown }).share = async (d: ShareData) => { w.__shared.push(d.url!); };
    });
  });

  test('compare three places, then the share link reopens the same comparison @key', async ({ page, context }) => {
    await asGuest(page);
    await open(page, '/compare');
    const search = page.getByRole('combobox', { name: 'Search for a place' });
    await search.fill('Porto');
    await page.getByRole('option', { name: /Porto, Portugal/ }).click();
    await search.fill('Hobart');
    await page.getByRole('option', { name: /Hobart, Tasmania, Australia/ }).click();
    await page.getByRole('button', { name: 'New Delhi' }).click(); // the home place, offered under "Your places"

    const chips = page.getByLabel('Places in the comparison');
    await expect(chips).toHaveText(/Porto, Portugal.*Hobart, Tasmania, Australia.*New Delhi/);
    const now = page.locator('section[aria-labelledby="c-now"]');
    await expect(now.getByRole('row').filter({ hasText: 'Porto' })).toContainText('148');
    await expect(now.getByRole('row').filter({ hasText: 'Hobart' })).toContainText('73');
    await expect(page.locator('section[aria-labelledby="c-poll"]').getByRole('columnheader')).toHaveText(['Pollutant', 'Porto', 'Hobart', 'New Delhi', 'WHO guideline']);

    await page.getByRole('button', { name: 'Share this comparison' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: string[] }).__shared.length)).toBe(1);
    const link = await page.evaluate(() => (window as unknown as { __shared: string[] }).__shared[0]);
    expect(link).toMatch(/#\/compare\?p=41\.1496%2C-8\.6110%2CPorto/);
    expect(link).not.toMatch(/guest|session|profile/);

    const other = await context.newPage();
    await other.goto(link);
    await other.locator('[class*="z-[100]"]').waitFor({ state: 'detached', timeout: 15_000 });
    await expect(other.getByLabel('Places in the comparison')).toHaveText(/Porto, Portugal.*Hobart, Tasmania, Australia.*New Delhi/);
    await expect(other.locator('section[aria-labelledby="c-now"]').getByRole('row').filter({ hasText: 'Hobart' })).toContainText('73');
  });

  test('a script tag in a shared link is shown as plain text, never run', async ({ page }) => {
    await open(page, `/compare?p=${encodeURIComponent('28.6100,77.2100,<script>alert(1)</script>')}&p=${encodeURIComponent('-33.8688,151.2093,<img src=x onerror=alert(2)>Sydney')}`);
    const chips = page.getByLabel('Places in the comparison');
    await expect(chips).toContainText('scriptalert(1)/script');
    await expect(chips).toContainText('img src=x onerror=alert(2)Sydney');
    await expect(page.locator('#root script, #root img[src="x"]')).toHaveCount(0);
    await expect(page.locator('section[aria-labelledby="c-now"]').getByRole('row')).toHaveCount(3);
    // The fixture's guard fails the test if an alert dialog opened.
  });
});

test('pollutant guides, and the links from pollutant names in a reading', async ({ page }) => {
  await asGuest(page);
  await open(page, '/guides');
  await expect(page.getByRole('listitem')).toHaveCount(6);
  await page.getByRole('link', { name: /Ground-level ozone/ }).click();
  await expect(page).toHaveURL(/#\/guides\/o3$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ground-level ozone (O₃)');
  for (const h of ['Where it comes from', 'What it does to health', 'How to breathe less of it', 'Guideline', 'Sources and further reading']) {
    await expect(page.getByRole('heading', { name: h })).toBeVisible();
  }
  const sources = page.locator('a[target="_blank"]');
  expect(await sources.count()).toBeGreaterThan(0);
  for (const a of await sources.all()) {
    await expect(a).toHaveAttribute('rel', /noopener/);
    await expect(a).toHaveAttribute('href', /^https:\/\//);
  }

  await go(page, '/guides/nope');
  await expect(page.getByRole('alert')).toHaveText('There is no guide called “nope”. Here are all six.');

  // From a reading: the pollutant names link to their guide.
  await go(page, '/dashboard');
  await page.locator('section[aria-labelledby="poll-h"]').getByRole('link', { name: 'PM2.5', exact: true }).click();
  await expect(page).toHaveURL(/#\/guides\/pm25$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fine particles (PM2.5)');
});
