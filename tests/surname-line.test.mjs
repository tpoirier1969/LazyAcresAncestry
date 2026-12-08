import assert from 'node:assert/strict';
import fs from 'node:fs';
import {findSurnameLine} from '../src/surname-line.js';
import {parseGedcomFamilies} from '../src/gedcom-family-parser.js';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';

const person=(id,...recordedSurnames)=>({id,recordedSurnames});
const edge=(from,to,familyId,pedigree='birth',type='parent')=>({from,to,familyId,pedigree,type});
const people=[
 person('focus','River'),person('father','Rivér','Stone'),person('mother','Black','River'),
 person('grandparent','Stone'),person('grandSpouse','Hers'),person('otherSpouse','Other'),
 person('sameSurnameAdoptive','River'),person('sameSurnameBrother','River'),person('ambiguous','River'),
 person('unknown'),person('cycle','River'),{...person('research','Stone'),ancestryResearch:true},
];
const relationships=[
 edge('father','focus','f1'),edge('mother','focus','f1'),edge('father','mother','f1','birth','spouse'),
 edge('sameSurnameAdoptive','focus','fa','adopted'),edge('father','sameSurnameBrother','f1'),
 edge('grandparent','father','f2'),edge('grandSpouse','father','f2'),edge('grandparent','grandSpouse','f2','birth','spouse'),
 edge('grandparent','otherSpouse','fx','birth','spouse'),edge('research','grandparent','fr'),
];
const line=findSurnameLine('focus',people,relationships);
assert.deepEqual(line.path,['focus','father','grandparent'],'Recorded alternate surname bridges a change; married-name alias cannot displace the primary surname');
assert.deepEqual([...line.visibleIds],['focus','father','mother','grandparent','grandSpouse']);
assert.equal(line.links.length,6);
assert.equal(line.stop,'no-recorded-parent');
assert.equal(findSurnameLine('unknown',people,relationships).stop,'unknown-surname');
assert.equal(findSurnameLine('focus',people,[...relationships,edge('ambiguous','focus','f1')]).stop,'ambiguous');
assert.equal(findSurnameLine('focus',people,[edge('cycle','focus','f1'),edge('focus','cycle','f2')]).stop,'cycle');
assert.equal(findSurnameLine('focus',people,[edge('otherSpouse','focus','f1')]).stop,'surname-gap');

const archive = fs.readdirSync(new URL('../',import.meta.url)).find(a=>a.endsWith('.ged'));
const parsed=parseGedcomFamilies(reconcileGedcom(fs.readFileSync(new URL('../'+archive,import.meta.url),'utf8')));
const effective=findSurnameLine('I40538616551',[...parsed.individuals.values()].map(p=>({id:p.id,recordedSurnames:p.surnames})),parsed.relationships);
assert.equal(effective.path.length,15,'Tod plus fourteen recorded ancestor steps');
assert.equal(effective.path.at(-1),'I352460452290','Recorded double surname Poirier / Perry continues the same line');
assert.equal(effective.visibleIds.size,29,'Only Tod and fourteen exact parent households');
