import assert from 'node:assert/strict';
import { closedAncestorLink, idsAfterAncestorFolds, parentBranchControls } from '../src/tree-view.js';
import { GlobeScene } from '../src/scene.js';

const people = ['me', 'mother', 'father', 'maternal grandmother', 'maternal grandfather', 'paternal grandmother', 'paternal grandfather', 'paternal great-grandmother', 'paternal great-grandfather', 'paternal granduncle', 'shared ancestor', 'unplaced'].map(id => ({id, name: id}));
const parent = (from, to, familyId) => ({from, to, type: 'parent', familyId});
const family = (familyId, parents, children) => parents.flatMap(from => children.map(to => parent(from,to,familyId))).concat(
  parents.length === 2 ? [{from: parents[0], to: parents[1], type: 'spouse', familyId}] : [],
);
const links = [
  ...family('me', ['mother','father'], ['me']),
  ...family('mother', ['maternal grandmother','maternal grandfather'], ['mother']),
  ...family('father', ['paternal grandmother','paternal grandfather'], ['father']),
  ...family('paternal gm', ['paternal great-grandmother','paternal great-grandfather'], ['paternal grandmother','paternal granduncle']),
  parent('shared ancestor', 'maternal grandmother', 'maternal great'),
  parent('shared ancestor', 'paternal grandfather', 'paternal great'),
  {from:'shared ancestor',to:'mother',type:'alternate-parent'},
];
const all = new Set(people.map(p => p.id));
const original = (closed = []) => idsAfterAncestorFolds(all, new Set(closed), links, 'me');
const momFold = original(['mother']);
assert(momFold.has('mother') && momFold.has('father') && momFold.has('unplaced'));
assert(!momFold.has('maternal grandmother') && !momFold.has('maternal grandfather'));
assert(momFold.has('shared ancestor'), 'shared ancestor stays reachable from the other branch');
assert(closedAncestorLink(links.at(-1), new Set(['mother'])), 'a shared person must not leave a closed alternate edge drawn');
const nested = original(['mother','paternal grandmother']);
assert(nested.has('paternal grandmother') && nested.has('paternal grandfather'));
assert(!nested.has('paternal great-grandmother') && !nested.has('paternal granduncle'));
assert.equal(parentBranchControls(nested, people, links, new Set(['mother','paternal grandmother'])).find(b=>b.personId==='mother').expanded,false);
assert.equal(parentBranchControls(nested, people, links).find(b=>b.personId==='father').expanded,true);
assert.deepEqual(parentBranchControls(new Set(['paternal grandmother', 'paternal granduncle']), people, links).map(({personId,expanded})=>[personId,expanded]), [
  ['paternal grandmother',false], ['paternal granduncle',false],
], 'siblings each have their own collapsed control instead of an averaged position');

// Exercise the real scene's toggle and layout pipeline without a canvas.
const globe = Object.assign(Object.create(GlobeScene.prototype), {
  fullPeople: people,
  fullRelationships: links,
  viewTargetId: 'me',
  focusedId: 'me',
  relationships: [],
  positions: new Map(),
  branchLayout: new Map(),
  baseVisibleIds: all,
  closedAncestorIds: new Set(),
  expandedFamilyIds: new Set(),
  revealedParentIds: new Set(),
  relationshipPlanToken: 0,
  captureBranchViewport: () => null,
  clearHover() {},
  requestDraw() {},
});
globe.applyWindowView();
const baseline = new Map(globe.positions);
const assertStill = () => {
  for (const [id, point] of globe.positions) assert.equal(point, baseline.get(id), `must not move ${id}`);
};
globe.toggleAncestorBranch('mother');
assert.deepEqual(globe.visibleIds, momFold);
assertStill();
globe.toggleAncestorBranch('paternal grandmother');
assert.deepEqual(globe.visibleIds, nested);
assertStill();
globe.toggleAncestorBranch('father');
assert(!globe.visibleIds.has('paternal grandmother'));
globe.toggleAncestorBranch('father');
assert.deepEqual(globe.visibleIds, nested, 'reopening an outer gate preserves the inner branch state');
assertStill();
globe.toggleAncestorBranch('mother');
assert(globe.visibleIds.has('maternal grandmother') && !globe.visibleIds.has('paternal great-grandmother'));
assertStill();
globe.toggleAncestorBranch('paternal grandmother');
assert.deepEqual(globe.visibleIds, all);
assertStill();
assert.equal(globe.revealedParentIds.size, 0, 'reopening a default branch should not add extra expansion state');

// Expand only the chosen person’s documented parents if not in the initial
// window, without moving unrelated cards as the new positions are allocated.
globe.baseVisibleIds = new Set(['me','mother','father','paternal grandmother','paternal grandfather']);
globe.branchLayout = new Map();
globe.applyWindowView();
const before = new Map(globe.positions);
globe.toggleAncestorBranch('paternal grandmother');
assert(globe.visibleIds.has('paternal great-grandfather') && !globe.visibleIds.has('paternal granduncle'));
for (const [id, point] of before) assert.equal(globe.positions.get(id), point);

console.log('independent multi-generation ancestor folds keep shared paths and preserve existing plaque positions');
