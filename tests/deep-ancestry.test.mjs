import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {applyPublicGenealogyRelease,gedcomBlocks,gedcomHeader} from '../src/public-genealogy-release.js';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph} from '../src/gedcom-family-parser.js';
const source=readFileSync(readdirSync(new URL('..',import.meta.url)).find(p=>p.endsWith('.ged')),'utf8');
const patch=JSON.parse(readFileSync(new URL('../data/public-genealogy-release.json',import.meta.url),'utf8'));
const txt=await applyPublicGenealogyRelease(reconcileGedcom(source),patch);
const x=parseGedcomFamilies(txt),blocks=new Map(gedcomBlocks(txt).map(b=>[gedcomHeader(b)?.[1],b]));
assert.deepEqual(validateGedcomFamilyGraph(x),[]);
for(const [f,p,c] of [['F3006','I350158027754','I_LAA_DEEP_VULTUULF'],['F_LAA_DEEP_VULTUULF_VALARAVANS','I_LAA_DEEP_VULTUULF','I350158027642'],['F3001','I350158027642','I350158027687']]){
 assert.equal(x.families.get(f).husb,p);assert.deepEqual(x.families.get(f).children,[c]);assert(x.individuals.get(c).famc.some(y=>y.familyId===f));assert(x.individuals.get(p).fams.includes(f));}
assert(!x.families.has('F2984'));assert(!x.individuals.has('I352460265920'));assert(patch.aliases.some(([a,b])=>a==='I352460265920'&&b==='I350039331805'));
assert(!x.individuals.get('I350133288829').famc.length);assert(!x.individuals.get('I350133288829').death?.date);assert.equal(x.individuals.get('I350133288624').death.date,'15 JUN 923');
assert.match(blocks.get('S_LAA_DEEP_COUTU_SPEC'),/speculation/);assert.match(blocks.get('S_LAA_DEEP_GETICA79'),/Legendary pedigree/);assert.match(blocks.get('S_LAA_DEEP_AMAL_BRIDGE'),/UNVERIFIED/);
console.log('Deep ancestry: validated',x.individuals.size,x.families.size);
