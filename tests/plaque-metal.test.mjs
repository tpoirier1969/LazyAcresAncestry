import assert from 'node:assert/strict';
import { PLAQUE_METALS, plaqueMetalForSex } from '../src/plaque-metal.js';

assert.equal(plaqueMetalForSex('M').id, 'oil-rubbed-bronze');
assert.equal(plaqueMetalForSex('m').id, 'oil-rubbed-bronze');
assert.equal(plaqueMetalForSex('F').id, 'rose-bronze');
assert.equal(plaqueMetalForSex('f').id, 'rose-bronze');
assert.equal(plaqueMetalForSex('U').id, 'aged-pewter');
assert.equal(plaqueMetalForSex('').id, 'aged-pewter');
assert.equal(plaqueMetalForSex('X').id, 'aged-pewter');
assert.notEqual(PLAQUE_METALS.M.rule, PLAQUE_METALS.F.rule, 'male and female inner rules should be visibly distinct');
assert.notEqual(PLAQUE_METALS.F.rule, PLAQUE_METALS.U.rule, 'unknown/unspecified treatment should remain neutral');
assert.ok(
  parseInt(PLAQUE_METALS.M.light.slice(1, 3), 16) < parseInt(PLAQUE_METALS.F.light.slice(1, 3), 16),
  'male bronze should remain visibly darker than the warmer female rose bronze',
);
assert.ok(
  parseInt(PLAQUE_METALS.F.mid.slice(1, 3), 16) > parseInt(PLAQUE_METALS.F.mid.slice(3, 5), 16),
  'female midtone should carry a clear red-brown bias',
);
assert.equal(PLAQUE_METALS.F.edge, PLAQUE_METALS.F.line, 'female frame edge and ornament line should share the silver treatment');
assert.ok(
  parseInt(PLAQUE_METALS.F.edge.slice(1, 3), 16) > 190,
  'female frame edge should be a light silver rather than a black outline',
);
assert.ok(
  parseInt(PLAQUE_METALS.F.mid.slice(1, 3), 16) >= 0xad,
  'female rose metal should remain slightly more saturated and lighter at overview scale',
);

assert.notEqual(PLAQUE_METALS.M.line, PLAQUE_METALS.M.edge);
const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
for (const shade of PLAQUE_METALS.F.finial) {
  const [r,g,b] = rgb(shade);
  assert.ok(r <= g && g <= b && b-r < 24, 'silver ornament has no rose tint');
}
for (const shade of [...PLAQUE_METALS.M.finial,PLAQUE_METALS.M.line]) {
  const [r,g,b] = rgb(shade);
  assert.ok(r > g && g > b, 'ornament, edge, and highlights read as gold');
}

for (const metal of Object.values(PLAQUE_METALS)) {
  for (const key of ['dark', 'mid', 'light', 'bright', 'edge', 'line', 'rule']) {
    assert.ok(metal[key], `${metal.id} must define ${key}`);
  }
}

console.log('plaque metal palettes distinguish dark bronze, brighter rose-silver, and neutral pewter treatments');
