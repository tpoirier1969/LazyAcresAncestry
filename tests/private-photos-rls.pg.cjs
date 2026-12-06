// Actual Postgres RLS engine with synthetic identities and objects only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const editor='00000000-0000-0000-0000-000000000011',other='00000000-0000-0000-0000-000000000012';
const bucket='lazy_acres_ancestry_private_photos', table='public.'+bucket, h='a'.repeat(64);
const original=h+'/original.jpg',thumbnail=h+'/thumbnail.webp', orphan='b'.repeat(64)+'/original.png';
(async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create schema storage;
   grant usage on schema auth,storage to anon,authenticated,service_role;
   create function auth.jwt() returns jsonb language sql stable
     as 'select nullif(current_setting(''request.jwt.claims'',true),'''')::jsonb';
   create function auth.uid() returns uuid language sql stable
     as 'select (auth.jwt()->>''sub'')::uuid';
   create table public.lazy_acres_ancestry_archive_editors(user_id uuid primary key);
   alter table public.lazy_acres_ancestry_archive_editors enable row level security;
   grant select on public.lazy_acres_ancestry_archive_editors to authenticated;
   create policy self on public.lazy_acres_ancestry_archive_editors for select to authenticated
     using (user_id=(select auth.uid()));
   insert into public.lazy_acres_ancestry_archive_editors values ('${editor}');
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
   create table storage.objects(bucket_id text,name text);
   alter table storage.objects enable row level security;
   grant select,insert,update,delete on storage.objects to anon,authenticated,service_role;
   create policy unrelated_future_broad on storage.objects for all to anon,authenticated using(true) with check(true);`);
  const dir=path.join(__dirname,'../supabase/migrations');
  const files=fs.readdirSync(dir).filter(f=>f.endsWith('_protected_photo_archive.sql'));
  assert.equal(files.length,1);
  await db.exec(fs.readFileSync(path.join(dir,files[0]),'utf8'));
  await db.query(`insert into ${table}(photo_key,sha256,title,person_ids,credit,source_url,identification,provenance,rights_basis,rights_evidence,original_path,thumbnail_path)
     values ($1,$1,'Synthetic portrait',array['I1','I2'],'Synthetic credit','https://example.invalid/','Known synthetic', 'Fixture','private_permission','Synthetic permission',$2,$3)`,[h,original,thumbnail]);
  await db.query("insert into storage.objects values ($1,$2),($1,$3),($1,$4),('unrelated_app','preserved')",[bucket,original,thumbnail,orphan]);
  await db.query(`insert into ${table}(photo_key,title,person_ids,credit,source_url,identification,provenance,rights_basis,rights_evidence)
    values ($1,'Source-only photo',array['I3'],'Credit','https://example.invalid/item','Verified','Original source','source_only','Copy restricted')`,['c'.repeat(64)]);
  await assert.rejects(db.query(`update ${table} set thumbnail_path=sha256||'/thumbnail.jpg',rights_basis='source_only' where sha256=$1`,[h]),e=>e.code==='23514');
  assert.equal((await db.query('select public from storage.buckets where id=$1',[bucket])).rows[0].public,false);
  const paths=async()=> (await db.query('select name from storage.objects where bucket_id=$1 order by name',[bucket])).rows.map(r=>r.name);
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from '+table), x=>x.code==='42501');
  assert.deepEqual(await paths(),[]);
  const claims=async(c)=>void await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(c)]);
  await db.exec('set role authenticated');
  for(const ident of [{},{sub:other,is_anonymous:false},{sub:editor,is_anonymous:true}]){
    await claims(ident);
    assert.deepEqual((await db.query('select * from '+table)).rows,[]);
    assert.deepEqual(await paths(),[]);
  }
  await claims({sub:editor,is_anonymous:false});
  assert.equal((await db.query("select title from "+table+" where person_ids @> array['I2']")).rows[0].title,'Synthetic portrait');
  assert.deepEqual(await paths(),[original,thumbnail]);
  assert.deepEqual((await db.query("select original_path,thumbnail_path from "+table+" where rights_basis='source_only'")).rows,[{original_path:null,thumbnail_path:null}]);
  await assert.rejects(db.query('insert into storage.objects values ($1,$2)',[bucket,'unexpected']),x=>x.code==='42501');
  assert.equal((await db.query('delete from storage.objects where bucket_id=$1 returning name',[bucket])).rows.length,0);
  assert.deepEqual(await paths(),[original,thumbnail]);
  await assert.rejects(db.query('update '+table+" set title='unauthorized'"),x=>x.code==='42501');
  assert.deepEqual((await db.query("select name from storage.objects where bucket_id='unrelated_app'")).rows,[{name:'preserved'}]);
  await db.exec('set role service_role');
  assert.equal((await paths()).length,3);
  console.log('PROTECTED_PHOTO_SQL_RLS_OK');
 } finally {await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

