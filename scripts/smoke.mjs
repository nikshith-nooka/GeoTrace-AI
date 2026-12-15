// Smoke test of the built app in headless Chrome, with no dependencies (Chrome DevTools Protocol over Node 22's
// built-in WebSocket).
//
//   npx vite preview --port 4173 &   then   node scripts/smoke.mjs http://localhost:4173/
//   (under a sub-path: BASE_PATH=/GeoTrace-AI/ for both the build and the URL)
//
// It opens the app at 390 px wide, waits out the intro, visits the main screens, then waits for the service worker
// and reloads offline. It fails on any console error, uncaught exception, CSP violation, failed same-origin load
// or HTTP error, and on horizontal overflow. The public services are never contacted: their requests are answered
// here with a saved Open-Meteo answer (tests/fixtures/air-new-delhi.json, moved to today) and empty results, so the
// test does not depend on them being up. Set CHROME_PATH to choose the browser. The sandbox is disabled only when
// CI is set (GitHub's runners need that).
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = new URL(process.argv[2] ?? 'http://localhost:4173/');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (existsSync(mac)) return mac;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try { return execFileSync('which', [name], { encoding: 'utf8' }).trim(); } catch { /* try the next */ }
  }
  throw new Error('Chrome not found; set CHROME_PATH');
}

// ---------- Stubbed public services ----------
const STUBBED = ['air-quality-api.open-meteo.com', 'geocoding-api.open-meteo.com', 'nominatim.openstreetmap.org',
  'overpass-api.de', 'overpass.private.coffee', 'overpass.kumi.systems', 'server.arcgisonline.com'];
const fixture = readFileSync(new URL('../tests/fixtures/air-new-delhi.json', import.meta.url), 'utf8');
const shift = Math.round((Date.now() - Date.parse(JSON.parse(fixture).current.time + 'Z')) / 864e5) * 864e5;
const airToday = fixture.replace(/"(\d{4}-\d\d-\d\dT\d\d:\d\d)"/g, (_, t) => `"${new Date(Date.parse(t + 'Z') + shift).toISOString().slice(0, 16)}"`);
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
function stub(url) {
  const u = new URL(url);
  const json = body => ({ type: 'application/json', body: Buffer.from(body).toString('base64') });
  if (u.host === 'server.arcgisonline.com') return { type: 'image/png', body: PNG };
  if (u.host === 'air-quality-api.open-meteo.com') {
    const n = (u.searchParams.get('latitude') ?? '').split(',').length;
    return json(n > 1 ? `[${Array(n).fill(airToday).join(',')}]` : airToday);
  }
  if (u.host === 'geocoding-api.open-meteo.com') return json('{"results":[]}');
  if (u.host === 'nominatim.openstreetmap.org') return json(u.pathname.includes('reverse') ? '{"error":"Unable to geocode"}' : '[]');
  return json('{"elements":[]}'); // Overpass
}

// ---------- Chrome and CDP ----------
const profile = mkdtempSync(join(tmpdir(), 'geotrace-smoke-'));
const chrome = spawn(findChrome(), [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  '--enable-unsafe-swiftshader', '--window-size=390,844', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank',
], { stdio: 'ignore' });
let portFile;
for (let i = 0; i < 100 && !portFile; i++) {
  await sleep(100);
  try { portFile = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n'); } catch { /* not yet */ }
}
if (!portFile) throw new Error('Chrome did not start');
const ws = new WebSocket(`ws://127.0.0.1:${portFile[0]}${portFile[1]}`);
await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });

let id = 0;
const pending = new Map();
const handlers = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.fail(new Error(`${p.method}: ${m.error.message}`)) : p.ok(m.result); }
  else if (m.method) for (const h of handlers) h(m);
};
const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
  const n = ++id;
  pending.set(n, { ok, fail, method });
  ws.send(JSON.stringify({ id: n, method, params, sessionId }));
});

// ---------- What counts as a failure ----------
const problems = [];
let offline = false; // while offline, the public services failing is the honest, expected state
const urls = new Map();
const thirdParty = url => { try { return new URL(url).origin !== base.origin; } catch { return false; } };
const fail = (what, url = '') => { if (!(offline && thirdParty(url))) problems.push(`${what}${url ? ` ${url}` : ''}`); };
let page;

handlers.push(async ({ method, params, sessionId }) => {
  switch (method) {
    case 'Target.attachedToTarget': {
      const s = params.sessionId, type = params.targetInfo.type;
      if (type === 'page' || type === 'service_worker' || type === 'worker') {
        if (type === 'page' && !page) page = s;
        // Not awaited: a target paused at start may only answer once it runs; the session keeps the order.
        Promise.all([
          send('Runtime.enable', {}, s), send('Log.enable', {}, s), send('Network.enable', {}, s),
          send('Fetch.enable', { patterns: STUBBED.map(h => ({ urlPattern: `https://${h}/*` })) }, s),
          type === 'page' && send('Page.enable', {}, s),
          type === 'page' && send('Page.addScriptToEvaluateOnNewDocument', { source: "addEventListener('securitypolicyviolation', e => console.error('CSP violation: ' + e.violatedDirective + ' ' + e.blockedURI))" }, s),
          type !== 'service_worker' && send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, s),
        ].filter(Boolean)).catch(() => {});
      }
      send('Runtime.runIfWaitingForDebugger', {}, s).catch(() => {});
      break;
    }
    case 'Fetch.requestPaused': {
      if (offline) { send('Fetch.failRequest', { requestId: params.requestId, errorReason: 'InternetDisconnected' }, sessionId).catch(() => {}); break; }
      const { type, body } = stub(params.request.url);
      send('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 200, body, responseHeaders: [
        { name: 'Content-Type', value: type }, { name: 'Access-Control-Allow-Origin', value: '*' }] }, sessionId).catch(() => {});
      break;
    }
    case 'Runtime.exceptionThrown': fail(`exception: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`); break;
    case 'Runtime.consoleAPICalled':
      if (params.type === 'error' || params.type === 'assert') fail(`console.${params.type}: ${params.args.map(a => a.value ?? a.description).join(' ')}`);
      break;
    case 'Log.entryAdded': if (params.entry.level === 'error') fail(`console: ${params.entry.text}`, params.entry.url); break;
    case 'Network.requestWillBeSent': urls.set(params.requestId, params.request.url); break;
    case 'Network.responseReceived': if (params.response.status >= 400) fail(`HTTP ${params.response.status}`, params.response.url); break;
    case 'Network.loadingFailed':
      if (!params.canceled && params.errorText !== 'net::ERR_ABORTED') fail(`failed load (${params.errorText})`, urls.get(params.requestId));
      break;
  }
});

const evaluate = async (expression, timeout = 30000) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout }, page);
  if (r.exceptionDetails) throw new Error(`evaluate: ${r.exceptionDetails.text}`);
  return r.result.value;
};
const visible = () => evaluate('document.getElementById("root")?.innerText.trim().length ?? 0');
const overflow = () => evaluate('document.documentElement.scrollWidth - innerWidth');

async function check(route, wait) {
  await send('Page.navigate', { url: new URL(`#${route}`, base).href }, page);
  await sleep(wait);
  const [text, over] = [await visible(), await overflow()];
  if (!text) problems.push(`${route}: nothing on screen`);
  if (over > 0) problems.push(`${route}: ${over} px horizontal overflow at 390 px`);
  console.log(`${route.padEnd(12)} ${text} characters, overflow ${over} px`);
}

const timer = setTimeout(() => { console.error('Smoke test timed out'); finish(1); }, 240000);
function finish(code) {
  clearTimeout(timer);
  try { ws.close(); } catch { /* closed */ }
  chrome.kill();
  setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch { /* in use */ } process.exit(code); }, 500);
}

try {
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await send('Target.createTarget', { url: 'about:blank' });
  for (let i = 0; i < 50 && !page; i++) await sleep(100);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, page);

  // A guest with New Delhi as home, so the dashboard has a place to show.
  await send('Page.navigate', { url: new URL('#/', base).href }, page);
  await sleep(1000);
  await evaluate(`localStorage.setItem('geotrace_session', '{"kind":"guest"}');
    localStorage.setItem('geotrace_profile_v1:guest', JSON.stringify({ homeCity: { name: 'New Delhi', lat: 28.61, lng: 77.21 }, setup: 'done' })); true`);
  await send('Page.navigate', { url: new URL('#/dashboard', base).href }, page);
  await sleep(500);
  await send('Page.reload', {}, page);
  await sleep(6500); // the 4.5 s intro, then the dashboard
  await check('/dashboard', 1500);
  for (const [route, wait] of [['/map', 6000], ['/search', 2500], ['/data', 3000], ['/rankings', 3000], ['/compare', 2000],
    ['/guides', 1500], ['/guides/pm25', 1500], ['/ask', 2000], ['/photo', 2000], ['/saved', 2000], ['/settings', 1500], ['/about', 1500]]) {
    await check(route, wait);
  }
  await send('Page.navigate', { url: new URL('#/', base).href }, page);
  await sleep(3000);
  console.log(`/            ${await visible()} characters, overflow ${await overflow()} px`);

  // Offline: wait until the service worker has precached the app, then reload with no network.
  const scope = await evaluate('navigator.serviceWorker.ready.then(r => r.scope)', 180000);
  console.log(`service worker ready, scope ${scope}`);
  offline = true;
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, page);
  await send('Page.navigate', { url: new URL('#/dashboard', base).href }, page);
  await sleep(500);
  await send('Page.reload', {}, page);
  await sleep(7000);
  const [text, controlled, hash, saved] = [await visible(), await evaluate('!!navigator.serviceWorker.controller'),
    await evaluate('location.hash'), await evaluate('document.body.innerText.includes("New Delhi")')];
  console.log(`offline reload of ${hash}: ${text} characters, New Delhi shown: ${saved}, controlled by the service worker: ${controlled}`);
  if (!text || !controlled || hash !== '#/dashboard' || !saved) problems.push('offline reload did not show the dashboard from the service worker');
  if (!scope.startsWith(base.href)) problems.push(`service worker scope ${scope} is not under ${base.href}`);
} catch (e) {
  problems.push(String(e));
}

if (problems.length) {
  console.error(`\nSmoke test FAILED (${problems.length}):\n${[...new Set(problems)].map(p => `  - ${p}`).join('\n')}`);
  finish(1);
} else {
  console.log('\nSmoke test passed: no console errors, CSP violations, failed loads or overflow.');
  finish(0);
}
