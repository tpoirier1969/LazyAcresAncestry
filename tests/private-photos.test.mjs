import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PRIVATE_BUCKET, PRIVATE_FAMILY_NOTICE, PRIVATE_FAMILY_SIGN_IN, listPrivatePhotos,
  fetchPrivatePhoto, isPrivatePhotoPath, privatePhotoSource
} from '../src/private-photos.js';

const C = {supabaseUrl:'https://test.invalid',supabasePublishableKey:'publishable-fixture'};
let valid = true;
const approved = { token:'local-fixture-token', valid: () => valid };
const hash = 'a'.repeat(64);
const p = { sha256:hash, title:'Synthetic portrait', original_path:hash+'/original.jpg', thumbnail_path:hash+'/thumbnail.webp' };
const never = () => { throw Error('unexpected network request'); };
const person = 'I_LAA_PRIVATE_SYNTHETIC';
assert.deepEqual(await listPrivatePhotos(C, {token:null,valid:()=>false},person,{request:never}),[]);
assert.deepEqual(await listPrivatePhotos(C,approved,'I1},or=(id.not.is.null',{request:never}),[]);
function headers(o){
  assert.equal(o.cache,'no-store');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');
  assert.equal(o.headers.Authorization,'Bearer local-fixture-token');
}
const sourceOnly = {title:'Provider-owned portrait', rights_basis:'source_only', source_url:'https://example.invalid/item', original_path:null, thumbnail_path:null};
const list = await listPrivatePhotos(C,approved,person,{request:async (url,o)=>{
  headers(o);assert.equal(url.host,'test.invalid');
  assert.equal(url.pathname,'/rest/v1/lazy_acres_ancestry_private_photos');
  assert.equal(url.searchParams.get('person_ids'),'cs.{'+person+'}');
  return new Response(JSON.stringify([p,sourceOnly,{...sourceOnly,original_path:p.original_path},{...p,original_path:'public.jpg'},{...p,thumbnail_path:'../../spoof'}]));
}});
assert.deepEqual(list,[p,sourceOnly]);
assert.equal(await fetchPrivatePhoto(C,approved,sourceOnly,{request:never}),null);
const denied=async () => new Response('',{status:403});
assert.deepEqual(await listPrivatePhotos(C,approved,person,{request:denied}),[]);
assert.equal(await fetchPrivatePhoto(C,approved,p,{request:denied}),null);
assert.equal(await fetchPrivatePhoto(C,approved,{...p,original_path:'https://third-party.invalid/p.jpg'},{request:never}),null);
assert.equal(isPrivatePhotoPath(hash+'/original-jpg',hash),false);
assert.equal(isPrivatePhotoPath(hash+'/original.jpg',hash),true);
assert.equal(privatePhotoSource('javascript:evil()'),null);
assert.equal(privatePhotoSource('https://user:password@example.com/'),null);
assert.equal(privatePhotoSource('https://example.com/portrait.html'),'https://example.com/portrait.html');
const image=(type)=>new Response(new Blob(['test'],{type}));
for(const thumbnail of [true,false]){
  const v=await fetchPrivatePhoto(C,approved,p,{thumbnail,request:async (u,o)=>{
    headers(o);
    assert.equal(u.pathname, '/storage/v1/object/authenticated/'+PRIVATE_BUCKET+'/'+(thumbnail?p.thumbnail_path:p.original_path));
    return image(thumbnail?'image/webp':'image/jpeg');
  }});
  assert.equal(v.size,4);
}
assert.equal(await fetchPrivatePhoto(C,approved,p,{request:async()=>image('image/svg+xml')}),null);
assert.equal(await fetchPrivatePhoto(C,approved,p,{request:async()=>{valid=false;return image('image/jpeg');}}),null);
assert.deepEqual(await listPrivatePhotos(C,approved,person,{request:never}),[]);
assert.equal(PRIVATE_FAMILY_NOTICE,'Information about living family members is private. Sign in with an authorized account to view their details.');
assert.equal(PRIVATE_FAMILY_SIGN_IN,'photos.html?return=tree#login');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
assert.match(app,/if \(privateFamilyAccess\) \{\s*privatePhotoViewer = createPrivatePhotoViewer/);
assert.match(app,/requestedPerson && !privateFamilyAccess/);
assert.match(app,/signIn\.href = PRIVATE_FAMILY_SIGN_IN/);
const archive=readFileSync(new URL('../src/photo-archive.js',import.meta.url),'utf8');
assert.match(archive, /location\.hash === '#login' && !session/);

