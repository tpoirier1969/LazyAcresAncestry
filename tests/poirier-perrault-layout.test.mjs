import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { loadFamily } from '../src/data.js';
import { GlobeScene } from '../src/scene.js';

const root = new URL('../', import.meta.url);
const gedcom = (await readdir(root)).find(name => name.endsWith('.ged'));
const originalFetch = globalThis.fetch;
const originalDocument = globalThis.document;
globalThis.document = {baseURI:'https://tree-test.example/'};
const archive = await readFile(new URL(encodeURIComponent(gedcom), root));
globalThis.fetch = async () => new Response(archive);
let graph;
try { graph = await loadFamily(); }
finally { globalThis.fetch = originalFetch; globalThis.document = originalDocument; }

const joseph='I40538616472', marie='I40538616347', family='F512';
const home='I40538616542';
const childIds=[...new Set(graph.relationships.filter(r=>r.type==='parent'&&r.familyId===family).map(r=>r.to))].sort();
assert.equal(childIds.length,15);
const scene = () => Object.assign(Object.create(GlobeScene.prototype), {
  expandedFamilyIds:new Set(), revealedParentIds:new Set(), openedAncestorIds:new Set(),
  closedAncestorIds:new Set(), siblingChoices:new Map(), relationshipPlanToken:0,
  requestDraw(){}, captureBranchViewport(){}, restoreBranchViewport(){}, setLineageHighlight(){}, clearHover(){},
});
const s=scene();
s.setFamily(graph.people,graph.relationships,home);
const anchor=s.surfaceXY(s.positions.get(home));
s.setHouseholdDisplay(joseph,[],true);
assert(s.visibleIds.has(marie),'Marie is independently visible on the focal ancestry');
assert.equal(s.householdDisplay(joseph).spouses.find(p=>p.id===marie).checked,false);
const routes=s.relationshipPlan.familyRoutes;
const groups=routes.filter(r=>r.familyId.startsWith(family));
assert.equal(groups.length,1,'all 15 children share a single route');
assert.deepEqual(groups[0].parents,[marie,joseph].sort());
assert.deepEqual(groups[0].children.map(c=>c.id).sort(),childIds);
const bottom=routes.find(r=>r.familyId==='F573');
assert.equal(bottom.children[0].id,home);
assert(bottom.maxX-bottom.minX<.1,'focal child and immediate parents align instead of a long horizontal run');
assert.deepEqual(bottom.crossings,{});
assert(Math.abs(s.surfaceXY(s.positions.get(home)).x-anchor.x)<1e-6,'focal horizontal position stays fixed');
const recorded=new Set(graph.relationships);
assert(s.relationships.every(link=>recorded.has(link)),'no relationships invented or rewritten');

const again=scene();
again.setFamily(graph.people,graph.relationships,home,s.captureBrowserView());
assert(again.relationshipPlan.familyRoutes.some(r=>r.familyId===family&&r.children.length===15));
const hidden=scene();
hidden.setFamily(graph.people,graph.relationships,joseph);
hidden.setHouseholdDisplay(joseph,[],true);
assert(!hidden.visibleIds.has(marie),'a spouse who is not independently visible stays hidden');
assert.equal(hidden.relationshipPlan.familyRoutes.find(r=>r.familyId===family).parents.length,1);
assert.equal(hidden.relationshipPlan.familyRoutes.find(r=>r.familyId===family).children.length,15);
console.log('Poirier–Perrault: all 15 real children share their recorded parents; the long focal connector compacts, saving and hiding remain intact.');
