import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractSavedRecords } from '../src/gedcom.js';
import { loadFamily } from '../src/data.js';
import { parseGedcomFamilies } from '../src/gedcom-family-parser.js';

const sample = parseGedcomFamilies(`0 @I1@ INDI
1 NAME Sample /Person/
1 DEAT
2 DATE 1 JAN 1900
1 BURI
2 DATE 2 JAN 1900
2 PLAC First cemetery
2 SOUR @S1@
3 DATA
4 DATE 1905
1 BURI
2 PLAC Second cemetery
0 @S1@ SOUR
1 TITL Cemetery register
0 TRLR`);
const parsed = sample.individuals.get('I1');
assert.equal(parsed.death.date, '1 JAN 1900');
assert.deepEqual(parsed.burials, [{ date: '2 JAN 1900', place: 'First cemetery' }, { place: 'Second cemetery' }]);
assert.equal(parsed.citations[0].context, 'buri');

const dir = new URL('../', import.meta.url);
const archive = fs.readdirSync(dir).find(file => file.endsWith('.ged'));
globalThis.document = { baseURI: 'https://example.test/' };
globalThis.fetch = async () => ({ ok: true, text: async () => fs.readFileSync(new URL(archive, dir), 'utf8') });
const tree = await loadFamily();
for (const [id, name, suffix, space] of [
  ['I352464252278', 'Leo A. Ozarzak', 'Leo-A-Ozarzak-21331746', 5],
  ['I352464438784', 'Lauretta A. Ozarzak', 'Lauretta-A-Ozarzak-21331747', 6],
]) {
  const person = tree.people.find(value => value.id === id);
  assert.equal(person.living, false);
  assert.deepEqual(person.burials, [{ place: 'Mount Olivet Cemetery, Detroit, Wayne County, Michigan, USA' }]);
  const record = person.rawGedcom.saved_records.find(value => value.title.endsWith(name));
  assert.equal(record.url, `https://mtelliott.cemsites.com/grave/${suffix}/`);
  assert.equal(extractSavedRecords(person.rawGedcom).find(value => value.url === record.url)?.detail, `Section 74, lot 373, space ${space}`);
}
assert(!tree.people.some(person => person.living && person.burials));

assert.equal(extractSavedRecords({ saved_records: [{ title: 'Cemetery source', detail: 'Contexts: buri · Page: Section 1, lot 2, space 3; withheld companion data' }] })[0].detail, 'Section 1, lot 2, space 3');
assert.equal(extractSavedRecords({ saved_records: [{ title: 'Other source', detail: 'Contexts: cens · Page: Section 1, lot 2, space 3; withheld companion data' }] })[0].detail, '');
