import assert from 'node:assert/strict';
import { buildHistoricalFamily } from '../src/historical-family.js';
import { extractGedcomAuthoringViews, projectReviewedHistoricalGraph, projectApprovedFamilyPayload, buildReviewedFamilyRelease } from '../tools/gedcom-authoring.mjs';
import { mergePrivateFamily } from '../src/private-family.js';
import { extractSavedRecords } from '../src/gedcom.js';

const views = extractGedcomAuthoringViews(`0 HEAD
0 @I1@ INDI
1 NAME Historical /Parent/
1 BIRT
2 DATE 1658
1 FAMS @F1@
0 @I2@ INDI
1 NAME Second /Parent/
1 FAMS @F1@
0 @I3@ INDI
1 NAME Historical /Child/
1 FAMC @F1@
1 _LAA_ALIAS @I90@
0 @I_LAA_PRIVATE_4@ INDI
1 NAME Private child
1 _LAA_PRIVATE Y
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
1 CHIL @I_LAA_PRIVATE_4@
2 _LAA_PRIVATE Y
2 _LAA_PEDIGREE unspecified
0 TRLR
`);
const ids = ['I1','I2','I3'];
const graph = projectReviewedHistoricalGraph(views,ids);
graph.people[0].rawLines = ['not part of transport'];
const links = [{id:'I3',records:[{kind:'Marriage',title:'Parish act',url:'https://example.com/act',detail:'Do not render'}]}];
const out = buildHistoricalFamily(graph,'I3',links);
assert.equal(out.people.find(p=>p.role==='root').id,'I3');
assert.equal(out.people.find(p=>p.id==='I1').directAncestorDepth,1);
assert.equal(out.metadata.expectedPeople,3);
assert.equal(out.families[0].sourceChildCount,1);
assert.equal(extractSavedRecords(out.people[2].rawGedcom)[0].url,'https://example.com/act');
assert.deepEqual(out.aliases,[['I90','I3']]);
assert.doesNotMatch(JSON.stringify(out),/not part of transport|Do not render|I_LAA_PRIVATE_/);
const approved = projectApprovedFamilyPayload(views,ids);
assert.equal(mergePrivateFamily(out,approved).families[0].sourceChildCount,2);
assert.throws(()=>buildHistoricalFamily(graph,'I_LAA_PRIVATE_4'),/Invalid/);
assert.throws(()=>buildHistoricalFamily(graph,'I3',[{id:'I_LAA_PRIVATE_4',records:[]}]),/Invalid/);
assert.throws(()=>buildHistoricalFamily({...graph,relationships:graph.relationships.slice(0,-1)},'I3'),/Invalid/);
assert.throws(()=>buildHistoricalFamily({...graph,aliases:[['I1','I3']]},'I3'),/Invalid/);
assert.throws(()=>buildHistoricalFamily(graph,'I3',[{id:'I3',records:[{kind:'record',title:'Bad',url:'javascript:bad'}]}]),/Invalid/);
console.log('Historical projection starts without a living root and merges only the separate approved overlay.');

const release = buildReviewedFamilyRelease(views,{reviewedIds:ids.values(),focusId:'I3'});
const payload = JSON.parse(JSON.stringify(release.publicFeed));
const rendered = buildHistoricalFamily(payload.graph,payload.focusId,payload.citations);
assert.doesNotMatch(JSON.stringify(payload), /Private child|I_LAA_PRIVATE_/);
assert.equal(mergePrivateFamily(rendered,release.approvedFamily).people.length,4);
assert.throws(()=>buildReviewedFamilyRelease(views,{reviewedIds:ids,focusId:'I_LAA_PRIVATE_4'}),/Invalid/);

const pairedUrl = 'https://example.com/act';
const withLocator = detail => [{id:'I3',records:[{kind:'Marriage',title:'Parish act',url:pairedUrl,reviewedDetail:detail}]}];
const locator = 'Parish p. 27 (' + pairedUrl + ').';
assert.equal(buildHistoricalFamily(graph,'I3',withLocator(locator)).people.find(p=>p.id==='I3').rawGedcom.saved_records[0].detail,locator);
for(const fail of ['Another https://example.com/private', pairedUrl + '?token=abc',
  pairedUrl + ' and https://example.com/private', pairedUrl + '/more', 'http://example.com/act',
  'www.example.com/act', 'mailto:someone@example.com', '<b>' + pairedUrl + '</b>']) {
  assert.throws(()=>buildHistoricalFamily(graph,'I3',withLocator(fail)),/Invalid/);
}
