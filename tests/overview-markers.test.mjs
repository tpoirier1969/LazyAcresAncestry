import assert from 'node:assert/strict';
import { GlobeScene } from '../src/scene-core.js';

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
