import assert from 'node:assert/strict';
import {reduceCollateralCorridorConflicts,reduceFamilyBlockCrossings,FAMILY_VIEW_SPACING} from '../src/layout-spacing.js';
import {LAYOUT_GAPS} from '../src/layout.js';
const pts=new Map([['a',{x:-4,y:0}],['aSp',{x:-2,y:0}],['b',{x:5,y:0}],['bSp',{x:7,y:0}],['pa',{x:6,y:4}],['pb',{x:-5,y:4}]]);
const rows=[[{ids:['a','aSp'],pinned:false},{ids:['b','bSp'],pinned:false}]];
const rel=[{type:'parent',from:'pa',to:'a',familyId:'A'},{type:'parent',from:'pb',to:'b',familyId:'B'}];
assert.equal(reduceFamilyBlockCrossings(pts,rows,rel),1);
assert.ok(pts.get('b').x<pts.get('a').x);
assert.equal(pts.get('aSp').x-pts.get('a').x,2);
assert.equal(pts.get('bSp').x-pts.get('b').x,2);
assert.equal(Math.min(...['a','aSp','b','bSp'].map(id=>pts.get(id).x)),-4);
assert.equal(Math.max(...['a','aSp','b','bSp'].map(id=>pts.get(id).x)),7);
assert.equal(reduceFamilyBlockCrossings(pts,rows,rel),0);
assert.ok(FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP >= 4.5 && FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP <= 5);
assert.ok(LAYOUT_GAPS.GENERATION_GAP>=3.45);
assert.ok(LAYOUT_GAPS.GENERATION_GAP <= 3.65);
console.log('Family block crossing reduction, group integrity and compact routing clearances passed');

// Same endpoint order, but a collateral child still intrudes across its
// neighbor’s route envelope. A local whole-household slide uses existing
// whitespace without displacing either pinned anchor.
const collateral = new Map([
  ['main', {x: 0, y: 0}], ['bSide', {x: 6, y: 0}], ['bPartner', {x: 7.72, y: 0}],
  ['other', {x: 16, y: 0}], ['mainParent', {x: 7, y: 3.6}], ['bParent', {x: 8, y: 3.6}],
]);
const collateralRow = [[
  {ids: ['main'], pinned: true},
  {ids: ['bSide', 'bPartner'], pinned: false},
  {ids: ['other'], pinned: true},
]];
const collateralLinks = [
  {type: 'parent', familyId: 'mainFamily', from: 'mainParent', to: 'main'},
  {type: 'parent', familyId: 'collateralFamily', from: 'bParent', to: 'bSide'},
];
assert.equal(reduceFamilyBlockCrossings(collateral, collateralRow, collateralLinks), 0);
assert.equal(reduceCollateralCorridorConflicts(collateral, collateralRow, collateralLinks), 1);
assert.ok(collateral.get('bSide').x > collateral.get('mainParent').x);
assert.ok(Math.abs(collateral.get('bPartner').x - collateral.get('bSide').x - 1.72) < 1e-8);
assert.equal(collateral.get('main').x, 0);
assert.equal(collateral.get('other').x, 16);
assert.equal(reduceCollateralCorridorConflicts(collateral, collateralRow, collateralLinks), 0);
