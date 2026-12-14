import assert from 'node:assert/strict';
import {linkedCropCandidate,normalizedGedcomId,cropFromControls,validCrop,controlsFromCrop,missingPortraitQueue,nextMissingPortrait} from '../src/profile-photos.js';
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

const { verifiedPreviewRegion, cropControlsForRegion } = await import('../src/profile-photos.js');
const { archivePreviewDigest } = await import('../src/preview-region.js');
const digest=await archivePreviewDigest('data:image/jpeg;base64,eA==');
assert.equal(digest,'2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881');
assert.equal(await archivePreviewDigest('https://example.com/photo.jpg'),null);
const rect={x:.65,y:.25,width:.1,height:.16,preview_sha256:digest};
assert.equal(verifiedPreviewRegion({region:rect},digest),rect);
assert.equal(verifiedPreviewRegion({region:rect},'a'.repeat(64)),null);
assert.equal(verifiedPreviewRegion({region:{...rect,width:8}},digest),null);
assert.equal(verifiedPreviewRegion({region:{x:.2,y:.2,width:.2,height:.2}},digest),null);
for(const [w,h] of [[480,320],[320,480],[480,480]]){
 const controls=cropControlsForRegion(w,h,rect);
 assert.ok(controls.zoom>1);
 const crop=cropFromControls(w,h,controls.zoom,controls.px,controls.py);
 assert.ok(validCrop(crop));
 assert.ok(crop.x<=rect.x&&crop.x+crop.width>=rect.x+rect.width);
 assert.ok(crop.y<=rect.y&&crop.y+crop.height>=rect.y+rect.height);
}
const edge=cropControlsForRegion(480,320,{x:.95,y:.95,width:.05,height:.05},3);
assert.equal(edge.zoom,3);assert.equal(edge.px,1);assert.equal(edge.py,1);
console.log('Face crop centers within bounds; only rectangles bound to the exact JPEG are shown');

const { groupPortraitTarget, validPortraitPhotoId } = await import('../src/profile-photos.js');
const linked=new Map([['I1',{id:'I1'}],['I2',{id:'I2'}],['I3',{id:'I3',privateRelative:true}]]);
const target=(id,certainty)=>groupPortraitTarget({gedcom_id:id,certainty},'I1',id=>linked.get(id));
assert.equal(target('@i2@','confirmed'),linked.get('I2'));
assert.equal(target('I2','tentative'),linked.get('I2'));
for(const [id,certainty] of [['I1','confirmed'],['I2','tag'],['','tag'],['I3','confirmed'],['I4','confirmed']])assert.equal(target(id,certainty),null);
assert.equal(validPortraitPhotoId('10000000-1000-4000-8000-000000000000'),true);
for(const input of [null,123,'<script>','../photos.html','10000000-1000-4000-8000-000000000000#'])assert.equal(validPortraitPhotoId(input),false);

const cropId='10000000-1000-4000-8000-000000000001';
const alternateId='10000000-1000-4000-8000-000000000002';
const cropRow={photo_id:cropId,has_preview:true};
const linkedSource='https://example.org/a.jpg';
const archiveSource={id:cropId,published:true,original_metadata:{source_url:linkedSource}};
assert.equal(linkedCropCandidate(linkedSource,[cropRow],[archiveSource]),cropRow);
assert.equal(linkedCropCandidate(linkedSource,[],[archiveSource]),null);
assert.equal(linkedCropCandidate(linkedSource,[{...cropRow,has_preview:false}],[archiveSource]),null);
assert.equal(linkedCropCandidate(linkedSource,[cropRow],[{...archiveSource,published:false}]),null);
assert.equal(linkedCropCandidate(linkedSource+'?other=1',[cropRow],[archiveSource]),null);
assert.equal(linkedCropCandidate(linkedSource,[cropRow,{...cropRow,photo_id:alternateId}],[archiveSource,{...archiveSource,id:alternateId}]),null);
