import fs from 'node:fs';
import assert from 'node:assert/strict';
import {reconcileGedcom,approvedMerges} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph,primaryFamilyOfOrigin} from '../src/gedcom-family-parser.js';

const file=fs.readdirSync(new URL('../',import.meta.url)).find(x=>x.endsWith('.ged'));
const raw=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const before=parseGedcomFamilies(raw),after=parseGedcomFamilies(reconcileGedcom(raw));
const map=id=>approvedMerges.find(x=>x.remove===id)?.keep||id;
const retired='I352058412570';
const split='I_LAA_MATTS_ESKILSSON_17850811';
const father='I_LAA_MATTS_ESKILSSON_HOGBERG_1692';
const mother='I_LAA_MALIN_LARSDOTTER_1692';
const origin='F_LAA_HOGBERG_LARSDOTTER';
const uniqueSorted=xs=>[...new Set(xs)].sort();
const expectedPeople=uniqueSorted([...before.individuals.keys()].filter(id=>id!==retired).map(map).concat(split,father,mother));
assert.deepEqual([...after.individuals.keys()].sort(),expectedPeople,'Only approved people may be added or retired');
assert.deepEqual([...after.families.keys()].sort(),uniqueSorted([...before.families.keys(),origin]),'Only the documented new household may be added');
assert.deepEqual(validateGedcomFamilyGraph(after),[]);

const replaceChild=(children,oldId,newId)=>children.flatMap(id=>id===oldId?(newId?[newId]:[]):[id]);
const shape=f=>({husb:f.husb,wife:f.wife,children:uniqueSorted(f.children)});
for(const [id,f] of before.families){
 const expected={husb:map(f.husb),wife:map(f.wife),children:f.children.map(map)};
 switch(id){
  case 'F725': expected.husb=split; break;
  case 'F792': expected.children=replaceChild(expected.children,'I352049443923',split); break;
  case 'F368': expected.children.push('I352058293354'); break;
  case 'F2491': expected.children=replaceChild(expected.children,'I40538615771',null); break;
  case 'F2955': expected.children=replaceChild(expected.children,retired,null); break;
  case 'F1982': expected.husb='I40538615771'; break;
  case 'F765': expected.children=replaceChild(expected.children,'I40538615796',null); break;
  case 'F795': expected.children.push('I40538615796'); break;
 }
 assert.deepEqual(shape(after.families.get(id)),shape(expected),id+' family membership');
}
assert.deepEqual(shape(after.families.get(origin)),shape({husb:father,wife:mother,children:['I40538615771']}));
for(const [person,family] of [[split,'F792'],['I352058293354','F368'],['I40538615771',origin],['I40538615796','F795'],['I40538615802','F864']]){
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(person)),family,person+' biological family');
}
assert.equal(after.individuals.get('I40538615802').famc.find(f=>f.familyId==='F2445')?.pedigree,'step');
const changedFamilies=new Set(['F725','F792','F368','F2491','F2955','F1982','F765','F795','F864','F2445']);
const changedChildren=new Set([split,'I352049443923','I352058293354','I40538615771','I40538615796','I40538615802',retired]);
const key=r=>[r.from,r.to,r.type,r.familyId].join('|');
const afterKeys=new Set(after.relationships.map(key));
for(const r of before.relationships){
 if(changedFamilies.has(r.familyId)||(r.type!=='spouse'&&changedChildren.has(r.to))) continue;
 assert.ok(afterKeys.has(key({...r,from:map(r.from),to:map(r.to)})),JSON.stringify(r));
}
const husby=after.individuals.get('I40538615662');
assert.equal(husby.birth.date,'29 SEP 1918');
assert.ok(husby.rawLines.some(l=>l.includes('Archival export also labels 23 Jul 1967')));
assert.ok(husby.fams.includes('F2429')&&husby.fams.includes('F102'));
console.log('APPROVED_CORRECTIONS_VALIDATED',after.individuals.size,after.families.size);
