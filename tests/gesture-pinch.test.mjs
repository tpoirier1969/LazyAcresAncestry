import assert from 'node:assert/strict';
import { projectSpherePoint, rotatePoint } from '../src/geometry.js';
import { surfaceUnderPointer } from '../src/zoom-anchor.js';

globalThis.document = { getElementById: () => null };
globalThis.window = { addEventListener() {} };
globalThis.matchMedia = () => ({ matches: true });
globalThis.ResizeObserver = class { observe() {} };
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.devicePixelRatio = 1;

const listeners = new Map();
const canvas = {
  width: 400, height: 800, dataset: {},
  getContext: () => ({}),
  getBoundingClientRect: () => ({ left: 12, top: 70, width: 400, height: 800 }),
  addEventListener: (event, fn) => listeners.set(event, fn),
  setPointerCapture() {},
};
const { GlobeScene } = await import('../src/scene-core.js');
const scene = new GlobeScene(canvas, () => {});
let selections = 0;
scene.pick = () => selections++;

function touch(event, id, x, y) {
  listeners.get(event)({
    pointerType: 'touch', pointerId: id,
    clientX: x + 12, clientY: y + 70, offsetX: x, offsetY: y,
  });
}

const down = (id, x, y) => touch('pointerdown', id, x, y);
const move = (id, x, y) => touch('pointermove', id, x, y);
const up = id => touch('pointerup', id, 0, 0);

scene.cameraGap = 30;
const start = scene.cameraGap;
const anchor = surfaceUnderPointer(190, 365, scene.camera(), scene.radius, scene.yaw, scene.pitch);
assert.ok(anchor);
down(1, 150, 365);
down(2, 230, 365);
move(1, 130, 375);
move(2, 290, 375);
assert.equal(scene.cameraGap, start / 2);
const projected = projectSpherePoint(rotatePoint(anchor, scene.yaw, scene.pitch), scene.camera(), scene.radius);
assert.ok(Math.hypot(projected.x - 210, projected.y - 375) < 0.3, 'pinch follows the moving midpoint');
move(1, 170, 375);
move(2, 250, 375);
assert.equal(scene.cameraGap, start);

down(3, 100, 460);
const beforeThirdMove = scene.cameraGap;
move(3, 75, 435);
assert.equal(scene.cameraGap, beforeThirdMove, 'a third contact does not interrupt the active pair');
up(2);
assert.equal(scene.cameraGap, beforeThirdMove, 'rebase two remaining contacts without jumping');
touch('pointercancel', 3, 75, 435);
const rotated = scene.yaw;
move(1, 195, 375);
assert.notEqual(scene.yaw, rotated, 'first finger can smoothly continue panning');
up(1);
assert.equal(selections, 0, 'pinching or panning must not select a plaque');

down(4, 180, 350);
move(4, 230, 350);
up(4);
assert.equal(selections, 0);
down(5, 180, 350);
up(5);
assert.equal(selections, 1, 'ordinary taps still select a plaque');
down(6, 180, 350);
touch('lostpointercapture', 6, 180, 350);
up(6);
assert.equal(selections, 1, 'capture loss clears the gesture without selecting');

scene.cameraGap = 4;
down(7, 160, 365);
down(8, 240, 365);
move(7, 110, 365);
assert.equal(scene.cameraGap, 3.8, 'pinching respects the existing near bound');
move(7, 111, 365);
assert(scene.cameraGap > 3.8, 'reversing at the minimum responds immediately');
up(7); up(8);

console.log('two-finger pinch scaling, midpoint, finger handoff, bounds, tap, and cancellation verified');
