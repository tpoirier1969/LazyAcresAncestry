import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { loadFamily } from '../src/data.js';
import { planFamilyRoutes, planDisplayedFamilyRoutes, familyRouteParts } from '../src/scene-core.js';
import { separateSharedParentChildRows } from '../src/layout-spacing.js';

const gedcom = (await readdir(new URL('../',import.meta.url))).find(name=>name.endsWith('.ged'));
const archive = await readFile(new URL('../'+encodeURIComponent(gedcom),import.meta.url));
globalThis.document={baseURI:'https://tree-test.example/'};
globalThis.fetch=async()=>new Response(archive);
const {relationships}=await loadFamily();
const dad='I40538616106', nanni='I40538615828', lillian='I352080042543';
const husband='I352080047543';
const f81=['I40538616084','I40538616093','I40538616083','I350076909432','I40538616092','I40538616068','I40538616099','I40538616077','I40538616080','I40538616102'];
const groups=[{familyId:'F81',parents:[dad,nanni],children:f81},{familyId:'F331',parents:[dad,lillian],children:[husband]}];
for (const g of groups) for (const p of g.parents) for (const c of g.children) {
  assert(relationships.some(r=>r.familyId===g.familyId && r.type==='parent' && r.from===p && r.to===c));
}

// Same-row view supplied in the report: Leonard's second household had a
// child interleaved among the ten children of his first household, and the
// track from that second couple traversed wrapped captions on the upper row.
const points=new Map([[nanni,{x:0,y:4}],[dad,{x:1.9,y:4}],[lillian,{x:3.8,y:4}],
  ['I40538615835',{x:-6.5,y:4}],['I40538616837',{x:-4.7,y:4}],['I40538614995',{x:-2.9,y:4}],
  ...f81.map((id,index)=>[id,{x:-21+3.3*index+(index>4?3.4:0),y:0}]),
  [husband,{x:-5.3,y:0}], ['fixture-mate',{x:-3.58,y:0}],
]);
const links=[...relationships,{type:'spouse',from:husband,to:'fixture-mate'}];
const p=id=>points.get(id);
const before=planFamilyRoutes(groups,p,[],[...points.keys()]);
assert(before.some(route=>Object.values(route.crossings).flat().length>0),'fixture starts with crossing rails');
const packed=separateSharedParentChildRows(points,groups,links);
assert(packed.get(husband).x>Math.max(...f81.map(id=>packed.get(id).x)));
assert(Math.abs(packed.get('fixture-mate').x-packed.get(husband).x-1.72)<1e-7);
assert(f81.every((id,i)=>!i||packed.get(id).x>packed.get(f81[i-1]).x),'full sibling order is unchanged');
assert.deepEqual(packed.get(dad),points.get(dad));
assert.equal(separateSharedParentChildRows(points,groups,links,[husband]),points,'focused child stays put');
const displayed=planDisplayedFamilyRoutes(groups,id=>packed.get(id),[],[...packed.keys()]);
const byId=new Map(displayed.map(r=>[r.familyId,r]));
for (const g of groups) {
  const route=byId.get(g.familyId);
  assert.deepEqual(route.crossings,{},'two household routes no longer intersect');
  for (const [i,id] of g.children.entries()) {
    const {x,y}=packed.get(id);
    assert.deepEqual(familyRouteParts(route).find(p=>p.key===`child:${i}`).points.at(-1),[x,y]);
  }
}
// A lower rail must clear the upper-row wrapped captions even if space is
// evaluated without putting a real person's name inside the planner.
const crowded=new Map([['left',{x:-5,y:3}],['right',{x:-3,y:3}],
  ['child',{x:6,y:0}],['caption',{x:0,y:3}]]);
const crowdedGroups=[{familyId:'crowded',parents:['left','right'],children:['child']}];
const [baseline]=planFamilyRoutes(crowdedGroups,id=>crowded.get(id),[],[...crowded.keys()]);
const [display]=planDisplayedFamilyRoutes(crowdedGroups,id=>crowded.get(id),[],[...crowded.keys()],[baseline]);
assert(display.railY<baseline.railY);
assert(display.railY<=3-1.54*1.08+1e-6,'horizontal line leaves room below a wrapped caption');
console.log('Kauppila–Maki: distinct marriage groups, intact partners/correct endpoints, and space below a tall label.');
