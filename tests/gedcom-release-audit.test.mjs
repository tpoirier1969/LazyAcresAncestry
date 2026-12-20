import assert from 'node:assert/strict';
import { buildReviewedFamilyRelease, extractGedcomAuthoringViews } from '../tools/gedcom-authoring.mjs';
import { auditGedcomRelease, auditGedcomReleaseDependencies } from '../tools/gedcom-release-audit.mjs';
import { buildHistoricalFamily } from '../src/historical-family.js';
import { mergePrivateFamily } from '../src/private-family.js';

const views = extractGedcomAuthoringViews(`0 HEAD
0 @I1@ INDI
1 NAME Ancestor One
1 FAMS @F1@
1 _LAA_ALIAS @I90@
0 @I2@ INDI
1 NAME Ancestor Two
1 FAMS @F1@
0 @I3@ INDI
1 NAME Historical Child
1 FAMC @F1@
0 @I4@ INDI
1 NAME Unreviewed
0 @I_LAA_PRIVATE_5@ INDI
1 NAME Protected Child
1 _LAA_PRIVATE Y
1 FAMC @F1@
2 PEDI birth
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
1 CHIL @I_LAA_PRIVATE_5@
2 _LAA_PRIVATE Y
2 _LAA_PEDIGREE birth
0 TRLR
`);
const {publicFeed: f, approvedFamily: authorized} = buildReviewedFamilyRelease(views, {
  reviewedIds:['I1','I2','I3'], focusId:'I1',
});
const publicRuntime = buildHistoricalFamily(f.graph,f.focusId,f.citations);
const runtime = mergePrivateFamily(publicRuntime,authorized,{allowReviewedAnchors:true});
const options = {withheldIds:['I4'],publicRuntime};
const clean = auditGedcomRelease(views,runtime,options);
assert.ok(Object.values(clean).every(rows=>!rows.length));

assert.deepEqual(auditGedcomRelease(views,runtime).unexpectedOmissions,['I4']);
assert.deepEqual(auditGedcomRelease(views,{...runtime,aliases:[]},options).missingAliases,[['I90','I1']]);
const e = runtime.relationships.find(e=>e.to==="I_LAA_PRIVATE_5");
const withMissingParent = {...runtime,relationships:runtime.relationships.filter(x=>x!==e)};
assert.equal(auditGedcomRelease(views,withMissingParent, options).missingRelationships.length,1);
const altered = {...runtime,relationships:runtime.relationships.map(x=>x===e ? {...x,type:'alternate-parent'} : x)};
const mismatch = auditGedcomRelease(views,altered,options);
assert.equal(mismatch.missingRelationships.length,1);
assert.equal(mismatch.unexpectedRelationships.length,1);
assert.ok(auditGedcomRelease(views,runtime,{...options,publicRuntime:runtime}).exposedProtectedGraph.length >= 3);
assert.deepEqual(auditGedcomRelease(views,publicRuntime,{withheldIds:['I4','I_LAA_PRIVATE_5']}).invalidDispositions,['I_LAA_PRIVATE_5']);

const cite = {kind:'Birth',title:'Parish register',url:'https://example.org/records/3',detail:'image 12'};
const oldDependencies = {people:[
  {id:'I1',photo:'portraits/one.png',rawGedcom:{saved_records:[cite,cite]}},
  {id:'I2',historicalPortrait:{url:'https://example.org/portraits/2',focalCrop:[.1,.2,.3,.4]}},
  {id:'I3',photo:'portraits/three.png'},
  {id:'I90',photo:'portraits/one.png'},
  {id:'I4'},
]};
const nextDependencies = {people:[
  {id:'I1',photo:'portraits/one.png',rawGedcom:{saved_records:[{...cite,detail:undefined}]}},
  {id:'I2',historicalPortrait:{url:'https://example.org/portraits/2'}},
],aliases:[['I90','I1']]};
const deps = auditGedcomReleaseDependencies(oldDependencies,nextDependencies);
assert.deepEqual(deps.absentPeopleWithDependencies,['I3']);
assert.deepEqual(deps.missingPortraits,[]);
assert.deepEqual(deps.missingPortraitCrops,['I2']);
assert.equal(deps.missingRecordDetails.length,1);
assert.deepEqual(deps.missingRecordLinks,[]);
const changedDependencies = {people:[{id:'I1'}],aliases:[['I90','I1']]};
const missing = auditGedcomReleaseDependencies(oldDependencies,changedDependencies);
assert.deepEqual(missing.missingPortraits,[['I1','portraits/one.png'],['I90','portraits/one.png']]);
assert.equal(missing.missingRecordLinks.length,1);
assert.ok(Object.values(auditGedcomReleaseDependencies(oldDependencies,oldDependencies)).every(rows=>!rows.length));

const distinctionsBefore = {people:[
  {id:'I7',rawGedcom:{alternate_names:['Anne Roche','Anne Roche']},recordedSurnames:['Roche'],militaryRole:'Soldier',
   atlanticSettlement:{birthPlace:'France',settlementPlace:'Québec',evidence:'register'}},
  {id:'I8',clergyRole:'Priest'},
]};
const aliasTarget = {id:'I70',militaryRole:'Officer',
  atlanticSettlement:{settlementPlace:'Québec',evidence:'register',birthPlace:'France'}};
const distinctionsAfter = {people:[aliasTarget],aliases:[['I7','I70']]};
const changes = auditGedcomReleaseDependencies(distinctionsBefore,distinctionsAfter);
assert.deepEqual(changes.absentPeopleWithDependencies,['I8']);
assert.deepEqual(changes.missingAlternateNames,[['I7','Anne Roche']]);
assert.deepEqual(changes.missingRecordedSurnames,[['I7','Roche']]);
assert.deepEqual(changes.changedHistoricalBadges,[['I7','militaryRole']]);
assert.ok(Object.values(auditGedcomReleaseDependencies(distinctionsBefore,distinctionsBefore)).every(rows=>!rows.length));
