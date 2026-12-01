import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/photo-archive.js', import.meta.url), 'utf8');
const viewer = source.slice(source.indexOf('function viewer('),source.indexOf('let viewerAbort'));
assert.ok(viewer.startsWith('function viewer('));
function node(tag,text='') { return {tag,textContent:text,style:{setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}},children:[],listeners:{},append(...n){this.children.push(...n)},addEventListener(k,fn){this.listeners[k]=fn}}; }
function open(width,height) {
 const body=node('body'),dialog=node('dialog'),img=node('img'),r={};
 Object.assign(img,{naturalWidth:width,naturalHeight:height,complete:true,dataset:{state:'ready'}});
 const win={innerWidth:390,innerHeight:800,addEventListener(){}};
 const run=new Function('$','photoImage','element','current','window','wireRegion','MutationObserver','viewerAbort','requestAnimationFrame','r','body','markMode', 'let activeStage;\n'+viewer+'\nviewer(r,body);');
 run(()=>dialog,()=>img,node,r,win,()=>{},class{observe(){} disconnect(){}},{signal:{addEventListener(){}}},fn=>fn(),r,body,false);
 return {body,img,buttons:body.children[0].children,readout:body.children[0].children.find(x=>x.tag==='span')};
}
const a=open(400,300);
assert.equal(a.img.style.width,'295px');
assert.equal(a.img.style.height,'221px');
assert.match(a.readout.textContent,/^74%/);
a.buttons.find(x=>x.textContent==='Fit').onclick();
assert.match(a.readout.textContent,/^74%/);
a.buttons.find(x=>x.textContent==='100%').onclick();
assert.equal(a.img.style.width,'400px');
a.buttons.find(x=>x.textContent==='+').onclick();
assert.equal(a.img.style.width,'500px');
a.buttons.find(x=>x.textContent==='−').onclick();
assert.equal(a.img.style.width,'400px');
assert.equal(open(200,100).img.style.width,'200px');
console.log('Photo viewer opens fitted to window; manual zoom remains functional');
