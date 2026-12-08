const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--disable-webgl'],
  });
  try {
    const page = await browser.newPage();
    const origin = 'http://127.0.0.1:8233';
    const project = process.argv[2] || path.resolve(__dirname, '..');
    await page.route(origin + '/**', async route => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Portrait opacity regression</title>' });
      if (!pathname.startsWith('/src/') || !pathname.endsWith('.js')) return route.abort();
      const body = fs.readFileSync(path.join(project, pathname));
      return route.fulfill({ contentType: 'text/javascript', body });
    });
    await page.goto(origin);
    const result = await page.evaluate(async () => {
      const { GlobeScene } = await import('/src/scene-core.js');
      const { plaqueArtworkGeometry } = await import('/src/plaque.js');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 720;
      const ctx = canvas.getContext('2d');
      const scene = Object.assign(Object.create(GlobeScene.prototype), { ctx, hitAreas: [] });
      const camera = { cx: 360, cy: 400, centerZ: 232.2, focal: 1200, near: .1 };
      const unit = { x: 0, y: 0, z: -1 };
      const person = { id: 'hypothesis', name: 'Historical hypothesis', sex: 'F', royalTitle: 'Queen of the fixture', ancestryResearch: { status: 'speculative' } };
      const render = color => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        scene.drawPlaque({ person, unit, projected: { z: 7.2 } }, camera);
        const { placement, width, height } = scene.hitAreas.at(-1);
        const { cx, cy, ry } = plaqueArtworkGeometry(width).portrait;
        const sample = (x, y) => {
          const u = x - width / 2, v = y - height / 2;
          return Array.from(ctx.getImageData(Math.round(placement.e + placement.a * u + placement.c * v),
            Math.round(placement.f + placement.b * u + placement.d * v), 1, 1).data);
        };
        const gold = [];
        for (let y = 0; y < cy - ry * .48; y += 5) {
          for (let x = width * .20; x <= width * .80; x += 5) {
            const pixel = sample(x, y);
            if (pixel[0] > 165 && pixel[0] >= pixel[1] && pixel[1] > 100
              && pixel[1] - pixel[2] > 38) gold.push(pixel);
          }
        }
        return { oval: sample(cx, cy + ry * .53), exterior: sample(3, 3), gold: gold.length };
      };
      return { red: render('#e00000'), blue: render('#0012e0') };
    });
    console.log(JSON.stringify(result));
    assert.deepEqual(result.red.oval, result.blue.oval, 'relationship color must not show through the lower portrait oval');
    assert.equal(result.red.oval[0], result.red.oval[1]);
    assert.equal(result.red.oval[1], result.red.oval[2]);
    assert.deepEqual(result.red.exterior, [224, 0, 0, 255], 'outside the artwork the underlying color remains visible');
    assert.deepEqual(result.blue.exterior, [0, 18, 224, 255]);
    assert.ok(result.red.gold > 10 && result.blue.gold > 10,
      'the gilded crown must retain its gold coloring on a speculative plaque');
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
