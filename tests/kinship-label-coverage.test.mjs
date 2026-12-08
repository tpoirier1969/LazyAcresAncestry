import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadFamily } from '../src/data.js';
import { describeRelationship, describePairRelationship } from '../src/relationships.js';

const repo = new URL('../', import.meta.url);
const archive = readdirSync(repo).find(name => name.endsWith('.ged'));
globalThis.document = { baseURI: 'https://example.test/' };
globalThis.fetch = async () => ({ ok: true, text: async () => readFileSync(new URL(archive, repo), 'utf8') });
const { people, relationships } = await loadFamily();
const home = people.find(person => person.role === 'root');
const graph = new Map(people.map(({ id }) => [id, []]));
for (const { from, to, type } of relationships) {
  if (!graph.has(from) || !graph.has(to) || (type !== 'parent' && type !== 'spouse')) continue;
  graph.get(from).push(to);
  graph.get(to).push(from);
}
const connected = new Set([home.id]);
for (const id of connected) for (const next of graph.get(id)) connected.add(next);
assert.ok(connected.size > 8000, 'the regression exercises the whole connected family, not the visible window');
for (const id of connected) {
  const label = describeRelationship(home.id, id, people, relationships);
  assert.doesNotMatch(label, /not identified|no documented connection|unavailable/i,
    'a person reachable in the recorded graph is not reported as unconnected');
}
const examples = [
  ['I40568130491', 'First cousin 3 times removed'],
  ['I40538615218', '2nd Great-Aunt by marriage'],
];
for (const [id, expected] of examples) {
  assert.equal(describeRelationship(home.id, id, people, relationships), expected);
  assert.equal(describePairRelationship(home.id, id, people, relationships), expected);
}
console.log('recorded family connections receive identical complete-graph labels in the tree and relationship finder');
