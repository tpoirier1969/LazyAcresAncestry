// Serve the repository locally, then run with Node and Playwright installed.
// Optional: TREE_ENTRY, PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8127/family-tree.html');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname), 'Use a local application server');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--disable-webgl'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 800 }, isMobile: true,
      hasTouch: true, reducedMotion: 'reduce',
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Use the actual tree and local assets; do not contact portrait services.
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== entry.origin) return route.fulfill({ json: [] });
      if (!url.pathname.endsWith('/src/app.js')) return route.continue();
      const response = await route.fetch();
      const body = (await response.text()).replace(
        'const scene = new GlobeScene(canvas, selectPerson);',
        'const scene = new GlobeScene(canvas, selectPerson); window.testScene = scene;',
      );
      return route.fulfill({ response, body });
    });
    await page.goto(entry.href);
    const close = page.locator('#personPanel.open #personCloseInner');
    await close.tap();

    const cdp = await page.context().newCDPSession(page);
    const pinchPoints = span => [0, 1].map(id => ({ x: 216 + (id ? 1 : -1) * span / 2, y: 505, id }));
    const gesture = (type, span) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: span ? pinchPoints(span) : [],
    });
    const snapshot = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const scene = window.testScene;
        const rect = scene.canvas.getBoundingClientRect();
        const dot = scene.hitAreas.find(hit => hit.markerRadius &&
          document.elementFromPoint(hit.x + rect.left, hit.y + rect.top) === scene.canvas &&
          scene.personAt(hit.x, hit.y)?.id === hit.id);
        resolve({
          gap: scene.cameraGap,
          cards: scene.hitAreas.filter(hit => hit.placement).length,
          markers: scene.hitAreas.filter(hit => hit.markerRadius).length,
          people: scene.people.length,
          dot: dot && { id: dot.id, x: dot.x + rect.left, y: dot.y + rect.top },
        });
      })
    )));
    const initial = await snapshot();
    assert(initial.cards > 0, 'detailed person cards at the starting view');
    await gesture('touchStart', 192);
    await gesture('touchMove', 20);
    const intermediate = await snapshot();
    assert(intermediate.gap > initial.gap && intermediate.markers > 0, 'people remain visible during a pinch');
    await gesture('touchEnd');
    await gesture('touchStart', 192);
    await gesture('touchMove', 20);
    const far = await snapshot();
    assert(far.gap > 400 && far.markers > 0 && far.cards === 0 && far.dot,
      'at far zoom, find a visible, individually selectable person dot');
    await gesture('touchEnd');
    assert.equal((await snapshot()).markers, far.markers, 'finishing the gesture keeps the same markers');
    assert.equal(await close.isVisible(), false, 'pinching does not select a person');
    assert.equal(await page.evaluate(() => visualViewport.scale), 1, 'only the globe scales');
    await gesture('touchStart', 20);
    await gesture('touchMove', 192);
    await gesture('touchEnd');
    await gesture('touchStart', 20);
    await gesture('touchMove', 192);
    await gesture('touchEnd');
    const near = await snapshot();
    assert(near.cards > 0 && near.gap < far.gap, 'zooming back in restores portraits and names: ' + JSON.stringify({initial, far, near}));
    assert.equal(near.people, initial.people, 'zoom does not change the active branch');

    for (let step = 0; step < 2; step++) {
      await gesture('touchStart', 192);
      await gesture('touchMove', 20);
      await gesture('touchEnd');
    }
    const farAgain = await snapshot();
    assert(farAgain.dot);
    await page.touchscreen.tap(farAgain.dot.x, farAgain.dot.y);
    await close.waitFor();
    assert.equal(await page.evaluate(() => window.testScene.focusedId), farAgain.dot.id);
    assert.deepEqual(errors, []);
    console.log('Phone pinch preserves selectable person markers and restores cards on zoom in.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
