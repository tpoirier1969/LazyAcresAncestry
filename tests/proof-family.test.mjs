import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseGedcomFamilies, validateGedcomFamilyGraph } from '../src/gedcom-family-parser.js';
import { layoutSample } from '../src/layout.js';
import { reconcileGedcom } from '../src/gedcom-reconciliation.js';
import { loadFamily } from '../src/data.js';
import {
  buildProofFamily,
  PROOF_BASE_EXPECTED_PEOPLE,
  PROOF_PRE_CHILD_EXPECTED_PEOPLE,
  PROOF_PRE_DESCENDANT_EXPECTED_PEOPLE,
  PROOF_ROOT_ID,
  PROOF_SIBLING_CHILD_ID,
  PROOF_SIBLING_ID,
} from '../src/proof-family.js';

const GEDCOM = 'Poirier - Hillman - Kauppila - Eilola - Bucco - Sortonen - Perreault - Stella families..ged';
const text = fs.readFileSync(new URL(`../${GEDCOM}`, import.meta.url), 'utf8');
const parsed = parseGedcomFamilies(text);
assert.equal(validateGedcomFamilyGraph(parsed).length, 0, 'source GEDCOM relationships should resolve to real family/person records');

const family = buildProofFamily(parsed);
assert.equal(PROOF_BASE_EXPECTED_PEOPLE, 53, 'approved proof-tree base must remain 53 people');
assert.equal(PROOF_PRE_CHILD_EXPECTED_PEOPLE, 139, 'the established pre-child proof tree must remain 139 people');
assert.equal(PROOF_PRE_DESCENDANT_EXPECTED_PEOPLE, 430, 'the map population before recursive descendants must remain 430 people');
assert.ok(family.people.length > PROOF_PRE_DESCENDANT_EXPECTED_PEOPLE, 'recursive descendant expansion must add people beyond the 430-person seed');
assert.equal(family.metadata.descendantSeedPeople, PROOF_PRE_DESCENDANT_EXPECTED_PEOPLE);
assert.equal(family.metadata.expectedPeople, family.people.length);
assert.ok(family.metadata.recursiveDescendantsAdded > 0, 'recursive descendant metadata must report newly added descendants');

const expansionSiblings = family.people.filter(person => person.proofExpansionKind === 'sibling');
const expansionSpouses = family.people.filter(person => person.proofExpansionKind === 'spouse');
const expansionChildren = family.people.filter(person => person.proofExpansionKind === 'child');
const expansionCoParents = family.people.filter(person => person.proofExpansionKind === 'co-parent');
const recursiveDescendants = family.people.filter(person => person.proofExpansionKind === 'descendant');
const recursiveCoParents = family.people.filter(person => person.proofExpansionKind === 'descendant-co-parent');
assert.equal(expansionSiblings.length, 53, 'the established breadth step should still add 53 GEDCOM-recorded siblings');
assert.equal(expansionSpouses.length, 33, 'the established breadth step should still add 33 GEDCOM-recorded spouses');
assert.equal(expansionChildren.length, 249, 'the established child step should still add 249 recorded children');
assert.equal(expansionCoParents.length, 42, 'the established child step should still add 42 supporting co-parents');
assert.ok(recursiveDescendants.length > 0, 'deeper descendant generations must be present');
assert.equal(family.metadata.recursiveDescendantsAdded, recursiveDescendants.length);
assert.equal(family.metadata.supportingCoParentsAdded, recursiveCoParents.length);

const ids = new Set(family.people.map(person => person.id));
for (const relation of family.relationships) {
  assert.ok(ids.has(relation.from) && ids.has(relation.to), 'every displayed relationship must stay inside the expanded tree');
  assert.ok(relation.familyId, 'every displayed relationship must identify its source GEDCOM FAM record');
  assert.ok(parsed.families.has(relation.familyId), 'every displayed relationship must resolve to a source GEDCOM family');
}

// Rebuild the expected descendant closure independently from the 430 people that
// were already on the map before recursive expansion. Follow child links only;
// a newly introduced co-parent is context, not a seed for unrelated unions.
const originalSeedIds = family.people
  .filter(person => !['descendant', 'descendant-co-parent'].includes(person.proofExpansionKind))
  .map(person => person.id);
assert.equal(originalSeedIds.length, PROOF_PRE_DESCENDANT_EXPECTED_PEOPLE, 'recursive expansion must begin with exactly the previous 430-person map');

const expectedIds = new Set(originalSeedIds);
const expectedQueue = [...originalSeedIds];
const expectedQueued = new Set(expectedQueue);
const expectedExpanded = new Set();
while (expectedQueue.length) {
  const personId = expectedQueue.shift();
  expectedQueued.delete(personId);
  if (expectedExpanded.has(personId)) continue;
  expectedExpanded.add(personId);
  const individual = parsed.individuals.get(personId);
  assert.ok(individual, `${personId} must resolve to the source GEDCOM`);

  for (const familyId of individual.fams || []) {
    const sourceFamily = parsed.families.get(familyId);
    if (!sourceFamily) continue;
    const coParentId = sourceFamily.husb === personId
      ? sourceFamily.wife
      : sourceFamily.wife === personId
        ? sourceFamily.husb
        : null;
    if (coParentId && parsed.individuals.has(coParentId)) expectedIds.add(coParentId);

    for (const childId of sourceFamily.children || []) {
      if (!parsed.individuals.has(childId)) continue;
      expectedIds.add(childId);
      if (!expectedExpanded.has(childId) && !expectedQueued.has(childId)) {
        expectedQueue.push(childId);
        expectedQueued.add(childId);
      }
    }
  }
}

const missing = [...expectedIds].filter(id => !ids.has(id));
const unexpected = [...ids].filter(id => !expectedIds.has(id));
assert.deepEqual(missing, [], `all descendants and required co-parents must be displayed; missing: ${missing.join(', ')}`);
assert.deepEqual(unexpected, [], `recursive expansion must not pull unrelated branches; unexpected: ${unexpected.join(', ')}`);

const displayedChildFamiliesByParent = new Map();
for (const sourceFamily of family.families) {
  if (!sourceFamily.children.length) continue;
  for (const parentId of [sourceFamily.husb, sourceFamily.wife].filter(Boolean)) {
    if (!displayedChildFamiliesByParent.has(parentId)) displayedChildFamiliesByParent.set(parentId, new Set());
    displayedChildFamiliesByParent.get(parentId).add(sourceFamily.id);
  }
}
const multiFamilyParents = [...displayedChildFamiliesByParent.entries()]
  .filter(([, familyIds]) => familyIds.size > 1);
assert.ok(multiFamilyParents.length > 0, 'expanded population must continue to exercise multiple child-bearing families per parent');

const positions = layoutSample(family.people, 225, family.relationships);
assert.equal(positions.size, family.people.length, 'family-aware layout must place every recursively expanded person');
for (const person of family.people) {
  const point = positions.get(person.id);
  assert.ok(point, `${person.id} must receive a layout position`);
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z), `${person.id} layout position must remain finite`);
}

const rootParents = family.relationships
  .filter(link => link.type === 'parent' && link.to === PROOF_ROOT_ID)
  .map(link => link.from)
  .sort();
assert.deepEqual(rootParents, ['I40538615623', 'I40538616542'].sort(), 'Tod must have exactly his recorded mother and father');

const amyChildren = family.relationships
  .filter(link => link.type === 'parent' && link.from === PROOF_SIBLING_ID)
  .map(link => link.to);
assert.deepEqual(amyChildren, [PROOF_SIBLING_CHILD_ID], 'Amy must have exactly one displayed child');

const maikelLink = family.relationships.find(link => (
  link.type === 'parent'
  && link.familyId === 'F2583'
  && link.from === PROOF_SIBLING_ID
  && link.to === PROOF_SIBLING_CHILD_ID
));
assert.equal(maikelLink?.pedigree, 'adopted', 'the working proof layer must preserve the user-confirmed adoption');

const tod = family.people.find(person => person.id === PROOF_ROOT_ID);
assert.ok(tod?.rawGedcom?.saved_records?.length > 0, 'saved Ancestry source records must survive the GEDCOM expansion');
assert.ok(tod.rawGedcom.saved_records.some(record => /School Yearbooks/i.test(record.title)), 'known Tod source should be visible');

const adjacency = new Map(family.people.map(person => [person.id, new Set()]));
for (const link of family.relationships) {
  adjacency.get(link.from)?.add(link.to);
  adjacency.get(link.to)?.add(link.from);
}
const peopleWithDisplayedParents = new Set(
  family.relationships.filter(link => link.type === 'parent').map(link => link.to),
);
const originGroups = new Map();
for (const person of family.people) {
  if (!person.cluster || peopleWithDisplayedParents.has(person.id)) continue;
  const sourceFamily = parsed.families.get(person.cluster);
  assert.ok(sourceFamily, `family-of-origin group ${person.cluster} must resolve to a GEDCOM family`);
  assert.ok(sourceFamily.children.includes(person.id), `${person.id} must actually be a CHIL member of ${person.cluster}`);
  if (!originGroups.has(person.cluster)) originGroups.set(person.cluster, []);
  originGroups.get(person.cluster).push(person.id);
}
for (const members of originGroups.values()) {
  const uniqueMembers = [...new Set(members)];
  if (uniqueMembers.length < 2) continue;
  for (let index = 1; index < uniqueMembers.length; index += 1) {
    const a = uniqueMembers[index - 1];
    const b = uniqueMembers[index];
    adjacency.get(a)?.add(b);
    adjacency.get(b)?.add(a);
  }
}
const connected = new Set([PROOF_ROOT_ID]);
const connectivityQueue = [PROOF_ROOT_ID];
while (connectivityQueue.length) {
  const id = connectivityQueue.shift();
  for (const neighbor of adjacency.get(id) || []) {
    if (connected.has(neighbor)) continue;
    connected.add(neighbor);
    connectivityQueue.push(neighbor);
  }
}
assert.equal(
  connected.size,
  family.people.length,
  'every displayed person must connect to home through a recorded relationship or documented family-of-origin grouping',
);

// Reference counts above apply to the immutable archive only. Derive stage
// counts from the actual role categories in the effective proof tree, then
// confirm the full app keeps those counts instead of displaying stale metadata.
const effective = parseGedcomFamilies(reconcileGedcom(text));
assert.deepEqual(validateGedcomFamilyGraph(effective), []);
const effectiveProof = buildProofFamily(effective, { enforceReferenceCounts: false });
const countThrough = kinds => effectiveProof.people.filter(person => kinds.includes(person.proofExpansionKind)).length;
const effectiveCounts = {
  basePeople: countThrough([null]),
  preChildPeople: countThrough([null, 'sibling', 'spouse']),
  descendantSeedPeople: countThrough([null, 'sibling', 'spouse', 'child', 'co-parent']),
};
for (const [key, count] of Object.entries(effectiveCounts)) assert.equal(effectiveProof.metadata[key], count, key);
assert.ok(effectiveProof.source.includes(`${effectiveCounts.descendantSeedPeople}-person seed`));
globalThis.document = { baseURI: 'https://example.invalid/' };
globalThis.fetch = async () => ({ ok: true, text: async () => text });
const live = await loadFamily();
for (const [key, count] of Object.entries(effectiveCounts)) assert.equal(live.metadata[key], count, key);
assert.equal(live.people.length, effective.individuals.size);
assert.equal(live.families.length, effective.families.size);

console.log(`recursive descendant proof passed: ${family.people.length} people, ${recursiveDescendants.length} deeper descendants, ${recursiveCoParents.length} supporting co-parents, ${multiFamilyParents.length} multi-family parents`);