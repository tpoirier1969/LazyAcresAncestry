import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const code=fs.readFileSync(new URL('release-bootstrap.js',root),'utf8');
const list=fs.readdirSync(new URL('src/',root)).filter(x=>x.endsWith('.js'));
for(const module of list)assert.ok(code.includes('"src/'+module+'"'),'Missing revision mapping: '+module);
for(const name of ['index.html','photos.html','family-tree.html']){
 const html=fs.readFileSync(new URL(name,root),'utf8');
 assert.ok(html.includes('release-bootstrap.js?boot='));
 assert.ok(!html.includes('<script type="module" src="src/app.js"'));
}
async function simulate(href){
 let remote='0.4.78',dirty=false,interval,redirects=[],notice=null,requests=[],head=[];
 const location={href,replace(v){redirects.push(v);}};
 const document={
  currentScript:{dataset:{entry:''}},baseURI:'https://example.com/archive/index.html',
  querySelectorAll(){return [{href:'https://example.com/archive/archive.css'}]},
  querySelector(selector){return selector==='#archiveUpdate'?notice:selector==='.mast, .topbar'?{append(n){notice=n}}:null},
  createElement(tag){return {tag,style:{},remove(){notice=null}}},
  getElementById(){return null},head:{append(n){head.push(n)}},addEventListener(){},hidden:false
 };
 const window={addEventListener(){},lazyAcresHasUnsavedChanges(){return dirty}};
 vm.runInNewContext(code,{document,window,location,URL,Date,console,setInterval(fn,ms){interval=fn;assert.equal(ms,15000)},fetch:async(url,options)=>{requests.push([String(url),options.cache]);return {ok:true,text:async()=>"export const APP_VERSION = '"+remote+"';"}},confirm:()=>false});
 await new Promise(resolve=>setImmediate(resolve));
 return {redirects,requests,head,get notice(){return notice},async check(){await interval()},setRemote(v){remote=v},setDirty(v){dirty=v}};
}
const first=await simulate('https://example.com/archive/photos.html?person=I123#note');
assert.equal(first.redirects[0],'https://example.com/archive/photos.html?person=I123&appv=0.4.78#note');
const live=await simulate('https://example.com/archive/photos.html?appv=0.4.78&person=I123');
assert.equal(live.redirects.length,0);
assert.equal(live.requests[0][1],'no-store');
assert.ok(live.requests[0][0].includes('releaseCheck='));
const map=JSON.parse(live.head.find(n=>n.type==='importmap').textContent);
assert.equal(Object.keys(map.imports).length,list.length);
assert.ok(Object.values(map.imports).every(x=>x.endsWith('?appv=0.4.78')));
live.setDirty(true);live.setRemote('0.4.79');await live.check();
assert.equal(live.redirects.length,0);
assert.match(live.notice.textContent,/0\.4\.79/);
live.setDirty(false);await live.check();
assert.equal(live.redirects[0],'https://example.com/archive/photos.html?appv=0.4.79&person=I123');
console.log('Release bootstrap bypasses cached markers, versions local modules, and reloads safely');
