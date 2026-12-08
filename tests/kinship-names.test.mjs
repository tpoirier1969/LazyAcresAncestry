import assert from 'node:assert/strict';
import { describePairRelationship } from '../src/relationships.js';
import { findRelationshipPath } from '../src/relationship-path.js';

const ids = [
  'root', 'rootFather', 'rootMother', 'rootGrandpa', 'rootGrandma',
  'rootGreat', 'aunt', 'greatAunt', 'cousin', 'cousinChild', 'cousinGrandchild',
  'cousinGreatGrandchild', 'cousinMother', 'cousinSpouse',
  'spouse', 'stepParent', 'stepSister', 'otherParent', 'halfSister',
  'son', 'wifeFather', 'wifeMother', 'unrelated',
];
const sex = new Map([
  ['root','M'], ['rootFather','M'], ['rootMother','F'],
  ['rootGrandpa','M'], ['rootGrandma','F'], ['rootGreat','M'],
  ['aunt','F'], ['greatAunt','F'], ['cousin','F'],
  ['cousinChild','F'], ['cousinGrandchild','F'], ['cousinGreatGrandchild','F'],
  ['spouse','F'], ['stepParent','M'], ['stepSister','F'], ['otherParent','F'],
  ['halfSister','F'], ['son','M'], ['wifeFather','M'], ['wifeMother','F'],
]);
const people = ids.map(id => ({ id, sex: sex.get(id) || 'U' }));
const parent = (from, to, familyId) => ({ type: 'parent', from, to, familyId });
const marry = (from, to, familyId) => ({ type: 'spouse', from, to, familyId });
const relations = [
  parent('rootFather','root','fr'), parent('rootMother','root','fr'),
  marry('rootFather','rootMother','fr'),
  parent('rootGrandpa','rootFather','gp'), parent('rootGrandma','rootFather','gp'),
  parent('rootGrandpa','aunt','gp'), parent('rootGrandma','aunt','gp'),
  parent('rootGreat','rootGrandpa','ggp'), parent('rootGreat','greatAunt','ggp'),
  parent('aunt','cousin','cousins'),
  parent('cousinMother','cousin','cousins'),
  parent('cousin','cousinChild','gen1'),
  parent('cousinChild','cousinGrandchild','gen2'),
  parent('cousinGrandchild','cousinGreatGrandchild','gen3'),
  marry('root','spouse','rootSpouse'),
  parent('root','son','child'),
  parent('wifeFather','spouse','wifeFam'),
  parent('wifeMother','spouse','wifeFam'),
  marry('rootMother','stepParent','stepHousehold'),
  parent('stepParent','stepSister','stepFamily'),
  parent('otherParent','stepSister','stepFamily'),
  parent('rootFather','halfSister','halves'),
  parent('otherParent','halfSister','halves'),
];
const label = (a,b) => {
  const path = findRelationshipPath(a,b,people,relations);
  return describePairRelationship(a,b,people,relations,path?.path);
};
assert.equal(label('root','rootFather'), 'Father');
assert.equal(label('root','rootMother'), 'Mother');
assert.equal(label('root','rootGrandpa'), 'Paternal Grandfather');
assert.equal(label('root','rootGreat'), 'Paternal Great-Grandfather');
assert.equal(label('root','aunt'), 'Paternal Aunt');
assert.equal(label('root','greatAunt'), 'Paternal Great-Aunt');
assert.equal(label('root','cousin'), 'First cousin');
assert.equal(label('root','cousinChild'), 'First cousin once removed');
assert.equal(label('root','cousinGrandchild'), 'First cousin twice removed');
assert.equal(label('root','cousinGreatGrandchild'), 'First cousin 3 times removed');
assert.equal(label('root','stepSister'), 'Stepsister');
assert.equal(label('root','stepParent'), 'Stepfather');
assert.equal(label('root','halfSister'), 'Half-sister');
assert.equal(label('root','spouse'), 'Wife');
assert.equal(label('root','wifeFather'), 'Father-in-law');
assert.equal(label('root','son'), 'Son');
assert.equal(label('root','unrelated'), 'No documented connection');
assert.equal(label('root','root'), 'Same person');

const partial = [
  parent('rootFather','root','family'),
  parent('rootFather','halfSister','family'),
];
assert.equal(describePairRelationship('root','halfSister', people, partial), 'Sister');


const extraPeople = [
  ['cousinSpouse','M'], ['cousinMother','M'], ['niece','F'], ['wifeAunt','F'], ['wifeGrand','F'],
  ['adoptedBrother','M'], ['adoptiveParent','F'], ['guardian','U'], ['fosterGrandchild','U'],
  ['altParent','F'], ['altOtherChild','F'], ['hypothesis','M'], ['hypothesisFather','M'],
  ['wifeSibling','M'], ['wifeSiblingSpouse','F'], ['stepChildElsewhere','M'],
  ['coupledOnly','F'], ['clash','F'], ['possibleBloodParent','F'], ['explicitAlternateBirth','F'],
].map(([id, sex]) => ({ id, sex, ...(['hypothesis','hypothesisFather'].includes(id)
  ? { ancestryResearch: { status: 'historical-hypothesis' } } : {}) }));
const graphPeople = [...people.filter(p => !extraPeople.some(extra => extra.id === p.id)), ...extraPeople];
const extraRelations = [
  marry('cousin','cousinSpouse','cousin-marriage'),
  parent('halfSister','niece','n'),
  parent('wifeGrand','wifeAunt','wg'), parent('wifeGrand','wifeFather','wg'),
  parent('wifeFather','wifeSibling','ws'), marry('wifeSibling','wifeSiblingSpouse','wss'),
  parent('wifeSiblingSpouse','stepChildElsewhere','combined'), marry('stepChildElsewhere','coupledOnly','extra-sp'),
  { ...parent('adoptiveParent','root','adop1'), type: 'alternate-parent', pedigree: 'adopted' },
  { ...parent('rootFather','adoptedBrother','adop2'), pedigree: 'adopted' },
  { ...parent('guardian','root','fost1'), type: 'alternate-parent', pedigree: 'guardian' },
  { ...parent('son','fosterGrandchild','fost2'), pedigree: 'foster' },
  { ...parent('altParent','root','alt1'), type: 'alternate-parent' },
  { ...parent('altParent','altOtherChild','alt1'), type: 'alternate-parent' },
  parent('hypothesis','rootGrandpa','unverified'), parent('hypothesisFather','hypothesis','within-tradition'),
  { ...parent('possibleBloodParent','clash','conflict'), type: 'alternate-parent', pedigree: 'foster' },
  { ...parent('explicitAlternateBirth','clash','birth'), type: 'alternate-parent', pedigree: 'birth' },
];
const graphRelations = [...relations, ...extraRelations];
const full = (a, b) => describePairRelationship(a, b, graphPeople, graphRelations);
assert.equal(full('root','cousinSpouse'), 'Spouse of your first cousin');
assert.equal(full('root','niece'), 'Niece');
assert.equal(full('root','wifeAunt'), "Your spouse's aunt");
assert.equal(full('root','wifeSiblingSpouse'), "Spouse of your spouse's sibling");
assert.equal(full('root','coupledOnly'), 'Connected through recorded marriage');
assert.equal(full('root','adoptedBrother'), 'Sibling through adoption');
assert.equal(full('root','adoptiveParent'), 'Adoptive mother');
assert.equal(full('adoptiveParent','root'), 'Adopted son');
assert.equal(full('root','guardian'), 'Recorded guardian');
assert.equal(full('son','fosterGrandchild'), 'Foster child');
assert.equal(full('root','fosterGrandchild'), 'Connected through adoption or another recorded household');
assert.equal(full('root','altParent'), 'Recorded alternate household connection');
assert.equal(full('root','altOtherChild'), 'Connected through adoption or another recorded household');
assert.equal(full('root','hypothesisFather'), 'Possible family connection (research ancestry is unverified)');
assert.equal(full('hypothesis','hypothesisFather'), 'Father');
assert.equal(full('clash','possibleBloodParent'), 'Foster mother');
assert.equal(full('clash','explicitAlternateBirth'), 'Mother');
assert.equal(full('root','unrelated'), 'No documented connection');

const distantPeople = [{id:'home',sex:'U'}, ...Array.from({length:20}, (_, i) => ({id:'p'+i,sex:'M'}))];
const distant = Array.from({length:20}, (_, i) => parent('p'+i, i === 0 ? 'home' : 'p'+(i-1),'f'+i));
assert.equal(describePairRelationship('home','p19',distantPeople,distant), 'Paternal 18th Great-Grandfather');
assert.equal(describePairRelationship('p19','home',distantPeople,distant), '18th Great-Grandchild');
const mixed = [...people, {id:'shared',sex:'F'}];
assert.equal(describePairRelationship('root','shared',mixed,[...relations,
  parent('shared','rootFather','common-father'),
  parent('shared','rootMother','common-mother'),
]), 'Grandmother', 'a duplicated ancestor does not get a misleading one-sided label');
const adoptedByGrandmother = [...graphRelations,
  { ...parent('rootGrandma','root','grandmother-adopted'), type: 'alternate-parent', pedigree: 'adopted' },
];
assert.equal(describePairRelationship('root','rootGrandma',graphPeople,adoptedByGrandmother), 'Adoptive mother',
  'a direct recorded adoption is not hidden by a more distant genealogical label');

console.log('kinship relationship naming tests passed');
