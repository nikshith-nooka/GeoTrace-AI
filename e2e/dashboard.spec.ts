import { test, expect, asGuest, open, AIR, zeroed } from './fixtures';

// The stubbed New Delhi answer (tests/fixtures/air-new-delhi.json): US AQI 148, PM2.5 21.2, PM10 21.8, O₃ 97,
// NO₂ 20.1, SO₂ 20.8, CO 797 µg/m³.

test('the dashboard shows the reading: AQI, its EPA colour, pollutants and the forecast @key', async ({ page }) => {
  await asGuest(page);
  await open(page, '/dashboard');

  const now = page.locator('section[aria-labelledby="now-h"]');
  await expect(now.getByRole('heading', { name: 'New Delhi' })).toBeVisible();
  await expect(now.getByLabel('US AQI 148')).toHaveText('148');
  await expect(now.getByText('Unhealthy for Sensitive Groups').first()).toBeVisible();
  // EPA orange (#ff7e00) for 101 to 150, on the badge's swatch.
  const swatch = now.locator('span[aria-hidden="true"].rounded-full').first();
  await expect(swatch).toHaveCSS('background-color', 'rgb(255, 126, 0)');

  const poll = page.locator('section[aria-labelledby="poll-h"]');
  for (const [name, value] of [['PM2.5', '21.2'], ['PM10', '21.8'], ['O₃', '97'], ['NO₂', '20.1'], ['SO₂', '20.8']]) {
    await expect(poll.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) })).toContainText(value);
  }
  await expect(poll.getByText('No data')).toHaveCount(0);

  await expect(now.getByRole('heading', { name: 'Next 24 hours' })).toBeVisible();
  const bars = now.getByRole('list', { name: 'Hourly AQI forecast for New Delhi' }).getByRole('listitem');
  expect(await bars.count()).toBeGreaterThanOrEqual(20);
  await expect(now.getByText(/Cleanest around .+ \(AQI \d+\); worst around .+ \(AQI \d+\)\./)).toBeVisible();
  await expect(now.getByText(/model estimate, not a sensor/)).toBeVisible();
});

test('an all-zero reading says the data is probably missing, with no AQI, values or advice @key', async ({ page, net }) => {
  net.air = () => zeroed(AIR.delhi);
  await asGuest(page);
  await open(page, '/dashboard');

  const now = page.locator('section[aria-labelledby="now-h"]');
  await expect(now.getByText('Data probably missing')).toBeVisible();
  await expect(now.getByLabel(/^US AQI/)).toHaveCount(0);
  await expect(now.getByText('US AQI now')).toHaveCount(0);
  await expect(now.getByText(/Good|Moderate|Unhealthy|Hazardous/)).toHaveCount(0);
  await expect(now.getByText("No forecast is shown while the model's data looks missing.")).toBeVisible();

  const poll = page.locator('section[aria-labelledby="poll-h"]');
  await expect(poll.getByText('No data')).toHaveCount(6);
  await expect(poll.locator('td', { hasText: /^0$/ })).toHaveCount(0);
  await expect(poll.getByText('No values are shown while the data is probably missing.')).toBeVisible();
  await expect(page.getByText('Not checked while the data is probably missing.')).toBeVisible();
});
