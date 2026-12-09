import assert from 'node:assert/strict';
import { browserTreeViewStore, resolveTreePersonLink } from '../src/browser-tree-view.js';

const key = 'lazy_acres_ancestry_tree_view';
const fixture = {
  viewTargetId: 'home', focusedId: 'father', selectedId: 'father', panelOpen: false,
  activeFamilySide: 'home', visitedFamilySides: ['home'],
  revealedParentIds: ['father'], openedAncestorIds: [], closedAncestorIds: ['mother'],
  expandedFamilyIds: ['household'], siblingChoices: [['father', true], ['mother', false]],
  camera: { yaw: -0.3, pitch: 0.8, gap: 17 },
};
const data = new Map();
let writes = 0;
const host = { localStorage: { getItem: k => data.get(k), setItem(k, v) { writes++; data.set(k, v); } } };
const people = new Set(['home', 'father', 'mother']);
const groups = new Set(['household']);
const store = browserTreeViewStore(host, people, groups);
assert.equal(store.load(), null);
store.save(fixture);
store.save(fixture);
assert.equal(writes, 1);
assert.deepEqual(browserTreeViewStore(host, people, groups).load(), { ...fixture, schema: 1 });

for (const attempted of [
  { focusedId: 'PRIVATE_PERSON' },
  { siblingChoices: [['PRIVATE_PERSON', true]] },
  { expandedFamilyIds: ['PRIVATE_FAMILY'] },
  { camera: { ...fixture.camera, gap: Infinity } },
]) store.save({ ...fixture, ...attempted });
assert.equal(writes, 1);
assert(!data.get(key).includes('PRIVATE'));
const widestView = { ...fixture, camera: { ...fixture.camera, gap: 520 } };
store.save(widestView);
assert.equal(browserTreeViewStore(host, people, groups).load().camera.gap, 520);
store.save({ ...fixture, camera: { ...fixture.camera, gap: 521 } });
assert.equal(browserTreeViewStore(host, people, groups).load().camera.gap, 520);
store.save(fixture);


const changed = new Set(['home', 'mother']);
const restored = browserTreeViewStore(host, changed, new Set()).load();
assert.equal(restored.focusedId, 'home');
assert.equal(restored.camera, null, 'a removed focus must not restore a stale camera');
assert.deepEqual(restored.revealedParentIds, []);
assert.deepEqual(restored.expandedFamilyIds, []);
assert.deepEqual(restored.siblingChoices, [['mother', false]]);
assert.equal(browserTreeViewStore(host, changed, groups).load().selectedId, null);
assert.equal(browserTreeViewStore(host, new Set(), groups).load(), null);

for (const bad of ['{', 'false', JSON.stringify({ ...fixture, schema: 9 }), JSON.stringify({ ...fixture, schema: 1, camera: {} })]) {
  data.set(key, bad);
  assert.equal(store.load(), null);
}

const blocked = browserTreeViewStore({ get localStorage() { throw new Error('denied'); } }, people, groups);
assert.equal(blocked.load(), null);
assert.doesNotThrow(() => blocked.save(fixture));
const full = browserTreeViewStore({ localStorage: { setItem() { throw new Error('full'); } } }, people, groups);
assert.doesNotThrow(() => full.save(fixture));
console.log('Browser view survives storage round trips without persisting private IDs; stale and blocked storage are safe');


const peopleByLink = [
  {id:'I10'}, {id:'I20', living:true}, {id:'I30', privateRelative:true},
  {id:'I_LAA_PRIVATE_EXAMPLE', privateRelative:true},
];
const publicLinks = new Set(['I10','I20']);
const merges = [
  {remove:'I111',keep:'I112'}, {remove:'I112',keep:'I10'},
  {remove:'I201',keep:'I20'}, {remove:'I301',keep:'I30'},
  {remove:'I401',keep:'I402'}, {remove:'I402',keep:'I401'},
  {remove:'I501',keep:'I_LAA_PRIVATE_EXAMPLE'},
  {remove:'I_LAA_PRIVATE_MISSING',keep:'I10'},
];
assert.equal(resolveTreePersonLink(' @i111@ ',peopleByLink,publicLinks,merges)?.id,'I10');
assert.equal(resolveTreePersonLink('I20',peopleByLink,publicLinks,merges)?.id,'I20','a direct link keeps existing access behavior');
assert.equal(resolveTreePersonLink('I_LAA_PRIVATE_EXAMPLE',peopleByLink,publicLinks,merges)?.id,'I_LAA_PRIVATE_EXAMPLE','the authorized population controls direct links');
assert.equal(resolveTreePersonLink('I_LAA_PRIVATE_EXAMPLE',peopleByLink.slice(0,2),publicLinks,merges),null);
for (const id of ['I201','I301','I401','I501','I_LAA_PRIVATE_MISSING','I9999','']) {
  assert.equal(resolveTreePersonLink(id,peopleByLink,publicLinks,merges),null,id);
}
