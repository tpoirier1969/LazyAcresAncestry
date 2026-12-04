import assert from 'node:assert/strict';
import { ATLAS_FALLBACK_TEXTURE_URL, ATLAS_HOME_ANCHOR, ATLAS_MIN_CHANNEL } from '../src/atlas-map.js';
import {
  ATLAS_FLIP_Y,
  GlobeWebGLRenderer,
  atlasLocalToPoint,
  atlasPointToLocal,
  buildSphereMesh,
  viewingAtlasPoint,
} from '../src/globe-webgl.js';

const longitudeSegments = 16;
const latitudeSegments = 8;
const mesh = buildSphereMesh(longitudeSegments, latitudeSegments);

assert.equal(mesh.vertexCount, (longitudeSegments + 1) * (latitudeSegments + 1));
assert.equal(mesh.triangleCount, longitudeSegments * latitudeSegments * 2);
assert.equal(mesh.vertices.length, mesh.vertexCount * 5);
assert.equal(mesh.indices.length, mesh.triangleCount * 3);
assert.equal(ATLAS_FLIP_Y, false, 'atlas upload must preserve source-image top-to-bottom orientation');

const home = atlasPointToLocal(ATLAS_HOME_ANCHOR.longitude, ATLAS_HOME_ANCHOR.latitude);
assert.ok(Math.abs(home.x) < 1e-10 && Math.abs(home.y) < 1e-10 && home.z < -0.999999999, 'Upper Peninsula home anchor must sit at the genealogy viewing apex');
const homeBack = atlasLocalToPoint(home);
assert.ok(Math.abs(homeBack.longitude - ATLAS_HOME_ANCHOR.longitude) < 1e-8);
assert.ok(Math.abs(homeBack.latitude - ATLAS_HOME_ANCHOR.latitude) < 1e-8);
const homeView = viewingAtlasPoint(0, 0);
assert.ok(Math.abs(homeView.longitude - ATLAS_HOME_ANCHOR.longitude) < 1e-8, 'unrotated view should center the global map on the geographic home anchor');
assert.ok(Math.abs(homeView.latitude - ATLAS_HOME_ANCHOR.latitude) < 1e-8);

const referencePoints = [
  { longitude: -122.3, latitude: 47.6 },
  { longitude: 12.5, latitude: 41.9 },
  { longitude: 151.2, latitude: -33.9 },
];
referencePoints.forEach(point => {
  const local = atlasPointToLocal(point.longitude, point.latitude);
  const restored = atlasLocalToPoint(local);
  assert.ok(Math.abs(restored.longitude - point.longitude) < 1e-8, `longitude round-trip failed for ${point.longitude}`);
  assert.ok(Math.abs(restored.latitude - point.latitude) < 1e-8, `latitude round-trip failed for ${point.latitude}`);
});

const eastOfHome = atlasPointToLocal(ATLAS_HOME_ANCHOR.longitude + 1, ATLAS_HOME_ANCHOR.latitude);
const westOfHome = atlasPointToLocal(ATLAS_HOME_ANCHOR.longitude - 1, ATLAS_HOME_ANCHOR.latitude);
const northOfHome = atlasPointToLocal(ATLAS_HOME_ANCHOR.longitude, ATLAS_HOME_ANCHOR.latitude + 1);
const southOfHome = atlasPointToLocal(ATLAS_HOME_ANCHOR.longitude, ATLAS_HOME_ANCHOR.latitude - 1);
assert.ok(eastOfHome.x > 0 && westOfHome.x < 0, 'east/west must remain right/left around the home anchor');
assert.ok(northOfHome.y > 0 && southOfHome.y < 0, 'north/south must remain up/down around the home anchor');

const vertex = index => {
  const offset = index * 5;
  return {
    x: mesh.vertices[offset],
    y: mesh.vertices[offset + 1],
    z: mesh.vertices[offset + 2],
    u: mesh.vertices[offset + 3],
    v: mesh.vertices[offset + 4],
  };
};

for (let i = 0; i < mesh.vertexCount; i += 1) {
  const p = vertex(i);
  assert.ok(Math.abs(Math.hypot(p.x, p.y, p.z) - 1) < 1e-5, 'sphere vertices must remain unit length');
  assert.ok(p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1, 'UVs must remain inside the atlas texture');
}

const productionMesh = buildSphereMesh();
assert.ok(productionMesh.vertexCount < 65536, 'default atlas mesh must remain safe for Uint16 element indices');

console.log('WebGL atlas inverse geography, orientation, and global mesh remain stable without rectangular regional patches');

// An SVG can load successfully even when its embedded raster fails. Force
// that decode failure and make sure the illustrated fallback still paints
// sea and land when the browser cannot create a WebGL context.
const madeImage = [];
const colorBands = new Uint8ClampedArray(8 * 4 * 4);
for (let i = 0; i < 8 * 4; i += 1) {
  colorBands.set(i % 2 ? [230, 181, 96, 255] : [45, 206, 199, 255], i * 4);
}
let softwareFrame;
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => ({
  ok: true,
  text: async () => '<svg><image href="data:image/jpeg;base64,broken"/></svg>',
});
globalThis.Image = class {
  events = {};
  naturalWidth = 8;
  naturalHeight = 4;
  addEventListener(type, fn) { this.events[type] = fn; }
  set src(value) {
    madeImage.push(value);
    queueMicrotask(() => this.events[value.startsWith('data:') ? 'error' : 'load']());
  }
};
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      drawImage() {},
      getImageData: () => ({ width: 8, height: 4, data: colorBands }),
      createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: image => { softwareFrame = image.data; },
    }),
  }),
};
try {
  const renderer = await new Promise(resolve => {
    const result = new GlobeWebGLRenderer({
      getContext: () => null,
      addEventListener() {},
    }, 'fixtures/legacy-atlas.svg', () => resolve(result));
  });
  assert.deepEqual(madeImage, ['data:image/jpeg;base64,broken', ATLAS_FALLBACK_TEXTURE_URL]);
  assert.equal(renderer.available, false);
  let composite = 0;
  const destination = { canvas: { width: 120, height: 200 }, drawImage: () => { composite += 1; } };
  const camera = { cx: 60, cy: 100, focal: 130, centerZ: 125 };
  assert.ok(renderer.render(camera, 0, 0, 50, destination));
  const sampled = [...softwareFrame].filter((_, i) => i % 4 === 0);
  assert.ok(sampled.some(red => red > 200), 'software atlas must paint land, not just a solid sphere');
  assert.ok(sampled.some(red => red === ATLAS_MIN_CHANNEL), 'software atlas must enforce the floor even for dark source art');
  for (let offset = 0; offset < softwareFrame.length; offset += 4) {
    if (softwareFrame[offset + 3] === 255) assert.ok(softwareFrame.slice(offset, offset + 3).every(channel => channel >= ATLAS_MIN_CHANNEL));
  }
  assert.equal(softwareFrame[3], 0, 'space outside the globe remains transparent');
  assert.ok(renderer.render(camera, 0.8, 0.1, 50, destination));
  assert.notDeepEqual([...softwareFrame].filter((_, i) => i % 4 === 0), sampled, 'map rotates with the interactive tree');
  assert.equal(composite, 2);
} finally {
  globalThis.fetch = originalFetch;
  delete globalThis.Image;
  delete globalThis.document;
}
