// Run against a locally served copy of the family-tree entry point.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8389/family-tree.html');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname));
const expected = ['Royalty', 'Nobility', 'Clergy', 'Military service', 'Europe to Americas', 'Filles du Roi', 'Indigenous identity or descent'];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--disable-webgl'] });
  try {
    for (const viewport of [{ width: 1615, height: 944 }, { width: 390, height: 780 }]) {
      const touch = viewport.width < 860;
      const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => new URL(route.request().url()).origin === entry.origin
        ? route.continue() : route.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }));
      await page.goto(entry.href);
      await page.locator('#appVersion').filter({ hasText: /^v\d/ }).waitFor();
      await page.locator('#sourcePill.source-ready').waitFor({ state:'attached' });
      const rail = page.getByRole('navigation', { name: 'Family atlas sections', includeHidden: true });
      const toggle = page.getByRole('button', { name: 'Family atlas menu' });
      const legend = rail.getByRole('region', { name: 'Legend', includeHidden: true });
      if (touch) {
        assert.equal(await legend.isVisible(), false, 'the closed phone rail hides the legend');
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      }
      await legend.waitFor({ state: 'visible' });
      assert.deepEqual(await legend.getByRole('listitem').allTextContents().then(items => items.map(x => x.trim())), expected);
      assert.equal(await legend.locator('svg[aria-hidden="true"]').count(), expected.length);
      const media = await rail.getByRole('button', { name: /Media/ }).boundingBox();
      const bounds = await legend.boundingBox();
      const railBox = await rail.boundingBox();
      assert.ok(bounds.y >= media.y + media.height, 'the key sits below Media');
      assert.ok(bounds.x >= railBox.x && bounds.x + bounds.width <= railBox.x + railBox.width, 'the key stays inside the rail');
      if (touch) {
        const last = legend.getByRole('listitem').last();
        await last.scrollIntoViewIfNeeded();
        const rect = await last.boundingBox();
        assert.ok(rect.y + rect.height <= viewport.height && rect.y >= railBox.y, 'the complete key can be scrolled into the opened menu');
        await toggle.click();
        assert.equal(await legend.isVisible(), false, 'closing the menu returns the atlas to full width');
      } else {
        assert.ok(bounds.y + bounds.height <= viewport.height, 'the key fits the reported desktop viewport');
      }
      assert.deepEqual(errors, []);
      console.log(viewport.width, 'tree legend placement and menu behavior passed');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
