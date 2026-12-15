const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const migration = '20261215183128_lazy_acres_ancestry_person_photo_grid_performance.sql';
const prefix = 'public.lazy_acres_ancestry_';
const id = n => '00000000-0000-0000-0000-' + String(n).padStart(12,'0');
(async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`
      create role anon; create role authenticated;
      create table ${prefix}photos(id uuid primary key,title text,year_from int,year_to int,published boolean,audit_source jsonb);
      create table ${prefix}faces(id uuid primary key,photo_id uuid);
      create table ${prefix}face_identifications(face_id uuid,gedcom_id text,status text,source_version text);
      create table ${prefix}photo_annotations(id uuid primary key,photo_id uuid,gedcom_id text,status text,proposed_changes jsonb,reviewed_at timestamptz,created_at timestamptz);
      create table ${prefix}thumbnails(photo_id uuid primary key);
      insert into ${prefix}photos values
        ('${id(1)}','Metadata',1940,null,true,'{"fields":{"Genealogy person ID(s)":"Name I1; Name i3; Name I12; Name I1x","Current folder era label":"1940s"}}'),
        ('${id(2)}','Removed',1930,null,true,'{"fields":{"Genealogy person ID(s)":"Name I1"}}'),
        ('${id(3)}','Face and approved',1920,null,true,'{}'),
        ('${id(4)}','Unpublished',1910,null,false,'{"fields":{"Genealogy person ID(s)":"Name I1"}}'),
        ('${id(5)}','Face only',null,null,true,'{}'),
        ('${id(6)}','Unsupported source',null,null,true,'{}'),
        ('${id(7)}','Reconfirmed',1900,null,true,'{}');
      insert into ${prefix}thumbnails values ('${id(1)}');
      insert into ${prefix}faces values ('${id(13)}','${id(3)}'),('${id(15)}','${id(5)}'),('${id(16)}','${id(6)}');
      insert into ${prefix}face_identifications values
        ('${id(13)}','I1','catalog_linked','lightroom_gedcom_v1'),
        ('${id(15)}','I1','catalog_linked','lightroom_gedcom_v1'),
        ('${id(16)}','I1','catalog_linked','unreviewed');
      insert into ${prefix}photo_annotations values
        ('${id(21)}','${id(2)}','@i2@','approved','{"value":"identity:correct","previous_gedcom_id":"@i1@"}','2026-01-01',null),
        ('${id(22)}','${id(2)}','I1','needs_review','{"value":"identity:identify"}','2026-01-09',null),
        ('${id(23)}','${id(3)}','@i1@','approved','{"value":"identity:confirm"}',null,'2026-01-01'),
        ('${id(24)}','${id(4)}','I1','approved','{"value":"identity:confirm"}',null,'2026-01-01'),
        ('${id(25)}','${id(7)}','I2','approved','{"value":"identity:correct","previous_gedcom_id":"I1"}','2026-01-01',null),
        ('${id(26)}','${id(7)}','I1','approved','{"value":"identity:correct","previous_gedcom_id":"I2"}','2026-01-01',null);
    `);
    await pg.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations',migration),'utf8'));
    await pg.exec(`revoke all on function ${prefix}person_photo_grid(text) from public; grant execute on function ${prefix}person_photo_grid(text) to anon,authenticated;`);
    const grid = async person => (await pg.query(`select * from ${prefix}person_photo_grid($1)`,[person])).rows;
    for (const role of ['anon','authenticated']) {
      await pg.exec('set role '+role);
      const rows = await grid('I1');
      assert.deepEqual(rows.map(x=>x.title),['Reconfirmed','Face and approved','Metadata','Face only']);
      assert.deepEqual(rows.map(x=>x.has_preview),[false,false,true,false]);
      assert.equal(rows[1].association,'Approved identification');
      assert.equal(rows[2].folder_era,'1940s');
      assert.match(rows[3].association,/Recovered Lightroom/);
      assert.deepEqual((await grid('I2')).map(x=>x.title),['Removed']);
      assert.deepEqual((await grid('I12')).map(x=>x.title),['Metadata']);
      assert.deepEqual(await grid('I999'),[]);
      assert.deepEqual(await grid('I3'),[]);
      assert.deepEqual(await grid('bad'),[]);
      await assert.rejects(pg.query(`select * from ${prefix}photo_annotations`),e=>e.code==='42501');
      await pg.exec('reset role');
    }
  } finally { await pg.close(); }
  console.log('Gallery results respect approved changes, published-only access, previews and order.');
})().catch(e=>{ console.error(e); process.exitCode=1; });
