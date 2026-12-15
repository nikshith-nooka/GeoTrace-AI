import { test, expect } from './fixtures';

// The intro is protected (tests/intro.test.ts guards its files); this checks it in a real browser: it shows,
// keeps its structure, and hands off to the welcome screen after 4.5 s.

// The splash's elements and classes, without text or inline styles (the progress bar width changes every 20 ms).
const SPLASH = 'div.fixed.inset-0.bg-[#010409].flex.flex-col.items-center.justify-center.z-[100].transition-opacity.duration-1000.opacity-100(div.absolute.inset-0.pointer-events-none.overflow-hidden(div.absolute.inset-0.opacity-[0.05],div.absolute.inset-0.bg-gradient-to-t.from-[#010409].via-transparent.to-[#010409]),div.relative.z-10.flex.flex-col.items-center.text-center.px-12.max-w-lg(div.mb-16.relative(div.w-24.h-24.rounded-[2.5rem].bg-gradient-to-br.from-sky-400.to-indigo-600.flex.items-center.justify-center.shadow-[0_0_100px_rgba(56,189,248,0.3)].animate-pulse.relative.z-10(span.text-white.text-5xl.font-black),div.absolute.-inset-8.bg-sky-500/10.blur-[60px].rounded-full.animate-pulse),div.space-y-8(div.overflow-hidden(h1.text-4xl.md:text-5xl.font-black.tracking-[0.3em].text-white.uppercase.brand-font.animate-in.slide-in-from-bottom-full.duration-1000(span.text-sky-400)),div.h-6.flex.flex-col.items-center.justify-center(p.text-[10px].font-bold.tracking-[0.5em].text-sky-400/60.uppercase.animate-in.fade-in.duration-700),div.w-64.h-[2px].bg-white/5.mx-auto.relative.overflow-hidden.rounded-full.mt-10(div.h-full.bg-sky-500.shadow-[0_0_20px_#38bdf8].transition-all.duration-300.ease-out))))';

test('the intro splash shows for 4.5 s, unchanged, then the welcome screen @key', async ({ page }) => {
  // Stamp when the splash first appears and when it goes, from inside the page.
  await page.addInitScript(() => {
    const w = window as unknown as { __splash: { shown?: number; gone?: number } };
    w.__splash = {};
    new MutationObserver(() => {
      const el = document.querySelector('[class*="z-[100]"]');
      if (el && w.__splash.shown == null) w.__splash.shown = performance.now();
      if (!el && w.__splash.shown != null && w.__splash.gone == null) w.__splash.gone = performance.now();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('#/');

  const splash = page.locator('.intro-legacy > [class*="z-[100]"]');
  await expect(splash).toBeVisible();
  await expect(splash.locator('h1')).toHaveText('GEOTRACE AI');
  await expect(splash.getByText('Loading the globe...')).toBeVisible();
  const skeleton = await splash.evaluate(function shape(el: Element): string {
    const kids = [...el.children].map(c => shape(c));
    return `${el.tagName.toLowerCase()}${[...el.classList].map(c => `.${c}`).join('')}${kids.length ? `(${kids.join(',')})` : ''}`;
  });
  expect(skeleton).toBe(SPLASH);

  // The welcome screen follows: navbar, headline and the background video.
  await expect(page.locator('.intro-legacy video')).toBeAttached({ timeout: 10_000 });
  await expect(splash).toHaveCount(0);
  const t = await page.evaluate(() => (window as unknown as { __splash: { shown: number; gone: number } }).__splash);
  expect(t.gone - t.shown, `splash shown for ${Math.round(t.gone - t.shown)} ms`).toBeGreaterThan(4300);
  expect(t.gone - t.shown).toBeLessThan(4900);
  await expect(page.locator('.intro-legacy nav').first()).toBeVisible();
  await expect(page.locator('.intro-legacy video source').first()).toHaveAttribute('src', /video\/temelin\.webm$/);
});
