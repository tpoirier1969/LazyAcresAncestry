import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseGedcomFamilies, validateGedcomFamilyGraph } from '../src/gedcom-family-parser.js';
import { reconcileGedcom } from '../src/gedcom-reconciliation.js';

const original = fs.readFileSync(new URL('../Poirier - Hillman - Kauppila - Eilola - Bucco - Sortonen - Perreault - Stella families..ged', import.meta.url), 'utf8');
const raw = parseGedcomFamilies(original);
const effective = parseGedcomFamilies(reconcileGedcom(original));
const diana = effective.individuals.get('I352435524214');
assert.equal(diana.birth.date, '29 JUL 1939');
assert.equal(diana.death.date, '28 OCT 2025');
assert.equal(raw.individuals.get(diana.id).birth.date, 'abt 1939');
assert.notEqual(diana.name, '');
assert(effective.individuals.get('I352464229895').alternateNames.includes('Mary Paulikis'));
assert.equal(effective.families.get('F1018').marriage.date, '19 MAY 1923', 'the citation’s record date is not the couple’s marriage');
assert.equal(effective.families.get('F1974').marriage.date, '1847');
assert.match(effective.families.get('F1974').marriage.place, /^Pogorzelica/);
assert.match(effective.families.get('F2374').marriage.place, /^Nietrzanowo/);
const casimirMarriage = effective.families.get('F2313');
assert.equal(raw.families.get('F2313').marriage.date, undefined);
assert.equal(casimirMarriage.marriage.date, '5 AUG 1928');
assert.match(casimirMarriage.marriage.place, /^Keturvalakiai/);
assert.match(casimirMarriage.rawLines.join('\n'), /1722\/1\/3, folio 58, act 32/);
assert.match(casimirMarriage.rawLines.join('\n'), /does not name Joseph Liepinaitis/);
assert.ok(effective.sources.has('S_LAA_KETURVALAKIAI_1928_LIEPINAITIS_JAKUBYNAITE'));
for (const id of ['F1018', 'F2352', 'F1974', 'F2374', 'F2313', 'F2007']) {
  const parentChildren = f => [f.husb, f.wife, f.children];
  assert.deepEqual(parentChildren(effective.families.get(id)), parentChildren(raw.families.get(id)),
    'facts are enriched on established IDs without changing the family links');
}
assert.deepEqual(validateGedcomFamilyGraph(effective), []);
console.log('Donna’s verified family details, citation dates, stable links and archive checked');
