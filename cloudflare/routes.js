// The app's screens. Any other path that is not a file answers 404 (with the app's not-found page).
// Same list as services/pages.ts and public/sitemap.xml; tests/routes.test.ts fails if they differ.
export const APP_PATHS = [
  '/', '/setup', '/dashboard', '/map', '/search', '/saved', '/data', '/rankings', '/compare',
  '/guides', '/guides/pm25', '/guides/pm10', '/guides/o3', '/guides/no2', '/guides/so2', '/guides/co',
  '/photo', '/ask', '/profile', '/settings', '/about', '/more', '/your-data',
];

/** Is this path one of the screens? A trailing slash is allowed. */
export const isAppPath = path => APP_PATHS.includes(path.length > 1 ? path.replace(/\/+$/, '') : path);
