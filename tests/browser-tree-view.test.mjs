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

// Loading a legacy view follows only already-approved public deceased mergers.
const migrationData = new Map();
const migrationHost = {localStorage: {getItem: k => migrationData.get(k), setItem: (k, v) => migrationData.set(k, v)}};
const migrate = browserTreeViewStore(migrationHost, new Set([...publicLinks, 'home', 'mother']), groups,
  id => resolveTreePersonLink(id, peopleByLink, publicLinks, merges)?.id);
const legacy = {...fixture, schema: 1, viewTargetId:'I111', focusedId:'I111', selectedId:'I111', activeFamilySide:'I111',
  revealedParentIds:[], siblingChoices:[['mother', false]]};
migrationData.set(key, JSON.stringify(legacy));
const migrated = migrate.load();
assert.equal(migrated.viewTargetId,'I10');
assert.equal(migrated.focusedId,'I10');
assert.equal(migrated.selectedId,'I10');
assert.equal(migrated.activeFamilySide,'I10');
assert.equal(migrated.camera,null,'a merged root must be recentered, not aimed at the retired layout');
assert.deepEqual(migrated.closedAncestorIds,['mother']);
assert.deepEqual(migrated.siblingChoices,[['mother', false]]);
assert.equal(JSON.parse(migrationData.get(key)).viewTargetId,'I111','load alone does not write');
migrate.save({...migrated,camera:fixture.camera});
assert.equal(JSON.parse(migrationData.get(key)).viewTargetId,'I10');
for (const id of ['I201','I301','I401','I501','I_LAA_PRIVATE_MISSING','I9999']) {
  migrationData.set(key,JSON.stringify({...legacy,viewTargetId:id}));
  assert.equal(migrate.load(),null,id);
}
migrate.save({...legacy,camera:fixture.camera});
assert.equal(JSON.parse(migrationData.get(key)).viewTargetId,'I9999','save rejects retired IDs');

// New family choices round-trip alongside legacy state; protected IDs must
// never replace the existing public snapshot, even when a choice is dormant.
const newFamilyView = {...fixture,familyChoices:[['father',['household'],true],['mother',[],false]]};
store.save(newFamilyView);
assert.deepEqual(store.load().familyChoices,newFamilyView.familyChoices);
const familyBytes=data.get(key);
store.save({...fixture,familyChoices:[['father',['PRIVATE_FAMILY'],true]]});
store.save({...fixture,familyChoices:[['PRIVATE_PERSON',[],true]]});
assert.equal(data.get(key),familyBytes);
const shrunk=browserTreeViewStore(host,people,new Set()).load();
assert.deepEqual(shrunk.familyChoices,[['mother',[],false]]);

const dating = [
  {id:'I90',living:true,birth:{date:'ABT 1665'}},
  {id:'I91',living:true,birth:{date:'AFT 1665'}},
  {id:'I92',living:true,birth:{date:'1940'}},
  {id:'I93',living:true,privateRelative:true,birth:{date:'1665'}},
];
const datingAliases=dating.map(({id}, i)=>({remove:'I800'+i,keep:id,historicalBirth:true}));
const eligibleBoth=new Set(dating.map(p=>p.id));
assert.equal(resolveTreePersonLink('I8000',dating,eligibleBoth,datingAliases)?.id,'I90');
for(const i of [1,2,3])assert.equal(resolveTreePersonLink('I800'+i,dating,eligibleBoth,datingAliases),null);
assert.equal(resolveTreePersonLink('I8000',dating,new Set(),datingAliases),null);
assert.equal(resolveTreePersonLink('I8000',dating,eligibleBoth,[{remove:'I8000',keep:'I90'}]),null);

// A reviewed archival date can preserve a historical bookmark without filling
// in the person's unknown birth/death date or granting access to any profile.
{
 const people=[{id:'I18',birth:{},death:{},living:true}];
 const alias={remove:'I17',keep:'I18',historicalBirth:true,historicalYear:1697};
 const visible=new Set(['I18']);
 assert.equal(resolveTreePersonLink('I17',people,visible,[alias]),people[0]);
 assert.equal(resolveTreePersonLink('I17',people,new Set(),[alias]),null);
 assert.equal(resolveTreePersonLink('I17',[{...people[0],privateRelative:true}],visible,[alias]),null);
 assert.equal(resolveTreePersonLink('I17',people,visible,[{...alias,historicalYear:2000}]),null);
 assert.equal(resolveTreePersonLink('I17',people,visible,[{...alias,historicalBirth:false}]),null);
 assert.equal(resolveTreePersonLink('I17',[{...people[0],id:'I19'}],new Set(['I19']),[alias,{remove:'I18',keep:'I19'}]),null);
}
