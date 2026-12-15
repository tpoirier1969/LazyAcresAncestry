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

    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query(`select payload from ${table}`), error => error.code === '42501');
      await assert.rejects(db.query(insert, row), error => error.code === '42501');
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
