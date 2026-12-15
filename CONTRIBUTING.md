# Contributing to GeoTrace AI

Thank you for helping. This guide covers setting up, testing and sending changes.

## Set up

Requirements: Node 22 (CI uses Node 22 and npm 10) and Git.

```bash
git clone https://github.com/nikshith-nooka/GeoTrace-AI.git
cd GeoTrace-AI
git checkout dev
npm ci
npm run dev        # http://localhost:3000
```

There are no API keys or secrets. Never commit `.env` files, `node_modules`, `dist`, Playwright reports (`playwright-report/`, `test-results/`) or new model weights.

If you change dependencies, update `package-lock.json` with npm 10 (`npx npm@10 install`), so `npm ci` on CI accepts it.

## Tests

Run these before you push:

```bash
npx tsc --noEmit                 # type check
npm test                         # unit tests (Vitest), including the intro guard
npm run build                    # production build
node scripts/size-budget.mjs     # precache and largest-file budgets
npx playwright install chromium  # once
npm run e2e                      # end-to-end tests (builds, then runs on desktop and a Pixel 7)
```

The smoke test checks every screen at 390 px in headless Chrome against a running preview:

```bash
npx vite preview --port 4173 &
node scripts/smoke.mjs http://localhost:4173/
```

The end-to-end tests and the smoke test never contact the public services: `scripts/stubs.mjs` answers them with saved readings and small made-up place lists. The end-to-end fixture (`e2e/fixtures.ts`) fails a test on any console error, page error, CSP violation or failed load. Each test should check real behaviour that a user would notice, not just that a page opened.

## The protected intro

The intro splash, the welcome page and its video are kept exactly as in the original design. Do not change:

- `components/IntroSplash.tsx`, `pages/HomePage.tsx`, `components/Navbar.tsx`
- `public/video/temelin.webm`, `temelin.mov`, `temelin.jpg`
- the 4,500 ms splash timing and hand-off in `App.tsx`
- the `.intro-legacy` styles in `index.css`
- `tests/intro.test.ts`

`tests/intro.test.ts` checks their hashes and the timing, and `e2e/intro.spec.ts` checks the splash in a real browser. If either fails, revert your change to the protected file.

## Commits

- **One file per commit.** Each commit changes exactly one file, so every change is easy to review and revert.
- **Conventional messages**: `type(scope): what changed`, in plain words, for example `fix(report): show no data instead of zeros`. Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`.
- Do not mention tools or assistants in commit messages.

## Branches

Work on `dev` (or a branch from `dev`) and open pull requests against `dev`. `main` is updated from `dev` by the maintainers once CI is green. Never force-push shared branches.

## Product rules

- No machine-learning jargon on screen. Say what something does ("checks how hazy a photo looks"), not how.
- Numbers must be honest: name the source, show the reading time, and say when data is old, missing or an estimate.
- Never make up an AQI value, a reading or a forecast. If there is no data, say so.
