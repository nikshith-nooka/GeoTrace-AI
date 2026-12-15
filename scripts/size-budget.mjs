// Size budget for the build: fails when the service worker's precache (what a first visit downloads in the
// background) or the largest single file grows past its limit. Run after `npm run build`:  node scripts/size-budget.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MiB = 1024 * 1024;
const BUDGET = { precache: 60 * MiB, largestFile: 28 * MiB }; // now about 55.7 MiB and 25.6 MiB (the model runtime)
const dist = new URL('../dist/', import.meta.url).pathname;

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
const all = files(dist).map(f => ({ path: relative(dist, f), size: statSync(f).size }));
const urls = [...readFileSync(join(dist, 'sw.js'), 'utf8').matchAll(/url:"([^"]+)"/g)].map(m => decodeURI(m[1]));
if (!urls.length) throw new Error('No precache list found in dist/sw.js');

const size = new Map(all.map(f => [f.path, f.size]));
const missing = urls.filter(u => !size.has(u));
const precache = urls.reduce((t, u) => t + (size.get(u) ?? 0), 0);
const largest = all.reduce((a, b) => (b.size > a.size ? b : a));
const mb = n => `${(n / MiB).toFixed(1)} MiB`;

console.log(`Precache: ${urls.length} files, ${mb(precache)} (budget ${mb(BUDGET.precache)})`);
console.log(`Largest file: ${largest.path}, ${mb(largest.size)} (budget ${mb(BUDGET.largestFile)})`);
console.log(`Whole site: ${all.length} files, ${mb(all.reduce((t, f) => t + f.size, 0))}`);

const errors = [
  missing.length && `precache lists files that are not in dist: ${missing.join(', ')}`,
  precache > BUDGET.precache && `precache ${mb(precache)} is over its budget of ${mb(BUDGET.precache)}`,
  largest.size > BUDGET.largestFile && `${largest.path} (${mb(largest.size)}) is over the largest-file budget of ${mb(BUDGET.largestFile)}`,
].filter(Boolean);
if (errors.length) { console.error(errors.map(e => `Size budget FAILED: ${e}`).join('\n')); process.exit(1); }
console.log('Size budget passed.');
