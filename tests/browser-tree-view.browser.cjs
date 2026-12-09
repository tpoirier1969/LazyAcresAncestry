// Run against a locally served checkout only, with Playwright installed.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8268/family-tree.html');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname));
const key = 'lazy_acres_ancestry_tree_view';

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--disable-webgl'],
  });
  try {
    for (const width of [1280, 390]) {
      const context = await browser.newContext({ viewport: {width, height: 800}, isMobile: width < 500,
        hasTouch: width < 500, reducedMotion: 'reduce' });
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== entry.origin) return route.fulfill({ json: [] });
        if (!url.pathname.endsWith('/src/app.js')) return route.continue();
        const response = await route.fetch();
        const body = (await response.text()).replace('const scene = new GlobeScene(canvas, selectPerson);',
          'const scene = new GlobeScene(canvas, selectPerson); window.testScene = scene;');
        return route.fulfill({ response, body });
      });
      let page = await context.newPage();
      const open = async (href = entry.href) => {
        await page.goto(href);
        await page.waitForFunction(() => window.testScene?.onTreeViewDraw);
      };
      const read = () => page.evaluate(() => {
        const scene = window.testScene;
        return {
          ...scene.captureBrowserView(),
          visible: [...scene.visibleIds].sort(),
          positions: [...scene.positions].map(([id,p]) => [id,p.x,p.y,p.z]),
          panelOpen: document.querySelector('#personPanel').classList.contains('open'),
        };
      });
      await open();
      const initial = await read();
      await page.locator('#personPanel.open #personCloseInner').click();
      const target = await page.evaluate(() => {
        const scene = window.testScene;
        return scene.parentBranchFamilies.find(c => c.expanded && c.personId !== scene.homeId)?.personId;
      });
      assert(target);
      await page.evaluate(id => {
        const scene = window.testScene;
        scene.toggleAncestorBranch(id);
        scene.focus(id, { zoomToPerson: true });
      }, target);
      // Real canvas zoom and drag gestures (wheel works for the simulated mobile
      // viewport as well; native touch/pinch has separate behavior coverage).
      await page.mouse.move(width * 0.55, 410);
      await page.mouse.wheel(0, 350);
      await page.mouse.move(width * 0.55, 410);
      await page.mouse.down();
      await page.mouse.move(width * 0.61, 433, { steps: 2 });
      await page.mouse.up();
      const expected = await read();
      assert(expected.closedAncestorIds.includes(target));
      assert.notDeepEqual(expected.camera, initial.camera);
      // Reload right away: pagehide should write even before debounce fires.
      await page.reload();
      await page.waitForFunction(() => window.testScene?.onTreeViewDraw);
      assert.deepEqual(await read(), expected, 'exact view restored after refresh');
      await page.close();
      page = await context.newPage();
      await open();
      assert.deepEqual(await read(), expected, 'same browser context restores view after closing the site');
      const deepLink = new URL(entry.href);
      deepLink.searchParams.set('person', target);
      await open(deepLink.href);
      const linked = await read();
      assert.equal(linked.viewTargetId, target, 'explicit link overrides saved root');
      assert.equal(linked.focusedId, target);
      assert.equal(linked.panelOpen, true);
      const retired = new URL(entry.href);
      retired.searchParams.set('person','@i352330952184@');
      await open(retired.href);
      const merged = await read();
      assert.equal(merged.viewTargetId,'I40538615173','an approved merge preserves an old bookmark');
      assert.equal(merged.focusedId,'I40538615173');
      assert.equal(merged.panelOpen,true);
      assert.equal(new URL(page.url()).searchParams.get('person'),'@i352330952184@','do not rewrite the historical bookmark');
      // Close the live page before seeding the old snapshot; otherwise its
      // pending save can overwrite the synthetic previous version's state.
      await page.close();
      page = await context.newPage();
      const seed = new URL('/__seed-old-tree-view', entry);
      await page.route(seed.href, route => route.fulfill({contentType:'text/html', body:'<!doctype html>'}));
      await page.goto(seed.href);
      await page.evaluate(([key, state]) => localStorage.setItem(key, JSON.stringify({
        ...state, schema: 1, viewTargetId:'I352330952184', focusedId:'I352330952184',
        selectedId:'I352330952184', activeFamilySide:'I352330952184',
      })), [key, merged]);
      await open();
      const restoredMerge = await read();
      assert.equal(restoredMerge.viewTargetId, 'I40538615173');
      assert.equal(restoredMerge.focusedId, 'I40538615173');
      assert.equal(restoredMerge.panelOpen, true);
      const privateLink = new URL(entry.href);
      privateLink.searchParams.set('person','I_LAA_PRIVATE_DO_NOT_PERSIST');
      await open(privateLink.href);
      assert.equal((await read()).viewTargetId,initial.viewTargetId,'protected direct links do not resolve anonymously');
      await page.locator('#sourcePill').getByRole('link',{name:'Sign In'}).waitFor();
      const snapshot = await page.evaluate(key => localStorage.getItem(key),key);
      assert(!String(snapshot).includes('I_LAA_PRIVATE_DO_NOT_PERSIST'));


      await page.close();
      page = await context.newPage();
      await page.addInitScript(key => localStorage.setItem(key, '{corrupt'), key);
      await open();
      assert.deepEqual((await read()).closedAncestorIds, []);
      await context.close();
    }
    const denied = await browser.newContext();
    await denied.addInitScript(() => Object.defineProperty(window, 'localStorage', {get() { throw new DOMException('Denied', 'SecurityError'); }}));
    const page = await denied.newPage();
    await page.route('**/*', route => new URL(route.request().url()).origin === entry.origin ? route.continue() : route.fulfill({json: []}));
    await page.goto(entry.href);
    await page.locator('#personPanel.open .person-heading').waitFor();
    await denied.close();
    console.log('Desktop and phone restored branches, focus, pan, zoom and panel after refresh and reopening; deep links and blocked storage passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
