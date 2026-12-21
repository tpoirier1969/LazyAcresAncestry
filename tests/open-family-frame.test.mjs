import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GlobeScene } from '../src/scene-core.js';
import { tangentPoint } from '../src/geometry.js';
import { planFoldedSiblingRails } from '../src/sibling-rail-routing.js';
import { clearsFamilyRails } from '../src/scene.js';

function sceneFor(width,height,xs) {
  const s = Object.create(GlobeScene.prototype);
  s.canvas={width,height,dataset:{dpr:'1'}};
  s.phoneNameplate={matches:width<500};
  s.focusedId='p0';
  s.people=xs.map((_,i)=>({id:'p'+i,name:'Person '+i}));
  s.positions=new Map(xs.map((x,i)=>['p'+i,tangentPoint(x,0,s.radius)]));
  s.compactLayout=()=>({width:86,height:24});
  s.clearHover=s.stopMotion=s.cancelFocus=()=>{};
  s.animateCameraTo=(pose,gap)=>{s.fit={pose,gap};};
  return s;
}
for (const width of [1280,390]) {
  const s=sceneFor(width,750,[-1.8,0,1.8]);
  const bounds={left:width>500?100:18,right:width-18,top:95,bottom:690};
  const positions=s.positions;
  const visibility=[...positions.keys()];
  assert(s.fitOpenFamily(bounds),'three visible family plaques fit');
  assert(s.fit.gap >= 3.8 && s.fit.gap < 35);
  assert.equal(s.focusedId,'p0');
  assert.equal(s.positions,positions,'manual framing must not create layout positions');
  assert.deepEqual([...s.positions.keys()],visibility);
  const previous=s.fit;
  s.positions.set('opposite',{x:0,y:0,z:1});
  assert.equal(s.fitOpenFamily({left:12,right:24,top:10,bottom:24}),false,'do not fit at unreadable sizes or behind the globe');
  assert.equal(s.fit,previous,'a failed fit preserves the camera');
}

const points=new Map([['a',{x:-5,y:0}],['b',{x:5,y:0}],['nameplate',{x:0,y:1.65}]]);
const pieces=planFoldedSiblingRails([{from:'a',to:'b'}],points,[[[2,-4],[2,5]]]);
assert(pieces.length>=3 && pieces.every(p=>p.flat().every(Number.isFinite)));
assert(pieces.some(([[x0,y0],[x1,y1]])=>Math.abs(x0-x1)<.001&&Math.abs(y0-y1)>.1),'endpoint legs remain');
assert(pieces.every(([[l,y],[r,v]])=>Math.abs(y-v)>.001||!(Math.min(l,r)<2&&Math.max(l,r)>2)),'dashed rail cannot visually join the other household trunk');
assert(pieces.every(([[l,y],[r,v]])=>Math.abs(y-v)>.001||!(Math.abs(y-1.65)<1.18&&Math.min(l,r)<0&&Math.max(l,r)>0)),'no stroke through unrelated card');
assert.deepEqual(planFoldedSiblingRails([{from:'a',to:'b'}],points,[[[2,-4],[2,5]]]),pieces);
const rails=[{a:{x:30,y:10},b:{x:30,y:80},halfWidth:2,soleChildId:null}];
assert(!clearsFamilyRails({x:39,y:45},8,rails,'a'));
assert(clearsFamilyRails({x:45,y:45},8,rails,'a'));
assert.match(readFileSync(new URL('../family-tree.html',import.meta.url),'utf8'),/data-action="fit-family"[^>]*>.*Fit open family/);
console.log('Manual open-family camera fit at desktop and phone widths; stable focus, failure leaves camera unchanged; deterministic folded-rail clearance.');
