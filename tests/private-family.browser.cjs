// Run with a locally served checkout only. All cross-origin requests are mocked.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8257/family-tree.html');
assert(['127.0.0.1','localhost','[::1]'].includes(entry.hostname));

const key = 'lazy-acres-ancestry-archive-session';
const id = 'I_LAA_PRIVATE_BROWSER_FIXTURE';
const name = 'Synthetic Private Test Relative';
const sha = 'a'.repeat(64), photoPath = sha + '/original.png';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR/cAAAAASUVORK5CYII=','base64');
const payload = {
  people: [{ id, name, sex: 'U' }],
  // Synthetic fixture only: Marie Aubois’s recorded family anchors a protected descendant.
  families: [{ id: 'F2166', children: [{ id, pedigree: 'birth' }] }],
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
    const photoCalls = [];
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
      if (u.pathname.endsWith('_private_photos')) {
        photoCalls.push('metadata');
        assert.equal(req.headers().authorization, 'Bearer fixture-approved');
        assert.equal(u.searchParams.get('person_ids'), 'cs.{'+id+'}');
        return route.fulfill({ ...options, json:[{sha256:sha,title:'Synthetic authorized photo',
          source_url:'https://example.invalid/source',original_path:photoPath},
          {title:'Synthetic external source',rights_basis:'source_only',source_url:'https://example.invalid/no-copy',original_path:null,thumbnail_path:null}] });
      }
      if (u.pathname.includes('/storage/v1/object/authenticated/')) {
        photoCalls.push('image');
        assert.equal(req.headers().authorization, 'Bearer fixture-approved');
        assert.equal(u.pathname, '/storage/v1/object/authenticated/lazy_acres_ancestry_private_photos/'+photoPath);
        return route.fulfill({...options, contentType:'image/png', body:png});
      }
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
    const notice = page.getByText('Information about living family members is private. Sign in with an authorized account to view their details.');
    await notice.waitFor();
    const loginLink = page.getByRole('link', {name:'Sign In',exact:true});
    assert.equal(await loginLink.getAttribute('href'),'photos.html?return=tree#login');
    assert.equal(photoCalls.length,0);
    const login = await context.newPage();
    await login.goto(new URL('photos.html?return=tree#login',entry).href);
    await login.locator('#login[open]').waitFor();
    await login.close();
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
    assert.equal(await page.getByRole('button',{name:'Private photos'}).count(),0);
    assert.equal(photoCalls.length,0);

    await change('fixture-approved');
    await page.locator('#searchInput').fill(name);
    await select.waitFor();
    await select.click();
    const panel = page.locator('#personPanel');
    await panel.getByRole('heading',{ name }).waitFor();
    await panel.getByText('Indigenous descent',{exact:true}).waitFor();
    assert.match(await panel.getByText('Indigenous descent',{exact:true}).locator('..').innerText(),/Through Marie Aubois/);
    assert.equal(await panel.getByRole('button', { name:/^Photos|Notes|Places/ }).count(),0);
    await panel.getByRole('button',{name:'Private photos'}).click();
    const gallery=page.getByRole('dialog',{name:'Private photos'});
    await gallery.getByText('Synthetic authorized photo').waitFor();
    await gallery.getByText('Source link only. No copy is hosted here.').waitFor();
    assert.equal(await gallery.getByRole('link',{name:'Original source'}).count(),2);
    assert.equal(await gallery.getByRole('button',{name:'View photo'}).count(),1);
    assert.deepEqual(photoCalls,['metadata']);
    await gallery.getByRole('button',{name:'View photo'}).click();
    const exhibit=gallery.getByRole('img',{name:'Synthetic authorized photo'});
    await exhibit.waitFor();
    assert.match(await exhibit.getAttribute('src'),/^blob:/);
    assert.deepEqual(photoCalls,['metadata','image']);
    await gallery.getByRole('button',{name:'Close',exact:true}).click();
    assert.equal(await gallery.count(),0);
    assert.equal(privacyCalls.at(-1),'Bearer fixture-approved');
    await panel.getByRole('button', {name:'Close person details'}).click();
    await page.locator('[data-action="people"]').click();
    await page.getByText('Private relatives: signed in').waitFor();

    const assertPrivateViewNotStored = async () => {
      const rememberedView = await page.evaluate(() => localStorage.getItem('lazy_acres_ancestry_tree_view') || '');
      assert(!rememberedView.includes(id));
      assert(!rememberedView.includes(name));
      assert(!rememberedView.includes('documented-descent'));
    };
    // Cover both save-on-interaction and pagehide when leaving a private view.
    await assertPrivateViewNotStored();
    await change(null);
    await assertPrivateViewNotStored();
    await page.locator('#searchInput').fill(name);
    assert.equal(await select.count(),0);
    assert.equal(await panel.getByRole('heading',{ name }).count(),0);
    assert.equal(privacyCalls.length,2);
    assert(types.every(path => !path.includes(id)));

    assert.deepEqual(photoCalls,['metadata','image']);
    await page.goto(new URL('family-tree.html?person='+id,entry).href);
    await page.locator('#sourcePill').getByRole('link',{name:'Sign In',exact:true}).waitFor();
    assert.equal(await panel.getByRole('heading',{ name }).count(),0);
    const cacheContainsPrivate = await page.evaluate(async () => {
      for (const n of await caches.keys()) {
        const cache = await caches.open(n);
        if ((await cache.keys()).some(r => /private_family_graph|private_photos/.test(r.url))) return true;
      }
      return false;
    });
    assert.equal(cacheContainsPrivate, false);
    console.log('PRIVATE_TREE_BROWSER_OK');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
