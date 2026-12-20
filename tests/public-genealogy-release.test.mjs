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
assert.equal(after.individuals.size,before.individuals.size+patch.entries.filter(e=>e.kind==='INDI'&&e.before===null).length);
assert.equal(after.families.size,before.families.size+patch.entries.filter(e=>e.kind==='FAM'&&e.before===null).length);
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
  serve=broken;
  assert.equal((await loadFamily()).families.find(f=>f.id==='F226').husb,updatedId);
} finally {globalThis.fetch=oldFetch;delete globalThis.window;delete globalThis.document;}
console.log('Released genealogy is verified against the archived baseline, isolates reviewed historical people, and preserves the old site on mismatch.');
