import assert from 'node:assert/strict';
import { compactSingleChildConnections, FAMILY_VIEW_SPACING } from '../src/layout-spacing.js';
import { planFamilyRoutes, renderedRouteLayoutScore } from '../src/scene-core.js';

// The reported shape: a lone older parent at the far left and just one
// visible child well to the right, with room in the older generation.
const links = [
  {type:'parent', from:'mother', to:'son', familyId:'maternal'},
  {type:'spouse', from:'son', to:'partner', familyId:'younger'},
];
const groups = [{familyId:'maternal', parents:['mother'], children:['son']}];
const points = (...entries) => new Map(entries.map(([id,x,y]) => [id,{x,y}]));
const initial = points(['mother',-8,8.64], ['son',3,4.32], ['partner',4.72,4.32]);
function assess(rows, families=groups) {
  const routes = planFamilyRoutes(families, id=>rows.get(id), ['son'], [...rows.keys()]);
  const spans = routes.map(r => r.maxX-r.minX);
  return {
    crossings: routes.reduce((sum, route) => sum+Object.values(route.crossings).flat().length, 0),
    routing: renderedRouteLayoutScore(routes),
    horizontal: spans.reduce((a,b)=>a+b,0), longest: Math.max(0,...spans)
  };
}
const repaired = compactSingleChildConnections(initial, groups, links, assess, 'son');
assert.equal(assess(initial).horizontal, 11);
assert.equal(assess(repaired).horizontal, 0);
assert.deepEqual(repaired.get('mother'), {x:3,y:8.64});
assert.deepEqual(repaired.get('son'), initial.get('son'));
assert.deepEqual(repaired.get('partner'), initial.get('partner'));
assert.equal(initial.get('mother').x, -8, 'does not mutate input positions');

const crowded = new Map(initial).set('neighbor',{x:0,y:8.64});
const partial = compactSingleChildConnections(crowded, groups, links, assess, 'son');
assert.ok(Math.abs(partial.get('mother').x + FAMILY_VIEW_SPACING.MIN_PERSON_GAP)<1e-7,
  'approach only to the nearest safe slot without swapping row order');
assert.deepEqual(partial.get('neighbor'), crowded.get('neighbor'));

const couple = new Map(initial).set('father',{x:-9.72,y:8.64});
const both = [{...groups[0],parents:['father','mother']}];
const marriage = [...links, {type:'spouse',from:'father',to:'mother'}, {type:'parent',from:'father',to:'son',familyId:'maternal'}];
const scoreBoth = rows => assess(rows, both);
const together = compactSingleChildConnections(couple, both, marriage, scoreBoth, 'son');
assert.ok(Math.abs(together.get('mother').x-together.get('father').x-1.72)<1e-7);
assert.ok(scoreBoth(together).horizontal<1e-7);
assert.equal(compactSingleChildConnections(couple,both,marriage,scoreBoth,'son',['mother']),couple,
  'never moves the household of a clicked or focused card');
assert.equal(compactSingleChildConnections(initial,groups,links, p=>({
  ...assess(p), crossings:p.get('mother').x!==-8 ? 1:0,
}), 'son'), initial, 'never trade crossing safety for distance');
assert.equal(compactSingleChildConnections(initial,groups,links, p=>({
  ...assess(p), routing:p.get('mother').x!==-8 ? 1:0,
}), 'son'), initial, 'never trade clearance safety for distance');
console.log('SHORT_PARENT_CONNECTORS', JSON.stringify({before:assess(initial),after:assess(repaired)}));
