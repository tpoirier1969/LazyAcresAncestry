import assert from 'node:assert/strict';
import { closedAncestorLink, idsAfterAncestorFolds, parentBranchControls, siblingBranchView, branchControlClearance } from '../src/tree-view.js';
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
  openedAncestorIds: new Set(),
  siblingChoices: new Map(),
  activeFamilySide: 'me',
  visitedFamilySides: new Set(['me']),
  packedBranchIds: new Set(),
  visibleIds: new Set(),
  expandedFamilyIds: new Set(),
  revealedParentIds: new Set(),
  relationshipPlanToken: 0,
  captureBranchViewport: () => null,
  clearHover() {},
  requestDraw() {},
});
globe.applyWindowView();
// Collateral households require explicit expansion; disconnected cards never render.
const drawable = ids => new Set([...ids].filter(id => id !== 'unplaced' && id !== 'paternal granduncle'));
const assertLayout = () => {
  assert.deepEqual(new Set(globe.positions.keys()), globe.visibleIds);
  for (const [id, point] of globe.positions) {
    assert([point.x, point.y, point.z].every(Number.isFinite), `finite position for ${id}`);
  }
};
assert.deepEqual(globe.visibleIds, drawable(all));
assertLayout();
const beforeFoldPoints=new Map(globe.positions);
globe.toggleAncestorBranch('mother');
assert.equal(globe.focusedId,'mother','branch owner is focused');
for(const [id,point] of globe.positions)assert.equal(point,beforeFoldPoints.get(id),'fold does not move any surviving card');
assert.deepEqual(globe.visibleIds, drawable(momFold));
assertLayout();
globe.toggleAncestorBranch('paternal grandmother');
assert.deepEqual(globe.visibleIds, drawable(nested), 'closing parents must not implicitly expand siblings');
assertLayout();
globe.toggleAncestorBranch('father');
assert(!globe.visibleIds.has('paternal grandmother'));
globe.toggleAncestorBranch('father');
assert.deepEqual(globe.visibleIds, drawable(nested), 'reopening an outer gate preserves both inner controls');
assertLayout();
globe.toggleAncestorBranch('mother');
assert(globe.visibleIds.has('maternal grandmother') && !globe.visibleIds.has('paternal great-grandmother'));
assertLayout();
globe.toggleAncestorBranch('paternal grandmother');
assert.deepEqual(globe.visibleIds, drawable(all));
assertLayout();
assert([...globe.revealedParentIds].every(id => all.has(id)), 'reopening a branch only reveals recorded parents');

// Start with a smaller window and verify that opening ancestry reveals only
// documented parents, not collateral households.
globe.baseVisibleIds = new Set(['me','mother','father','paternal grandmother','paternal grandfather']);
globe.branchLayout = new Map();
globe.closedAncestorIds.clear();
globe.openedAncestorIds.clear();
globe.revealedParentIds.clear();
globe.siblingChoices.clear();
globe.applyWindowView();
globe.toggleAncestorBranch('paternal grandmother');
assert(globe.visibleIds.has('paternal great-grandfather') && !globe.visibleIds.has('paternal granduncle'));
assertLayout();

// Sibling controls remain usable with the origin parents folded, and do
// not unfold them or affect the selected ancestor’s child.
globe.toggleAncestorBranch('paternal grandmother');
const collapsed = new Set(globe.closedAncestorIds);
assert(!globe.visibleIds.has('paternal great-grandmother'));
globe.toggleSiblingBranch('paternal grandmother');
assert(globe.visibleIds.has('paternal granduncle'));
assert(globe.visibleIds.has('father'));
assert(!globe.visibleIds.has('paternal great-grandmother'));
assert.deepEqual(globe.closedAncestorIds, collapsed);
globe.toggleAncestorBranch('paternal grandmother');
assert(globe.visibleIds.has('paternal great-grandmother') && globe.visibleIds.has('paternal granduncle'));
globe.toggleSiblingBranch('paternal grandmother');
assert(!globe.visibleIds.has('paternal granduncle') && globe.visibleIds.has('paternal great-grandmother'));

console.log('independent multi-generation ancestor folds keep shared paths, explicit siblings and connected plaques');

// One shared recorded parent qualifies, but not a step relationship. A
// sibling's spouse is shown even when the parent household is off screen.
const labels = ['home','dad','mom','half','half-spouse','other-parent','step','step-parent','child'];
const familyLinks = [
  ...family('original', ['dad','mom'], ['home']),
  ...family('other', ['dad','other-parent'], ['half']),
  ...family('step', ['other-parent','step-parent'], ['step']),
  ...family('current', ['home'], ['child']),
  {type:'spouse',from:'half',to:'half-spouse',familyId:'half-spouses'},
];
const p = labels.map(id => ({id, name:id}));
const ids = new Set(['home','child']);
const closed = new Set(['home']);
const view = choices => siblingBranchView(ids, ids, new Map(choices), closed, p, familyLinks, 'home');
assert.equal(view([]).controls.find(x => x.personId === 'home').expanded, false);
const shown = view([['home',true]]);
assert.deepEqual(shown.visible, new Set(['home','child','half','half-spouse']));
assert.deepEqual(shown.lateralLinks, [{from:'half',to:'home'}]);
assert.deepEqual(view([['home',false]]).visible, ids);

// The side arrow is separate from the up arrow, points away from a visible
// spouse card, and offers a named keyboard-accessible button on a phone width.
const buttons = [];
const previousDocument = globalThis.document;
globalThis.document = { createElement() {
  const attrs = new Map();
  return { style: {setProperty(k,v){this[k]=v;}}, dataset: {}, setAttribute: (k,v) => attrs.set(k,v),
    getAttribute: k => attrs.get(k), addEventListener(event, listener) { this[event] = listener; }, remove() {} };
} };
try {
  const ui = Object.assign(Object.create(GlobeScene.prototype), {
    ancestorButtonLayer: { clientWidth: 390, clientHeight: 750, appendChild: button => buttons.push(button) },
    siblingButtons: new Map(),
    ancestorButtons: new Map(),
    parentBranchFamilies: [{personId:'home', name:'Home', expanded:false}],
    siblingBranchFamilies: [{personId:'home', name:'Home', expanded:false}],
    relationshipPlan: { spousePairs: [['home','partner']] },
    toggleSiblingBranch: id => assert.equal(id, 'home'),
  });
  const hits = new Map([
    ['home',{x:120,y:100,width:50,height:24,placement:{a:1,b:0,c:0,d:1,e:120,f:100,width:50}}],
    ['partner',{x:170,y:100,width:50,height:24,placement:{a:1,b:0,c:0,d:1,e:170,f:100,width:50}}],
  ]);
  const clearance=branchControlClearance([...hits.values()],390,750);
  ui.syncAncestorButtons(hits,clearance);
  ui.syncSiblingButtons(hits,clearance);
  assert.equal(buttons.length, 2);
  assert.equal(buttons[1].type, 'button');
  assert.equal(buttons[1].dataset.side, 'left');
  assert.equal(buttons[1].getAttribute('aria-label'), 'Show siblings and their spouses for Home');
  assert.notEqual(buttons[0].style.top, buttons[1].style.top);
  buttons[1].click();
} finally { globalThis.document = previousDocument; }

// A shared ancestor on a spouse's side must behave exactly like one on
// the focus person's side. Unrelated parent/child links must stay untouched.
{
  const ids = ['focus', 'partner', 'dad', 'mom', 'shared', 'uncle', 'uncle-mate'];
  const cards = ids.map(id => ({id, name:id}));
  const edges = [
    ...family('marriage', ['focus','partner'], []),
    ...family('origin', ['dad','mom'], ['partner']),
    ...family('dad-origin', ['shared'], ['dad','uncle']),
    ...family('mom-origin', ['shared'], ['mom']),
    ...family('uncle-marriage', ['uncle','uncle-mate'], []),
  ];
  const allIds = new Set(ids);
  const folded = idsAfterAncestorFolds(allIds, new Set(['dad']), edges, 'focus');
  assert(folded.has('shared'), 'an open branch of the focus spouse still reaches the shared ancestor');
  const lateral = siblingBranchView(allIds, allIds, new Map([['uncle', false]]), new Set(), cards, edges, 'focus');
  assert(lateral.visible.has('dad'), 'a sibling control cannot take a visible direct parent out of the partner’s tree');
  assert(lateral.visible.has('mom'));
}
