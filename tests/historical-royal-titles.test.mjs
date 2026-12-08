import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadFamily } from '../src/data.js';

const dir = new URL('../', import.meta.url);
const file = fs.readdirSync(dir).find(x => x.endsWith('.ged'));
globalThis.document = { baseURI: 'https://example.test/' };
globalThis.fetch = async () => ({ ok: true, text: async () => fs.readFileSync(new URL(file, dir), 'utf8') });
const tree = await loadFamily();
const pair = [
  ['I350157018120', 'Conrad II of the Salian dynasty', 'Holy Roman Emperor', /mgh\.de/],
  ['I352545065634', 'Conrad III of Hohenstaufen', 'King of the Romans', /gda\.bayern\.de/],
];
for (const [id, name, title, source] of pair) {
  const person = tree.people.find(person => person.id === id);
  assert.equal(person.name, name);
  assert.equal(person.royalTitle, title);
  assert(person.rawGedcom.saved_records.some(record => source.test(record.url)));
}
const salian = tree.people.find(person => person.id === pair[0][0]);
assert.match(salian.historicalPortrait?.description, /manuscript|miniature/i);
