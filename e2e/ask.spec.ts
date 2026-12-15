import { test, expect, asGuest, open } from './fixtures';

const MODERATE = 'Moderate (51 to 100) is acceptable for most people.';
const NOT_SURE = 'Sorry, that is outside what I know.';

test('Ask: an AQI value gets its band note, an off-topic question is declined, a place gets live numbers @key', async ({ page }) => {
  const model: string[] = [];
  page.on('response', r => { if (r.url().includes('/models/minilm/') && r.ok()) model.push(r.url()); });
  await asGuest(page);
  await open(page, '/ask');
  const log = page.getByRole('log', { name: 'Conversation' });
  const box = page.getByLabel('Your question');
  const answers = log.locator('p').filter({ hasText: 'GeoTrace:' });

  await box.fill('what does an aqi of 60 mean');
  await box.press('Enter');
  await expect(answers.nth(0)).toContainText(MODERATE);

  // Answered by the on-device sentence model, which loads on first use.
  await box.fill('what is the capital of France');
  await box.press('Enter');
  await expect(answers.nth(1)).toContainText(NOT_SURE, { timeout: 60_000 });
  expect(model.some(u => u.endsWith('.onnx')), 'the sentence model was loaded from this site').toBe(true);

  await box.fill('Is it safe to run in Porto?');
  await box.press('Enter');
  await expect(answers.nth(2)).toContainText('Right now in Porto, Portugal the US AQI is 148 (Unhealthy for Sensitive Groups).');
  await expect(answers.nth(2)).toContainText('Open-Meteo');
});
