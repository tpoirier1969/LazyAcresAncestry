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

// Screenshot-shaped row: the long two-child route used to lie exactly over
// two independent one-child routes, visually attaching their children to it.
const screenshotRows = [
  [[-350,-230],[120,1433]], [[-655,-570],[467]], [[208,298],[565]],
  [[495,597],[910]], [[831,927],[1012]], [[1130,1232],[1534]],
  [[1427,1528],[1671]], [[2120,2200],[1762]],
];
const screenshotPoints = new Map();
const reconstructed = screenshotRows.map(([ps,cs],i) => {
  const place = (xs,type,y) => xs.map((x,k) => {
    const id = i+type+k;
    screenshotPoints.set(id,{x:x/73,y});
    return id;
  });
  return {familyId:String(i),parents:place(ps,'p',4.32),children:place(cs,'c',0),lane:0};
});
const routes = planFamilyRoutes(reconstructed,id=>screenshotPoints.get(id),[...screenshotPoints.keys()],[...screenshotPoints.keys()],{paint:true});
assert.equal(routes.length,reconstructed.length);
for (const [i,r] of routes.entries()) {
  const original = reconstructed.find(g=>g.familyId===r.familyId);
  assert.deepEqual(r.parents,original.parents);
  assert.deepEqual(r.children.map(c=>c.id),original.children);
  for (const q of routes.slice(i+1)) {
    if (r.directSingleChild || q.directSingleChild) continue;
    const overlap = Math.min(r.maxX,q.maxX)-Math.max(r.minX,q.minX);
    assert.ok(overlap <= 1e-5 || Math.abs(r.railY-q.railY)>=.20,
      'Unrelated rails must not look joined in the dense row: '+r.familyId+'/'+q.familyId);
  }
}

// The paint pass must keep ancestor arrows out of actual projected strokes,
// including on a tilted globe. A line to this person alone may meet their arrow.
const {clearsFamilyRails} = await import('../src/scene.js');
const railInk = [{a:{x:15,y:20},b:{x:100,y:35},halfWidth:2}];
assert.equal(clearsFamilyRails({x:50,y:27},8,railInk),false);
assert.equal(clearsFamilyRails({x:50,y:43},8,railInk),true);
assert.equal(clearsFamilyRails({x:140,y:28},8,railInk),true);
const singleChildRail = [{...railInk[0],soleChildId:'child'}];
assert.equal(clearsFamilyRails({x:50,y:27},8,singleChildRail,'child'),true);
assert.equal(clearsFamilyRails({x:50,y:27},8,singleChildRail,'other-child'),false);
