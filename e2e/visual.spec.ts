import { test, expect, asGuest, open } from './fixtures';

// Visual regression on four screens that hold no live numbers, light and dark. Baselines are Linux (CI) screenshots
// in e2e/visual.spec.ts-snapshots/. After a deliberate change, refresh them in the Playwright Docker image:
//   docker run --rm -v "$PWD:/w" -w /w mcr.microsoft.com/playwright:v1.66.0-noble sh -c "npm ci && npx playwright test e2e/visual.spec.ts --project=desktop --update-snapshots"
test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'desktop Chrome only');
test.skip(process.platform !== 'linux', 'baselines are Linux screenshots');

for (const [path, name] of [['/guides/pm25', 'guide'], ['/about', 'about'], ['/settings', 'settings'], ['/your-data', 'your-data']]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`visual: ${path} (${theme})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
      await asGuest(page);
      await open(page, path);
      await page.locator('h1').first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500);
      await expect(page).toHaveScreenshot(`${name}-${theme}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.01 });
    });
  }
}
