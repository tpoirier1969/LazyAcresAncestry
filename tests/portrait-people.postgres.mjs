// Optional isolated PostgreSQL fixture: install @electric-sql/pglite, then run with Node.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const p=new PGlite();
const photo='00000000-0000-0000-0000-000000000010';
const unpub='00000000-0000-0000-0000-000000000011';
const hash='a'.repeat(64);
await p.exec(`
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
create table public.lazy_acres_ancestry_archive_editors(user_id uuid primary key);
create table public.lazy_acres_ancestry_photos(id uuid primary key,published boolean,original_metadata jsonb);
create table public.lazy_acres_ancestry_faces(id uuid primary key,photo_id uuid,region jsonb,original_tag text);
create table public.lazy_acres_ancestry_face_identifications(face_id uuid,gedcom_id text,status text,source_version text);
create table public.lazy_acres_ancestry_photo_annotations(photo_id uuid,gedcom_id text,status text,annotation_type text,proposed_changes jsonb,region jsonb);
create function public.lazy_acres_ancestry_has_photo_person(uuid,text) returns boolean language sql stable as $$select $2='I1'$$;
insert into public.lazy_acres_ancestry_archive_editors values('00000000-0000-0000-0000-000000000001');
insert into public.lazy_acres_ancestry_photos values('${photo}',true,'{"Person-like tags (not verified)":"Raw Label; Other name"}'),('${unpub}',false,'{}');
insert into public.lazy_acres_ancestry_faces values('00000000-0000-0000-0000-000000000012','${photo}','{"source":"lightroom_catalog","corners":{"tl":[0.1,0.1]}}','Raw Label');
insert into public.lazy_acres_ancestry_face_identifications values('00000000-0000-0000-0000-000000000012','I1','catalog_linked','lightroom_gedcom_v1');
insert into public.lazy_acres_ancestry_photo_annotations values
 ('${photo}','I1','approved','person','{"value":"identity:confirm","person_name":"Confirmed name"}','{"x":0.1,"y":0.1,"width":0.2,"height":0.2,"coordinate_space":"normalized-preview-v1","preview_sha256":"${hash}"}'),
 ('${photo}',null,'needs_review','person','{"value":"identity:identify","person_name":"Unconfirmed name"}','{"x":0.1,"y":0.1,"width":0.2,"height":0.2,"coordinate_space":"normalized-preview-v1"}'),
 ('${photo}','I1','rejected','person','{"value":"identity:identify","person_name":"Rejected name"}',null);
`);
await p.exec(readFileSync(new URL('../supabase/migrations/20261203184000_portrait_people.sql',import.meta.url),'utf8'));
const lookup=(id=photo,ged='I1')=>p.query('select * from public.lazy_acres_ancestry_portrait_people($1,$2)',[id,ged]);
await p.exec('set role anon');await assert.rejects(lookup(),/permission denied/);
await p.exec("reset role; select set_config('app.uid','00000000-0000-0000-0000-000000000002',false); set role authenticated");
await assert.rejects(lookup(),/Researcher access required/);
await p.exec("reset role; select set_config('app.uid','00000000-0000-0000-0000-000000000001',false); set role authenticated");
assert.equal((await lookup(unpub)).rows.length,0);
assert.equal((await lookup(photo,'I9')).rows.length,0);
const rows=(await lookup()).rows;
assert.equal(rows.length,4);
assert.deepEqual(rows.find(r=>r.certainty==='confirmed').region,{x:.1,y:.1,width:.2,height:.2,preview_sha256:hash});
for(const row of rows.filter(r=>r.certainty!=='confirmed'))assert.equal(row.region,null);
assert.equal(rows.find(r=>r.label==='Raw Label').certainty,'tentative');
assert.equal(rows.find(r=>r.label==='Other name').certainty,'tag');
assert.equal(rows.some(r=>r.label==='Rejected name'),false);
console.log('Portrait label SQL verifies editor access, published and associated images, provenance states, and exact-preview-only regions.');
await p.close();
