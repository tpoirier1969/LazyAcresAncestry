import assert from 'node:assert/strict';
import {
  PLAQUE_NAME_START_RATIO,
  PLAQUE_DATE_START_RATIO,
  PLAQUE_DATE_MIN_RATIO,
} from '../src/plaque.js';

assert.ok(PLAQUE_DATE_START_RATIO < PLAQUE_NAME_START_RATIO * 0.85, 'dates should remain visibly subordinate to the person name');
assert.ok(PLAQUE_DATE_START_RATIO >= 0.047 && PLAQUE_DATE_START_RATIO <= 0.051, 'preferred date size should sit between the earlier oversized and later undersized treatments');
assert.ok(PLAQUE_DATE_MIN_RATIO >= 0.033 && PLAQUE_DATE_MIN_RATIO <= 0.038, 'wrapped dates should remain readable while retaining room to fit');
assert.ok(PLAQUE_DATE_MIN_RATIO < PLAQUE_DATE_START_RATIO, 'long dates may shrink further to fit without enlarging the plaque');

console.log('plaque dates use the approved intermediate readable hierarchy');

const {
  PHONE_NAMEPLATE_SCALE,
  plaqueArtworkGeometry,
  phoneNameplateBounds,
  plaqueTexturePadding,
} = await import('../src/plaque.js');
const {withinPlaqueHit,rigidPlaquePlacement} = await import('../src/plaque-projection.js');
const {branchControlClearance} = await import('../src/tree-view.js');
const size=520, art=plaqueArtworkGeometry(size);
const plate=phoneNameplateBounds(art,size), pad=plaqueTexturePadding({},size,true);
assert.equal(PHONE_NAMEPLATE_SCALE,1.3);
assert.ok(plate.left<-size/2 && plate.right>size/2);
assert.ok(plate.bottom>art.height/2);
assert.ok(size/2+pad.right>plate.right && art.height/2+pad.bottom>plate.bottom);
assert.deepEqual(plaqueTexturePadding({},size),{left:0,right:0,top:0,bottom:0});
const placement=rigidPlaquePlacement({center:{x:200,y:200},xAxis:{x:40,y:4},yAxis:{x:-3,y:50}},size,art.height);
const u=plate.right-10,v=(plate.top+plate.bottom)/2;
const x=placement.e+placement.a*u+placement.c*v,y=placement.f+placement.b*u+placement.d*v;
const hit={placement,width:size,height:art.height,small:false};
assert.equal(withinPlaqueHit(x,y,hit),false);
assert.equal(withinPlaqueHit(x,y,{...hit,nameplate:plate}),true);
assert.equal(branchControlClearance([{...hit,nameplate:plate}],400,400).fits(x,y,1),false);
