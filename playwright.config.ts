import { defineConfig, devices } from '@playwright/test';

// End-to-end tests (e2e/) against the production build served by `vite preview`. Every public service is answered
// by scripts/stubs.mjs, so the tests never depend on live data. BASE_PATH, as in the build, serves it under a
// sub-path. Run: npm run e2e (builds first).
const CI = !!process.env.CI;
const PORT = 4173;
const BASE = process.env.BASE_PATH || '/';

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  retries: 0, // a flaky test is a failing test
  workers: CI ? 2 : 4,
  forbidOnly: CI,
  reporter: CI ? [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'junit/e2e.xml' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}${BASE}`,
    serviceWorkers: 'block', // only the offline journeys use the service worker (they run their own server)
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    // The key journeys (tagged @key) again on a phone.
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@key/ },
    // The key journeys in Firefox and WebKit too. Run only when asked (CI installs those browsers): BROWSERS=all.
    ...(process.env.BROWSERS === 'all' ? [
      { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grep: /@key/ },
      { name: 'webkit', use: { ...devices['iPhone 15'] }, grep: /@key/ },
    ] : []),
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE}`,
    reuseExistingServer: !CI,
    timeout: 300_000,
  },
});
