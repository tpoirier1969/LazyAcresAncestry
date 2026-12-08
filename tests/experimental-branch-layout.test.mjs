import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tangentPoint } from '../src/geometry.js';
import { layoutSample } from '../src/layout.js';
import { layoutExpandedBranches, spreadFamilyLayout } from '../src/layout-spacing.js';
import { buildRelationshipGroups, planFamilyRoutes } from '../src/scene-core.js';
import { lineageWindowIds } from '../src/tree-view.js';
import { loadFamily } from '../src/data.js';

const radius=225;
function xy(unit){
  const t=Math.acos(Math.max(-1,Math.min(1,-unit.z))),s=Math.sin(t);
  return Math.abs(s)<1e-7?{x:0,y:0}:{x:radius*t*unit.x/s,y:radius*t*unit.y/s};
}
const points=new Map(Object.entries({
  a:[-5,4],b:[-3,4],d:[3,4],e:[5,4],c:[5,0],f:[-5,0],g:[7,0],h:[9,0]
}).map(([id,[x,y]])=>[id,tangentPoint(x,y,radius)]));
const people=[...points.keys()].map(id=>({id,role:id==='c'?'root':undefined}));
const spouse=(from,to,familyId)=>({type:'spouse',from,to,familyId});
const parent=(from,to,familyId)=>({type:'parent',from,to,familyId});
const links=[spouse('a','b','A'),spouse('d','e','B'),spouse('g','h','C'),
  parent('a','c','A'),parent('b','c','A'),parent('a','g','A'),parent('b','g','A'),
  parent('d','f','B'),parent('e','f','B')];
const next=layoutExpandedBranches(points,people,links,radius,'c');
assert.deepEqual([...next.keys()].sort(),[...points.keys()].sort());
assert.deepEqual(next,layoutExpandedBranches(points,people,links,radius,'c'),'deterministic layout');
const p=id=>xy(next.get(id));
assert.ok(Math.abs(p('a').x-p('b').x)>=2.44);
assert.ok(Math.abs(p('g').x-p('h').x)>=2.44);
assert.ok(Math.abs(p('a').y-p('c').y)>4.7);
assert.ok(Math.abs(p('c').x-xy(points.get('c')).x)<1e-5,'focus anchor');
const inv=(p('a').x-p('d').x)*(p('c').x-p('f').x);
assert.ok(inv>0,'crossed unrelated households must be reordered');
assert.ok((p('a').x-p('d').x)*(p('g').x-p('f').x)>0,'siblings stay on their own side');

const file=fs.readdirSync(new URL('../',import.meta.url)).find(x=>x.endsWith('.ged'));
const raw=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
globalThis.document={baseURI:'https://example.invalid/'};
globalThis.fetch=async()=>({ok:true,text:async()=>raw});
const tree=await loadFamily();
const root=tree.people.find(p=>p.role==='root')||tree.people[0];
const ids=lineageWindowIds(root.id,tree.people,tree.relationships,70);
const visible=tree.people.filter(p=>ids.has(p.id));
const rel=tree.relationships.filter(l=>ids.has(l.from)&&ids.has(l.to));
const base=spreadFamilyLayout(layoutSample(visible,radius,rel,[],tree.relationships),visible,rel,radius,tree.relationships,root.id);
const candidate=layoutExpandedBranches(base,visible,rel,radius,root.id);
assert.deepEqual([...candidate.keys()].sort(),[...base.keys()].sort(),'all real visible people preserved');
assert.ok([...candidate.values()].every(p=>[p.x,p.y,p.z].every(Number.isFinite)));
const groups=buildRelationshipGroups(rel,ids,visible).familyGroups;
const cross=map=>planFamilyRoutes(groups,id=>map.has(id)?xy(map.get(id)):null).reduce((n,r)=>n+Object.values(r.crossings||{}).flat().length,0);
console.log('EXPERIMENTAL_BRANCH_LAYOUT',JSON.stringify({people:visible.length,originalCrossings:cross(base),candidateCrossings:cross(candidate)}));
