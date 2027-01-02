import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { loadFamily } from '../src/data.js';
import { familyDisplayIndex } from '../src/family-display.js';
import { GlobeScene } from '../src/scene.js';
import { branchControlClearance, branchControlHit } from '../src/tree-view.js';

const root = new URL('../', import.meta.url);
const gedcom = (await readdir(root)).find(name => name.endsWith('.ged'));
const originalFetch = globalThis.fetch;
const originalDocument = globalThis.document;
globalThis.document = {baseURI:'https://tree-test.example/'};
globalThis.fetch = async () => new Response(await readFile(new URL(encodeURIComponent(gedcom),root)));
let graph;
try { graph = await loadFamily(); }
finally { globalThis.fetch = originalFetch; globalThis.document = originalDocument; }

const {people,relationships} = graph;
const home = people.find(person => person.role === 'root').id;
const roy = 'I40538616541';
const clara = 'I40538615169';
const parentIds = id => [...new Set(relationships.filter(r => r.type === 'parent' && r.to === id).map(r => r.from))];
const siblings = id => {
  const parents = new Set(parentIds(id));
  return [...new Set(relationships.filter(r => r.type === 'parent' && parents.has(r.from) && r.to !== id).map(r => r.to))];
};
const model = rootId => {
  const s = Object.assign(Object.create(GlobeScene.prototype), {
    expandedFamilyIds:new Set(), revealedParentIds:new Set(), openedAncestorIds:new Set(),
    closedAncestorIds:new Set(), siblingChoices:new Map(), requestDraw(){}, captureBranchViewport(){},
    restoreBranchViewport(){}, setLineageHighlight(){},
    setVisibleFamily(list,links){this.visibleIds=new Set(list.map(x=>x.id));this.relationships=links;},
  });
  s.setFamily(people,relationships,rootId);
  return s;
};

for (const person of [home, roy, clara]) {
  const s = model(person);
  for (const [id,count] of [[roy,14],[clara,5]]) {
    assert.equal(siblings(id).length,count);
    assert(s.siblingBranchFamilies.some(c=>c.personId===id));
    s.toggleSiblingBranch(id);
    assert(siblings(id).every(sib=>s.visibleIds.has(sib)), 'every recorded sibling is reachable');
    s.toggleSiblingBranch(id);
    assert(siblings(id).every(sib=>!s.visibleIds.has(sib)), 'closing the branch works');
  }
}
const s = model(home);
const parentSet = new Set(parentIds(home));
for (const id of parentSet) s.toggleSiblingBranch(id);
const auntsAndUncles = new Set([...parentSet].flatMap(siblings));
const cousins = new Set(relationships.filter(r=>r.type === 'parent' && auntsAndUncles.has(r.from) && r.to!==home).map(r=>r.to));
assert(cousins.size > 0);
for (const id of auntsAndUncles) {
  const household=s.householdDisplay(id);
  if (household && s.visibleIds.has(id)) s.setHouseholdDisplay(id,household.spouses.map(p=>p.id),true);
}
assert([...cousins].every(id=>s.visibleIds.has(id)), 'each recorded first cousin is reachable from the home view');

const compact = (id,x,y) => ({id,x,y,r:12,z:1,small:false,
  compactPortrait:{x,y:y-27,width:25,height:38}, compactName:{x,y,width:62,height:18}});
const a = compact(roy,160,170), b = compact(clara,240,170);
assert(branchControlHit(a)?.placement, 'compact portrait gets a branch anchor');
assert.equal(branchControlHit({x:20,y:20,r:5}),null, 'overview dots do not get tiny arrows');
assert.equal(branchControlClearance([a],390,750).fits(185,170,5),false, 'protect full nameplate, not just its center');

const buttons = [];
globalThis.document = { createElement() {
  const attrs = new Map();
  return {style:{setProperty(k,v){this[k]=v;}},dataset:{},setAttribute:(k,v)=>attrs.set(k,v),
    getAttribute:k=>attrs.get(k),addEventListener(ev,fn){this[ev]=fn;},remove(){}};
}};
try {
  const chart = Object.assign(Object.create(GlobeScene.prototype),{
    ctx:new Proxy({},{get:()=>()=>{}}),canvas:{clientWidth:390,clientHeight:750,getBoundingClientRect:()=>({left:0,top:0})},
    ancestorButtonLayer:{appendChild:button=>buttons.push(button)}, ancestorButtons:new Map(),siblingButtons:new Map(),
    hitAreas:[a,b],parentBranchFamilies:[],siblingBranchFamilies:[{personId:roy,name:'Roy'},{personId:clara,name:'Clara'}],
    branchFamilies:[{familyId:'pair',action:'expand',visibleParentIds:[roy,clara],parentIds:[roy,clara]}],
    familyButtons:new Map(),visibleIds:new Set([roy,clara]),households:familyDisplayIndex([{id:roy},{id:clara}],[{type:'spouse',from:roy,to:clara,familyId:'pair'}]),
    familyNames:new Map([[roy,'Roy'],[clara,'Clara']]),branchControlAreas:[],relationshipPlan:{spousePairs:[[roy,clara]]},fullPeople:[{id:roy,name:'Roy'},{id:clara,name:'Clara'}],
  });
  chart.drawBranchControls();
  assert.deepEqual(new Set(buttons.map(button=>button.dataset.personId)),new Set([roy,clara]));
  assert.equal(chart.familyButtons.size,0,'single-partner household does not have a redundant Family control');
  assert.equal(chart.branchControlAreas.length,0,'no separate child or spouse arrow');
} finally { globalThis.document = originalDocument; }

console.log(`Verified compact sibling/child controls; 14 Roy siblings, 5 Clara siblings, and ${cousins.size} recorded first cousins reachable.`);
