import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {applyPublicGenealogyRelease} from '../src/public-genealogy-release.js';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph} from '../src/gedcom-family-parser.js';
const source=readFileSync(readdirSync(new URL('..',import.meta.url)).find(p=>p.endsWith('.ged')),'utf8');
const patch=JSON.parse(readFileSync(new URL('../data/public-genealogy-release.json',import.meta.url),'utf8'));
const x=parseGedcomFamilies(await applyPublicGenealogyRelease(reconcileGedcom(source),patch));
assert.deepEqual(validateGedcomFamilyGraph(x),[]);
assert.equal(x.families.get('F53').children.length,6);assert.equal(x.families.get('F44').children.length,11);
assert(x.families.get('F44').children.includes('I40538615928'));assert(x.families.get('F60').children.includes('I40538615918'));
for(const [a,b] of [['I40539090792','I40538615923'],['I40539090794','I40538615534'],['I40538615338','I40538615919'],['I40539090796','I40538615928'],['I40539090810','I40539090806'],['I40539090804','I40538615918']]){assert(!x.individuals.has(a));assert(patch.aliases.some(([f,t])=>f===a&&t===b))}
for(const f of ['F45','F2475','F2519'])assert(!x.families.has(f));
for(const i of ['I40539090811','I40539090812'])assert(!x.individuals.has(i));
console.log('Laporte household validated',x.individuals.size,x.families.size);
