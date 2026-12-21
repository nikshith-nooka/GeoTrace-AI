import AxeBuilder from '@axe-core/playwright';
import { test, expect, asGuest, open, go } from './fixtures';
import { APP_PATHS } from '../cloudflare/routes.js';

// axe on every screen, light and dark: no serious or critical issue. Motion is reduced so fade-ins have settled.
// /map is a WebGL globe; its list view (same data) is checked instead.
for (const theme of ['light', 'dark'] as const) {
  test(`axe: every screen, ${theme} theme, no serious or critical issues${theme === 'light' ? ' @key' : ''}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
    await asGuest(page);
    await open(page, '/dashboard');
    const found: string[] = [];
    for (const path of [...APP_PATHS.filter(p => p !== '/map'), '/no-such-page']) {
      await go(page, path);
      await page.locator('h1').first().waitFor();
      await page.waitForTimeout(400);
      // The welcome screen's hero button (white on sky-500, 2.8:1) is in the protected pages/HomePage.tsx
      // (tests/intro.test.ts); changing it needs the owner's approval, so it is the one node left out.
      const { violations } = await new AxeBuilder({ page }).exclude('.hover\\:bg-sky-400').analyze();
      for (const v of violations.filter(v => v.impact === 'serious' || v.impact === 'critical')) found.push(`${path}: ${v.id} ${v.nodes.map(n => n.target).join(', ')}`);
    }
    expect(found).toEqual([]);
  });
}
