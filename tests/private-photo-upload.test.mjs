import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import {canUploadPrivatePhoto,savePrivatePhoto} from '../src/private-photo-upload.js';
const C={supabaseUrl:'https://example.invalid',supabasePublishableKey:'sample'};
const session={token:'fixture',valid:()=>true};
const original=new File(['files'],'portrait.jpeg',{type:'image/jpeg'});
const fields={title:'Untitled family photo',credit:'Family collection',capture_date_text:'Summer 1975',location_text:'Escanaba',
  identification:'I1 left; I2 right',description:'One original',confirmed_permission:true};
const routes=[];
const request=async(url,opt)=>{
 const n=url.pathname;
 routes.push(n);
 assert.equal(opt.headers.Authorization,'Bearer fixture');
 assert.equal(opt.cache,'no-store');
 assert.equal(opt.credentials,'omit');
 assert.equal(opt.redirect,'error');
 if(n.endsWith('can_upload_private_photo'))return Response.json(true);
 if(n.endsWith('prepare_private_photo_in_collection')){
  const b=JSON.parse(opt.body);
  assert.equal(b.p_collection_id,'kim');
  assert.equal(b.p_new_collection_name,null);
  assert.deepEqual(b.p_people,['I1','I2']);
  assert.equal(b.p_metadata.original_filename,original.name);
  assert.equal(b.p_metadata.capture_date_text,'Summer 1975');
  assert.match(b.p_sha,/^[0-9a-f]{64}$/);
  assert.equal(b.p_size,original.size);
  return Response.json(b.p_sha+'/original.jpeg');
 }
 if(n.startsWith('/storage/v1/object/')){
   assert.equal(opt.headers['x-upsert'],'false');
   assert.equal(opt.body,original);
   assert.match(n,/^\/storage\/v1\/object\/lazy_acres_ancestry_private_photos\/[a-f0-9]{64}\/original.jpeg$/);
 }
 return Response.json(true);
};
const opts={request,digest:webcrypto.subtle,decode:async()=>({close(){}})};
assert.equal(await canUploadPrivatePhoto(C,session,request),true);
assert.equal(await canUploadPrivatePhoto(C,{...session,valid:()=>false},()=>{throw Error('no request expected')}),false);
assert.match(await savePrivatePhoto(C,session,{file:original,people:['I1','I2','I1'],fields,collectionId:'kim'},opts),/^[a-f0-9]{64}$/);
assert.equal(routes.length,4);
await assert.rejects(savePrivatePhoto(C,session,{file:original,people:['I1'],fields:{...fields,source_url:'javascript:alert(1)'}},opts),/HTTPS/);
await assert.rejects(savePrivatePhoto(C,session,{file:original,people:['I1}'],fields},opts),/select the people/);
await assert.rejects(savePrivatePhoto(C,session,{file:original,people:['I1'],fields:{...fields,confirmed_permission:false}},opts),/confirm permission/);
await assert.rejects(savePrivatePhoto(C,session,{file:original,people:['I1'],fields},{...opts,decode:async()=>{throw Error('bad image')}}),/could not be read/);
await assert.rejects(savePrivatePhoto(C,session,{file:original,people:['I1'],fields},{...opts,request:async()=>Response.json('dangerous-path')}),/Unexpected upload path/);
await assert.rejects(savePrivatePhoto(C,session,{file:original,people:['I1'],fields},{...opts,request:async()=>Response.json({code:'23505'},{status:409})}),/already in the collection/);
assert.equal(routes.length,4);
console.log('Private photo upload posts original bytes and metadata; rejects unsafe paths and duplicates.');
