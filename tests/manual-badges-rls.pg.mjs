import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import assert from 'node:assert/strict';
import fs from 'node:fs';
const pg = new PGlite();
await pg.exec(`
  create role anon;
  create role authenticated;
  create schema auth;
  grant usage on schema auth to authenticated, anon;
  create function auth.jwt() returns jsonb language sql stable as $$ select current_setting('request.jwt.claims',true)::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
  create table public.lazy_acres_ancestry_archive_editors(user_id uuid primary key);
  insert into public.lazy_acres_ancestry_archive_editors values ('00000000-0000-0000-0000-000000000001');
  alter table public.lazy_acres_ancestry_archive_editors enable row level security;
  grant select on public.lazy_acres_ancestry_archive_editors to authenticated;
  create policy fixture_self on public.lazy_acres_ancestry_archive_editors for select to authenticated using (user_id=auth.uid());
`);
await pg.exec(fs.readFileSync('supabase/migrations/20261210162753_manual_tree_badges.sql','utf8'));
const t='public.lazy_acres_ancestry_tree_badge_assignments';
const claims = (sub,anonymous=false) => pg.query('select set_config($1,$2,false)',['request.jwt.claims',JSON.stringify({sub,is_anonymous:anonymous})]);
const editor='00000000-0000-0000-0000-000000000001', stranger='00000000-0000-0000-0000-000000000002';
await pg.exec('set role authenticated'); await claims(editor);
await pg.exec(`insert into ${t}(person_id,badges) values ('I_TEST',array['military']);`);
await pg.exec(`insert into ${t}(person_id,badges,inherit_indigenous) values ('I_TEST',array['indigenous'],true) on conflict(person_id) do update set badges=excluded.badges,inherit_indigenous=excluded.inherit_indigenous;`);
assert.deepEqual((await pg.query(`select badges,inherit_indigenous from ${t}`)).rows,[{badges:['indigenous'],inherit_indigenous:true}]);
for (const [badge,id,inherit] of [['bogus','I_BAD',false],['military','F_BAD',false],['military','I_BAD',true]]){
 await assert.rejects(pg.query(`insert into ${t}(person_id,badges,inherit_indigenous) values ($1,array[$2],$3)`,[id,badge,inherit]),x=>x.code==='23514');
}
await claims(stranger);
assert.equal((await pg.query(`select * from ${t}`)).rows.length,0);
assert.equal((await pg.query(`update ${t} set note='unexpected' where person_id='I_TEST' returning *`)).rows.length,0);
assert.equal((await pg.query(`delete from ${t} where person_id='I_TEST' returning *`)).rows.length,0);
await assert.rejects(pg.exec(`insert into ${t}(person_id,badges) values ('I_BAD',array['military']);`),x=>x.code==='42501');
await claims(editor,true);
assert.equal((await pg.query(`select * from ${t}`)).rows.length,0);
await pg.exec('set role anon');
await assert.rejects(pg.query(`select * from ${t}`),x=>x.code==='42501');
await claims(editor);await pg.exec('set role authenticated');
assert.equal((await pg.query(`delete from ${t} where person_id='I_TEST' returning *`)).rows.length,1);
// Backfill old rows without publishing private-person IDs, notes or feathers.
await claims(editor);
await pg.exec(`insert into ${t}(person_id,badges,note,inherit_indigenous) values
 ('I_PUBLIC_FIXTURE',array['military','indigenous'],'editor-only note',true),
 ('I_LAA_PRIVATE_FIXTURE',array['military'],'private profile',false),
 ('I_FEATHER_FIXTURE',array['indigenous'],'editor-only feather',true)`);
await pg.exec('reset role');
await pg.exec(fs.readFileSync('supabase/migrations/20261211204107_public_tree_badges.sql','utf8'));
const pub='public.lazy_acres_ancestry_public_tree_badges';
const publicRows=async ()=>(await pg.query(`select * from ${pub} order by person_id`)).rows;
await pg.exec('set role anon');
assert.deepEqual(await publicRows(),[{person_id:'I_PUBLIC_FIXTURE',badges:['military']}]);
await assert.rejects(pg.query(`select note from ${pub}`),x=>x.code==='42703');
await assert.rejects(pg.exec(`insert into ${pub} values ('I_SYNTH',array['military'])`),x=>x.code==='42501');
await pg.exec('set role authenticated'); await claims(stranger);
assert.deepEqual(await publicRows(),[{person_id:'I_PUBLIC_FIXTURE',badges:['military']}]);
assert.deepEqual((await pg.query(`select * from ${t}`)).rows,[]);
await claims(editor);
await assert.rejects(pg.exec(`update ${pub} set badges=array['royalty']`),x=>x.code==='42501');
await pg.exec(`update ${t} set badges=array['royalty','indigenous'] where person_id='I_PUBLIC_FIXTURE'`);
await pg.exec(`insert into ${t} (person_id,badges) values ('I_NEXT',array['clergy']),('I_LAA_PRIVATE_NEXT',array['clergy'])`);
await pg.exec('set role anon');
assert.deepEqual(await publicRows(),[{person_id:'I_NEXT',badges:['clergy']},{person_id:'I_PUBLIC_FIXTURE',badges:['royalty']}]);
await pg.exec('set role authenticated'); await claims(editor);
await pg.exec(`update ${t} set badges=array['indigenous'] where person_id='I_PUBLIC_FIXTURE'; delete from ${t} where person_id='I_NEXT';`);
await pg.exec('set role anon');
assert.deepEqual(await publicRows(),[]);
await pg.close();console.log('SQL approved editor CRUD works; anonymous, anonymous JWT and unapproved authenticated roles can neither read nor change records');
