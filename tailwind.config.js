/** @type {import('tailwindcss').Config} */
// The app used the Tailwind CDN with its default theme; this builds the same classes locally so nothing is fetched.
export default {
  content: ['./index.html', './*.tsx', './components/**/*.tsx', './pages/**/*.tsx'],
  theme: { extend: {} },
  plugins: [],
};
