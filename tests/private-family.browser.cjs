// Run with a locally served checkout only. All cross-origin requests are mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8257/family-tree.html');
assert(['127.0.0.1','localhost','[::1]'].includes(entry.hostname));

const key = 'lazy-acres-ancestry-archive-session';
const id = 'I_LAA_PRIVATE_BROWSER_FIXTURE';
const name = 'Synthetic Private Test Relative';
const payload = {
  people: [{ id, name, sex: 'U' }],
  families: [{ id: 'F1018', children: [{ id, pedigree: 'birth' }] }],
};

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--disable-webgl'],
  });
  try {
    const context = await browser.newContext({ viewport: { width: 990, height: 800 } });
    const types = [];
    const privacyCalls = [];
    await context.route('**/*', async route => {
      const req = route.request();
      const u = new URL(req.url());
      if (u.origin === entry.origin) return route.continue();
      const options = { headers: {
        'access-control-allow-origin': entry.origin,
        'access-control-allow-headers': 'authorization, apikey, content-type',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      } };
      if (req.method() === 'OPTIONS') return route.fulfill({ ...options, status: 204 });
      assert(!decodeURIComponent(req.url()).includes(id));
      assert(!(req.postData() || '').includes(id));
      if (u.pathname.endsWith('_private_family_graph')) {
        const bearer = req.headers().authorization;
        privacyCalls.push(bearer);
        return route.fulfill({ ...options, json: bearer === 'Bearer fixture-approved' ? [{ payload }] : [] });
      }
      types.push(u.pathname);
      return route.fulfill({ ...options, json: [] });
    });

    const page = await context.newPage();
    const tab = await context.newPage();
    const select = page.locator('#searchResults button').filter({ hasText: name });
    await tab.goto(new URL('config.js', entry).href);
    await page.goto(entry.href);
    await page.locator('#sourcePill').filter({ hasText: 'Complete GEDCOM' }).waitFor();
    await page.locator('#searchInput').fill(name);
    assert.equal(await select.count(), 0);
    assert.equal(privacyCalls.length, 0);
    await page.locator('[data-action="people"]').click();
    await page.getByRole('link', {name:'Sign in to see private relatives'}).waitFor();
    await page.getByRole('button', {name:'Close people list'}).click();

    // The actual archive uses the shared key. Use another same-origin tab to
    // change it, so the real tree receives a browser storage event.
    async function change(access_token) {
      await Promise.all([page.waitForNavigation(), tab.evaluate(([k,t]) => {
        if (t) localStorage.setItem(k,JSON.stringify({ access_token:t, expires_at:4102444800 }));
        else localStorage.removeItem(k);
      },[key,access_token])]);
      await page.locator('#sourcePill').filter({ hasText: 'Complete GEDCOM' }).waitFor();
    }

    await change('fixture-unapproved');
    await page.locator('#searchInput').fill(name);
    assert.equal(await select.count(),0);
    assert.equal(privacyCalls.at(-1),'Bearer fixture-unapproved');

    await change('fixture-approved');
    await page.locator('#searchInput').fill(name);
    await select.waitFor();
    await select.click();
    const panel = page.locator('#personPanel');
    await panel.getByRole('heading',{ name }).waitFor();
    assert.equal(await panel.getByRole('button', { name:/Photos|Notes|Places/ }).count(),0);
    assert.equal(privacyCalls.at(-1),'Bearer fixture-approved');
    await panel.getByRole('button', {name:'Close person details'}).click();
    await page.locator('[data-action="people"]').click();
    await page.getByText('Private relatives: signed in').waitFor();

    await change(null);
    await page.locator('#searchInput').fill(name);
    assert.equal(await select.count(),0);
    assert.equal(await panel.getByRole('heading',{ name }).count(),0);
    assert.equal(privacyCalls.length,2);
    assert(types.every(path => !path.includes(id)));

    const cacheContainsPrivate = await page.evaluate(async () => {
      for (const n of await caches.keys()) {
        const cache = await caches.open(n);
        if ((await cache.keys()).some(r => /private_family_graph/.test(r.url))) return true;
      }
      return false;
    });
    assert.equal(cacheContainsPrivate, false);
    console.log('PRIVATE_TREE_BROWSER_OK');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
