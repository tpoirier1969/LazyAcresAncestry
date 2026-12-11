// Serve the repository locally, then run with Node and Playwright installed.
// Optional: TREE_ENTRY, PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8127/family-tree.html');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname), 'Use a local application server');
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width
  && a.y < b.y + b.height && b.y < a.y + a.height;

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--disable-webgl'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 800 }, isMobile: true,
      hasTouch: true, reducedMotion: 'reduce',
    });
    const hintState = target => target.locator('.interaction-hint').evaluate(node => ({
      hint: node.innerText.replace(/\s+/g, ' '),
      coarse: matchMedia('(hover:none) and (pointer:coarse)').matches,
    }));
    const caption = page.locator('.atlas-caption');
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('lazy-acres-ancestry-archive-session', JSON.stringify({
        access_token: 'browser-test-fixture', expires_at: 4102444800,
      }));
    });
    // Use the real entry point/UI and genealogy; fixture only portrait service
    // responses so this is repeatable and never touches production.
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === entry.origin) {
        if (!url.pathname.endsWith('/src/app.js')) return route.continue();
        const response = await route.fetch();
        const body = (await response.text()).replace(
          'const scene = new GlobeScene(canvas, selectPerson);',
          'const scene = new GlobeScene(canvas, selectPerson); window.testScene = scene;',
        );
        return route.fulfill({ response, body });
      }
      if (url.pathname.endsWith('_person_photo_counts')) {
        const ids = await page.evaluate(() => {
          const scene = window.testScene;
          return scene.fullPeople.filter(p => p.id !== scene.homeId && !p.photo)
            .slice(0, 12).map(p => p.id.replace(/^@|@$/g, '').toUpperCase());
        });
        return route.fulfill({ json: ids.map(gedcom_id => ({ gedcom_id, photo_count: 1 })) });
      }
      if (url.pathname.endsWith('_archive_editors')) return route.fulfill({ json: [{}] });
      return route.fulfill({ json: [] });
    });
    await page.goto(entry.href);
    const close = page.locator('#personPanel.open #personCloseInner');
    await close.waitFor();
    await close.tap();
    const missing = page.getByRole('button', { name: 'Missing portraits (12)', exact: true });
    await missing.waitFor();
    const review = page.getByRole('button', { name: 'Review dismissed' });
    await review.waitFor();
    // Verify the reset-visible state as well as the ordinary one.
    const motherId = await page.evaluate(() => {
      const scene = window.testScene;
      return scene.fullRelationships.find(r => r.type === 'parent' && r.to === scene.homeId).from;
    });
    await page.evaluate(id => window.testScene.toggleAncestorBranch(id), motherId);
    const reset = page.getByRole('button', { name: 'Reset expansions' });
    await reset.waitFor();
    const home = page.locator('#homePersonBtn');
    const menu = page.getByRole('button', { name: 'Family atlas menu' });
    const rail = page.locator('#atlasRail');
    const counter = page.locator('.tree-window-count');
    const source = page.locator('#sourcePill');
    const search = page.locator('#searchInput');
    const account = page.locator('#treeAccountLink');
    assert.equal(await account.isVisible(), true);
    const [accountBox, menuBox] = await Promise.all([account.boundingBox(),menu.boundingBox()]);
    assert.ok(accountBox.x >= 0 && accountBox.x + accountBox.width <= 320);
    assert.ok(accountBox.height >= 44 && !overlap(accountBox,menuBox));
    assert.equal(await rail.isVisible(), false);
    assert.equal(await menu.getAttribute('aria-controls'), 'atlasRail');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    await menu.tap();
    assert.equal(await rail.isVisible(), true);
    assert.equal(await menu.getAttribute('aria-expanded'), 'true');
    await menu.tap();
    assert.equal(await rail.isVisible(), false);
    await menu.focus();
    await menu.press('Enter');
    await rail.waitFor({ state: 'visible', timeout: 4000 });
    assert.equal(await rail.isVisible(), true);
    await rail.getByRole('button', { name: 'Home' }).focus();
    await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    assert.equal(await menu.evaluate(button => button === document.activeElement), true);
    await menu.tap();
    await search.tap();
    await search.blur();
    assert.equal(await rail.isVisible(), false);
    await menu.tap();
    await rail.getByRole('button', { name: 'Search' }).tap();
    assert.equal(await rail.isVisible(), false);
    assert.equal(await search.evaluate(input => input === document.activeElement), true);
    await search.blur();

    for (const width of [320, 355, 360, 375, 390, 430, 520, 521, 680, 720, 860]) {
      await page.setViewportSize({ width, height: 800 });
      assert.equal(await rail.isVisible(), false);
      assert.equal(await counter.isVisible(), false);
      assert.equal(await source.isVisible(), false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.deepEqual(await hintState(page), {
        hint: 'Drag to rotate · Pinch to zoom · Tap a person', coarse: true,
      });
      const hintBox = await page.locator('.interaction-hint').boundingBox();
      assert(hintBox && hintBox.x >= 0 && hintBox.x + hintBox.width <= width);
      const captionBox = await caption.boundingBox();
      if (width <= 520) {
        assert.equal(captionBox, null, `decorative caption must leave the narrow footer clear at ${width}px`);
      } else {
        assert(captionBox && !overlap(captionBox, hintBox), `caption overlaps the hint at ${width}px`);
      }
      const hud = [menu, page.locator('.search-shell label'), home, missing, review, reset];
      const boxes = await Promise.all(hud.map(element => element.boundingBox()));
      for (const rect of boxes) {
        assert(rect && rect.width > 0 && rect.height > 0, `missing control at ${width}px`);
        assert(rect.x >= 0 && rect.x + rect.width <= width, `offscreen control at ${width}px`);
      }
      boxes.forEach((rect, i) => boxes.slice(i + 1).forEach((other, j) => {
        assert(!overlap(rect, other), `controls ${i} and ${i + j + 1} overlap at ${width}px`);
      }));
    }

    // Desktop retains the source report and non-overlapping controls;
    // the removed tree-window count is not reintroduced at any width.
    await page.setViewportSize({ width: 1280, height: 800 });
    assert.equal(await menu.isVisible(), false);
    assert.equal(await rail.isVisible(), true);
    assert.equal(await counter.count(), 0);
    assert.equal(await source.isVisible(), true);
    assert.equal(await caption.isVisible(), true);
    const desktopPortrait = await missing.boundingBox();
    const desktopReset = await reset.boundingBox();
    assert(desktopPortrait && desktopReset, 'desktop portrait and reset controls are visible');
    assert(!overlap(desktopPortrait, desktopReset), 'desktop portrait and reset controls do not overlap');
    for (const box of [desktopPortrait, desktopReset]) {
      assert(box.x >= 0 && box.x + box.width <= 1280 && box.y >= 0 && box.y + box.height <= 800);
    }

    await page.setViewportSize({ width: 390, height: 340 });
    await menu.tap();
    const media = rail.getByRole('button', { name: 'Media' });
    await media.scrollIntoViewIfNeeded();
    assert(await rail.evaluate(node => node.scrollTop > 0 && node.scrollWidth === node.clientWidth));
    await menu.tap();

    await page.setViewportSize({ width: 320, height: 800 });
    await reset.tap();
    assert.equal(await reset.isVisible(), false);
    await review.tap();
    await page.getByRole('heading', { name: 'Dismissed portraits' }).waitFor();
    await page.getByRole('button', { name: 'Close', exact: true }).tap();
    await missing.tap();
    await close.waitFor();
    assert.equal(await page.evaluate(() => window.testScene.focusedId === window.testScene.homeId), false);
    await close.tap();
    await home.tap();
    await close.waitFor();
    assert.equal(await page.evaluate(() => window.testScene.focusedId === window.testScene.homeId), true);
    await close.tap();
    await search.tap();
    await search.fill('Tod');
    const results = page.locator('#searchResults');
    await results.waitFor();
    await results.getByRole('button').first().tap();
    await close.waitFor();
    assert.equal(await results.isVisible(), false);
    // Device capability, not viewport width, selects the gesture help.
    const pointer = await browser.newPage({ viewport: { width: 390, height: 800 } });
    await pointer.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === entry.origin && !url.pathname.endsWith('/release-bootstrap.js')
        ? route.continue() : route.abort();
    });
    await pointer.goto(entry.href);
    assert.deepEqual(await hintState(pointer), {
      hint: 'Drag to rotate · Wheel to zoom · Hover for details · Click a person', coarse: false,
    });
    assert.equal(await pointer.locator('.atlas-caption').isVisible(), false);
    for (const width of [521, 720, 1280]) {
      await pointer.setViewportSize({ width, height: 800 });
      const captionBox = await pointer.locator('.atlas-caption').boundingBox();
      const hintBox = await pointer.locator('.interaction-hint').boundingBox();
      assert(captionBox && hintBox && !overlap(captionBox, hintBox), `pointer footer at ${width}px`);
    }
    await pointer.close();
    // An ancestor control landing on the footer must move or defer rather
    // than obscure the navigation hint. This profile put a control there at 320px.
    const rivest = new URL(entry.href);
    rivest.searchParams.set('person', 'I40538616719');
    await page.goto(rivest.href);
    await page.locator('.person-heading h2').filter({hasText: /Rivest/i}).waitFor();
    await close.tap();
    const visibleArrows = page.locator('.tree-ancestor-arrow:visible');
    await visibleArrows.first().waitFor();
    const footer = await page.locator('.interaction-hint').boundingBox();
    for (const arrow of await visibleArrows.all()) {
      const box = await arrow.boundingBox();
      assert(box && footer && !overlap(box, footer), 'a branch control obscures navigation help');
    }
    assert.deepEqual(errors, []);
    console.log('Mobile menu toggles by touch and keyboard, counters are hidden through 860px, and desktop/portrait controls still work.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
