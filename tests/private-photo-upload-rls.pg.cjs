const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const pre='lazy_acres_ancestry_', bucket=pre+'private_photos';
const admin='00000000-0000-0000-0000-000000000011', editor='00000000-0000-0000-0000-000000000012', outsider='00000000-0000-0000-0000-000000000013';
(async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth; create schema storage; grant usage on schema auth,storage to anon,authenticated;
   create function auth.jwt() returns jsonb language sql stable as 'select nullif(current_setting(''request.jwt.claims'',true),'''')::jsonb';
   create function auth.uid() returns uuid language sql stable as 'select (auth.jwt()->>''sub'')::uuid';
   create table public.${pre}archive_editors(user_id uuid primary key);
   create table public.${pre}archive_admins(user_id uuid primary key);
   create table public.${pre}photo_files(sha256 text);
   grant select on public.${pre}archive_editors to authenticated;
   insert into public.${pre}archive_editors values ('${admin}'),('${editor}');
   insert into public.${pre}archive_admins values ('${admin}');
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
   create table storage.objects(bucket_id text,name text,metadata jsonb, primary key(bucket_id,name));
   alter table storage.objects enable row level security;grant select,insert,update,delete on storage.objects to authenticated,anon;
   create policy broad_fixture_policy on storage.objects for all to authenticated,anon using(true) with check(true);`);
  const d=path.join(__dirname,'../supabase/migrations');
  for(const suffix of ['_protected_photo_archive.sql','_private_photo_upload.sql','_private_photo_collections.sql']){
   const f=fs.readdirSync(d).find(x=>x.endsWith(suffix));
   await db.exec(fs.readFileSync(path.join(d,f),'utf8'));
  }
  const h='d'.repeat(64), existing='e'.repeat(64), photo=h+'/original.jpeg';
  await db.query(`insert into public.${pre}photo_files values ($1)`,[existing]);
  const assume=async (id,role='authenticated',anonymous=false)=>{
   await db.exec('reset role');
   await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,is_anonymous:anonymous})]);
   await db.exec('set role '+role);
  };
  const count=async()=>Number((await db.query(`select count(*) from public.${bucket}`)).rows[0].count);
  const prepare=(hash=h,people=['I1','I2'],data={title:'Synthetic portrait',confirmed_permission:true})=>
   db.query(`select public.${pre}prepare_private_photo($1,'image/jpeg',1234,$2,$3)`,[hash,people,JSON.stringify(data)]);
  const collectionTable='public.'+pre+'private_photo_collections';
  const collections=()=>db.query(`select id,name from ${collectionTable} order by name`);
  const withCollection=(hash,id,name)=>db.query(`select public.${pre}prepare_private_photo_in_collection($1,'image/jpeg',1234,$2,$3,$4,$5)`,
    [hash,['I1','I2'],JSON.stringify({title:'Synthetic portrait',confirmed_permission:true}),id,name]);
  const finish=()=>db.query(`select public.${pre}finish_private_photo($1)`,[h]);
  const storage=(p=photo,expected={size:1234,mimetype:'image/jpeg'})=>db.query('insert into storage.objects values($1,$2,$3)',[bucket,p,JSON.stringify(expected)]);
  const visible=async()=> (await db.query('select name from storage.objects where bucket_id=$1',[bucket])).rows;
  for(const [id,role,anonymous] of [[outsider,'anon',false],[outsider,'authenticated',false],[editor,'authenticated',false],[admin,'authenticated',true]]){
    await assume(id,role,anonymous);await assert.rejects(prepare(),/permission|administrator/);
    await assert.rejects(withCollection(h,null,'Private album'),/permission|administrator/);
    if(role==='anon')await assert.rejects(collections(),/permission/);
    else assert.equal((await collections()).rows.length,id===editor?4:0);
    await assert.rejects(storage(),/row.level security/);
  }
  await assume(admin);
  await assert.rejects(storage(),/row.level security/);
  await assert.rejects(prepare(existing),/already exists/);
  await assert.rejects(prepare(h,['I1}']),/Invalid photo/);
  await assert.rejects(prepare(h,['I1'],{title:'x'}),/missing permission/);
  await assert.rejects(prepare(h,['I1'],{title:'x',confirmed_permission:true,source_url:'https://test.invalid@untrusted.invalid/'}),/Invalid photo/);
  await assert.rejects(withCollection(h,'bad',null),/Collection not found/);
  await assert.rejects(withCollection(h,'kim','Private album'),/Choose one collection/);
  await assert.rejects(withCollection(h,null,'All collections'),/Invalid collection name/);
  await assert.rejects(withCollection(existing,null,'Should not appear'),/already exists/);
  assert.equal((await collections()).rows.length,4);
  assert.equal(Object.values((await withCollection(h,'kim',null)).rows[0])[0],photo);
  assert.equal(Object.values((await withCollection(h,null,' Private album ')).rows[0])[0],photo);
  await withCollection(h,null,'private album');
  const custom=(await collections()).rows.filter(r=>r.name==='Private album');
  assert.equal(custom.length,1);assert.equal((await collections()).rows.length,5);
  assert.equal(await count(),0);
  await assert.rejects(finish(),/not been verified/);
  await assert.rejects(storage(h+'/thumbnail.webp'),/row.level security/);
  await assert.rejects(storage(photo+'x'),/row.level security/);
  await storage();
  assert.deepEqual(await visible(),[]);
  await assume(editor);assert.equal(await count(),0);assert.deepEqual(await visible(),[]);await assert.rejects(finish(),/administrator/);
  await assume(admin);await finish();assert.equal(await count(),1);
  await assert.rejects(prepare(),/already exists/);
  await assert.rejects(withCollection(h,null,'Should not appear'),/already exists/);
  assert.equal((await collections()).rows.length,5);
  assert.equal((await db.query(`select collection_id from public.${bucket}`)).rows[0].collection_id,custom[0].id);
  await assert.rejects(db.query(`update public.${bucket} set collection_id='kim'`),/permission/);
  assert.deepEqual(await visible(),[{name:photo}]);
  assert.equal((await db.query(`select description,source_url,rights_basis from public.${bucket}`)).rows[0].rights_basis,'private_permission');
  await assume(editor);assert.equal(await count(),1);assert.deepEqual(await visible(),[{name:photo}]);
  await assume(outsider);assert.equal(await count(),0);assert.deepEqual(await visible(),[]);
  await assume(outsider,'anon');await assert.rejects(count(),/permission/);assert.deepEqual(await visible(),[]);
  console.log('Private upload: editor cannot write, staged data never reads, originals deduplicate, and approved reads work');
 } finally {await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1})
