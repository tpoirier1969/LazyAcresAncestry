import assert from 'node:assert/strict';
import { tangentPoint } from '../src/geometry.js';
import { familyRouteParts, planFamilyRoutes, planDisplayedFamilyRoutes } from '../src/scene-core.js';

const points = new Map([
  ['parent',{x:0,y:3.6}], ['child',{x:8,y:0}],
  ['other1',{x:3,y:0}], ['other2',{x:5,y:0}],
  ['other-outside',{x:12,y:0}], ['other-different-row',{x:2,y:3.6}],
  ['new-parent',{x:3,y:3.6}], ['older-parent',{x:6,y:7.2}],
]);
const groups = [{familyId:'long-corridor',parents:['parent'],children:['child']}];
const plan = (families,arrows) => planFamilyRoutes(families,id=>points.get(id),arrows);
const normal = plan(groups,[])[0];
assert.equal(plan(groups,['child','other-outside','other-different-row'])[0].railY,normal.railY,
  'the rail should keep its existing height when no unrelated button is in its path');
for (const blockers of [['other1'],['other1','other2']]) {
  const route = plan(groups,['child',...blockers])[0];
  assert(route.railY > 2.5 && route.railY < route.source.y,
    'take the next free rail height above the ancestor controls without moving the plaques');
  assert.deepEqual(familyRouteParts(route).find(p=>p.key==='child:0').points,[[8,route.railY],[8,0]],
    'the moved rail retains the real child drop');
  assert.deepEqual(familyRouteParts(route).find(p=>p.key==='trunk').points,[[0,3.6],[0,route.railY]],
    'lifting the rail must not disconnect it from the actual parent');
}
const opened = [...groups,{familyId:'newly-opened',parents:['new-parent'],children:['other1']},
  {familyId:'older',parents:['older-parent'],children:['parent']}];
const after = plan(opened,['child','other1','other2','parent','new-parent']);
assert(after.find(r=>r.familyId==='long-corridor').railY>2.5);
assert(after.find(r=>r.familyId==='older').railY > 6.1,
  'newly opened paths follow the same rule in the next generation');
// Large windows route in a worker. Exercise the actual worker message shape
// so it cannot fall back to the old obstructed route when more lines open.
let workerResult;
globalThis.self = {postMessage(message) { workerResult = message; }};
await import('../src/relationship-worker.js');
self.onmessage({data:{
  token:4,
  familyGroups:opened,
  positions:[...points].map(([id,{x,y}])=>[id,tangentPoint(x,y,225)]),
  ancestorArrowIds:['child','other1','other2','parent','new-parent'],
  radius:225,
}});
assert.equal(workerResult.token,4);
const paint = planDisplayedFamilyRoutes(opened,id=>points.get(id),
  ['child','other1','other2','parent','new-parent'],[...points.keys()]);
for (const familyId of ['long-corridor','older']) {
  const workerRoute=workerResult.routes.find(route=>route.familyId===familyId);
  const mainRoute=paint.find(route=>route.familyId===familyId);
  assert.equal(workerRoute.reserveDistinctTracks,mainRoute.reserveDistinctTracks);
  assert(Math.abs(workerRoute.railY-mainRoute.railY)<1e-6,
    'small-window and worker painting must use the same actual arrow clearance');
  assert(Math.abs(workerRoute.clearanceCost-mainRoute.clearanceCost)<1e-6);
  const childY=workerRoute.children[0].point.y;
  assert(workerRoute.railY > childY+1.8 && workerRoute.railY < workerRoute.source.y,
    'reserve the centered button footprint without using up the whole generation gap');
}

console.log('foreign arrow clearance lifts only conflicting rails across multiple generations, preserving true parent and child stems');
