/** @type {import('tailwindcss').Config} */
// Ledger theme, GeoTrace accent. Colours point at the CSS variables in index.css, so one class works in the light and the dark theme.
// The intro and welcome screen (IntroSplash, HomePage, Navbar) keep their original Tailwind palette classes.
const v = name => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './*.tsx', './components/**/*.tsx', './pages/**/*.tsx'],
  theme: {
    extend: {
      colors: {
        canvas: v('canvas'),
        surface: v('surface'),
        sunken: v('sunken'),
        ink: v('ink'),
        muted: v('muted'),
        line: v('line'),
        brand: v('brand'),
        'on-brand': v('on-brand'),
        danger: v('danger'),
        success: v('success'),
      },
      fontFamily: {
        display: ['"IBM Plex Sans Variable"', '"IBM Plex Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        body: ['"IBM Plex Sans Variable"', '"IBM Plex Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: { card: '8px' }, // Ledger: square-ish; full rounding only for icons, dots and avatars
      transitionTimingFunction: { out: 'cubic-bezier(0.23, 1, 0.32, 1)', drawer: 'cubic-bezier(0.32, 0.72, 0, 1)' },
      boxShadow: {
        lift: '0 1px 2px rgb(var(--shadow) / 0.06), 0 8px 24px -8px rgb(var(--shadow) / 0.18)',
        float: '0 2px 6px rgb(var(--shadow) / 0.08), 0 24px 48px -12px rgb(var(--shadow) / 0.32)',
      },
    },
  },
  plugins: [],
};
