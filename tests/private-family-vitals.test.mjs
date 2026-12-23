import assert from 'node:assert/strict';
import { addAuthorizedPrivateFamily, mergePrivateFamily } from '../src/private-family.js';
import { extractGedcomAuthoringViews, projectApprovedFamilyPayload, projectReviewedHistoricalGraph } from '../tools/gedcom-authoring.mjs';

const deceased='I_LAA_PRIVATE_VITALS_TEST_1', existing='I_LAA_PRIVATE_VITALS_TEST_2';
const marker='1 _LAA_PRIVATE_VERIFIED_DECEASED Y\n';
const source='1 _LAA_PROVENANCE Offline test certificate\n';
const master=`0 HEAD
0 @I1@ INDI
1 NAME Synthetic /Anchor/
1 FAMS @F1@
0 @I2@ INDI
1 NAME Synthetic /Public Child/
1 FAMC @F1@
0 @${deceased}@ INDI
1 NAME Synthetic /Deceased/
1 _LAA_PRIVATE Y
${marker}${source}1 BIRT
2 DATE 02 feb 1940
2 PLAC Québec, Canada
1 DEAT
2 DATE 29 FEB 2020
1 MILI United States Marine Corps veteran
1 MILI Private military source: https://fixture.invalid/only
1 FAMC @F1@
0 @${existing}@ INDI
1 NAME Synthetic /Unreviewed/
1 _LAA_PRIVATE Y
1 BIRT
2 DATE 2 FEB 1941
1 DEAT
2 DATE 29 FEB 2020
1 MILI United States Marine Corps veteran
1 MILI Private military source: https://fixture.invalid/only
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I1@
1 CHIL @I2@
1 CHIL @${deceased}@
2 _LAA_PRIVATE Y
2 _LAA_PEDIGREE unspecified
1 CHIL @${existing}@
2 _LAA_PRIVATE Y
2 _LAA_PEDIGREE unspecified
0 TRLR
`;
const ids=['I1','I2'];
const views=extractGedcomAuthoringViews(master);
assert.doesNotMatch(JSON.stringify([...views.unmarked.individuals]),/Deceased|Unreviewed|2020|Québec|certificate|Marine Corps/);
const base=projectReviewedHistoricalGraph(views,ids);
const payload=projectApprovedFamilyPayload(views,ids);
assert.deepEqual(payload.people[0],{id:deceased,name:'Synthetic Deceased',sex:'U',verifiedDeceased:true,
  birth:{date:'2 FEB 1940',place:'Québec, Canada'},death:{date:'29 FEB 2020'},militaryRole:'U.S. Marine Corps veteran'});
assert.deepEqual(payload.people[1],{id:existing,name:'Synthetic Unreviewed',sex:'U'});
assert.doesNotMatch(JSON.stringify(payload),/certificate|Provenance|fixture\.invalid/);
const config={supabaseUrl:'https://fixture.invalid',supabasePublishableKey:'fixture'};
const response=async()=>({ok:true,json:async()=>[{payload}]});
const session={token:'synthetic',valid:()=>true,activate:()=>true};
assert.equal(await addAuthorizedPrivateFamily(base,config,{valid:()=>false},()=>assert.fail()),base);
const result=await addAuthorizedPrivateFamily(base,config,session,response);
const deceasedCard=result.people.find(person=>person.id===deceased);
assert.equal(deceasedCard.living,false);
assert.equal(deceasedCard.privateRelative,true);
assert.deepEqual(deceasedCard.death,{date:'29 FEB 2020'});
const existingCard=result.people.find(person=>person.id===existing);
assert.equal(deceasedCard.militaryRole,'U.S. Marine Corps veteran');
assert.equal(existingCard.living,true);
assert.equal(existingCard.militaryRole,undefined);
assert.deepEqual(existingCard.birth,{});
assert.deepEqual(existingCard.death,{});
for (const change of [
  p=>p.verifiedDeceased='true', p=>delete p.death, p=>p.death.date='29 FEB 2019',
  p=>p.birth.date='2 FEB 2030', p=>p.death.date='ABT 2020', p=>p.death.date='2 FEB 2999',
  p=>p.militaryRole='U.S. Marine Corps veteran; private source', p=>p.death.source='internal', p=>p.death.place='https://fixture.invalid', p=>p.birth.date='2 FEB 2021',
]) {
  const invalid=structuredClone(payload);
  change(invalid.people[0]);
  assert.throws(()=>mergePrivateFamily(base,invalid),/not applied/);
}
assert.throws(()=>extractGedcomAuthoringViews(master.replace(source,'')),/lacks provenance/);
assert.throws(()=>extractGedcomAuthoringViews(master.replace('29 FEB 2020','31 FEB 2020')),/invalid verified private vital/);
assert.throws(()=>extractGedcomAuthoringViews(master.replace('1 DEAT\n','1 DEAT\n2 DATE 1 JAN 2019\n')),/ambiguous verified private vital/);
