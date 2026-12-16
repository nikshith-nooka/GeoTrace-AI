import { test, expect, asGuest, open, go, type Page } from './fixtures';

const EMAIL = 'asha@example.com';
const PASSWORD = 'correct horse battery';

/** What this site keeps in the browser: localStorage keys and the IndexedDB row counts. */
const stored = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((ok, fail) => { const r = indexedDB.open('geotrace'); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
  const count = (t: string) => new Promise<number>(ok => { const r = db.transaction(t).objectStore(t).count(); r.onsuccess = () => ok(r.result); });
  const rows = { accounts: await count('accounts'), places: await count('places'), http: await count('http'), scans: await count('scans') };
  db.close();
  return { keys: Object.keys(localStorage).sort(), rows };
});

test('sign up, wrong-password backoff, sign in, then delete my data leaves nothing behind @key', async ({ page }) => {
  await open(page, '/signup');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Your name').fill('Asha Rao');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/#\/setup$/);
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/, Asha$/);

  // Keep a place, so there is something to delete.
  await go(page, '/map?lat=41.1496&lng=-8.6110&name=Porto%2C%20Portugal');
  await page.getByRole('button', { name: 'Save place' }).click();
  await expect(page.getByRole('button', { name: 'Saved', pressed: true })).toBeVisible();
  expect((await stored(page)).rows).toMatchObject({ accounts: 1 });

  await go(page, '/profile');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await go(page, '/signin');
  const pw = page.getByLabel('Password');
  await page.getByLabel('Email').fill(EMAIL);
  for (let i = 0; i < 3; i++) {
    await pw.fill(`wrong password ${i}`);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('That email and password do not match an account on this device.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  }
  // The fourth try within 5 s is refused without checking, even with the right password.
  await pw.fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/Too many wrong passwords\. Please wait [1-5] seconds and try again\./)).toBeVisible();
  await expect(page).toHaveURL(/#\/signin/);

  await page.waitForTimeout(5_200);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/#\/dashboard$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/, Asha$/);

  await go(page, '/profile');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect.poll(() => stored(page)).toEqual({ keys: [], rows: { accounts: 0, places: 0, http: 0, scans: 0 } });

  // And the account is gone: signing in fails.
  await go(page, '/signin');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('That email and password do not match an account on this device.')).toBeVisible();
});

test('a setup screen that cannot download says so instead of going blank', async ({ page, problems }) => {
  await page.route(/SetupPage-/, r => r.abort());
  await asGuest(page);
  await open(page, '/setup');
  await expect(page.getByRole('alert')).toContainText('This screen could not be shown');
  problems.length = 0; // the failed download was the point of this test
});
