import assert from 'node:assert/strict';
import { buildReviewedFamilyRelease, extractGedcomAuthoringViews } from '../tools/gedcom-authoring.mjs';
import { auditGedcomRelease } from '../tools/gedcom-release-audit.mjs';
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
