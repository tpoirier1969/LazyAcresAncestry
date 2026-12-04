// Execute against a fresh local PostgreSQL WASM instance, not production.
// Run with PGLITE_MODULE=/absolute/path/to/@electric-sql/pglite node this-file.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const editor = '00000000-0000-0000-0000-000000000011';
const unrelated = '00000000-0000-0000-0000-000000000012';
const table = 'public.lazy_acres_ancestry_private_family_graph';
(async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      grant usage on schema auth to authenticated;
      create function auth.jwt() returns jsonb language sql stable
        as 'select nullif(current_setting(''request.jwt.claims'',true),'''')::jsonb';
      create function auth.uid() returns uuid language sql stable
        as 'select (auth.jwt()->>''sub'')::uuid';
      create table public.lazy_acres_ancestry_archive_editors (user_id uuid primary key);
      alter table public.lazy_acres_ancestry_archive_editors enable row level security;
      grant select on table public.lazy_acres_ancestry_archive_editors to authenticated;
      create policy lazy_acres_ancestry_editor_self on public.lazy_acres_ancestry_archive_editors
        for select to authenticated using (auth.uid() = user_id);
      insert into public.lazy_acres_ancestry_archive_editors values ('${editor}'), ('${unrelated}');
    `);
    // Remove the unrelated account's editor grant; both identities still
    // simulate authenticated logins.
    await db.exec(`delete from public.lazy_acres_ancestry_archive_editors where user_id='${unrelated}'`);
    await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261204214000_private_family_graph.sql'),'utf8'));
    await db.exec(`update ${table} set payload='{"people":[{"name":"Synthetic fixture"}],"families":[]}'`);
    await db.exec('set role anon');
    await assert.rejects(db.query(`select payload from ${table}`), error => error.code === '42501');
    await db.exec('set role authenticated');
    for (const claims of [{}, { sub: unrelated }, { sub: editor, is_anonymous: true }]) {
      await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(claims)]);
      assert.deepEqual((await db.query(`select payload from ${table}`)).rows,[]);
    }
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({ sub: editor, is_anonymous: false })]);
    assert.equal((await db.query(`select payload from ${table}`)).rows[0].payload.people[0].name,'Synthetic fixture');
    await assert.rejects(db.query(`update ${table} set payload='{"people":[],"families":[]}'`), error => error.code === '42501');
    console.log('PRIVATE_TREE_SQL_RLS_OK');
  } finally { await db.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
