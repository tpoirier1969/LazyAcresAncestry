import assert from 'node:assert/strict';
import { GlobeScene, plaqueDisplay, treePlaqueTier, compactPlaqueLayout } from '../src/scene-core.js';

const arcs = [];
const ctx = {
  save() {}, restore() {}, beginPath() {}, fill() {}, stroke() {},
  arc(x, y, radius) { arcs.push({ x, y, radius }); },
};
const scene = Object.assign(Object.create(GlobeScene.prototype), { ctx, hitAreas: [] });
const unit = { x: 0, y: 0, z: -1 };
const projected = { x: 195, y: 400, z: 520 };
const camera = { cx: 195, cy: 400, focal: 405, centerZ: 745, near: .1 };

// At the maximum phone zoom-out, a person no longer gets a plaque, but must
// still be drawn and selectable at the projected geographic point.
scene.drawPlaque({ person: { id: 'person' }, unit, projected }, camera);
assert.deepEqual(arcs, [{ x: 195, y: 400, radius: 3.5 }]);
assert.equal(scene.personAt(195, 400).id, 'person');

scene.drawOverviewMarker('second', { x: 203, y: 400, z: 519 }, 3.5, true, false);
assert.equal(arcs.at(-1).radius, 5);
assert.equal(scene.personAt(195, 400).id, 'person', 'the closest visible marker wins');
assert.equal(scene.personAt(203, 400).id, 'second');
assert.equal(scene.personAt(211, 400).id, 'second', 'the visible dot has tappable padding');
assert.equal(scene.personAt(220, 400), null);

console.log('overview markers remain visible and individually selectable at extreme zoom');

// Just above the dot threshold, a plaque must conceal the branch drawn
// behind it. Cover both small and full-size photo textures and fallback art.
const sceneDraws = [];
const textureDraws = [];
const gradient = { addColorStop() {} };
function textureContext() {
  return new Proxy({
    createLinearGradient() { return gradient; },
    createRadialGradient() { return gradient; },
    measureText() { return {width: 0}; },
    clip() { textureDraws.push('clip'); },
    fillRect() { if (this.fillStyle === '#e8d1a5') textureDraws.push('matte'); },
    drawImage() { textureDraws.push('photo'); },
  }, { get(target, key) { return target[key] ?? (() => {}); } });
}
globalThis.document = { createElement() { return { getContext: textureContext }; } };
globalThis.Image = class { complete = true; naturalWidth = 32; naturalHeight = 32; };
Object.assign(ctx, {
  transform() {},
  drawImage(texture) { sceneDraws.push({width: texture.width, alpha: this.globalAlpha}); },
});
scene.cameraGap = 7.2;
for (const [focal, textureWidth] of [[10500, 260], [17000, 520]]) {
  for (const photo of [null, 'synthetic-transparent-portrait.png']) {
    const before = textureDraws.length;
    scene.drawPlaque({person: {id: String(focal) + String(photo), name: 'Test portrait', photo}, unit, projected},
      {...camera, focal});
    assert.deepEqual(sceneDraws.at(-1), {width: textureWidth, alpha: 1});
    if (photo) assert.deepEqual(textureDraws.slice(before), ['clip', 'matte', 'photo']);
  }
}

// A middle-distance plaque retains the existing portrait with a simpler nameplate.
const paintedNames = [];
Object.assign(ctx, {
  roundRect() {},
  measureText(value) { return {width: value.length * 5}; },
  fillText(value) { paintedNames.push(value); },
});
scene.cameraGap = 16;
scene.hitAreas = [];
scene.drawPlaque({ person:{id:'compact',name:'Ray Lincoln'}, unit, projected }, {...camera,focal:16000});
assert.equal(paintedNames[0], 'Ray Lincoln');
assert.equal(scene.personAt(195,400)?.compactLabel,paintedNames[0]);
const photo = {id:'compact-saved',name:'Saved portrait',photo:'test-portrait.png'};
scene.hitAreas = [];
const original = textureDraws.length;
scene.drawPlaque({person:photo,unit,projected},{...camera,focal:16000});
const compactHit = scene.hitAreas[0];
assert.deepEqual(textureDraws.slice(original),['clip','matte','photo']);
assert.equal(scene.personAt(compactHit.compactPortrait.x,compactHit.compactPortrait.y)?.id,photo.id);
assert.equal(scene.personAt(compactHit.compactName.x,compactHit.compactName.y)?.id,photo.id);
scene.hitAreas = [];
scene.drawPlaque({person:photo,unit,projected},{...camera,focal:16000},null);
assert.equal(scene.hitAreas[0].compactLabel,photo.name,"a fallback render never drops the person’s caption");
ctx.clip = () => {};
scene.hitAreas = [];
scene.drawPlaque({person:photo,unit,projected},camera);
assert.ok(scene.hitAreas[0].photoMarker);
assert.equal(scene.personAt(projected.x,projected.y)?.id,photo.id);


const frameOf = (width,height=12) => ({xAxis:{x:width/2,y:0},yAxis:{x:0,y:height/2}});
assert.equal(treePlaqueTier(116,16),'portrait');
assert.equal(treePlaqueTier(115,16),'name','retain desktop labels deeper into zoom-in');
assert.equal(treePlaqueTier(96,16,true),'portrait');
assert.equal(treePlaqueTier(95,16,true),'name','retain phone labels deeper into zoom-in');
assert.equal(plaqueDisplay(frameOf(115,70),'portrait').mode,'portrait','off-center couple keeps matching frames');
assert.equal(plaqueDisplay(frameOf(116,70),'name').mode,'name','center never switches to a portrait earlier than its neighbors');
const longName = 'Henry Frank Alexander Eilola';
const layout = compactPlaqueLayout(ctx,longName,88,true);
assert.equal(layout.lines.join(' '),longName,'wrap the full name without abbreviation');
assert.ok(layout.lines.length > 1 && layout.width >= 60 && layout.height > 18);
assert.match(layout.font,/12px/);
assert.equal(treePlaqueTier(18,16),'name');
assert.equal(treePlaqueTier(17.99,16),'dot','keep dots at true overview scale');
assert.equal(plaqueDisplay(frameOf(25,4.99),'portrait').mode,'dot','degenerate peripheral renders remain selectable');

// Three people in a compact row. Light wrapping/width budgeting is
// preferable to deleting the neighbors' names or sending them down rows.
Object.assign(scene,{canvas:{width:390,height:844},yaw:0,pitch:0,cameraGap:16,
  phoneNameplate:{matches:true},focusedId:'middle',
  people:[{id:'left',name:'Joseph Didace Poirier'},{id:'middle',name:'Marie Perrault'},
    {id:'right',name:'Alice Elma-Aliisa Kauppila'}]});
scene.positions=new Map(scene.people.map(({id},i)=>[id,{x:(i-1)*.008,z:-Math.sqrt(1-((i-1)*.008)**2),y:0}]));
Object.assign(ctx,{moveTo(){},lineTo(){}});
scene.drawPeople({cx:195,cy:400,focal:430,centerZ:scene.radius+16,near:.1,dpr:1});
assert.equal(scene.hitAreas.length,3);
for (const person of scene.people) {
  const hit=scene.hitAreas.find(item=>item.id===person.id);
  assert.equal(hit.compactLabel,person.name);
  assert(Math.abs(hit.compactName.y-hit.compactName.height/2-hit.compactPortrait.y)<40);
  assert.equal(scene.personAt(hit.compactName.x,hit.compactName.y).id,person.id);
}
