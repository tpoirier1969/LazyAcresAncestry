import assert from 'node:assert/strict';
import {normalizedGedcomId,cropFromControls,validCrop,controlsFromCrop} from '../src/profile-photos.js';
assert.equal(normalizedGedcomId('@i123@'),'I123');
for(const [w,h] of [[480,334],[334,480],[400,400]])for(const z of [1,2,6,12])for(const p of [0,.5,1]){
 const c=cropFromControls(w,h,z,p,1-p);assert.ok(validCrop(c));assert.ok(Math.abs(c.width*w/(c.height*h)-.8)<1e-8);
 const c2=controlsFromCrop(w,h,c),c3=cropFromControls(w,h,c2.zoom,c2.px,c2.py);for(const k of ['x','y','width','height'])assert.ok(Math.abs(c[k]-c3[k])<1e-8);
}
assert.equal(validCrop({x:.5,y:0,width:.8,height:1}),false);assert.equal(validCrop({x:0,y:0,width:0,height:1}),false);
console.log('Profile crop coordinates round-trip and stay within image bounds');
