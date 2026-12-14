import assert from 'node:assert/strict';
import { GlobeScene, plaqueDisplay, compactPlaqueLayout } from '../src/scene-core.js';

const arcs = [];
const ctx = {
  save() {}, restore() {}, beginPath() {}, fill() {}, stroke() {},
  arc(x, y, radius) { arcs.push({ x, y, radius }); },
};
const scene = Object.assign(Object.create(GlobeScene.prototype), { ctx, hitAreas: [] });
const unit = { x: 0, y: 0, z: -1 };
const projected = { x: 195, y: 400, z: 520 };
const camera = { cx: 195, cy: 400, focal: 405, centerZ: 745, near: .1 };

// At the maximum phone zoom-out, a person no longer gets a plaque, but must
// still be drawn and selectable at the projected geographic point.
scene.drawPlaque({ person: { id: 'person' }, unit, projected }, camera);
assert.deepEqual(arcs, [{ x: 195, y: 400, radius: 3.5 }]);
assert.equal(scene.personAt(195, 400).id, 'person');

scene.drawOverviewMarker('second', { x: 203, y: 400, z: 519 }, 3.5, true, false);
assert.equal(arcs.at(-1).radius, 5);
assert.equal(scene.personAt(195, 400).id, 'person', 'the closest visible marker wins');
assert.equal(scene.personAt(203, 400).id, 'second');
assert.equal(scene.personAt(211, 400).id, 'second', 'the visible dot has tappable padding');
assert.equal(scene.personAt(220, 400), null);

console.log('overview markers remain visible and individually selectable at extreme zoom');

// Just above the dot threshold, a plaque must conceal the branch drawn
// behind it. Cover both small and full-size photo textures and fallback art.
const sceneDraws = [];
const textureDraws = [];
const gradient = { addColorStop() {} };
function textureContext() {
  return new Proxy({
    createLinearGradient() { return gradient; },
    createRadialGradient() { return gradient; },
    measureText() { return {width: 0}; },
    clip() { textureDraws.push('clip'); },
    fillRect() { if (this.fillStyle === '#e8d1a5') textureDraws.push('matte'); },
    drawImage() { textureDraws.push('photo'); },
  }, { get(target, key) { return target[key] ?? (() => {}); } });
}
globalThis.document = { createElement() { return { getContext: textureContext }; } };
globalThis.Image = class { complete = true; naturalWidth = 32; naturalHeight = 32; };
Object.assign(ctx, {
  transform() {},
  drawImage(texture) { sceneDraws.push({width: texture.width, alpha: this.globalAlpha}); },
});
for (const [focal, textureWidth] of [[10500, 260], [17000, 520]]) {
  for (const photo of [null, 'synthetic-transparent-portrait.png']) {
    const before = textureDraws.length;
    scene.drawPlaque({person: {id: String(focal) + String(photo), name: 'Test portrait', photo}, unit, projected},
      {...camera, focal});
    assert.deepEqual(sceneDraws.at(-1), {width: textureWidth, alpha: 1});
    if (photo) assert.deepEqual(textureDraws.slice(before), ['clip', 'matte', 'photo']);
  }
}

// A middle-distance plaque uses only a readable name and is still selectable.
const paintedNames = [];
Object.assign(ctx, {
  roundRect() {},
  measureText(value) { return {width: value.length * 5}; },
  fillText(value) { paintedNames.push(value); },
});
scene.cameraGap = 16;
scene.hitAreas = [];
scene.drawPlaque({ person:{id:'compact',name:'Ray Lincoln'}, unit, projected }, {...camera,focal:16000});
assert.equal(paintedNames[0], 'Ray Lincoln');
assert.equal(scene.personAt(195,400)?.compactLabel,paintedNames[0]);

const frameOf = (width,height=12) => ({xAxis:{x:width/2,y:0},yAxis:{x:0,y:height/2}});
assert.equal(plaqueDisplay(frameOf(116,70),16).mode,'portrait');
assert.equal(plaqueDisplay(frameOf(115,70),16).mode,'name','retain desktop labels deeper into zoom-in');
assert.equal(plaqueDisplay(frameOf(96,60),16,true).mode,'portrait');
assert.equal(plaqueDisplay(frameOf(95,60),16,true).mode,'name','retain phone labels deeper into zoom-in');
const longName = 'Henry Frank Alexander Eilola';
const layout = compactPlaqueLayout(ctx,longName,88,true);
assert.equal(layout.lines.join(' '),longName,'wrap the full name without abbreviation');
assert.ok(layout.lines.length > 1 && layout.width >= 60 && layout.height > 18);
assert.match(layout.font,/12px/);
assert.equal(plaqueDisplay(frameOf(61,42),16).mode,'name');
assert.equal(plaqueDisplay(frameOf(20),16).mode,'name','keep compact name at the old dot scale');
assert.equal(plaqueDisplay(frameOf(18),16).mode,'name');
assert.equal(plaqueDisplay(frameOf(17.99),16).mode,'dot','keep a dot at true overview scale');
assert.equal(plaqueDisplay(frameOf(25,7.99),16).mode,'dot','flattened edge plaques remain dots');
