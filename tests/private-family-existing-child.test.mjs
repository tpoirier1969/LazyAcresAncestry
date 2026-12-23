import assert from 'node:assert/strict';
import {addAuthorizedPrivateFamily, mergePrivateFamily} from '../src/private-family.js';
import {extractGedcomAuthoringViews,projectReviewedHistoricalGraph,projectApprovedFamilyPayload} from '../tools/gedcom-authoring.mjs';

const mother='I_LAA_PRIVATE_TEST_MOTHER', family='F100';
const fixture=`0 HEAD
0 @I1@ INDI
1 NAME Synthetic /Father/
1 SEX M
1 DEAT
2 DATE 1999
1 FAMS @F100@
0 @I2@ INDI
1 NAME Synthetic /Child One/
1 FAMC @F100@
2 PEDI birth
2 NOTE Private reciprocal detail
1 FAMS @F101@
0 @I3@ INDI
1 NAME Synthetic /Child Two/
1 FAMC @F100@
2 PEDI birth
0 @I4@ INDI
1 NAME Synthetic /Spouse/
1 FAMS @F101@
0 @I5@ INDI
1 NAME Synthetic /Grandchild/
1 FAMC @F101@
0 @${mother}@ INDI
1 NAME Synthetic Private Mother
1 SEX F
1 _LAA_PRIVATE Y
1 FAMS @F100@
0 @F100@ FAM
1 HUSB @I1@
1 WIFE @${mother}@
2 _LAA_PRIVATE_MOTHER Y
2 NOTE Private maternal detail
1 MARR
2 DATE 1952
2 NOTE https://fixture.invalid/private-citation
1 CHIL @I2@
1 CHIL @I3@
1 _LAA_PRIVATE_PROVENANCE https://fixture.invalid/private-source
0 @F101@ FAM
1 HUSB @I2@
1 WIFE @I4@
1 CHIL @I5@
0 TRLR
`;
const visible=['I1','I2','I3','I4','I5'];
const views=extractGedcomAuthoringViews(fixture);
const archive=projectReviewedHistoricalGraph(views,visible);
const payload=projectApprovedFamilyPayload(views,visible);
assert.deepEqual(archive.families[0].children,['I2','I3']);
assert.equal(archive.families[0].wife,null);
assert.deepEqual(archive.families[0].marriage,{});
assert.doesNotMatch(JSON.stringify({archive,people:[...views.unmarked.individuals],families:[...views.unmarked.families]}),/LAA_PRIVATE|Private |fixture\.invalid/);
assert.doesNotMatch(JSON.stringify(payload),/fixture\.invalid|maternal detail|reciprocal detail/);
assert.throws(()=>extractGedcomAuthoringViews(fixture.replace('2 _LAA_PRIVATE_MOTHER Y\n','')),/protected marker escaped/);
assert.throws(()=>extractGedcomAuthoringViews(fixture.replace('2 PEDI birth','2 PEDI adopted')),/invalid protected mother household/);
assert.throws(()=>mergePrivateFamily(archive,payload),/not applied/);
const opts={allowExistingChildRelinks:true};
for(const edit of [
  p=>delete p.families[0].addPrivateMother,
  p=>p.families[0].addPrivateMother='true',
  p=>p.families[0].husb='I4',
  p=>p.families[0].children.pop(),
  p=>p.families[0].children[0].id='I5',
  p=>delete p.families[0].children[0].existingChild,
  p=>p.families[0].children[0].extra=true,
  p=>p.families[0].wife='I4',
  p=>p.families.push({id:'F_LAA_PRIVATE_TEST_CYCLE',wife:'I5',children:[{id:mother,pedigree:'birth'}]}),
]){
  const malformed=structuredClone(payload);
  edit(malformed);
  assert.throws(()=>mergePrivateFamily(archive,malformed,opts),/not applied/);
}
const competing=structuredClone(archive);
competing.relationships.push({type:'parent',from:'I4',to:'I3',familyId:'F101'});
assert.throws(()=>mergePrivateFamily(competing,payload,opts),/not applied/);
const original=structuredClone(archive);
const config={supabaseUrl:'https://fixture.invalid',supabasePublishableKey:'test'};
const denied={valid:()=>false,activate:()=>false};
assert.equal(await addAuthorizedPrivateFamily(archive,config,denied,()=>assert.fail('unauthenticated fetch')),archive);
const approved={token:'test-session',valid:()=>true,activate:()=>true};
const request=async (url,options)=>{
  assert.match(url.pathname,/private_family_graph$/);
  assert.equal(options.headers.Authorization,'Bearer test-session');
  assert.equal(options.cache,'no-store');
  return {ok:true,json:async()=>[{payload}]};
};
assert.equal(await addAuthorizedPrivateFamily(archive,config,{...approved,activate:()=>false},request),archive);
assert.equal(await addAuthorizedPrivateFamily(archive,config,approved,async()=>({ok:false})),archive);
const merged=await addAuthorizedPrivateFamily(archive,config,approved,request);
assert.equal(merged.privateFamilyAccess,true);
assert.equal(merged.people.find(p=>p.id==='I2'),archive.people[1]);
assert.equal(merged.people.find(p=>p.id===mother).privateRelative,true);
assert.deepEqual(merged.families[0],{...archive.families[0],wife:mother});
assert.equal(merged.families[1],archive.families[1]);
assert.deepEqual(merged.relationships.slice(0,archive.relationships.length),archive.relationships);
assert.deepEqual(merged.relationships.slice(archive.relationships.length),[
  ...['I2','I3'].map(to=>({type:'parent',from:mother,to,familyId:family,pedigree:'birth'})),
  {type:'spouse',from:'I1',to:mother,familyId:family},
]);
assert.deepEqual(archive,original);
