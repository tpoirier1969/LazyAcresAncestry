import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadFamily } from '../src/data.js';

const dir = new URL('../', import.meta.url);
const file = fs.readdirSync(dir).find(x => x.endsWith('.ged'));
globalThis.document = { baseURI: 'https://example.test/' };
globalThis.fetch = async () => ({ ok: true, text: async () => fs.readFileSync(new URL(file, dir), 'utf8') });
const tree = await loadFamily();
const marie = tree.people.find(p => p.id === 'I350181028221');
const role = (id, from, to, type) => tree.relationships.some(link =>
  link.familyId === id && link.from === from && link.to === to && link.type === type);
assert.equal(marie.indigenousIdentity.kind, 'historical-record',
  'the original identifies the correct Marie, without stating an ancestry percentage');
assert.match(marie.indigenousIdentity.source, /ID=1211$/);
assert.equal(marie.indigenousIdentity.fraction, undefined);
for (const [id, generations] of [['I350179551789',1], ['I350179551515',2]]) {
  const descendant = tree.people.find(person => person.id === id).indigenousIdentity;
  assert.equal(descendant.kind, 'documented-descent');
  assert.equal(descendant.ancestorId, marie.id);
  assert.equal(descendant.generations, generations);
  assert.equal(descendant.source,marie.indigenousIdentity.source);
}
for (const id of ['I350181028218','I350181029132','I350179551330']) {
  assert(!tree.people.find(person => person.id === id).indigenousIdentity,
    'marriage, a rejected origin link, and disputed maternity do not pass on the feather');
}
assert(tree.people.filter(person => person.indigenousIdentity).every(person => !person.living && !person.privateRelative),
  'the public tree does not expose a living descendant’s identity marker');
assert(marie.rawGedcom.saved_records.some(record => record.url.endsWith('ID=1211')));
assert(marie.rawGedcom.saved_records.some(record => record.url.endsWith('ID=239')));
assert(!tree.families.find(f => f.id === 'F2383').children.includes(marie.id));
assert(!tree.relationships.some(l => l.type === 'parent' && l.familyId === 'F2383' && l.to === marie.id));
assert(role('F2383','I350181029129','I350181029132','spouse'), 'do not remove Julien or Jeanne’s household');
assert(role('F2166','I350181028218',marie.id,'spouse'), 'retain Marie’s established husband');
assert(role('F2166',marie.id,'I350179551789','parent'), 'retain Marie’s documented child');
assert(role('F477','I350179551789','I350179551515','parent'), 'retain the baptism-supported next generation');
