// Optional isolated PostgreSQL integration check.
// Install @electric-sql/pglite locally (not needed by the app), then run this file with Node.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const p=new PGlite();
await p.exec(`
create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
create table public.lazy_acres_ancestry_archive_editors(user_id uuid primary key);
create table public.lazy_acres_ancestry_photos(id uuid primary key, title text, published boolean);
create table public.lazy_acres_ancestry_faces(id uuid primary key, photo_id uuid, region jsonb);
create table public.lazy_acres_ancestry_face_identifications(face_id uuid, gedcom_id text, status text);
create table public.lazy_acres_ancestry_photo_annotations(id uuid primary key,photo_id uuid,gedcom_id text,status text,proposed_changes jsonb,region jsonb);
create table public.lazy_acres_ancestry_thumbnails(photo_id uuid primary key,jpeg bytea);
create table grid_rows(gedcom_id text,photo_id uuid,association text);
create table portraits(gedcom_id text);
create function public.lazy_acres_ancestry_person_photo_grid(p_id text)
returns table(photo_id uuid,has_preview boolean,association text)
language sql stable as $$ select g.photo_id,t.photo_id is not null,g.association from public.grid_rows g join public.lazy_acres_ancestry_photos p on p.id=g.photo_id left join public.lazy_acres_ancestry_thumbnails t on t.photo_id=g.photo_id where g.gedcom_id=p_id and p.published $$;
create function public.lazy_acres_ancestry_profile_photo_index() returns table(gedcom_id text)
language sql stable as $$ select gedcom_id from public.portraits $$;
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into public.lazy_acres_ancestry_archive_editors select id from auth.users where id::text not like '%3';
insert into public.lazy_acres_ancestry_photos values('00000000-0000-0000-0000-000000000010','Photo A',true),('00000000-0000-0000-0000-000000000011','Photo B',true);
insert into grid_rows values('I1','00000000-0000-0000-0000-000000000010','Catalog name link');
`);
await p.exec(readFileSync(new URL('../supabase/migrations/20261203183000_portrait_dismissals.sql',import.meta.url),'utf8'));
const auth=(id,role='authenticated')=>p.exec(`reset role; select set_config('app.uid','00000000-0000-0000-0000-00000000000${id}',false); set role ${role};`);
const review=async()=> (await p.query('select * from public.lazy_acres_ancestry_review_portrait_dismissals()')).rows.map(x=>x.gedcom_id);
const dismiss=()=>p.query("select public.lazy_acres_ancestry_dismiss_portrait('I1')");
const root=()=>p.exec('reset role');
await auth(1,'anon'); await assert.rejects(review,/permission denied/);
await auth(3); await assert.rejects(dismiss,/Researcher access required/);
await auth(1); await assert.rejects(p.query('select * from public.lazy_acres_ancestry_portrait_dismissals'),/permission denied/);
await assert.rejects(p.query("select public.lazy_acres_ancestry_dismiss_portrait('I999')"),/not in the missing portraits queue/);
await dismiss(); assert.deepEqual(await review(),['I1']);
await auth(2); assert.deepEqual(await review(),[]);
await auth(1); assert.deepEqual(await review(),['I1']);
await root(); await p.exec("update public.lazy_acres_ancestry_photos set title='Unrelated caption or title edit'");
await auth(1); assert.deepEqual(await review(),['I1']);
await root(); await p.exec("insert into public.lazy_acres_ancestry_thumbnails values('00000000-0000-0000-0000-000000000010',decode('ff','hex'))");
await auth(1); assert.deepEqual(await review(),[]);
await dismiss();
await root(); await p.exec("update public.lazy_acres_ancestry_thumbnails set jpeg=decode('a0','hex')");
await auth(1); assert.deepEqual(await review(),[],'a changed image reactivates the dismissal');
await root(); await p.exec("delete from public.lazy_acres_ancestry_thumbnails");
await auth(1); assert.deepEqual(await review(),[],'reactivation latches');
await dismiss();
await root(); await p.exec("insert into grid_rows values('I1','00000000-0000-0000-0000-000000000011','Catalog name link')");
await auth(1); assert.deepEqual(await review(),[]);
await dismiss();
await root(); await p.exec("update grid_rows set association='Approved identification' where photo_id::text like '%11'");
await auth(1); assert.deepEqual(await review(),[]);
await dismiss();
await p.query("select public.lazy_acres_ancestry_restore_portrait('I1')"); assert.deepEqual(await review(),[]);
await root(); await p.exec("insert into portraits values('I1')");
await auth(1); await assert.rejects(dismiss,/already has a usable portrait/);
console.log('DB verified: editor permissions, private per-account state, persistence, new-photo/preview/identity return, unrelated metadata, latched return, manual restore, and no portrait overwrite.');
await p.close();
