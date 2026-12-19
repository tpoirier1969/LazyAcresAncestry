import assert from 'node:assert/strict';
import fs from 'node:fs';
import { remarkableLifeFor } from '../src/remarkable-lives.js';
import { reconcileGedcom } from '../src/gedcom-reconciliation.js';
import { parseGedcomFamilies } from '../src/gedcom-family-parser.js';

const root = new URL('../', import.meta.url);
const file = fs.readdirSync(root).find(name => name.endsWith('.ged'));
const { individuals } = parseGedcomFamilies(reconcileGedcom(fs.readFileSync(new URL(file, root), 'utf8')));
for (const [id, date] of [
  ["I_LAA_MATTS_ESKILSSON_HOGBERG_1692","21 AUG 1765"],
  ["I40538616835","25 MAR 1774"],
  ["I350039315998","30 May 1739"],
  ["I352460271127","9 Jun 1701"],
  ["I350057071739","2 Mar 1663"],
  ["I350039316063","1666"],
  ["I40539172030","14 Oct 1669"],
  ["I40538615046","25 JUL 1731"],
  ["I40538615129","1693"],
]) {
  const person = individuals.get(id);
  assert.equal(person?.death.date, date, id);
  const story = remarkableLifeFor(person);
  assert.ok(story?.title && story?.source, id);
  assert.equal(new URL(story.url).protocol, 'https:');
  assert.equal(remarkableLifeFor({ ...person, privateRelative: true }), null);
  assert.equal(remarkableLifeFor({ ...person, living: true }), null);
}
// The younger Michel Boudrot is not the magistrate.
assert.equal(remarkableLifeFor(individuals.get('I40538615130')), null);
assert.equal(remarkableLifeFor({ id: '__proto__' }), null);
