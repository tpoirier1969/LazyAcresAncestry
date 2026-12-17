// Serve the repository locally; see mobile-tree-hud.browser.cjs for overrides.
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8127/family-tree.html');
assert(['127.0.0.1','localhost','[::1]'].includes(entry.hostname));
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,
    args:['--no-sandbox','--disable-webgl']});
  try {
    for (const width of [1280,390,320]) {
      const phone = width < 500;
      const page = await browser.newPage({viewport:{width,height:850},
        isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== entry.origin) return route.fulfill({json:[]});
        if (!url.pathname.endsWith('/src/app.js')) return route.continue();
        const response = await route.fetch();
        const body = (await response.text()).replace(
          'const scene = new GlobeScene(canvas, selectPerson);',
          'const scene = new GlobeScene(canvas, selectPerson); window.testScene = scene;',
        );
        return route.fulfill({response,body});
      });
      await page.goto(entry.href);
      await page.waitForFunction(() => window.testScene?.directTrace?.people.size > 100);
      const home = await page.evaluate(() => testScene.homeId);
      const button = page.locator(`.tree-ancestor-arrows > .tree-ancestor-arrow[data-person-id="${home}"]:not(.tree-family-button):not(.tree-sibling-arrow)`);
      await page.locator('#personPanel.open #personCloseInner').click();
      await button.waitFor();
      const paintsDirect = () => page.evaluate(() => {
        const scene = testScene, original = scene.strokeSampledSurfacePolyline;
        let painted = false;
        scene.strokeSampledSurfacePolyline = function(points,color,...args) {
          if (color === '#127480' && points.length) painted = true;
          return original.call(this,points,color,...args);
        };
        try { scene.draw(); return painted; }
        finally { scene.strokeSampledSurfacePolyline = original; }
      });
      assert.equal(await paintsDirect(),true);
      assert.equal(await button.getAttribute('aria-expanded'),'true');
      if (phone) await button.tap(); else await button.click();
      await page.waitForFunction(id => testScene.ancestorButtons.get(id)?.dataset.directAncestry === 'true',home);
      assert.match(await button.getAttribute('aria-label'),/leads to direct ancestry/);
      assert.ok(['rgb(18, 99, 107)','rgb(8, 72, 80)'].includes(
        await button.evaluate(el => getComputedStyle(el,'::before').backgroundColor)));
      if (process.env.TRACE_SCREENSHOTS) await page.screenshot({path:`${process.env.TRACE_SCREENSHOTS}/folded-${width}.png`});
      if (phone) await button.tap(); else await button.click();
      await page.waitForFunction(id => testScene.ancestorButtons.get(id)?.getAttribute('aria-expanded') === 'true',home);
      assert.equal(await button.getAttribute('data-direct-ancestry'),null);
      assert.equal(await paintsDirect(),true);
      if (process.env.TRACE_SCREENSHOTS) await page.screenshot({path:`${process.env.TRACE_SCREENSHOTS}/open-${width}.png`});
      const history = await page.evaluate(() => {
        const s = testScene, id=s.fullRelationships.find(link => link.type === 'parent' && link.to === s.homeId).from;
        return {id, home:s.homeId, total:s.directTrace.people.size};
      });
      await page.goto(new URL('?person='+history.id,entry).href);
      await page.waitForFunction(id => window.testScene?.viewTargetId === id,history.id);
      assert.deepEqual(await page.evaluate(() => [testScene.homeId,testScene.directTrace.people.size]),
        [history.home,history.total]);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
      if (phone) {
        await page.getByRole('button',{name:'Family atlas menu'}).tap();
        await page.locator('.tree-lineage-key').waitFor({state:'visible'});
      } else await page.locator('.tree-lineage-key').waitFor({state:'visible'});
      assert.deepEqual(errors,[]);
      console.log(`Direct ancestry lines, fold/reopen cue, home reference and legend passed at ${width}px.`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
