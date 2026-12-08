import assert from 'node:assert/strict';
import { connectedBranchView } from '../src/tree-view.js';
import { GlobeScene } from '../src/scene.js';

const parent=(from,to,familyId)=>({from,to,type:'parent',familyId});
const spouse=(from,to,familyId)=>({from,to,type:'spouse',familyId});
const links=[
  parent('mom','home','origin'),parent('dad','home','origin'),
  parent('mom','sibling','origin'),parent('dad','sibling','origin'),
  spouse('mom','dad','origin'),spouse('sibling','mate','sibling-family'),
  parent('sibling','niece','sibling-family'),parent('mate','niece','sibling-family'),
  spouse('orphan','orphan-mate','unconnected'),
  {from:'dad',to:'step',type:'alternate-parent',familyId:'step-family'}
];
const ids=new Set(['home','sibling','mate','niece','orphan','orphan-mate','step']);
let result=connectedBranchView(ids,links,new Set(['home']),'home');
assert.deepEqual([...result.visible].sort(),['home','mate','niece','sibling']);
assert.deepEqual(result.lateralLinks,[{from:'home',to:'sibling'}]);
assert.equal(ids.size,7,'does not mutate expansion state');
result=connectedBranchView(new Set([...ids,'mom','dad']),links,new Set(),'home');
assert.deepEqual(result.lateralLinks,[],'visible common parents replace sibling bracket');
assert(result.visible.has('mom')&&result.visible.has('dad')&&!result.visible.has('step'));
result=connectedBranchView(new Set(['home','mom','dad','sibling']),links,new Set(['home']),'home');
assert.deepEqual(result.lateralLinks,[{from:'home',to:'sibling'}],'folded origin edge can still be bridged by a genuine sibling');
const people=[...new Set([...ids,'mom','dad'])].map(id=>({id,name:id,role:id==='home'?'root':undefined}));
const globe=Object.assign(Object.create(GlobeScene.prototype),{
 fullPeople:people,fullRelationships:links,viewTargetId:'home',focusedId:'home',
 experimentalBranchLayout:true,relationships:[],positions:new Map(),branchLayout:new Map(),
 packedBranchIds:new Set(),baseVisibleIds:ids,closedAncestorIds:new Set(['home']),
 expandedFamilyIds:new Set(),revealedParentIds:new Set(),openedAncestorIds:new Set(),siblingChoices:new Map([['home',true]]),
 relationshipPlanToken:0,captureBranchViewport:()=>null,clearHover(){},requestDraw(){}
});
globe.applyWindowView();
assert.deepEqual([...globe.visibleIds].sort(),['home','mate','sibling'], 'a sibling arrow opens the sibling and spouse, not their descendants');
assert(!globe.visibleIds.has('niece'));
globe.toggleFamilyBranch('sibling-family','expand');
assert.deepEqual([...globe.visibleIds].sort(),['home','mate','niece','sibling'], 'the separate descendant arrow reveals the niece');
assert.deepEqual(globe.siblingBridgeLinks,[{from:'home',to:'sibling'}]);
assert(globe.positions.has('sibling')&&!globe.positions.has('orphan'));
console.log('Folded sibling households have explicit bridges; unreachable cards are excluded without changing the genealogy.');
