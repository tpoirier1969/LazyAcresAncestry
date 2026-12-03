import fs from 'node:fs';
import assert from 'node:assert/strict';
import { parseGedcomFamilies } from '../src/gedcom-family-parser.js';
import { approvedMerges } from '../src/gedcom-reconciliation.js';
import { loadFamily } from '../src/data.js';

const path = fs.readdirSync(new URL('../', import.meta.url)).find(p => p.endsWith('.ged'));
const source = fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const rawPeople = new Set(), rawFamilies = new Map();
let current = null;
for (const line of source.split(/\r?\n/)) {
  const header = line.match(/^0 @([^@]+)@ (INDI|FAM)\s*$/);
  if (header) {
    current = null;
    if (header[2] === 'INDI') {
      assert.ok(!rawPeople.has(header[1]), 'duplicate person ID in archival source');
      rawPeople.add(header[1]);
    } else {
      assert.ok(!rawFamilies.has(header[1]), 'duplicate family ID in archival source');
      current = { husb: null, wife: null, children: [] };
      rawFamilies.set(header[1], current);
    }
  } else if (/^0 /.test(line)) current = null;
  else if (current) {
    const member = line.match(/^1 (HUSB|WIFE|CHIL) @([^@]+)@\s*$/);
    if (member?.[1] === 'CHIL') current.children.push(member[2]);
    else if (member) current[member[1].toLowerCase()] = member[2];
  }
}

const aliases = new Map(approvedMerges.map(({ remove, keep }) => [remove, keep]));
assert.equal(aliases.size, approvedMerges.length, 'an archival ID has multiple approved mappings');
for (const [remove, keep] of aliases) {
  assert.ok(rawPeople.has(remove) && rawPeople.has(keep), 'approved mapping must connect source IDs');
}
function canonicalId(id) {
  const seen = new Set();
  while (aliases.has(id)) {
    assert.ok(!seen.has(id), 'approved mappings must not contain a cycle');
    seen.add(id);
    id = aliases.get(id);
  }
  return id;
}

function relationshipKey(type, familyId, from, to) {
  const endpoints = type === 'spouse' ? [from, to].sort() : [from, to];
  return JSON.stringify([type, familyId, ...endpoints]);
}

function assertSameSet(actual, expected, label) {
  const missing = [...expected].filter(value => !actual.has(value));
  const extra = [...actual].filter(value => !expected.has(value));
  assert.deepEqual({ missing, extra }, { missing: [], extra: [] }, label);
}

const parsed = parseGedcomFamilies(source);
assert.equal(parsed.warnings.length, 0, 'archival parser emitted warnings');
for (const [id, person] of parsed.individuals) {
  for (const { familyId } of person.famc) {
    assert.ok(rawFamilies.get(familyId)?.children.includes(id), 'archival child reference is not reciprocal');
  }
  for (const familyId of person.fams) {
    const family = rawFamilies.get(familyId);
    assert.ok(family && [family.husb, family.wife].includes(id), 'archival spouse reference is not reciprocal');
  }
}

globalThis.document = { baseURI: 'https://example.invalid/' };
globalThis.fetch = async () => ({ ok: true, text: async () => source });
const tree = await loadFamily();
const people = new Set(tree.people.map(person => person.id));
const families = new Map(tree.families.map(family => [family.id, family]));
assert.equal(people.size, tree.people.length, 'duplicate person ID in app');
assert.equal(families.size, tree.families.length, 'duplicate family ID in app');
assertSameSet(people, new Set([...rawPeople].map(canonicalId)), 'app people differ from mapped source IDs');
assertSameSet(new Set(families.keys()), new Set(rawFamilies.keys()), 'app families differ from source IDs');

const expectedEdges = new Set();
const affectedEdges = new Set();
function expectEdge(type, familyId, from, to) {
  const key = relationshipKey(type, familyId, canonicalId(from), canonicalId(to));
  expectedEdges.add(key);
  if (aliases.has(from) || aliases.has(to)) affectedEdges.add(key);
}
for (const [id, raw] of rawFamilies) {
  const family = families.get(id);
  assert.equal(family.husb, canonicalId(raw.husb), 'husband role changed in ' + id);
  assert.equal(family.wife, canonicalId(raw.wife), 'wife role changed in ' + id);
  const children = new Set(family.children);
  assert.equal(children.size, family.children.length, 'duplicate child in app family ' + id);
  assertSameSet(children, new Set(raw.children.map(canonicalId)), 'children changed in ' + id);
  for (const parent of [raw.husb, raw.wife].filter(Boolean)) {
    for (const child of raw.children) expectEdge('parent', id, parent, child);
  }
  if (raw.husb && raw.wife) expectEdge('spouse', id, raw.husb, raw.wife);
}

const edges = new Set(tree.relationships.map(({ type, familyId, from, to }) => {
  assert.ok(['spouse', 'parent', 'alternate-parent'].includes(type), 'unexpected app relationship type');
  return relationshipKey(type === 'spouse' ? type : 'parent', familyId, from, to);
}));
assert.equal(edges.size, tree.relationships.length, 'duplicate app relationship');
assertSameSet(edges, expectedEdges, 'app relationships differ from mapped source relationships');
console.log('GEDCOM_RECONCILIATION ' + JSON.stringify({
  rawPeople: rawPeople.size,
  treePeople: people.size,
  families: families.size,
  relationships: edges.size,
  approvedAliases: aliases.size,
  preservedAliasAffectedRelationships: affectedEdges.size,
}));
