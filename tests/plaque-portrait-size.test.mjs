import assert from 'node:assert/strict';
import {plaqueArtworkGeometry} from '../src/plaque.js';
import {rigidPlaquePlacement,extendPlaqueFrame,withinPlaqueHit} from '../src/plaque-projection.js';
import {LAYOUT_GAPS} from '../src/layout.js';
for(const w of [260,520]){
 const a=plaqueArtworkGeometry(w), {rx,ry,cy}=a.portrait;
 assert.ok(Math.abs(rx*2*1.1-a.barWidth)<1e-9);
 assert.ok(cy-ry*1.075>=0);
 assert.ok(Math.abs(a.barTop-a.topPadding-a.baseHeight*.625)<1e-9);
 assert.ok(a.height/w*1.2<LAYOUT_GAPS.GENERATION_GAP);
 const frame={center:{x:100,y:100},xAxis:{x:60,y:4},yAxis:{x:-3,y:54}};
 const old=rigidPlaquePlacement(frame,w,a.baseHeight), next=rigidPlaquePlacement(extendPlaqueFrame(frame,a.baseHeight,a.topPadding),w,a.height);
 const y=a.baseHeight*.8-a.baseHeight/2, newY=a.barTop+a.baseHeight*(.8-.625)-a.height/2;
 assert.ok(Math.abs(old.e+old.c*y-next.e-next.c*newY)<1e-8);
 assert.ok(Math.abs(old.f+old.d*y-next.f-next.d*newY)<1e-8);
 assert.ok(Math.abs(old.d-next.d)<1e-8);
 const hit={placement:next,width:w,height:a.height};
 assert.ok(withinPlaqueHit(next.e,next.f,hit));
 assert.ok(!withinPlaqueHit(next.e+200,next.f,hit));
}
console.log('Enlarged portraits match the unchanged nameplate width and preserve its projected position');
