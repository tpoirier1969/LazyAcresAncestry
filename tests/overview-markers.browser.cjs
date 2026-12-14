// Serve the repository locally, then run with Node and Playwright installed.
// Optional: TREE_ENTRY, PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE.
// Run with TREE_VIEWPORT_WIDTH=320 for the off-center pinch regression.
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
    const width = Number(process.env.TREE_VIEWPORT_WIDTH || 390);
    const page = await browser.newPage({
      viewport: { width, height: 800 }, isMobile: true,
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
    await page.evaluate(async () => {
      const scene = window.testScene;
      const person = scene.people.find(p => p.id===scene.homeId);
      const sample = document.createElement('canvas');
      sample.width=40; sample.height=50;
      const ctx = sample.getContext('2d'); ctx.fillStyle='#03a5a8'; ctx.fillRect(0,0,40,50);
      ctx.fillStyle='#fabe32'; ctx.fillRect(10,4,20,25);
      person.photo=sample.toDataURL();
      const ready = new Promise(resolve=>window.addEventListener('ancestry-photo-loaded',resolve,{once:true}));
      scene.draw();
      await ready;
    });

    const cdp = await page.context().newCDPSession(page);
    const pinchX = width >= 640 ? width * .675 : 216;
    const pinchPoints = span => [0, 1].map(id => ({ x: pinchX + (id ? 1 : -1) * span / 2, y: 505, id }));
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
          cards: scene.hitAreas.filter(hit => hit.placement && !hit.compactLabel).length,
          names: scene.hitAreas.filter(hit => hit.compactLabel).length,
          markers: scene.hitAreas.filter(hit => hit.markerRadius).length,
          photos: scene.hitAreas.filter(hit => hit.photoMarker).length,
          people: scene.people.length,
          dot: dot && { id: dot.id, x: dot.x + rect.left, y: dot.y + rect.top },
        });
      })
    )));
    const initial = await snapshot();
    assert(initial.cards > 0 && initial.names === 0, 'detailed person cards at the starting view');

    const setGap = async gap => {
      await page.evaluate(gap => testScene.focus(testScene.homeId,{fitGap:gap}),gap);
      await page.waitForFunction(gap=>!testScene.focusFrame&&Math.abs(testScene.cameraGap-gap)<.1,gap);
    };
    for (const gap of (width >= 640 ? [8.6,10,12,15,18,21] : [8.6,10,12,15,17])) {
      await setGap(gap);
      const frame = await snapshot();
      assert(!frame.cards || !frame.names, 'display modes must not mix at one zoom: '+JSON.stringify(frame));
    }
    await setGap(width >= 640 ? 24 : 13);
    const compact = await page.evaluate(() => {
      const s = testScene, canvas = s.canvas.getBoundingClientRect();
      const labels = s.hitAreas.filter(hit => hit.compactLabel);
      const cards = s.hitAreas.filter(hit => hit.placement && !hit.compactLabel).length;
      const fullNames = labels.every(hit=>hit.compactLabel===s.people.find(p=>p.id===hit.id)?.name.trim().replace(/\s+/g,' '));
      const portrait = labels.find(h=>h.id===s.homeId)?.compactPortrait;
      const hasPortrait = portrait && s.personAt(portrait.x,portrait.y)?.id===s.homeId;
      const intersect = labels.some((a,i) => labels.slice(i+1).some(b =>
        Math.abs(a.x-b.x)<(a.width+b.width)/2 && Math.abs(a.y-b.y)<(a.height+b.height)/2));
      const search = document.querySelector('.search-shell label').getBoundingClientRect();
      const searchCoversArrow = [...s.ancestorButtons.values(), ...s.siblingButtons.values()].some(button => {
        const r = button.getBoundingClientRect();
        const x = r.x+r.width/2, y = r.y+r.height/2;
        return x>search.left && x<search.right && y>search.top && y<search.bottom;
      });
      const target = [...labels].sort((a,b) => Math.abs(a.y-canvas.height/2)-Math.abs(b.y-canvas.height/2)).find(h => s.personAt(h.x,h.y)?.id===h.id &&
        document.elementFromPoint(h.x+canvas.left,h.y+canvas.top)===s.canvas);
      return {count:labels.length,cards,fullNames,hasPortrait,intersect,searchCoversArrow,target:target&&{id:target.id,x:target.x+canvas.left,y:target.y+canvas.top}};
    });
    assert(compact.count > 2 && compact.cards === 0 && compact.fullNames && compact.hasPortrait && !compact.intersect && !compact.searchCoversArrow && compact.target, JSON.stringify(compact));
    if (process.env.COMPACT_SCREENSHOT) await page.screenshot({path:process.env.COMPACT_SCREENSHOT});
    await page.touchscreen.tap(compact.target.x,compact.target.y);
    await close.waitFor();
    assert.equal(await page.evaluate(() => testScene.focusedId),compact.target.id);
    await close.tap();
    await setGap(initial.gap);
    await gesture('touchStart', 192);
    await gesture('touchMove', 20);
    const intermediate = await snapshot();
    assert(intermediate.gap > initial.gap && intermediate.markers > 0, 'people remain visible during a pinch');
    await gesture('touchEnd');
    await gesture('touchStart', 192);
    await gesture('touchMove', 20);
    const far = await snapshot();
    assert(far.gap > 400 && far.markers > 0 && far.cards === 0 && far.names === 0 && far.dot,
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
    assert(near.cards > 0 && near.names === 0 && near.gap < far.gap, 'zooming back in restores portraits and names: ' + JSON.stringify({initial, far, near}));
    assert.equal(near.people, initial.people, 'zoom does not change the active branch');
    assert.equal(await close.isVisible(), false, 'recovery does not open a profile');
    if (process.env.NEAR_SCREENSHOT) await page.screenshot({path:process.env.NEAR_SCREENSHOT});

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
