import assert from 'node:assert/strict';
import {normalizedGedcomId,cropFromControls,validCrop,controlsFromCrop,missingPortraitQueue,nextMissingPortrait} from '../src/profile-photos.js';
assert.equal(normalizedGedcomId('@i123@'),'I123');
for(const [w,h] of [[480,334],[334,480],[400,400]])for(const z of [1,2,6,12])for(const p of [0,.5,1]){
 const c=cropFromControls(w,h,z,p,1-p);assert.ok(validCrop(c));assert.ok(Math.abs(c.width*w/(c.height*h)-.8)<1e-8);
 const c2=controlsFromCrop(w,h,c),c3=cropFromControls(w,h,c2.zoom,c2.px,c2.py);for(const k of ['x','y','width','height'])assert.ok(Math.abs(c[k]-c3[k])<1e-8);
}
assert.equal(validCrop({x:.5,y:0,width:.8,height:1}),false);assert.equal(validCrop({x:0,y:0,width:0,height:1}),false);
console.log('Profile crop coordinates round-trip and stay within image bounds');

const people=[
 {id:'I1',photoCount:1,photo:null},
 {id:'I2',photoCount:1,photo:null},
 {id:'I3',photoCount:2,photo:'portrait'},
 {id:'I4',photoCount:0,photo:null},
 {id:'I5',photoCount:1,photo:null}
];
const dismissed=new Set(['I2']), isDismissed=p=>dismissed.has(p.id);
assert.deepEqual(missingPortraitQueue(people,isDismissed).map(p=>p.id),['I1','I5']);
assert.equal(nextMissingPortrait(people,isDismissed,'I1').id,'I5');
assert.equal(nextMissingPortrait(people,isDismissed,'I5').id,'I1');
dismissed.add('I1');
assert.equal(nextMissingPortrait(people,isDismissed,'I1').id,'I5');
dismissed.delete('I2');
assert.equal(nextMissingPortrait(people,isDismissed,'I1').id,'I2');
dismissed.add('I2');dismissed.add('I5');
assert.equal(nextMissingPortrait(people,isDismissed,'I5'),null);
console.log('Portrait queue excludes dismissals and advances, wraps, restores and handles the empty queue');
