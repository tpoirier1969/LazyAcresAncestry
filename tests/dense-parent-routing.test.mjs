import assert from 'node:assert/strict';
import {compactCrossedParentHouseholds} from '../src/layout-spacing.js';
import {planFamilyRoutes,renderedRouteLayoutScore} from '../src/scene-core.js';

// Two distinct parent households are on the wrong sides of their children.
// One parent also has a visible second spouse, who must move with the block.
const points = new Map([
  ['a',{x:-4.5,y:8.64}],['b',{x:-2.05,y:8.64}],
  ['c',{x:-.4,y:8.64}],['d',{x:2.05,y:8.64}],['e',{x:4.5,y:8.64}],
  ['left',{x:-2.5,y:4.32}],['right',{x:5,y:4.32}],['focus',{x:0,y:0}],
]);
const families = [
  {familyId:'right-line',parents:['a','b'],children:['right']},
  {familyId:'left-line',parents:['c','d'],children:['left']},
];
const relationships = families.flatMap(family => family.parents.map(from =>
  ({type:'parent',from,to:family.children[0],familyId:family.familyId})));
for (const [from,to] of [['a','b'],['c','d'],['d','e']]) relationships.push({type:'spouse',from,to});
const measure = positions => {
  const routes = planFamilyRoutes(families,id=>positions.get(id),[],[...positions.keys()]);
  return {routes,routing:renderedRouteLayoutScore(routes)};
};
const cross = routes => routes.reduce((n,r)=>n+Object.values(r.crossings).flat().length,0);
const span = routes => routes.reduce((n,r)=>n+r.maxX-r.minX,0);
const baseline = measure(points).routes;
assert.ok(cross(baseline) >= 1);
const next = compactCrossedParentHouseholds(points,relationships,relationships,measure,'focus',['left','right']);
const routed = measure(next).routes;
assert.equal(cross(routed),0);
assert.ok(span(routed)<span(baseline)*.6);
assert.ok(routed.every(r=>r.clearanceCost===0));
for (const id of ['focus','left','right']) assert.deepEqual(next.get(id),points.get(id));
for (const [a,b] of [['a','b'],['c','d'],['d','e']]) {
  assert.ok(Math.abs((next.get(b).x-next.get(a).x)-(points.get(b).x-points.get(a).x))<1e-7,
    'spouse components remain intact and in their original order');
}
const row=[...next.values()].filter(p=>p.y===8.64).sort((a,b)=>a.x-b.x);
assert.ok(row.slice(1).every((p,i)=>p.x-row[i].x>=1.65-1e-7));
const pinned=compactCrossedParentHouseholds(points,relationships,relationships,measure,'focus',['b']);
assert.equal(pinned,points,'a clicked parent cannot be moved as part of a household swap');
