const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');

(async () => {
  const db = new PGlite();
  const table = 'public.lazy_acres_ancestry_genealogy_curations';
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261215170133_lazy_acres_ancestry_genealogy_curations.sql'), 'utf8'));

    const insert = `insert into ${table}
      (entry_key, kind, ordinal, target_id, payload, payload_sha256, provenance)
      values ('fixture:1', 'record_correction', 1, 'I_TEST', $1::jsonb, $2, '{"fixture":true}')`;
    const row = [JSON.stringify({ id: 'I_TEST', changes: [['1 NAME Old', '1 NAME New']] }), '0'.repeat(64)];
    await db.exec('set role service_role');
    await db.query(insert, row);
    const result = await db.query(`select payload from ${table} where entry_key='fixture:1'`);
    assert.deepEqual(result.rows[0].payload, JSON.parse(row[0]));
    await assert.rejects(db.query(insert.replace("'fixture:1'", "'fixture:2'").replace("1, 'I_TEST'", "2, 'I_TEST'"),
      [JSON.stringify({ id: 'I_OTHER', changes: [] }), row[1]]), error => error.code === '23514');
    await assert.rejects(db.query(`delete from ${table}`), error => error.code === '42501');
    await db.exec('reset role');

    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261219121403_lazy_acres_ancestry_public_historical_events.sql'), 'utf8'));
    const view = 'public.lazy_acres_ancestry_public_historical_events';
    const approved = {
      old_birth:'1681', old_death:'May 1681', death_date:'17 MAY 1681', death_place:'Bettaincourt-sur-Rognon, France',
      burial_date:'17 MAY 1681', burial_place:'Roches-sur-Rognon, France',
      source_url:'https://recherche.archives.haute-marne.fr/viewer/series/E/1E/archive/?img=original.jpg', hidden:'must not be projected',
    };
    const seed = `insert into ${table}
      (entry_key, kind, ordinal, target_id, payload, payload_sha256, provenance, active)
      values ($1, 'record_correction', $2, $3, $4::jsonb, $5, '{"secret":true}', $6)`;
    for (const [i,id,release,active] of [[3,'I123',approved,true],[4,'I_LAA_PRIVATE_TEST',approved,true],
      [5,'I555',approved,false],[6,'I556',{...approved,old_death:'May 1980'},true],
      [7,'I557',{...approved,source_url:'https://example.test/private'},true],
      [8,'I558',{...approved,death_place:'<script>bad</script>'},true]]) {
      await db.query(seed,[`fixture:${i}`,i,id,JSON.stringify({id,changes:[['private input','private output']],release_historical_birth_withdrawal_v1:release}),row[1],active]);
    }

    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query(`select payload from ${table}`), error => error.code === '42501');
      await assert.rejects(db.query(insert, row), error => error.code === '42501');
      const projected = (await db.query(`select * from ${view}`)).rows;
      const {hidden,...display} = approved;
      assert.deepEqual(projected,[{person_id:'I123',...display}]);
      assert.equal((await db.query(`select has_table_privilege('${view}','UPDATE') allowed`)).rows[0].allowed,false);
      await assert.rejects(db.query(`update ${view} set death_place='other'`), error => ['42501','55000'].includes(error.code));
      await db.exec('reset role');
    }
  } finally {
    await db.close();
  }
  console.log('Canonical genealogy corrections are readable and writable only by the database publishing role.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
