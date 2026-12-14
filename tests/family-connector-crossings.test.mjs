import assert from 'node:assert/strict';
import { buildRelationshipGroups, familyRouteParts, GlobeScene, planFamilyRoutes, planDisplayedFamilyRoutes, relationshipLineMetrics } from '../src/scene-core.js';

const couple = (familyId, from, to) => ({ familyId, from, to, type: 'spouse' });
const parent = (familyId, from, to) => ({ familyId, from, to, type: 'parent' });
// Regression from the nested Bucco/Stella screenshot. Left-to-right on the
// senior row are one outer partner, both inner partners, and the other outer
// partner. The absolute coordinates are factored out of the screenshot.
const points = new Map([
  ['outer-left', {x:-2.58,y:3.6}], ['inner-left', {x:-.86,y:3.6}],
  ['inner-right', {x:.86,y:3.6}], ['outer-right', {x:2.58,y:3.6}],
  ['left-child', {x:-.86,y:0}], ['right-child', {x:.86,y:0}],
  ['descendant', {x:.4,y:-3.6}],
]);
const relationships = [
  couple('inner','inner-left','inner-right'), couple('outer','outer-left','outer-right'),
  parent('inner','inner-left','left-child'), parent('inner','inner-right','left-child'),
  parent('outer','outer-left','right-child'), parent('outer','outer-right','right-child'),
  couple('following','left-child','right-child'),
  parent('following','left-child','descendant'), parent('following','right-child','descendant'),
];
const {familyGroups} = buildRelationshipGroups(relationships, new Set(points.keys()));
const routes = planFamilyRoutes(familyGroups, id => points.get(id));
const inner = routes.find(route=>route.familyId==='inner');
const outer = routes.find(route=>route.familyId==='outer');
const following = routes.find(route=>route.familyId==='following');
assert.equal(inner.parentBarY,3.6);
assert(outer.parentBarY < 3.6 && outer.parentBarY > outer.railY);
assert.equal(following.parentBarY,0,'later spouse bar stays connected and in its own generation');
assert(Math.abs(inner.source.x-outer.source.x) >= .7,'two descent trunks do not lay on top of each other');
assert(inner.children.every(child=>child.id==='left-child'));
assert(outer.children.every(child=>child.id==='right-child'));
for (const [route,id] of [[inner,'left-child'],[outer,'right-child']]) {
  assert.deepEqual(familyRouteParts(route).find(part=>part.key==='child:0').points.at(-1),[points.get(id).x,points.get(id).y]);
}
const outerParts = familyRouteParts(outer);
assert.equal(outerParts.filter(part=>part.key.startsWith('partner:')).length,2,'outer bar connects to both of its own plaques');
assert.deepEqual(outer.crossings.partners,[inner.source.x],'disjoint partner bar gets a break at a real crossing');
assert.deepEqual(inner.crossings,{},'unrelated inner bar/true junctions do not get breaks');
assert.deepEqual(following.crossings,{},'spouses and common descendants retain their documented joins');

const scene = Object.assign(Object.create(GlobeScene.prototype), {yaw:0,pitch:0});
for (const [focal,gap] of [[600,14],[430,35]]) {
  const camera={focal,centerZ:scene.radius+gap,cx:focal/2,cy:250,near:.1};
  const outerBar=outerParts.find(part=>part.key==='partners').points;
  const segments=scene.splitUnjoinedCrossings(outerBar,outer.crossings.partners,camera,relationshipLineMetrics(gap).primary);
  assert.equal(segments.length,2);
  assert(segments[0][1][0] < inner.source.x && segments[1][0][0] > inner.source.x);
  assert.deepEqual([segments[0][0],segments[1][1]],outerBar,'do not erase routes into the correct partners');
}

const mixed = buildRelationshipGroups([
  couple('F','left-child','right-child'),
  parent('F','left-child','descendant'),
  parent('F','right-child','separate-child'),
], new Set([...points.keys(),'separate-child']));
assert.deepEqual(mixed.spousePairs,[['left-child','right-child']]);
assert.deepEqual(mixed.familyGroups.map(x=>[x.parents,x.children]),[
  [['left-child'],['descendant']], [['right-child'],['separate-child']],
],'the renderer must not promote a spouse or a parent of someone else to a parent of this child');
console.log('nested couples use separate bars and child stems, only unrelated crossings break, and only recorded parents feed each route');

// A renderable connector may use the nearest clear junction on the
// existing couple bar, not an arbitrary midpoint farther from its child.
const offsetPoints = new Map([
  ['a',{x:-1.8,y:4}],['b',{x:1.8,y:4}],['c',{x:3.6,y:0}],
  ['d',{x:-.3,y:8}],['e',{x:-.3,y:-1}],
]);
const tightGroups = [{familyId:'offset',parents:['a','b'],children:['c']}];
const surface=id=>offsetPoints.get(id);
const proposed=planFamilyRoutes(tightGroups,surface);
const display=planDisplayedFamilyRoutes(tightGroups,surface,[],[...'abc'],proposed);
assert(display[0].maxX-display[0].minX < proposed[0].maxX-proposed[0].minX);
assert.deepEqual(familyRouteParts(display[0]).find(part=>part.key==='partners').points,[[-1.8,4],[1.8,4]]);
assert.deepEqual(familyRouteParts(display[0]).find(part=>part.key==='child:0').points.at(-1),[3.6,0]);
const crossingGroups = [...tightGroups,{familyId:'passes',parents:['d'],children:['e']}];
const placement = planFamilyRoutes(crossingGroups,surface);
const [crosses] = planDisplayedFamilyRoutes(crossingGroups,surface,[],[...'abcde'],placement)
  .filter(route=>route.familyId==='offset');
assert.equal(placement.find(route=>route.familyId==='offset').crossings.partners,undefined,
  'the visible interruption is not used to choose or move the person cards');
assert.deepEqual(crosses.crossings.partners,[-.3],
  'even a regular couple bar must be visibly interrupted at a foreign stem crossing');
