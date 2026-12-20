import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {loadFamily} from '../src/data.js';
import {applyPublicGenealogyRelease} from '../src/public-genealogy-release.js';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph} from '../src/gedcom-family-parser.js';

const source=readFileSync(readdirSync(new URL('..',import.meta.url)).find(p=>p.endsWith('.ged')), 'utf8');
const patch=JSON.parse(readFileSync(new URL('../data/public-genealogy-release.json',import.meta.url),'utf8'));
const raw=reconcileGedcom(source), afterText=await applyPublicGenealogyRelease(raw,patch);
const after=parseGedcomFamilies(afterText), before=parseGedcomFamilies(raw);
assert.equal(after.individuals.size,before.individuals.size+patch.entries.filter(e=>e.kind==='INDI'&&e.before===null).length-patch.entries.filter(e=>e.kind==='INDI'&&e.retire).length);
assert.equal(after.families.size,before.families.size+patch.entries.filter(e=>e.kind==='FAM'&&e.before===null).length-patch.entries.filter(e=>e.kind==='FAM'&&e.retire).length);
assert.deepEqual(validateGedcomFamilyGraph(after),[]);
assert.deepEqual(after.warnings,[]);
const changedIds=new Set(patch.entries.map(r=>r.id));
for(const [id,record] of before.individuals) if(!changedIds.has(id)) assert.deepEqual(after.individuals.get(id),record);
for(const [id,record] of before.families) if(!changedIds.has(id)) assert.deepEqual(after.families.get(id),record);
const updatedId='I40538615978', originalFamily='F29';
assert.deepEqual(after.families.get(originalFamily),before.families.get(originalFamily));
assert.equal(after.families.get(originalFamily).children.length,11);
assert.equal(after.families.get(originalFamily).husb,updatedId);
assert(!after.individuals.get(updatedId).fams.includes('F227'));
assert.equal(after.families.get('F226').husb,'I_LAA_PIERRE_LEBLANC_LANDRY_1711');
for(const f of ['F227','F228'])assert.equal(after.families.get(f).husb,'I_LAA_RENE_LEBLANC_MELANSON_THEBAUT');
assert.equal(after.families.get('F_LAA_RENE_LEBLANC_ANNE_BOURGEOIS').wife,'I_LAA_ANNE_BOURGEOIS_LEBLANC');
const longe=after.families.get('F_LAA_LONGE_KROOK_KITEE_1725');
assert.equal(longe.children.length,4);
assert(longe.children.includes('I350117387046'));
assert.equal(longe.husb,'I_LAA_NILS_LONGE_RISTIINA');
assert.equal(longe.wife,'I_LAA_MARIA_KROOK_RISTIINA');
assert(!after.families.get('F2487').children.includes('I350117387046'));
assert.deepEqual(after.families.get('F2487').children,before.families.get('F2487').children.filter(x=>x!=='I350117387046'));
const michel='I_LAA_FRANCOIS_MICHEL_COMEAU_1690', olderMichel='I40538616189';
for (const [family,wife] of [['F297','I350126027950'],['F298','I350126027952'],['F_LAA_MICHEL_BOURG','I_LAA_MARIE_BOURG_MICHEL']]) {
  assert.equal(after.families.get(family).husb,michel);
  assert.equal(after.families.get(family).wife,wife);
  assert(after.individuals.get(wife).fams.includes(family));
  assert(after.individuals.get(michel).fams.includes(family));
}
assert.deepEqual(after.individuals.get(olderMichel).fams,before.individuals.get(olderMichel).fams.filter(f=>!['F297','F298'].includes(f)));
for(const f of after.individuals.get(olderMichel).fams) assert.deepEqual(after.families.get(f),before.families.get(f));
assert.deepEqual(after.families.get('F1569'),{...before.families.get('F1569'),children:[...before.families.get('F1569').children,michel],rawLines:[...before.families.get('F1569').rawLines,"1 CHIL @"+michel+"@"]});
assert.deepEqual(after.individuals.get(olderMichel).famc,[]);
assert.deepEqual(after.families.get('F1726').children,[]);
assert.equal(after.families.get('F1726').husb,before.families.get('F1726').husb);
assert.equal(after.families.get('F1726').wife,before.families.get('F1726').wife);
for(const family of ['F2194','F199']){
  const old=before.families.get(family), now=after.families.get(family);
  assert.equal(old.husb,now.husb);
  assert.equal(old.wife,now.wife);
  assert.deepEqual(now.children.filter(id=>id!=='I_LAA_MARIE_POIRIER_BERNARD_1748'),old.children);
}
assert(after.families.get('F199').children.includes('I_LAA_MARIE_POIRIER_BERNARD_1748'));
assert.deepEqual(patch.aliases,[['I40539090803','I40538615919']]);
const retiredIds=['I40539090801','I40539090802','I40539090803'];
for(const id of retiredIds) assert(!after.individuals.has(id));
assert.deepEqual(after.families.get('F44').children,before.families.get('F44').children.filter(id=>!retiredIds.includes(id)));
assert.deepEqual(after.families.get('F2478').children,before.families.get('F2478').children.filter(id=>id!=='I40538615349'));
assert(!after.individuals.get('I40538615349').famc.some(x=>x.familyId==='F2478'));
for (const aliases of [
  [['I40539090803','I40539090802']],
  [['I40539090801','I_LAA_PRIVATE_INVALID']],
  [['I40538615919','I40539090806']]
]) await assert.rejects(applyPublicGenealogyRelease(raw,{...patch,aliases}),/Invalid or stale/);
assert.doesNotMatch(JSON.stringify(patch),/_LAA_PRIVATE|_APID|\bNOTE\b/);
const broken=structuredClone(patch);
broken.entries[0].before='0'.repeat(64);
await assert.rejects(applyPublicGenealogyRelease(raw,broken),/Invalid or stale/);

const oldFetch=globalThis.fetch;
globalThis.document={baseURI:'https://example.net/tree/',location:{origin:'https://example.net'}};
globalThis.window={LAZY_ACRES_ANCESTRY_CONFIG:{usePublicGenealogyRelease:true}};
let serve=patch;
globalThis.fetch=async(url,options)=>{
  if(String(url).endsWith('.ged'))return new Response(source);
  assert.equal(String(url),'https://example.net/tree/data/public-genealogy-release.json');
  assert.equal(options.credentials,'omit');
  return new Response(JSON.stringify(serve));
};
try {
  const live=await loadFamily();
  assert.equal(live.families.find(f=>f.id==='F226').husb,'I_LAA_PIERRE_LEBLANC_LANDRY_1711');
  const pierre=live.people.find(p=>p.id==='I_LAA_PIERRE_LEBLANC_LANDRY_1711');
  assert(pierre.rawGedcom.saved_records.some(r=>r.url.includes('amis-de-grand-pre.ca')));
  const francois=live.people.find(p=>p.id===michel);
  assert(francois.rawGedcom.saved_records.some(r=>r.url.includes('archives.novascotia.ca')));
  assert(francois.rawGedcom.saved_records.some(r=>r.url.includes('central.bac-lac.gc.ca')));
  assert.equal(live.families.find(f=>f.id==='F298').husb,michel);
  const dated = [
    ['I350136856989','17 FEB 1609','fichierorigine.com'],
    ['I40538616278','29 APR 1861','sukuhistoria.fi'],
    ['I_LAA_MARIE_POIRIER_BERNARD_1748','24 MAY 1748','archinoe.fr']
  ];
  for(const [id,date,host] of dated){
    assert(after.individuals.get(id).rawLines.includes('2 DATE '+date));
    assert(live.people.find(p=>p.id===id).rawGedcom.saved_records.some(r=>r.url.includes(host)));
  }
  assert(!after.individuals.get('I350136856989').rawLines.includes('2 DATE 1589'));
  assert(after.families.get('F2194').rawLines.includes('2 DATE 29 JUN 1605'));
  assert(!after.individuals.get('I_LAA_MARIE_POIRIER_BERNARD_1748').rawLines.some(line=>line.startsWith('1 DEAT')));
  assert(live.aliases.some(([a,b])=>a==='I40539090803'&&b==='I40538615919'));
  assert(!live.people.some(p=>retiredIds.includes(p.id)));
  serve=broken;
  assert.equal((await loadFamily()).families.find(f=>f.id==='F226').husb,updatedId);
} finally {globalThis.fetch=oldFetch;delete globalThis.window;delete globalThis.document;}
console.log('Released genealogy is verified against the archived baseline, isolates reviewed historical people, and preserves the old site on mismatch.');
