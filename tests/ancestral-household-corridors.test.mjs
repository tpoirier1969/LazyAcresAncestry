import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadFamily } from '../src/data.js';
import { buildRelationshipGroups, GlobeScene, planFamilyRoutes } from '../src/scene.js';
import {layoutSample} from '../src/layout.js';
import { FAMILY_VIEW_SPACING, spreadFamilyLayout } from '../src/layout-spacing.js';

const here = new URL('../', import.meta.url);
const gedcom = fs.readdirSync(here).find(name => name.endsWith('.ged'));
const text = fs.readFileSync(new URL(gedcom, here), 'utf8');
globalThis.document = { baseURI: 'https://example.invalid/' };
globalThis.fetch = async () => ({ ok: true, text: async () => text });
const family = await loadFamily();

// Regression for opening Donna's ancestors one arrow at a time from the home
// view: the two different origin households must never share a route corridor.
const donna = 'I352435523781';
const parents = {
  father: 'I352435524182',
  mother: 'I352435524214',
};
const routes = { father: 'F915', mother: 'F1018' };
const home = family.people.find(person => person.role === 'root').id;

function makeScene(target) {
  const scene = Object.assign(Object.create(GlobeScene.prototype), {
    relationshipPlanToken: 0,
    expandedFamilyIds: new Set(), closedAncestorIds: new Set(), revealedParentIds: new Set(),
    openedAncestorIds: new Set(), siblingChoices: new Map(),
    visitedFamilySides: new Set(), activeFamilySide: null,
    visibleIds: new Set(), packedBranchIds: new Set(),
    captureBranchViewport: () => null, clearHover() {}, requestDraw() {},
  });
  scene.setFamily(family.people, family.relationships, target);
  return scene;
}

function verify(scene, compact) {
  const point = id => scene.surfaceXY(scene.positions.get(id));
  const fatherX = point(parents.father).x, motherX = point(parents.mother).x;
  assert.ok(fatherX < motherX, 'parent couple retained its left-to-right order');
  const midpoint = (fatherX + motherX) / 2;
  const [paternal, maternal] = [routes.father, routes.mother]
    .map(id => scene.relationshipPlan.familyRoutes.find(route => route.familyId === id));
  assert.ok(paternal && maternal, 'both documented parent lines are routed');
  assert.deepEqual([paternal.parents.length, maternal.parents.length], [2, 2]);
  assert.ok(paternal.parentMaxX <= midpoint && maternal.parentMinX >= midpoint,
    'both plaques in each grandparent household stay on their own child’s side');
  assert.ok(paternal.maxX < maternal.minX, 'the two grandparent routes use disjoint horizontal corridors');
  assert.ok(paternal.source.y > point(parents.father).y && maternal.source.y > point(parents.mother).y);
  if (compact) {
    assert.ok(Math.abs(paternal.source.x - fatherX) < FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP + .25);
    assert.ok(Math.abs(maternal.source.x - motherX) < FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP + .25);
  }
}

for (const directions of [['father', 'mother'], ['mother', 'father']]) {
  const scene = makeScene(home);
  scene.focusedId = home;
  scene.toggleAncestorBranch(donna);
  const anchors = [home, donna, ...Object.values(parents)].map(id => [id, scene.positions.get(id)]);
  const first = parents[directions[0]];
  scene.toggleAncestorBranch(first);
  const firstRoute = scene.relationshipPlan.familyRoutes.find(route => route.familyId === routes[directions[0]]);
  const firstPositions = firstRoute.parents.map(id => [id, scene.positions.get(id)]);
  scene.toggleAncestorBranch(parents[directions[1]]);
  for (const [id, previous] of anchors) assert.equal(scene.positions.get(id), previous);
  const shifts = firstPositions.map(([id, previous]) =>
    scene.surfaceXY(scene.positions.get(id)).x - scene.surfaceXY(previous).x);
  assert.ok(Math.abs(shifts[0] - shifts[1]) < 1e-6, 'the already-open couple remains intact');
  assert.ok(shifts.every(shift => Math.abs(shift) <= FAMILY_VIEW_SPACING.MIN_PERSON_GAP));
  verify(scene, true);
  const beforeFold = new Map(scene.positions);
  scene.toggleAncestorBranch(first);
  scene.toggleAncestorBranch(first);
  for (const [id, previous] of beforeFold) assert.equal(scene.positions.get(id), previous, 'reopen uses the saved layout');
  verify(scene, true);
}
const donnaScene = makeScene(donna);
verify(donnaScene, false);

// The initially visible home tree also has a large set of paternal siblings.
// These can't pull the bloodline or its shared rail past the other spouse.
const homeScene = makeScene(home);
const roy = 'I40538616541', clara = 'I40538615169';
const homeX = id => homeScene.surfaceXY(homeScene.positions.get(id)).x;
const middle = (homeX(roy) + homeX(clara)) / 2;
const routeFor = id => homeScene.relationshipPlan.familyRoutes.find(route => route.familyId === id);
const royFamily = routeFor('F512'), claraFamily = routeFor('F718');
assert.ok(royFamily.children.some(({ id }) => id === roy));
assert.ok(claraFamily.children.some(({ id }) => id === clara));
assert.ok(royFamily.parentMaxX < middle && claraFamily.parentMinX > middle,
  'Roy’s grandparents stay left and Clara’s grandparents stay right in the original home window');
assert.ok(royFamily.maxX < claraFamily.minX,
  'all visible sibling descents fit in their own family route, even in the larger household');
const crossingCount = routes => routes.reduce((sum, route) =>
  sum + Object.values(route.crossings || {}).flat().length, 0);
for (const scene of [homeScene, donnaScene]) {
  const base = layoutSample(scene.people, scene.radius, scene.relationships);
  const baselinePositions = spreadFamilyLayout(base, scene.people, scene.relationships, scene.radius, scene.fullRelationships);
  const { familyGroups } = buildRelationshipGroups(scene.relationships, scene.visibleIds, scene.people);
  const arrowIds = scene.parentBranchFamilies.map(({personId}) => personId);
  const renderedRoutes = planFamilyRoutes(familyGroups, id => scene.surfaceXY(scene.positions.get(id)), arrowIds);
  assert.equal(crossingCount(scene.relationshipPlan.familyRoutes), crossingCount(renderedRoutes),
    'the scored route uses the same points as a route rebuilt from the rendered layout');
  const baselineRoutes = planFamilyRoutes(familyGroups,
    id => scene.surfaceXY(baselinePositions.get(id)), scene.parentBranchFamilies.map(({personId}) => personId));
  assert.ok(crossingCount(scene.relationshipPlan.familyRoutes) <= crossingCount(baselineRoutes),
    'fixing the highlighted families must not increase the complete view’s crossing count');
}
const separate = makeScene(home);
const paternalSibling = 'I352464230911', maternalSiblings = ['I352494082996', 'I352464367000'];
separate.toggleAncestorBranch(donna);
separate.toggleAncestorBranch(parents.father);
separate.toggleAncestorBranch(parents.mother);
assert(!separate.visibleIds.has(paternalSibling) && maternalSiblings.every(id => !separate.visibleIds.has(id)),
  'parent arrows do not open the siblings of each ancestor');
separate.toggleSiblingBranch(parents.father);
separate.toggleSiblingBranch(parents.mother);
assert(separate.visibleIds.has(paternalSibling) && maternalSiblings.every(id => separate.visibleIds.has(id)),
  'the independent sibling arrows show both households');
for (const sibling of [paternalSibling, ...maternalSiblings]) for (const link of family.relationships) {
  if (link.type !== 'spouse' || (link.from !== sibling && link.to !== sibling)) continue;
  assert(separate.visibleIds.has(link.from) && separate.visibleIds.has(link.to),
    'recorded spouses follow each newly shown sibling');
}
verify(separate, false);
separate.toggleSiblingBranch(parents.mother);
assert(maternalSiblings.every(id => !separate.visibleIds.has(id)) && separate.visibleIds.has(paternalSibling),
  'siblings can be folded independently across the two lines');
for (const parent of Object.values(parents)) {
  assert(separate.parentBranchFamilies.find(control => control.personId === parent)?.expanded);
}
const deep = makeScene(home);
const depths = new Map([[donna, 0]]);
const queue = [donna], checked = new Set();
for (const id of queue) {
  const depth = depths.get(id);
  if (depth > 3) continue;
  const parents = family.relationships.filter(link => link.type === 'parent' && link.to === id);
  const parentControl = deep.parentBranchFamilies.find(control => control.personId === id);
  if (parentControl && !parentControl.expanded) deep.toggleAncestorBranch(id);
  const siblingControl = deep.siblingBranchFamilies.find(control => control.personId === id);
  if (siblingControl && !siblingControl.expanded) deep.toggleSiblingBranch(id);
  for (const parent of parents) {
    if (!depths.has(parent.from)) { depths.set(parent.from, depth + 1); queue.push(parent.from); }
    for (const link of family.relationships) {
      if (link.type !== 'parent' || link.from !== parent.from || link.to === id) continue;
      checked.add(id + '|' + link.to);
      assert.ok(deep.visibleIds.has(link.to), 'the separate sibling control reaches documented full and half siblings at depth');
    }
  }
}
assert.ok(checked.size >= 50, 'exercise the original omitted groups across several generations');
console.log('Donna’s two arrow orders and the initially visible Poirier/Bucco households have separate grandparent routes.');
