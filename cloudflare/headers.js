// Security headers on every response of the live site (prepare.mjs writes them; worker.js adds them to its own answers).
// COEP is left out: it would block the Esri satellite pictures, which are cross-origin.
export const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "frame-ancestors 'none'",
  // Location only for "Use my location" / "Near me"; the app uses no camera, microphone, payment or USB.
  'Permissions-Policy': 'camera=(), geolocation=(self), microphone=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
