import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadFamily } from '../src/data.js';
import { layoutSample, LAYOUT_GAPS } from '../src/layout.js';
import { GlobeScene } from '../src/scene.js';

const people = ['home', 'parent', 'aunt', 'cousin', 'child'].map(id => ({
  id, generationHint: 0, role: id === 'home' ? 'root' : 'relative',
}));
const parent = (from, to) => ({type:'parent', from, to});
const visible = [parent('aunt','cousin'), parent('cousin','child')];
const complete = [parent('parent','home'), parent('parent','aunt'), ...visible];
const globe = Object.create(GlobeScene.prototype);
const positions = layoutSample(people.filter(p => p.id !== 'parent'), globe.radius, visible, [], complete);
const level = id => Math.round(globe.surfaceXY(positions.get(id)).y / LAYOUT_GAPS.GENERATION_GAP);
assert.deepEqual(['home','aunt','cousin','child'].map(level), [0,0,-1,-2],
  'folding a link does not move all remaining generations into the home row');

// A spouse/parent edge that reappears after separately placed cards should
// trigger a fresh placement even when no cards have been added or removed.
const state = Object.assign(globe, {
  viewTargetId: 'home', fullRelationships: complete,
  relationships: visible, visibleIds: new Set(people.map(p => p.id)),
  branchLayout: layoutSample(people, globe.radius, visible),
  packedBranchIds: new Set(people.map(p => p.id)), parentBranchFamilies: [],
  relationshipPlanToken: 0, clearHover() {}, requestDraw() {},
});
state.setVisibleFamily(people, complete);
for (const {from,to} of complete) {
  const a = globe.surfaceXY(state.positions.get(from)), b = globe.surfaceXY(state.positions.get(to));
  assert(Math.abs(a.y - b.y - LAYOUT_GAPS.GENERATION_GAP * 1.20) < .01, 'a parent connector spans one generation at the Branch layout’s expanded spacing');
}
console.log('detached households keep their generations, and reconnecting cached cards reflows misplaced edges');

// Replay the mixed parent/sibling sequence that produced same-row parent
// rails on the real tree. No source data is changed by these controls.
const archive = new URL('../Poirier - Hillman - Kauppila - Eilola - Bucco - Sortonen - Perreault - Stella families..ged', import.meta.url);
const previousDocument = globalThis.document;
const previousFetch = globalThis.fetch;
const family = await (async () => {
  try {
    globalThis.document = {baseURI: 'https://example.test/'};
    globalThis.fetch = async () => new Response(fs.readFileSync(archive));
    return await loadFamily();
  } finally {
    globalThis.document = previousDocument;
    globalThis.fetch = previousFetch;
  }
})();
const scene = Object.assign(Object.create(GlobeScene.prototype), {
  positions: new Map(), closedAncestorIds: new Set(), revealedParentIds: new Set(), expandedFamilyIds: new Set(),
  siblingChoices: new Map(), openedAncestorIds: new Set(), relationshipPlanToken: 0,
  clearHover() {}, requestDraw() {}, captureBranchViewport() {}, restoreBranchViewport() {}, setLineageHighlight() {},
});
scene.setFamily(family.people, family.relationships, 'I352435523781');
const steps = [
  ['parents', 'I352435524182'],
  ['parents', 'I352435523781'],
  ['parents', 'I352435523781'],
  ['parents', 'I352435524182'],
  ['parents', 'I352464229812'],
  ['siblings', 'I352435524182'],
  ['parents', 'I352435524214'],
  ['parents', 'I352435524182'],
  ['siblings', 'I352435524214'],
  ['parents', 'I352435523781'],
  ['parents', 'I352435523781'],
  ['parents', 'I352435524182'],
  ['parents', 'I352464229812'],
  ['siblings', 'I352435524214'],
  ['siblings', 'I352464242887'],
  ['parents', 'I352464229812'],
  ['siblings', 'I352435524182'],
  ['parents', 'I352464229812'],
  ['parents', 'I40538616551'],
  ['siblings', 'I352464229812'],
];
const donna = 'I352435523781';
const spouse = 'I40538616551';
const countDonnaParents = () => scene.relationships.filter(r => r.type === 'parent' && r.to === donna).length;
function assertParentRows() {
  for (const {type,from,to} of scene.relationships) {
    if (type !== 'parent') continue;
    const a = scene.surfaceXY(scene.positions.get(from)), b = scene.surfaceXY(scene.positions.get(to));
    assert(a.y > b.y + .05, 'no visible parent should be in their child’s row or below it');
  }
}
let originalDonnaSiblings;
for (const [control, id] of steps) {
  if (control === 'parents' && id === spouse) {
    assert.equal(countDonnaParents(), 2, 'both parents are attached before switching to the spouse’s branch');
    originalDonnaSiblings = scene.siblingBranchFamilies.find(control => control.personId === donna)?.shownIds ?? [];
  }
  if (control === 'parents') scene.toggleAncestorBranch(id);
  else scene.toggleSiblingBranch(id);
  assertParentRows();
}
assert.equal(scene.activeFamilySide, spouse);
assert.equal(countDonnaParents(), 0, 'the inactive side is hidden while the spouse’s branch is in focus');
assert.ok(!scene.closedAncestorIds.has(donna), 'switching sides must not overwrite the saved ancestor expansion');
assert.ok(originalDonnaSiblings.every(id => !scene.visibleIds.has(id)), 'the inactive side’s collateral relatives stay hidden');
scene.toggleAncestorBranch(donna);
assert.equal(scene.activeFamilySide, donna);
assert.equal(countDonnaParents(), 2, 'returning to the branch restores both recorded parents');
assertParentRows();
