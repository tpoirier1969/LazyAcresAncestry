import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {loadFamily} from '../src/data.js';
import {applyPublicGenealogyRelease,MAX_REVIEWED_RECORDS} from '../src/public-genealogy-release.js';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph} from '../src/gedcom-family-parser.js';

const source=readFileSync(readdirSync(new URL('..',import.meta.url)).find(p=>p.endsWith('.ged')), 'utf8');
const patch=JSON.parse(readFileSync(new URL('../data/public-genealogy-release.json',import.meta.url),'utf8'));
const raw=reconcileGedcom(source), afterText=await applyPublicGenealogyRelease(raw,patch);
const after=parseGedcomFamilies(afterText), before=parseGedcomFamilies(raw);
assert.equal(after.individuals.size,before.individuals.size+patch.entries.filter(e=>e.kind==='INDI'&&e.before===null).length-patch.entries.filter(e=>e.kind==='INDI'&&e.retire).length);
assert.equal(after.families.size,before.families.size+patch.entries.filter(e=>e.kind==='FAM'&&e.before===null).length-patch.entries.filter(e=>e.kind==='FAM'&&e.retire).length);
assert.deepEqual(validateGedcomFamilyGraph(after),[]);

assert.equal(after.families.get('F2279').husb,'I352459910102');
assert(!after.families.get('F2279').wife);
assert(after.families.get('F2279').children.includes('I352048616150'));
assert(!after.individuals.has('I352459910129'));
assert.equal(after.families.get('F2241').husb,'I352459909802');
assert(!after.families.get('F2241').wife);
assert(after.individuals.get('I352459909823').rawLines.includes('1 OBJE @O994@'));
assert.equal(after.individuals.get('I350037377471').name,'Audotja Pahomovna Lomakov');
assert.equal(after.individuals.get('I350037377285').death.date,'AFT 28 MAR 1628');
assert(!after.families.has('F3014')&&!after.individuals.has('I352048613733'));
assert(patch.aliases.some(([a,b])=>a==='I352048613733'&&b==='I350037377260'));
assert(after.individuals.get('I350037377260').rawLines.includes('1 OBJE @O1809@'));
assert(after.families.get('F2462').children.includes('I352048613734'));
assert.equal(after.individuals.get('I352048487805').birth.date,'AFT 30 JUN 1614');
assert(after.families.get('F901').children.includes('I352048487805'));
assert.equal(after.individuals.get('I_LAA_B250_LUDWIK_NAMYS').death.date,'8 DEC 1958');
assert(after.families.get('F_LAA_B252_LUDWIK_SZYBA').children.length===2);


assert.equal(after.families.get('F209').husb,'I352048870769');
assert(!after.families.get('F209').wife);
assert(after.families.get('F209').children.includes('I352048616179'));
assert.equal(after.families.get('F_LAA_B251_KLOFVER_HANSDOTTER').wife,'I352048871225');
assert.equal(after.families.get('F_LAA_B251_KLOFVER_HANSDOTTER').children.length,7);
assert(!after.families.get('F_LAA_B251_KLOFVER_HANSDOTTER').children.includes('I352048616179'));
assert(!after.individuals.get('I352048871225').famc.some(f=>f.familyId==='F1524'));
assert(!after.families.has('F2846')&&!after.individuals.has('I352459910195'));
assert(patch.aliases.some(([a,b])=>a==='I352459910195'&&b==='I352048616179'));
assert(!after.individuals.get('I352048616162').famc.some(f=>f.familyId==='F2846'));
assert.equal(after.families.get('F2927').husb,'I352484821847');
assert(!after.families.get('F2927').wife);
assert.equal(after.families.get('F1434').marriage.date,'24 FEB 1771');
assert(after.families.get('F_LAA_B250_NAMYS_GOGOL').children.includes('I_LAA_SIMON_NAMYSLOWSKI_1896'));
assert.equal(after.individuals.get('I_LAA_SIMON_NAMYSLOWSKI_1896').death.date,'20 JUN 1924');

assert(after.individuals.get('I40538615334').rawLines.includes('1 NAME Marie /Cusson/'));
assert(after.individuals.get('I_LAA_B248_CUSSON_MM').rawLines.includes('1 NAME Marie Madeleine /Cusson/'));
assert.equal(after.families.get('F732').wife,'I40538615334');
assert.equal(after.families.get('F1198').wife,'I48574027855');
assert(!after.individuals.has('I352484826716')&&!after.individuals.has('I352459960161'));
assert(patch.aliases.some(([a,b])=>a==='I352484826716'&&b==='I48574027855'));
assert(patch.aliases.some(([a,b])=>a==='I352459960161'&&b==='I_LAA_MARIE_DUGAS_CLAUDE_BROUSSARD'));
for(const o of ['O16','O1834'])assert(after.individuals.get('I48574027855').rawLines.includes('1 OBJE @'+o+'@'));
assert.equal(after.families.get('F2624').wife,'I_LAA_MARIE_DUGAS_CLAUDE_BROUSSARD');
assert(after.families.get('F2479').children.includes('I352011025824'));
assert(after.families.get('F2479').children.includes('I_LAA_B167_AMIRAULT_JB'));
assert(!after.individuals.has('I_LAA_B250_JB1728'));
assert(after.families.get('F_LAA_B250_NAMYS_GOGOL').children.includes('I352464244439'));
assert(after.families.get('F_LAA_B250_KOTAMAA_BEATA_PARENTS').children.includes('I350191919987'));
assert.equal(after.individuals.get('I40538615589').death.date,'23 FEB 1813');
assert.equal(after.individuals.get('I40538615590').death.date,'24 FEB 1813');

assert(!after.individuals.has('I352054759572')&&!after.families.has('F2595'));
assert(patch.aliases.some(([a,b])=>a==='I352054759572'&&b==='I40538616718'));
assert(after.families.get('F51').children.includes('I40538616719'));
assert(after.individuals.get('I40538616719').famc.some(f=>f.familyId==='F51'));
assert(!after.individuals.get('I40538616719').famc.some(f=>f.familyId==='F2595'));
for(const id of ['I40538615588','I40538615593','I40538615591']){
 assert(after.families.get('F_LAA_B248_SAKKO_PEHR').children.includes(id));
 assert(!after.families.get('F380').children.includes(id));
 assert(after.individuals.get(id).famc.some(f=>f.familyId==='F_LAA_B248_SAKKO_PEHR'));
}
assert(after.families.get('F_LAA_B248_SAKKO_PEHR').wife==='I40538616295');
assert(after.families.get('F1234').children.includes('I40538616295'));
assert(!after.families.get('F1459').children.includes('I40538616295'));
assert(after.families.get('F_LAA_B248_CUSSON_FR').children.includes('I352460269363'));
assert(after.families.get('F_LAA_B248_FOUBERT_FR').children.includes('I352460269372'));

assert.equal(after.families.get('F_LAA_B148_DAVID_BUJOLD').husb,'I_LAA_H1445_CHICHE_2');
assert.deepEqual(after.families.get('F_LAA_B148_DAVID_BUJOLD').children,['I_LAA_B148_571681','I_LAA_B148_2071709','I_LAA_B148_2071713','I_LAA_B148_904279','I_LAA_B148_482697','I_LAA_B148_1608054']);
assert.deepEqual(after.families.get('F_LAA_B148_482696').children,[]);
assert.equal(after.families.get('F_LAA_B148_904278').children.length,2);
assert.equal(after.families.get('F_LAA_B148_1851901').children.length,2);
assert.deepEqual(after.families.get('F_LAA_B148_SOFIA_ISRAEL').children,['I_LAA_B148_ISRAEL_ARGILLANDER_JR','I_LAA_B148_ANNA_ELISABET_ARGILLANDER','I_LAA_B148_HELENA_SOFIA_ARGILLANDER']);
assert.deepEqual(after.individuals.get('I352330950284').famc,before.individuals.get('I352330950284').famc);
assert(!after.families.has('F1191'));
assert(!after.families.has('F1738'));
assert(!after.families.has('F1839'));
for(const id of ['I350142664673','I350142664674','I352460268071','I352460268087','I352460268574','I352460268629','I40539172038']) assert(!after.individuals.has(id));
assert(patch.aliases.some(([from,to])=>from==='I40539172038'&&to==='I40539172040'));
assert.equal(after.families.get('F_LAA_B149_BAILLON_MARLE').children[0],'I_LAA_B149_CATHERINE_BAILLON');
assert(after.families.get('F_LAA_B149_FABIEN_GAUTHIER').children.includes('I_LAA_H1645_ZOE_W'));
assert(after.families.get('F923').children.includes('I_LAA_B150_JEAN_CORMIER'));
assert.equal(after.individuals.get('I_LAA_B150_JEAN_CORMIER').birth.date,'ABT JUL 1642');
assert.equal(after.families.get('F_LAA_B150_APOLLINE_BUJOLD').children.length,7);
assert.equal(after.families.get('F1329').marriage.date,'ABT 1647');

assert.deepEqual(after.families.get('F_LAA_H1645_ZOE').children,['I_LAA_H2245_1610428', 'I_LAA_H2245_1610563', 'I_LAA_H2245_1611240', 'I_LAA_H2245_1612247', 'I_LAA_H2245_1612873', 'I_LAA_H2245_2346007', 'I_LAA_H2245_2365245']);


assert.deepEqual(after.warnings,[]);
const changedIds=new Set(patch.entries.map(r=>r.id));
for(const [id,record] of before.individuals) if(!changedIds.has(id)) assert.deepEqual(after.individuals.get(id),record);
for(const [id,record] of before.families) if(!changedIds.has(id)) assert.deepEqual(after.families.get(id),record);
assert.equal(after.individuals.get('I350023787469').name,'Joseph Ayet-Malo');
assert.equal(after.individuals.get('I350023787469').birth.date,'16 AUG 1791');
assert.deepEqual(after.families.get('F2333').children,before.families.get('F2333').children);
assert.equal(after.families.get('F_LAA_FOREST_ISAIE_HAYET').children.length,6);
for(const f of ['F_LAA_FOREST_ISAIE_HAYET','F_LAA_FOREST_ISAIE_BEAUGRAND']) assert(after.individuals.get('I48570944560').fams.includes(f));
assert(after.individuals.get('I350043688863').fams.includes('F_LAA_FOREST_ISAIE_HAYET'));
assert.equal(after.families.get('F_LAA_MESSING_SIB_CLARA').children.length,8);
for(const c of after.families.get('F_LAA_MESSING_SIB_CLARA').children) assert(after.individuals.get(c).famc.some(x=>x.familyId==='F_LAA_MESSING_SIB_CLARA'));
assert.equal(after.families.get('F1607').husb,'I350043688860');
assert.equal(after.families.get('F1607').wife,'I350183791173');
assert.deepEqual(after.families.get('F1607').children,before.families.get('F1607').children);
assert.equal(after.families.get('F1607').marriage.date,'12 JUN 1846');
assert.equal(after.families.get('F1606').marriage.date,'25 JAN 1869');
assert.equal(after.families.get('F2330').marriage.date,'16 FEB 1858');
assert.equal(after.individuals.get('I40538615029').birth.date,'ABT 1815');
assert.equal(after.individuals.get('I350023787471').birth.date,'21 JUN 1801');
assert.equal(after.families.get('F_LAA_CLOR_GABRIEL_VERNA').wife,'I_LAA_CLOR_VERNA_1933');
assert.equal(after.families.get('F_LAA_CLOR_GABRIEL_VERNA').children.length,0);
assert(after.individuals.get('I_LAA_CLOR_GABRIEL_1928').fams.includes('F_LAA_CLOR_GABRIEL_VERNA'));
assert(after.families.get('F_LAA_CLOR_REGINA_LAVERNE').children.includes('I_LAA_CLOR_REN_1960'));
assert(after.families.get('F_LAA_CLOR_LUKE_NORA').children.includes('I_LAA_CLOR_ELAINE_1948'));
assert(after.individuals.get('I_LAA_CLOR_REN_1960').famc.some(x=>x.familyId==='F_LAA_CLOR_REGINA_LAVERNE'));
assert(after.individuals.get('I_LAA_CLOR_ELAINE_1948').famc.some(x=>x.familyId==='F_LAA_CLOR_LUKE_NORA'));
assert.equal(after.individuals.get('I48570995023').birth.date,'2 JAN 1736');
assert.equal(after.individuals.get('I48570995023').death.date,'15 JUL 1822');
assert.equal(after.families.get('F_LAA_FOREST1736_JB_HEBERT').children.length,5);
assert(after.individuals.get('I48570995023').fams.includes('F_LAA_FOREST1736_JB_HEBERT'));
assert.equal(after.families.get('F_LAA_MESSING_SIB_ARTHUR').children.length,4);
assert.equal(after.individuals.get('I_LAA_MESSING_SIB_ARTHUR_SPOUSE').name,'Catherine Clor');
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
for(const f of after.individuals.get(olderMichel).fams) {
  if(f==='F291') {
    const old=before.families.get(f), corrected=after.families.get(f);
    assert.equal(corrected.husb,old.husb); assert.equal(corrected.wife,old.wife);
    assert.deepEqual(corrected.children,old.children);
    assert.equal(corrected.marriage.date,'ABT 1695'); // Scholarly reconstruction, erroneous 1732 marriage removed.
  } else if(f==='F296') {
    const old=before.families.get(f), corrected=after.families.get(f);
    assert.equal(corrected.husb,old.husb); assert.equal(corrected.wife,old.wife);
    assert.deepEqual(corrected.children,old.children.filter(id=>id!=='I350126027944'));
    assert.deepEqual(corrected.marriage,old.marriage);
  } else assert.deepEqual(after.families.get(f),before.families.get(f));
}
for (const child of ['I352503887603','I352503887604']) {
  assert(after.families.get('F819').children.includes(child));
  assert(!after.families.get('F818').children.includes(child));
}
assert(after.families.get('F819').children.includes('I_LAA_STEFAN_JANKOWSKI_1886'));
assert.equal(after.families.get('F818').marriage.date,'17 NOV 1890');
for (const family of ['F292','F2255']) {
  const old=before.families.get(family), next=after.families.get(family);
  assert.equal(next.husb,old.husb); assert.equal(next.wife,old.wife);
  for(const child of old.children) assert(next.children.includes(child));
}
// B163 original 1704 baptism and 1730 marriage distinguish mother Catherine
// from her son Jacques. Preserve the real household and retire the false union.
const michelFamily=after.families.get('F1569'), oldMichelFamily=before.families.get('F1569');
assert.equal(michelFamily.husb,oldMichelFamily.husb);
assert.equal(michelFamily.wife,oldMichelFamily.wife);
assert.deepEqual(michelFamily.children,[...oldMichelFamily.children,michel,...['JEAN','CHARLES','JOSEPH','JUDITH','MARGUERITE','MARIE_ANNE','MICHEL','PIERRE','MADELEINE','PAUL','ANNE'].map(s=>'I_LAA_B164_MICHEL_'+s)]);
assert(!after.families.has('F1721'));
// B168 1320 contract, 1366 charter and 1444 contract restore correct family groups.
assert.equal(after.families.get('F2997').husb,'I350057338732');
assert.equal(after.families.get('F2997').wife,'I350039327831');
assert.deepEqual(after.families.get('F2997').children,['I350039327769']);
assert(!after.families.has('F2998')); assert(!after.families.has('F2217'));
assert(patch.aliases.some(([a,b])=>a==='I352545885987'&&b==='I350057338732'));
assert(after.families.get('F906').children.includes('I350057305499'));
assert(!after.families.get('F1132').children.includes('I350057305499'));
assert.equal(after.individuals.get('I40538615006').birth.date,'7 MAR 1815');
assert.equal(after.families.get('F1933').children.length,8);

assert(!after.individuals.has('I350126027944'));
assert(patch.aliases.some(([a,b])=>a==='I350126027944'&&b==='I352043530423'));
assert(after.families.get('F1480').children.includes('I352043530423'));
assert(after.families.get('F1880').children.includes('I_LAA_B162_LISA_TALUS_KRAPU'));
assert.equal(michelFamily.marriage.date,'ABT 1689');
assert(michelFamily.citations.some(c=>c.sourceId==='S_LAA_B163_JACQUES_BAPTISM'));
assert(michelFamily.citations.some(c=>c.sourceId==='S_LAA_B163_JACQUES_MARRIAGE'));
assert.deepEqual(after.individuals.get(olderMichel).famc,[]);
assert(!after.families.has('F1726'));
assert(!after.individuals.get('I350126027930').fams.includes('F1726'));
assert(!after.families.has('F46'));
for(const [from,to] of [['I352484823467','I350154896784'],['I352484823493','I350154896877'],['I352484822399','I350126027934']]){
 assert(!after.individuals.has(from));assert(patch.aliases.some(([a,b])=>a===from&&b===to));
}
assert(patch.aliasMedia.some(([a,b,o])=>a==='I352484823467'&&b==='I350154896784'&&o==='O641'));
assert(patch.aliasMedia.some(([a,b,o])=>a==='I352484823493'&&b==='I350154896877'&&o==='O1988'));
for(const family of ['F2194','F199']){
  const old=before.families.get(family), now=after.families.get(family);
  assert.equal(old.husb,now.husb);
  assert.equal(old.wife,now.wife);
  assert.deepEqual(now.children.filter(id=>!['I_LAA_MARIE_POIRIER_BERNARD_1748','I_LAA_B145_MARIE_MADELEINE_POIRIER'].includes(id)),old.children.filter(id=>family!=='F199'||id!=='I40574925314'));
}
assert(after.families.get('F199').children.includes('I_LAA_MARIE_POIRIER_BERNARD_1748'));
assert(patch.aliases.some(([from,to])=>from==='I40574925314'&&to==='I40538616486'));
assert(!after.individuals.has('I40574925314'));
assert(!after.individuals.has('I350129302057'));
assert(!after.families.has('F200'));
assert(after.families.get('F_LAA_B144_SIMON_MADELEINE').wife==='I40538616486');
assert(!after.families.has('F591'));
assert(!after.individuals.has('I350185298373'));
assert(patch.aliases.some(([from,to])=>from==='I350185298373'&&to==='I_LAA_H1045_APW'));
assert.deepEqual(after.families.get('F_LAA_H1045_AP').children,['I350185298375','I350185298374']);
assert(after.families.get('F199').children.includes('I_LAA_B145_MARIE_MADELEINE_POIRIER'));

assert(patch.aliases.some(([from,to])=>from==='I40539090803'&&to==='I40538615919'));
const retiredIds=['I40539090801','I40539090802','I40539090803'];
for(const id of retiredIds) assert(!after.individuals.has(id));
assert.deepEqual(after.families.get('F44').children,['I40539090805','I40539090800','I40539090795','I40539090806','I40538615917','I40538615928','I40539090799','I40539090808','I40539090797','I_LAA_B128_LAPORTE_JEAN_1674','I_LAA_B128_LAPORTE_JEANNE']);
assert.deepEqual(after.families.get('F2478').children,before.families.get('F2478').children.filter(id=>id!=='I40538615349'));
assert(!after.individuals.get('I40538615349').famc.some(x=>x.familyId==='F2478'));
for (const aliases of [
  [['I40539090803','I40539090802']],
  [['I40539090801','I_LAA_PRIVATE_INVALID']],
  [['I40538615919','I40539090806']]
]) await assert.rejects(applyPublicGenealogyRelease(raw,{...patch,aliases}),/Invalid or stale/);
const newCatherineParents=after.families.get('F_LAA_ANTOINE_HEBERT_GENEVIEVE_LEFRANC');
assert.equal(newCatherineParents.husb,'I48571016610');
assert.equal(newCatherineParents.wife,'I_LAA_GENEVIEVE_LEFRANC_C1613');
assert.deepEqual(newCatherineParents.children,['I350134545285']);
// The Richard–Blanchard audit documents Jean LeBlanc as Jacques and Catherine’s son.
const originalLeBlanc=before.families.get('F1499'), updatedLeBlanc=after.families.get('F1499');
assert.equal(updatedLeBlanc.husb,originalLeBlanc.husb);
assert.equal(updatedLeBlanc.wife,originalLeBlanc.wife);
assert.deepEqual(updatedLeBlanc.marriage,originalLeBlanc.marriage);
assert.deepEqual(updatedLeBlanc.children,[...originalLeBlanc.children,'I_LAA_JEAN_LEBLANC_RICHARD_1674']);
assert(updatedLeBlanc.rawLines.includes('1 SOUR @S_LAA_RICHARD_BLANC_LG@'));
assert.equal(after.individuals.get('I48570997602').sex,'F');
assert(!after.individuals.get('I48571011639').rawLines.some(l=>l.startsWith('1 DEAT')));
assert.equal(after.families.get('F2890').husb,'I48574027858');
assert.deepEqual(after.families.get('F2890').children,[...before.families.get('F2890').children,'I48574027859','I_LAA_MARGUERITE_GIROUARD_DOUCET_1682','I_LAA_IGNACE_MADELEINE_GIROUARD','I_LAA_B250_AMIR_JEANNE_GIROUARD_SP']);
// The 1712 Port-Royal marriage and 1767 Belle-Île declaration establish the distinct Richard family.
assert(!after.families.get('F28').children.includes('I40538616686'));
assert(after.families.get('F_LAA_IGNACE_PIERRE_MARIE').children.includes('I40538616686'));
assert.equal(after.individuals.get('I40538616686').birth.date,'17 FEB 1743');
assert.equal(after.individuals.get('I40538616684').birth.date,'7 FEB 1712');
// Confirm the duplicate Forest profile is retired, with one historical identity and ten documented children.
assert(!after.individuals.has('I48570991453'));
assert(patch.aliases.some(([a,b])=>a==='I48570991453'&&b==='I48570991452'));
assert.equal(after.families.get('F_LAA_GOURDEAU_MARIN_ELISABETH').children.length,10);
// Source-cited direct Poirier correction and collateral household reconstruction.
assert.equal(after.individuals.get('I40538616456').birth.date,'MAR 1770');
assert.equal(after.individuals.get('I40538615047').death.date,'22 MAY 1855');
assert.equal(after.individuals.get('I40538616444').death.date,'5 FEB 1876');
assert.equal(after.families.get('F_LAA_F596_BACON_GENEVIEVE').children.length,3);
assert.equal(after.families.get('F1116').children.length,2);
assert.equal(after.families.get('F_LAA_F28_BABIN').children.length,6);
// The Abraham Poirier chronology audit preserves the person, corrects his parents, and reconnects the collateral branch.
assert.deepEqual(after.families.get('F489').children,before.families.get('F489').children.filter(id=>id!=='I48572891922'));
assert.deepEqual(after.families.get('F_LAA_FRANCOIS_POIRIER_MARGUERITE_DOUCET').children,['I48572891922']);
assert(after.individuals.get('I48572891922').famc.some(x=>x.familyId==='F_LAA_FRANCOIS_POIRIER_MARGUERITE_DOUCET'));
assert(!after.individuals.get('I48572891922').famc.some(x=>x.familyId==='F489'));
assert.deepEqual(after.families.get('F_LAA_LOUIS_DOUCET_MARGUERITE_GIROUARD').children,['I_LAA_MARGUERITE_DOUCET_POIRIER']);
assert.equal(after.families.get('F2890').wife,before.families.get('F2890').wife);
assert(after.individuals.get('I48573932791').rawLines.includes('2 DATE BEF 1694'));
for(const id of ['I48574027863','I48574027864','I48574027859'])assert(!after.families.get('F1329').children.includes(id));
assert.deepEqual(after.families.get('F370'),before.families.get('F370'));
assert(!after.families.has('F2593'));
assert.equal(after.families.get('F374').wife,'I_LAA_ANNA_SIKIO_KAPANEN_C1831');
assert.deepEqual(after.families.get('F374').children,before.families.get('F374').children);
assert.deepEqual(after.families.get('F_LAA_SIKIO_TYRJA14_JOHAN_MARIA').children,['I40538616784']);
assert(after.individuals.get('I40538616784').rawLines.includes('2 DATE 30 DEC 1839'));
assert(after.individuals.get('I_LAA_ANNA_SIKIO_KAPANEN_C1831').rawLines.includes('2 DATE 22 AUG 1907'));
assert(!after.individuals.get('I40538616784').rawLines.includes('2 DATE 22 AUG 1907'));
assert(!after.individuals.has('I352119181191'));
assert.deepEqual(after.families.get('F1892').children,before.families.get('F1892').children.filter(i=>i!=='I352119181191'));
assert.equal(after.families.get('F_LAA_STIERNFELT_BJORNRAM_1595').children.length,5);
assert.equal(after.families.get('F2368').children.length,2);
assert.equal(after.families.get('F_LAA_STIERNFELT_BJORNRAM_1595').husb,after.families.get('F2368').husb);
assert(!after.individuals.has('I350119607789'));
assert.equal(after.families.get('F_LAA_COUTANCINEAU_LANGLOIS').husb,'I_LAA_JULIEN_COUTANCINEAU_1630');
assert.equal(after.families.get('F_LAA_COUTANCINEAU_LANGLOIS').wife,'I350134541695');
assert.deepEqual(after.families.get('F_LAA_COUTANCINEAU_LANGLOIS').children,['I352460269940']);
assert.deepEqual(after.families.get('F2536').children,[...before.families.get('F2536').children.filter(x=>x!=='I350134541695'),'I_LAA_MADELEINE_LANGLOIS_PIERRE','I_LAA_H0645H_NICOLAS','I_LAA_H0645H_JOSEPH','I_LAA_H0645H_MARIE_JOSEPHE','I_LAA_H0645H_JEAN_BAPTISTE','I_LAA_H0645H_THERESE']);
assert.deepEqual(after.families.get('F2170'),before.families.get('F2170'));
assert.equal(after.families.get('F_LAA_JEAN_BAPTISTE_POIRIER_MARIE_CORMIER').husb,'I40538616458');
assert.deepEqual(after.families.get('F_LAA_JEAN_BAPTISTE_POIRIER_MARIE_CORMIER').children,['I_LAA_CECILE_POIRIER_OLIVIER_LANDRY']);
assert.equal(after.families.get('F_LAA_OLIVIER_LANDRY_CECILE_POIRIER').wife,'I_LAA_CECILE_POIRIER_OLIVIER_LANDRY');
assert(after.individuals.get('I40538616525').rawLines.includes('2 DATE 7 Jul 1744'));
assert(after.individuals.get('I40538616458').rawLines.includes('2 DATE BEF 1749'));
for(const group of before.individuals.get('I40538616525').fams) { if(group==='F557'){const prior=before.families.get(group), next=after.families.get(group);assert.equal(next.husb,prior.husb);assert.equal(next.wife,prior.wife);assert.deepEqual(next.children,prior.children);assert.equal(next.marriage.date,'ABT 1705');}else assert.deepEqual(after.families.get(group),before.families.get(group)); }
assert.equal(after.families.get('F1029').husb,'I_LAA_ADOLF_WILHELM_VON_BECKER_1650');
assert.deepEqual(after.families.get('F1030').children,['I350036586640','I_LAA_B147_ALEXANDRIA_PERESVETOV']);
assert.equal(after.families.get('F1028').children.length,6);
assert(!after.individuals.has('I350036588906'));
assert(!after.individuals.get('I350037372732').death.date);
assert.deepEqual(patch.aliasHistoricalYears,[['I350036588906','I350037372732',1697],['I48571038079','I48571038074',1546],['I352507428686','I352503409736',1782],['I40576142716','I352484826681',1642],['I352011028856','I40538615918',1720],['I352459959604','I48588871993',1683],['I40538615145','I40538615161',1709],['I40538615158','I40538615894',1683],['I352011025989','I352010851229',1766],['I48571036756','I48571018149',1547],['I48570991453','I48570991452',1741],['I350133442165','I350133339413',1460],['I350133442167','I350133339459',1460],['I350133442169','I350133339368',1490],['I350170403132','I350036630358',1649],['I350170690209','I350170403129',1586],['I350034562980','I352058970746',1810],['I350034390542','I352058970746',1810],['I352058969977','I352058969978',1816],['I350122432301','I40538615345',1678],['I48570996928','I48570997631',1673],['I350185306467','I40538616390',1741],['I352251119945','I352460268648',1604],['I352251119955','I350134544543',1629],['I40569454248','I40538615524',1671],['I40569454260','I40538615524',1671],['I352484823467','I350154896784',1671],['I352484823493','I350154896877',1671],['I352484822399','I350126027934',1671],['I352545885987','I350057338732',1320],['I352166197889','I352166197875',1647],['I352199685371','I79023450069',1810],['I40538614987','I350025057874',1706],['I40538615284','I350025057873',1706],['I40538615286','I350024926400',1708],['I40538616016','I350024926401',1731]]);
// B257: both duplicate households represent the same exact marriages.
for (const [oldId,keepId] of [['I40538614987','I350025057874'],['I40538615284','I350025057873'],['I40538615286','I350024926400'],['I40538616016','I350024926401']]) {
  assert(!after.individuals.has(oldId));
  assert(patch.aliases.some(([from,to])=>from===oldId && to===keepId));
}
assert(!after.families.has('F2329'));
assert(!after.families.has('F153'));
assert.deepEqual(after.families.get('F2160').children,['I350025057877','I350025057878','I350024926400','I350025057876','I350025057879']);
assert.deepEqual(after.families.get('F2276').children,['I350025057707','I350025057709','I350025057704','I350024925065','I350025057708','I350025057706','I350025057705']);
assert(patch.aliasMedia.some(([from,to,id])=>from==='I40538614987'&&to==='I350025057874'&&id==='O2288'));
assert(!after.individuals.has('I352199685371'));
assert(!after.families.has('F1841'));
assert(after.families.get('F435').children.includes('I40538616180'));
assert(!after.individuals.has('I352166197889'));
assert(after.families.get('F830').children.includes('I352166197875'));
assert(!after.families.get('F830').children.includes('I352166197880'));
assert.deepEqual(after.families.get('F_LAA_B171_MAGNUS_SECOND').children,['I352166197880','I352166197884']);
assert(!after.families.get('F158').children.includes('I352179270463'));
assert(after.families.get('F_LAA_B173_MARIA_STARK').children.includes('I352179270463'));
assert.equal(after.families.get('F_LAA_B173_MARIA_STARK').wife,'I40538616877');
assert.equal(after.families.get('F_LAA_B173_LISA_OLLILA').wife,'I352179270463');
// White’s 1671/1686 census analysis refutes Rameau’s invented parent family.
assert(!after.families.has('F2409'));
assert.deepEqual(after.families.get('F2411').children,before.families.get('F2411').children);
assert.equal(after.individuals.get('I40538615524').death.date,'BEF 1671');
for(const id of ['I40538615526','I40538615098','I40569454253','I40569454258','I40569454248','I40569454260','I40569454256']) assert(!after.individuals.has(id));
// Confirmed Kauppila duplicate identities and household consolidation.
for (const [oldId,keepId] of [['I352129622599','I40538615220'],['I352129622911','I40538615251'],['I352129622782','I352058412277'],['I352129622783','I352058412316'],['I352287070064','I352058412316']]) {
  assert(!after.individuals.has(oldId));
  assert(patch.aliases.some(([from,to])=>from===oldId && to===keepId));
}
for (const id of ['F2491','F2454','F1784']) assert(!after.families.has(id));
assert.deepEqual(new Set(after.families.get('F1900').children),new Set(['I352058412405','I40538615220','I352287070065']));
assert.equal(after.families.get('F2416').children.length,8);
assert.equal(after.families.get('F2955').husb,'I_LAA_ESKEL_KAMUNEN_261545');
assert(!after.individuals.has('I350122432301'));
assert(!after.families.has('F1820'));
assert.equal(after.families.get('F2477').wife,'I40538615345');
assert.equal(after.families.get('F2477').husb,'I40538615493');
assert.deepEqual(after.families.get('F2477').children,[...before.families.get('F2477').children,'I_LAA_GENEREUX_PIERRE_1701','I_LAA_GENEREUX_MARIE_JEANNE','I_LAA_GENE0845_JOSEPH1700','I_LAA_GENE0845_MF1710']);
assert(!after.families.get('F524').rawLines.some(line=>/1699/.test(line) && !line.includes('SOUR')));
// DuLong's cited estate records and independent Y-DNA refute the inherited link.
assert(!after.families.has('F2542'));
assert(!after.families.has('F_LAA_DF0445_JESSE'));
assert(!after.individuals.has('I350193139626'));
assert(!after.individuals.has('I350045118359'));
assert(!after.individuals.get('I48570996035').famc.some(x=>x.familyId==='F2542'));
assert(after.individuals.get('I48570996035').rawLines.includes('2 DATE ABT 1638'));
assert(!after.individuals.has('I48570996928'));
assert(after.families.get('F2219').children.includes('I48570997631'));
assert(!after.individuals.has('I48570996932'));
assert.deepEqual(after.families.get('F2219').children,['I48570996925','I48570996922','I48570994955','I48570997631','I48570997626','I48570996920']);
assert.equal(after.families.get('F2220').husb,'I48570996035');
assert.deepEqual(after.families.get('F2220').children,['I48570996936']);
assert(after.families.get('F1967').children.includes('I_LAA_POLKKI_ELIAS_1818'));
assert(after.families.get('F1967').children.includes('I_LAA_POLKKI_MARIA_1821'));
assert(after.individuals.get('I_LAA_POLKKI_ELIAS_1818').rawLines.includes('2 DATE 15 AUG 1818'));
assert(after.individuals.get('I350034390539').rawLines.includes('2 DATE 21 JUN 1823'));
for(const id of ['I350034562980','I350034390542','I352058969977','I352058969971'])assert(!after.individuals.has(id));
assert(after.individuals.get('I40538615224').rawLines.includes('2 DATE BEF 1619'));
assert(after.families.get('F_LAA_CHEBRAT_JACQUET_1619').children.includes('I_LAA_JEANNE_CHEBRAT_POITIERS_1627'));
assert(after.individuals.get('I352464878015').rawLines.includes('2 DATE 5 Jul 1992'));
assert(!after.individuals.get('I352464878015').rawLines.includes('2 DATE 19 Mar 1992'));
// Riddarhuset 834 explicitly identifies the two mothers; preserve direct blood path.
assert.equal(after.families.get('F844').wife,'I_LAA_STAEL_ELISABET_HARTWICH');
assert.equal(after.families.get('F845').husb,'I350036630358');
assert.equal(after.families.get('F845').wife,'I_LAA_STAEL_MARGARETHA_JOOR');
assert.deepEqual(after.families.get('F845').children,['I350036589277']);
assert(!after.families.get('F844').children.includes('I350036589277'));
assert(after.families.get('F_LAA_STACKELBERG_JOOR_TOIS').children.includes('I_LAA_STAEL_MARGARETHA_JOOR'));
assert(after.families.get('F_LAA_STACKELBERG_PETER_YOUNGER_CHILDREN').children.includes('I_LAA_STACKELBERG_JOHANN_JOOR'));
assert(!after.individuals.get('I350036630360').fams.includes('F844'));
assert(!after.individuals.get('I350036630360').fams.includes('F845'));
assert(!after.families.has('F1919'));
for(const id of ['I350036631124','I350036631123','I350170403132','I350170690209'])assert(!after.individuals.has(id));

// Duplicate Mottin couples must not add a fictional generation or misassign Jeanne.
for (const id of ['I350133442165','I350133442167','I350133442169']) assert(!after.individuals.has(id));
for (const id of ['F1829','F206']) assert(!after.families.has(id));
assert.equal(after.families.get('F131').husb,'I350133339413');
assert.equal(after.families.get('F131').wife,'I350133339459');
assert.deepEqual(after.families.get('F131').children,['I350133339348']);
assert.equal(after.families.get('F265').husb,'I350133339348');
assert.equal(after.families.get('F265').wife,'I350133339368');
assert.deepEqual(after.families.get('F265').children,['I350133339208']);
assert(!after.individuals.get('I350133339348').death.date);
assert(!after.individuals.get('I350133339348').rawLines.some(line=>/^1 NAME .*Savoie/.test(line)));
// Previously corrected chronology rows remain corrected in current release.
assert(!after.individuals.has('I350036588902'));
assert(!after.families.get('F1030').children.includes('I350037373108'));
assert(after.families.get('F1028').children.includes('I350037373108'));
assert(!after.individuals.has('I350058506038'));
assert(after.families.get('F895').children.includes('I_LAA_MARIE_DE_MENOU_1639'));
assert(!after.families.get('F890').children.includes('I350039315998'));
assert(after.families.get('F894').children.includes('I350039315998'));
assert(after.individuals.get('I350039315998').fams.includes('F1202'));
assert.equal(after.individuals.get('I350170400920').death.date,'AFT 30 SEP 1509');
assert.equal(after.individuals.get('I350036588900').birth.date,'BEF 1616');
assert(!after.individuals.get('I350036588900').death.date);
assert.deepEqual(after.families.get('F1931').children.sort(),['I352464594308','I352464594309','I352464937526','I352464937528'].sort());
assert.equal(after.families.get('F1931').wife,'I352464594310');
for(const id of ['F1789','F1835'])assert(!after.families.has(id));
for(const id of ['I352464937525','I352464937730'])assert(patch.aliases.some(([from,to])=>from===id&&to==='I352464594310'));
// Inheritance lists six children but does not identify their mothers.
assert.equal(after.families.get('F1724').husb,'I350170691190');
assert(!after.families.get('F1724').wife);
assert.equal(after.families.get('F1724').children.length,6);
assert.equal(after.families.get('F_LAA_STACKELBERG_ANNA_UNION').wife,'I350170691192');
assert.equal(after.families.get('F2301').husb,'I_LAA_JOHAN_VON_LODE_GERTICKE');
assert(!after.individuals.has('I350170692488'));
assert(!after.individuals.has('I350170691421'));
// Wrong family-role imports removed without projecting private identities.
assert.equal(after.families.get('F1929').children.length,4);
for(const id of ['I352464668436','I352464668437','I352464668438','I352464668439'])assert(!after.individuals.has(id));




assert(!after.individuals.has('I48571036756'));
assert(!after.families.get('F1371').children.includes('I48571036756'));
assert(after.families.get('F1371').children.includes('I48571019433'));
assert(after.individuals.get('I48571018149').fams.includes('F835'));
for(const f of ['F_LAA_FOREST_MYER_1846','F_LAA_FOREST_PAYET_1851','F_LAA_FOREST_BOULARD_1853']) {assert.equal(after.families.get(f).husb,'I48570944557');assert(after.individuals.get('I48570944557').fams.includes(f));}
assert(!after.individuals.has('I352011025989'));
assert(!after.families.has('F1009'));
assert.equal(after.families.get('F1007').wife,'I352010851230');
assert.equal(after.families.get('F504').children.length,14);
assert(!after.individuals.has('I40538615158'));
assert(!after.individuals.has('I40538615160'));
assert.equal(after.individuals.get('I40538615894').birth.date,'ABT 1681');
assert(after.families.get('F645').children.includes('I40538615894'));
assert(!after.families.get('F645').children.includes('I40538615158'));
assert(!after.families.get('F645').children.includes('I40538615160'));

assert(!after.individuals.has('I40538615145'));
assert.equal(after.individuals.get('I40538615161').birth.date,'ABT 1683');
assert.equal(after.individuals.get('I40538615161').death.date,'BEF 1746');
assert.equal(after.families.get('F_LAA_PIERRE_BROSSARD_MARGUERITE_BOURG').children.length,7);
assert(after.families.get('F645').children.includes('I40538615161'));
assert(!after.families.get('F645').children.includes('I40538615145'));
// Louis VII duplicate: same king, spouse and child IDs, exact death, all old public media retained.
assert(patch.aliases.some(([a,b])=>a==='I350146497626'&&b==='I350039330848'));
assert(!after.individuals.has('I350146497626'));
assert(!after.families.has('F1242')&&!after.families.has('F1243'));
assert(after.families.get('F1565').children.includes('I350039328083'));
assert(after.families.get('F1566').children.includes('I352548090076'));
assert.deepEqual(patch.aliasMedia,[['I352460270301','I40538616008','O1633'],['I352459959604','I48588871993','O1756'],['I352460266611','I40538616669','O2450'],['I40538616698','I350179551857','O2334'],['I40538616698','I350179551857','O962'],['I40569435448','I40538615303','O3019'],['I350039396149','I350039331800','O1157'],['I350039396149','I350039331800','O24'],['I350039396149','I350039331800','O90'],['I352460267506','I352460267498','O1958'],['I352484823467','I350154896784','O641'],['I352484823493','I350154896877','O1988'],['I350146497626','I350039330848','O1102'],['I352459909352','I350036586451','O1372'],['I352484826716','I48574027855','O16'],['I40538614987','I350025057874','O2288']]);
assert(patch.aliases.some(([a,b])=>a==='I352459909352'&&b==='I350036586451'));
assert(patch.aliases.some(([a,b])=>a==='I352010851009'&&b==='I352010851271'));
assert(!after.individuals.has('I352459909352')&&!after.individuals.has('I352010851009'));
assert(!after.families.has('F1760')&&!after.families.has('F1103'));
assert(after.families.get('F1639').children.includes('I350036585359'));
assert(after.families.get('F1025').children.includes('I352010850413'));
for(const o of ['O33','O1372'])assert(after.individuals.get('I350036586451').rawLines.includes('1 OBJE @'+o+'@'));
assert(!after.individuals.has('I352460267506'));
assert(!after.families.has('F1583'));
assert.equal(after.families.get('F1582').wife,'I352460267498');
assert.deepEqual(after.individuals.get('I352460267498').rawLines.filter(l=>l==='1 OBJE @O1958@'),['1 OBJE @O1958@']);
assert(after.families.get('F1582').children.includes('I40538616621'));
assert(after.individuals.get('I40538616669').rawLines.includes('1 OBJE @O2450@'));
assert(after.individuals.get('I350179551857').rawLines.includes('1 OBJE @O2334@'));
assert(after.individuals.get('I350179551857').rawLines.includes('1 OBJE @O962@'));
assert(after.individuals.get('I40538616008').rawLines.includes('1 OBJE @O1633@'));
assert(after.individuals.get('I48588871993').rawLines.includes('1 OBJE @O1756@'));
for (const aliasMedia of [[['I352460270301','I40538616008','O1756']],[['I352460270301','I40538616007','O1633']],[['I352460270301','I40538616008','O1633'],['I352460270301','I40538616008','O1633']]]) await assert.rejects(applyPublicGenealogyRelease(raw,{...patch,aliasMedia}),/Invalid or stale/);
assert(!after.individuals.has('I40576142716'));
assert(after.individuals.get('I352484826681').rawLines.includes('1 OBJE @O248@'));
assert(after.families.get('F2343').children.includes('I352484826681'));
assert(!after.families.get('F2343').children.includes('I40576142716'));
assert.equal(after.families.get('F2876').wife,'I352484826681');
assert(after.families.get('F2876').children.includes('I352460405167'));
assert(!after.individuals.has('I352507428686'));
assert(!after.families.has('F1343'));
assert.equal(after.families.get('F2456').children.length,11);
assert.equal(after.families.get('F3015').wife,'I_LAA_CATHARINA_PINDRAS_FILARY');
assert.equal(after.families.get('F2783').wife,'I_LAA_REGINA_KOTT_HUBA');
assert(!after.individuals.has('I48571038079'));
assert(after.individuals.get('I48571038074').rawLines.includes('2 DATE ABT 1546'));
assert(after.families.get('F2144').children.includes('I48571038074'));
assert(!after.families.get('F2144').children.includes('I48571038079'));
for(const point of [['I350036588906','I350036586640',1697],['I350036588906','I350037372732',2000]]){
  const invalid=structuredClone(patch);
  invalid.aliasHistoricalYears=[point];
  await assert.rejects(applyPublicGenealogyRelease(raw,invalid),/Invalid or stale/);
}
assert(after.families.get('F1813').children.includes('I350036588901'));
assert(!after.families.get('F777').children.includes('I350036588901'));
assert(!after.individuals.get('I350037378914').famc.some(p=>p.familyId==='F1028'));
// Ananias retains his established spouse/descendants; two later, isolated imported
// children born after Sophia's documented 1855 death had no corroborated family
// connections or media, and were retired following the bounded Perho audit.
const retiredPerho=['I352467708205','I352467708207'];
assert.deepEqual(after.families.get('F39').children,before.families.get('F39').children.filter(id=>id!=='I352467708203'&&!retiredPerho.includes(id)));
for(const id of retiredPerho)assert(!after.individuals.has(id));
assert(!after.individuals.get('I352467708203').famc.some(f=>f.familyId==='F39'));
assert.deepEqual(after.individuals.get('I352467708203').fams,before.individuals.get('I352467708203').fams);
for(const f of after.individuals.get('I352467708203').fams)assert.deepEqual(after.families.get(f),before.families.get(f));
assert.doesNotMatch(JSON.stringify(patch),/_LAA_PRIVATE|_APID|\bNOTE\b/);
const dumesnilChild='I40539170130', firstDumesnil='F_LAA_DUMESNIL_LALONDE_1766';
assert.deepEqual(after.families.get('F1909').children,before.families.get('F1909').children.filter(id=>id!==dumesnilChild));
assert.equal(after.families.get('F1909').wife,before.families.get('F1909').wife);
assert.deepEqual(after.families.get(firstDumesnil).children,[dumesnilChild]);
assert.equal(after.families.get(firstDumesnil).wife,'I_LAA_FRANCOISE_LALONDE_DUMESNIL');
assert.equal(after.families.get(firstDumesnil).husb,before.families.get('F1909').husb);
// The cited 1757 marriage identifies a different Poirier–Dudevoir couple.
assert.equal(before.families.get('F485').children.length,0);
assert(!after.families.has('F485'));
const marguerite=after.individuals.get('I40538615353'), acadian=after.individuals.get('I40538616438');
assert(!marguerite.fams.includes('F485'));
assert(!marguerite.famc.some(f=>f.familyId==='F1907'));
assert(marguerite.rawLines.includes('1 NAME Marguerite /Poirier/'));
assert(!marguerite.rawLines.some(l=>l.includes('05 Dec 1842')));
assert.deepEqual(after.families.get('F1907').children,['I_LAA_MARGUERITE_POIRIER_ROBILLARD_1762']);
assert.equal(after.families.get('F_LAA_LEGER_POIRIER_1782').wife,'I_LAA_MARGUERITE_POIRIER_ROBILLARD_1762');
assert.equal(after.families.get('F_LAA_ROBILLARD_COUTU_1715').wife,'I350022505638');
assert.equal(after.families.get('F_LAA_ROBILLARD_COUTU_1715').husb,'I_LAA_PIERRE_ROBILLARD_1692');
assert.deepEqual(after.families.get('F_LAA_ROBILLARD_GRONDIN').children,['I_LAA_NICOLAS_ROBILLARD_1684','I_LAA_PIERRE_ROBILLARD_1692']);
assert.deepEqual(after.families.get('F_LAA_ROBILLARD_CECIRE_1709').children,['I40539170124']);
assert(after.individuals.get('I350022505638').rawLines.includes('2 DATE BET 20 SEP 1738 AND 25 JUN 1744'));
assert(!after.individuals.get('I350022505638').rawLines.includes('2 DATE 02 NOVEMBRE 1718'));
assert.deepEqual(acadian.fams,before.individuals.get('I40538616438').fams.filter(f=>f!=='F485'));
assert(!acadian.rawLines.includes('2 PLAC Chambly, Quebec, Canada'));
for(const f of acadian.fams)assert.deepEqual(after.families.get(f),before.families.get(f));
// F1260 conflated unrelated families and an impossible 1806 child.
const acadianBrothers='F_LAA_HEBERT_ACADIAN_BROTHERS';
assert(!after.families.has('F1260'));
assert(!after.individuals.has('I48571016606'));
assert(!after.individuals.has('I48571036758'));
assert(!after.families.get('F1371').children.includes('I48571036758'));
assert(patch.aliases.some(([a,b])=>a==='I48571036758'&&b==='I48570997589'));
assert.deepEqual(after.families.get(acadianBrothers).children,['I48571016610','I48570997589']);
assert.equal(after.families.get(acadianBrothers).husb,null);
assert.equal(after.families.get(acadianBrothers).wife,null);
for(const id of ['I48571016610','I48570997589']) assert(after.individuals.get(id).famc.some(f=>f.familyId===acadianBrothers));
assert(after.individuals.get('I48571016608').rawLines.includes('2 DATE 2 SEP 1638'));
for(const f of ['F1264','F1265']) assert.deepEqual(after.families.get(f),before.families.get(f));
const louisFamily=after.families.get('F_LAA_LOUIS_HEBERT_MARIE_ROLLET_1601');
assert.equal(louisFamily.husb,'I48571018152');
assert.equal(louisFamily.wife,'I48571019435');
assert.deepEqual(louisFamily.children,['I48574659075']);
assert(after.individuals.get('I48574659075').famc.some(f=>f.familyId===louisFamily.id));
assert(!after.families.get('F2549').children.includes('I48571019435'));
assert.deepEqual(after.families.get('F_LAA_JEAN_ROLLET_ANNE_COGU').children,['I48571019435']);
assert(after.individuals.get('I48571019435').rawLines.includes('2 DATE 7 NOV 1577'));
assert(!after.individuals.get('I48571015852').rawLines.includes('2 DATE 1590'));
const parisFour=after.families.get('F835');
assert.deepEqual(new Set(parisFour.children),new Set(['I48571018161','I48571015852','I48571018152','I48571018167']));
for(const id of ['I48571018160','I48571018163','I48571018164','I48571018157','I48571018162'])assert(!after.individuals.has(id));
assert(patch.aliases.some(([a,b])=>a==='I48571018162'&&b==='I48571015852'));
assert.equal(after.families.get('F_LAA_CHARLOTTE_HEBERT_NICOLAS_MAHEUT_1583').husb,'I48571018166');
assert.equal(after.families.get('F_LAA_CHARLOTTE_HEBERT_NICOLAS_MAHEUT_1583').wife,'I48571018161');
assert.deepEqual(after.families.get('F_LAA_JEAN_MAHEUT_MARIE_AUVRY').children,['I48571018166']);
assert(!after.individuals.get('I48571018161').rawLines.includes('2 DATE 1571'));
assert.equal(after.families.get('F_LAA_MARIE_HEBERT_THOMAS_RUELLE_1602').wife,'I48571018167');

assert.deepEqual(after.families.get('F1921'),before.families.get('F1921'));

// Karin of Linköping is distinct from the Stockholm goldsmith's wife.
// The false ancestry and its disconnected components have been retired.
const linkopingKarin=after.individuals.get('I350119607980');
assert(!linkopingKarin.famc.some(f=>f.familyId==='F929'));
assert(!linkopingKarin.fams.includes('F933'));
assert(after.families.get('F2218').children.includes('I350117771274'));
assert.equal(after.families.get('F2218').wife,'I350119607980');
for(const id of 'I350119608627 I350119608630 I350119608631 I350123510431 I350123510433 I352048615609 I352048615626 I352048615643 I352048615668 I352048615755 I_LAA_KARIN_SKEPPAR_OLOF_1550 I350123510430 I350123512612 I350123512613 I350123512614 I350143705728 I350143705729 I350123510432'.split(' '))assert(!after.individuals.has(id));
for(const id of 'F1001 F1045 F1478 F1479 F2062 F2859 F929 F930 F931 F933'.split(' '))assert(!after.families.has(id));
assert.deepEqual(after.families.get('F2218').children,['I350117771274','I_LAA_MARGARETA_PEDERSDOTTER_SKUTHE_1560','I_LAA_BRITA_PEDERSDOTTER_SKUTE']);
assert.equal(after.families.get('F_LAA_HARTMAN_SKUTHE_1595').wife,'I_LAA_MARGARETA_PEDERSDOTTER_SKUTHE_1560');
assert.equal(after.families.get('F_LAA_ADLER_SALVIUS_SKUTHE_1620').wife,'I_LAA_MARGARETA_PEDERSDOTTER_SKUTHE_1560');
assert.deepEqual(after.families.get('F_LAA_GUDMUND_BRITA_SKUTE').children,['I_LAA_PETER_GUDMUNDSSON_SKUTENBERG_1613','I_LAA_BRITA_GUDMUNDSDOTTER_SKUTE_1623']);
assert.equal(after.families.get('F_LAA_BERG_SKUTE_1645').wife,'I_LAA_BRITA_GUDMUNDSDOTTER_SKUTE_1623');
await assert.rejects(applyPublicGenealogyRelease(raw,{schema:2,entries:Array(MAX_REVIEWED_RECORDS+1).fill(patch.entries[0])}),/Invalid or stale/);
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
  assert(live.aliases.some(([from,to])=>from==='I48574027863'&&to==='I48573932791'));
  assert(live.people.find(p=>p.id==='I48573932791').rawGedcom.saved_records.some(r=>r.url.includes('heritage.canadiana.ca')));
  assert(live.families.find(f=>f.id==='F1499').wife==='I350134545285');
  assert(!live.families.some(f=>f.id==='F485'));
  assert(!live.families.some(f=>f.id==='F1260'));
  assert(!live.people.some(p=>p.id==='I48571016606'));
  assert.deepEqual(live.families.find(f=>f.id===acadianBrothers).children,['I48571016610','I48570997589']);
  assert(!live.relationships.some(r=>r.type==='parent'&&r.familyId===acadianBrothers));
  assert(live.people.find(p=>p.id==='I48571016610').rawGedcom.saved_records.some(r=>r.url.includes('werelate.org')));

  assert.equal(live.families.find(f=>f.id==='F1909').wife,'I40538615353');
  assert(live.people.find(p=>p.id==='I40538615353').rawGedcom.saved_records.some(r=>r.url.includes('Poirier-1087')));
  const josephte=live.people.find(p=>p.id===dumesnilChild);
  assert(josephte.rawGedcom.saved_records.some(r=>r.url.includes('pid=79556')));
  assert(live.relationships.some(r=>r.type==='parent'&&r.familyId===firstDumesnil&&[r.from,r.to].includes(dumesnilChild)));
  serve=broken;
  assert.equal((await loadFamily()).families.find(f=>f.id==='F226').husb,updatedId);
} finally {globalThis.fetch=oldFetch;delete globalThis.window;delete globalThis.document;}
console.log('Released genealogy is verified against the archived baseline, isolates reviewed historical people, and preserves the old site on mismatch.');

assert.equal(after.individuals.get('I350036436401').birth.date,'ABT 1580');
assert(!after.individuals.get('I350036436401').rawLines.includes('2 DATE 1570'));
assert.equal(after.individuals.get('I350036436526').death.date,'AFT 4 MAY 1602');
assert.equal(after.individuals.get('I350036528032').birth.date,'25 MAY 1629');
assert.equal(after.individuals.get('I350036528032').death.date,'31 JUL 1697');
assert.equal(after.families.get('F_LAA_IHERING_CHRISTIAN').children.length,5);
assert.deepEqual(after.families.get('F_LAA_IHERING_FATHER_ONLY').children,['I_LAA_IHERING_ELSA']);
assert(!after.families.get('F_LAA_IHERING_FATHER_ONLY').wife);

assert.equal(after.individuals.get('I350039331800').birth.date,'ABT 714');
assert.equal(after.individuals.get('I350039331800').death.date,'24 SEP 768');
assert(!after.individuals.get('I350039331800').rawLines.includes('2 DATE 2 April 0742'));
assert(!after.individuals.has('I350039396149'));
assert(!after.families.has('F1379'));
assert.equal(after.families.get('F1378').children.length,6);
for(const id of ['O1157','O24','O90']) assert(after.individuals.get('I350039331800').rawLines.includes('1 OBJE @'+id+'@'));
assert.equal(after.individuals.get('I350039331543').birth.date,'BET 747 AND 748');
assert.equal(after.individuals.get('I350039331543').death.place,'Aachen, Germany');
assert.equal(after.individuals.get('I350039832568').death.date,'4 DEC 771');
