import assert from 'node:assert/strict';
import { buildHistoricalFamily } from "../src/historical-family.js";
import { extractGedcomAuthoringViews, projectReviewedHistoricalGraph, historicalRecordReviewKey, projectReviewedHistoricalRecords, projectApprovedFamilyPayload, historicalNameReviewKey, projectReviewedHistoricalNames, buildReviewedFamilyRelease, historicalBadgeReviewKey, historicalBadgeCandidates } from '../tools/gedcom-authoring.mjs';
import { savedRecordsForIndividual } from '../src/gedcom-family-parser.js';
import { addAuthorizedPrivateFamily, mergePrivateFamily } from '../src/private-family.js';

const fixture = `0 HEAD
0 @I1@ INDI
1 NAME Ada /Historical/
1 SEX F
1 BIRT
2 DATE 1815
1 _LAA_ALIAS @I99@
1 FAMS @F1@
1 FAMS @F_LAA_PRIVATE_2@
0 @I2@ INDI
1 NAME Errol /Historical/
1 SEX M
1 DEAT
2 DATE 1888
1 FAMS @F1@
0 @I_LAA_PRIVATE_3@ INDI
1 NAME Private child example
1 SEX U
1 _LAA_PRIVATE Y
1 FAMC @F1@
1 _LAA_PROVENANCE source only behind sign-in
0 @I_LAA_PRIVATE_4@ INDI
1 NAME Another private child
1 SEX U
1 _LAA_PRIVATE Y
1 FAMC @F_LAA_PRIVATE_2@
2 PEDI birth
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 CHIL @I_LAA_PRIVATE_3@
2 _LAA_PRIVATE Y
2 _LAA_PEDIGREE unspecified
0 @F_LAA_PRIVATE_2@ FAM
1 _LAA_PRIVATE Y
1 WIFE @I1@
1 CHIL @I_LAA_PRIVATE_4@
2 _LAA_PRIVATE Y
2 _LAA_PEDIGREE birth
1 _LAA_PRIVATE_PROVENANCE family source
0 @N_LAA_PRIVATE_RESEARCH_001@ NOTE tentative research only
1 _LAA_PRIVATE Y
1 _LAA_RESEARCH_SOURCE archival citation
0 TRLR
`;
const { unmarked, approved, aliases } = extractGedcomAuthoringViews(fixture);
assert.deepEqual([...unmarked.individuals.keys()], ['I1', 'I2']);
assert.deepEqual([...unmarked.families.keys()], ['F1']);
assert.deepEqual(unmarked.individuals.get('I1').fams, ['F1']);
assert.deepEqual(unmarked.families.get('F1').children, []);
assert.equal(unmarked.individuals.get('I1').birth.date, '1815');
assert.equal(unmarked.individuals.get('I1').death.date, undefined);
assert.equal(aliases.get('I99'), 'I1');
assert.deepEqual(approved.research, [{ basis: 'tentative research only', source: 'archival citation' }]);
assert.deepEqual(approved.families.map(f => f.children[0].pedigree), [null,'birth']);
const base = { people:[...unmarked.individuals.values()], families:[...unmarked.families.values()], relationships:unmarked.relationships };
const restored = mergePrivateFamily(base, approved);
assert.equal(restored.people.length,4);
assert(restored.relationships.some(r=>r.type==='parent'&&r.to==='I_LAA_PRIVATE_3'&&r.pedigree===null));
assert.throws(()=>extractGedcomAuthoringViews(fixture.replace('\n1 _LAA_PRIVATE Y\n1 FAMC @F1@','\n1 FAMC @F1@')), /namespace disagree/);
assert.throws(()=>extractGedcomAuthoringViews(fixture.replace('2 _LAA_PEDIGREE unspecified','2 _LAA_PEDIGREE invented')), /invalid protected pedigree/);
assert.throws(()=>extractGedcomAuthoringViews(fixture.replace('1 DEAT\n2 DATE 1888','1 NOTE references I_LAA_PRIVATE_3')), /escaped partition/);
assert.throws(()=>extractGedcomAuthoringViews(fixture.replace('1 HUSB @I2@','1 HUSB @I100@')), /invalid complete graph/);
console.log('GEDCOM authoring partition verified against synthetic mixed-visibility families.');

const withMarriage = fixture.replace('1 WIFE @I1@\n1 CHIL @I_LAA_PRIVATE_3@','1 WIFE @I1@\n1 MARR\n2 DATE 1836\n2 PLAC Private other spouse location\n1 CHIL @I_LAA_PRIVATE_3@');
const views = extractGedcomAuthoringViews(withMarriage);
const one = projectReviewedHistoricalGraph(views, ['I2']);
assert.deepEqual(one.people.map(p=>p.id), ['I2']);
assert.deepEqual(one.families, []);
assert.deepEqual(one.aliases, []);
assert(!JSON.stringify(one).includes('Private other spouse location'));
const both = projectReviewedHistoricalGraph(views, ['I2','I1']);
assert.deepEqual(both.families[0].children, []);
assert.deepEqual(both.aliases, [['I99','I1']]);
assert(!JSON.stringify(both).includes('I_LAA_PRIVATE'));
assert.throws(()=>projectReviewedHistoricalGraph(views,['I_LAA_PRIVATE_3']), /absent or protected/);
assert.throws(()=>projectReviewedHistoricalGraph(views,[]), /nothing reviewed/);
const three = withMarriage
  .replace('0 @I_LAA_PRIVATE_3@ INDI','0 @I5@ INDI\n1 NAME Historic child\n1 FAMC @F1@\n0 @I_LAA_PRIVATE_3@ INDI')
  .replace('1 CHIL @I_LAA_PRIVATE_3@','1 CHIL @I5@\n1 CHIL @I_LAA_PRIVATE_3@');
const fragment = projectReviewedHistoricalGraph(extractGedcomAuthoringViews(three),['I2','I5']);
assert.deepEqual(fragment.families, [{ id:'F1', husb:'I2', wife:null, children:['I5'], marriage:{} }]);
assert.deepEqual(fragment.relationships.map(e=>[e.from,e.to]), [['I2','I5']]);
assert.throws(()=>projectApprovedFamilyPayload(extractGedcomAuthoringViews(three),['I2','I5'],['I1']), /incomplete public family/);
assert(!JSON.stringify(fragment).includes('Private other spouse location'));

const withRecords = fixture.replace('1 _LAA_ALIAS @I99@', [
  '1 SOUR @S1@',
  '2 PAGE p. 3; unpublished household details',
  '1 SOUR @S2@',
  '1 _LAA_ALIAS @I99@',
].join('\n')).replace('0 TRLR', [
  '0 @S1@ SOUR',
  '1 TITL Registered parish burial',
  '1 WWW https://archives.novascotia.ca/acadian/archives/?ID=1419',
  '0 @S2@ SOUR',
  '1 TITL Citation not released',
  '1 WWW https://example.org/withheld',
  '0 TRLR',
].join('\n'));
const cited = extractGedcomAuthoringViews(withRecords);
const [record] = savedRecordsForIndividual(cited.unmarked.individuals.get('I1'), cited.unmarked.sources);
const key = historicalRecordReviewKey('I1', record);
assert.deepEqual(projectReviewedHistoricalRecords(cited, ['I1']), []);
const publishedRecords = projectReviewedHistoricalRecords(cited, ['I1'], [key]);
assert.deepEqual(publishedRecords, [{id:'I1',records:[{
  kind:'source',title:'Registered parish burial',url:'https://archives.novascotia.ca/acadian/archives/?ID=1419',
}]}]);
assert(!JSON.stringify(publishedRecords).includes('unpublished'));
assert(!JSON.stringify(publishedRecords).includes('withheld'));
assert.throws(()=>projectReviewedHistoricalRecords(cited,['I2'],[key]), /subject is withheld/);
assert.throws(()=>projectReviewedHistoricalRecords(cited,['I1'],[key,key]), /duplicate/);
const modifiedCitation = extractGedcomAuthoringViews(withRecords.replace('p. 3;', 'p. 4;'));
assert.throws(()=>projectReviewedHistoricalRecords(modifiedCitation,['I1'],[key]), /citation changed/);
// If the saved-record renderer resolves an HTTP archive, require HTTPS review instead.
const insecure = extractGedcomAuthoringViews(withRecords.replace('https://archives.novascotia.ca','http://example.org'));
const [plainHttp] = savedRecordsForIndividual(insecure.unmarked.individuals.get('I1'), insecure.unmarked.sources);
assert.equal(plainHttp.url, '');
assert.throws(()=>projectReviewedHistoricalRecords(insecure,['I1'],[key]), /citation changed/);

const shortLocator = extractGedcomAuthoringViews(withRecords.replace('p. 3; unpublished household details', 'Burials, p. 3'));
const [shortRecord] = savedRecordsForIndividual(shortLocator.unmarked.individuals.get('I1'), shortLocator.unmarked.sources);
const shortKey = historicalRecordReviewKey('I1', shortRecord);
const releaseWithDetail = buildReviewedFamilyRelease(shortLocator, {
  reviewedIds: ['I1', 'I2'], focusId: 'I1', approvedKeys: [shortKey], approvedDetailKeys: [shortKey],
});
assert.equal(releaseWithDetail.publicFeed.citations[0].records[0].reviewedDetail, shortRecord.detail);
assert(!JSON.stringify(releaseWithDetail).includes(shortKey));
assert.throws(() => projectReviewedHistoricalRecords(shortLocator, ['I1'], [], [shortKey]), /detail approvals/);
assert.throws(() => projectReviewedHistoricalRecords(shortLocator, ['I1'], [shortKey], [shortKey, shortKey]), /detail approvals/);
assert.throws(() => projectReviewedHistoricalRecords(modifiedCitation, ['I1'], [shortKey], [shortKey]), /citation changed/);
// The legacy renderer already shows reviewed plain-text locators longer than
// 240 characters. Preserve the exact text without approving unreviewed notes.
const fullLocator = extractGedcomAuthoringViews(withRecords.replace('p. 3; unpublished household details', 'X'.repeat(740)));
const [fullRecord] = savedRecordsForIndividual(fullLocator.unmarked.individuals.get('I1'), fullLocator.unmarked.sources);
const fullKey = historicalRecordReviewKey('I1', fullRecord);
const fullRelease = buildReviewedFamilyRelease(fullLocator, {
  reviewedIds: ['I1', 'I2'], focusId: 'I1', approvedKeys: [fullKey], approvedDetailKeys: [fullKey],
});
assert.equal(fullRelease.publicFeed.citations[0].records[0].reviewedDetail, fullRecord.detail);
assert(!('reviewedDetail' in projectReviewedHistoricalRecords(fullLocator, ['I1'], [fullKey])[0].records[0]));
// The exact independently reviewed destination may already be written
// into a public source note. Preserve it as text, not a second link.
const pairedDetail = 'Burials, p. 3; https://archives.novascotia.ca/acadian/archives/?ID=1419';
const withPairedLocator = extractGedcomAuthoringViews(withRecords.replace('p. 3; unpublished household details', pairedDetail));
const [pairedRecord] = savedRecordsForIndividual(withPairedLocator.unmarked.individuals.get('I1'), withPairedLocator.unmarked.sources);
const pairedKey = historicalRecordReviewKey('I1', pairedRecord);
const pairedEntry = projectReviewedHistoricalRecords(withPairedLocator, ['I1'], [pairedKey], [pairedKey]);
assert.equal(pairedEntry[0].records[0].reviewedDetail, pairedRecord.detail);
assert(pairedEntry[0].records[0].reviewedDetail.includes(pairedRecord.url));
for (const unsafe of ['Locator <img>', 'Note https://example.org/private', 'Note mailto:owner@example.org']) {
  const badLocator = extractGedcomAuthoringViews(withRecords.replace('p. 3; unpublished household details', unsafe));
  const [badRecord] = savedRecordsForIndividual(badLocator.unmarked.individuals.get('I1'), badLocator.unmarked.sources);
  const badKey = historicalRecordReviewKey('I1', badRecord);
  assert.throws(() => projectReviewedHistoricalRecords(badLocator, ['I1'], [badKey], [badKey]), /invalid reviewed citation detail/);
}
const longLocator = extractGedcomAuthoringViews(withRecords.replace('p. 3; unpublished household details', 'X'.repeat(801)));
const [longRecord] = savedRecordsForIndividual(longLocator.unmarked.individuals.get('I1'), longLocator.unmarked.sources);
const longKey = historicalRecordReviewKey('I1', longRecord);
assert.throws(() => projectReviewedHistoricalRecords(longLocator, ['I1'], [longKey], [longKey]), /invalid reviewed citation detail/);

const authorized = projectApprovedFamilyPayload(extractGedcomAuthoringViews(fixture), ['I1', 'I2']);
assert.deepEqual(authorized.people.map(p => Object.keys(p).sort()), [
  ['id','name','sex'], ['id','name','sex'],
]);
assert.deepEqual(authorized.families.map(f => f.children[0].pedigree), [null, 'birth']);
assert.doesNotMatch(JSON.stringify(authorized), /provenance|archival citation|family source|behind sign-in|research/i);
assert.throws(() => projectApprovedFamilyPayload(extractGedcomAuthoringViews(fixture), ['I1']), /incompatible with the reviewed public graph/);
const publicOnly = extractGedcomAuthoringViews('0 HEAD\n0 @I1@ INDI\n1 NAME Historical /Example/\n0 TRLR\n');
assert.deepEqual(projectApprovedFamilyPayload(publicOnly, ['I1']), { people: [], families: [] });

const restricted = extractGedcomAuthoringViews(withMarriage);
const anonymous = projectReviewedHistoricalGraph(restricted, ['I1']);
const signedInOnly = projectApprovedFamilyPayload(restricted, ['I1'], ['I2']);
assert.deepEqual(signedInOnly.people.find(p=>p.id==='I2'),
  {id:'I2', name:'Errol Historical', sex:'M', reviewedAnchor:true});
assert(!JSON.stringify(anonymous).includes('Errol'));
assert(!JSON.stringify(signedInOnly).includes('Private other spouse location'));
assert.throws(()=>mergePrivateFamily(anonymous,signedInOnly), /not applied/);
const joined = mergePrivateFamily(anonymous,signedInOnly,{allowReviewedAnchors:true});
assert.equal(joined.people.find(p=>p.id==='I2').privateRelative,true);
assert(joined.relationships.some(r=>r.from==='I2' && r.to==='I_LAA_PRIVATE_3' && r.familyId==='F1'));
assert.equal(anonymous.people.length,1);
assert.throws(()=>projectApprovedFamilyPayload(restricted,['I1'],['I4']), /not used/);
assert.throws(()=>projectApprovedFamilyPayload(restricted,['I1','I2'],['I2']), /invalid/);
assert.throws(()=>mergePrivateFamily({...anonymous,aliases:[['I2','I1']]},signedInOnly,{allowReviewedAnchors:true}), /not applied/);

const nameViews = extractGedcomAuthoringViews(fixture.replace('1 NAME Ada /Historical/',
  '1 NAME Ada /Historical/\n1 NAME Ada /Another/\n1 NAME Unreviewed /Withheld/'));
const nameKeys = [
  historicalNameReviewKey('I1', 'alternateNames', 'Ada Another'),
  historicalNameReviewKey('I1', 'surnames', 'Another'),
];
const named = buildReviewedFamilyRelease(nameViews, {reviewedIds:['I1','I2'],focusId:'I1',approvedNameKeys:nameKeys});
const shownAda = buildHistoricalFamily(named.publicFeed.graph, 'I1').people.find(p=>p.id==='I1');
assert.deepEqual(shownAda.rawGedcom.alternate_names, ['Ada Another']);
assert.deepEqual(shownAda.recordedSurnames, ['Another']);
assert.doesNotMatch(JSON.stringify(named.publicFeed), /Unreviewed|Withheld/);
assert(!buildReviewedFamilyRelease(nameViews,{reviewedIds:['I1','I2'],focusId:'I1'}).publicFeed.graph.names);
assert.throws(()=>projectReviewedHistoricalNames(nameViews,['I2'],nameKeys), /withheld/);
assert.throws(()=>projectReviewedHistoricalNames(nameViews,['I1'],[nameKeys[0],nameKeys[0]]), /invalid/);
assert.throws(()=>buildHistoricalFamily({...named.publicFeed.graph,names:[{id:'I999',surnames:['Another']}]},'I1'), /Invalid/);
assert.throws(()=>buildHistoricalFamily({...named.publicFeed.graph,names:[{id:'I1',surnames:['Another'],note:'Raw'}]},'I1'), /Invalid/);

const badgeFixture = extractGedcomAuthoringViews(fixture
  .replace('1 NAME Ada /Historical/', '1 NAME Ada /Historical/\n1 TITL Countess of Example\n1 OCCU Priest\n1 _MILT Army veteran\n1 RESI\n2 PLAC Boston, Massachusetts')
  .replace('2 DATE 1815', '2 DATE 1815\n2 PLAC Rouen, France')
  .replace('1 NAME Errol /Historical/', '1 NAME Errol /Historical/\n1 TITL King of Withheld'));
const candidates = historicalBadgeCandidates(badgeFixture.unmarked.individuals.get('I1'));
assert.deepEqual(Object.keys(candidates).sort(), ['atlanticSettlement','clergyRole','militaryRole','nobleTitle']);
const badgeKeys = Object.entries(candidates).map(([k,v])=>historicalBadgeReviewKey('I1',k,v));
const marked = buildReviewedFamilyRelease(badgeFixture,{reviewedIds:['I1','I2'],focusId:'I1',approvedBadgeKeys:badgeKeys});
const decorated = buildHistoricalFamily(marked.publicFeed.graph,'I1');
for(const [key,v] of Object.entries(candidates)) assert.deepEqual(decorated.people.find(p=>p.id==='I1')[key],v);
assert.doesNotMatch(JSON.stringify(marked.publicFeed), /King of Withheld|rawLines/);
assert.throws(()=>buildReviewedFamilyRelease(badgeFixture,{reviewedIds:['I1','I2'],focusId:'I1',
  approvedBadgeKeys:[historicalBadgeReviewKey('I1','militaryRole','Army officer')]}),/changed/);
assert.throws(()=>buildHistoricalFamily({...marked.publicFeed.graph,badges:[
  {id:'I1',militaryRole:'',atlanticSettlement:{birthPlace:'Rouen, France'}}]},'I1'),/Invalid/);

const hypothesisFixture = extractGedcomAuthoringViews(`0 HEAD
0 @I350156877220@ INDI
1 NAME Branch /Root/
1 FAMS @F1@
0 @I350156877103@ INDI
1 NAME Bridge /Child/
1 FAMC @F1@
0 @F1@ FAM
1 WIFE @I350156877220@
1 CHIL @I350156877103@
0 TRLR
`);
const hypothesis = buildReviewedFamilyRelease(hypothesisFixture,
  {reviewedIds:['I350156877220'],focusId:'I350156877220'});
assert.deepEqual(hypothesis.publicFeed.graph.researchIds,['I350156877220']);
assert.equal(buildHistoricalFamily(hypothesis.publicFeed.graph,'I350156877220').people[0].ancestryResearch.status,'historical-hypothesis');
assert.throws(()=>buildHistoricalFamily({...hypothesis.publicFeed.graph,researchIds:['I350156877103']},'I350156877220'),/Invalid/);

// Both parents of the legacy family are absent from the public graph.
// A private spouse link connects its child to a reviewed public person.
// Also restore the same reviewed parent in a namespaced family.
const bridgeSource = fixture
  .replace('1 FAMC @F1@\n1 _LAA_PROVENANCE', '1 FAMC @F1@\n1 FAMS @F_LAA_PRIVATE_BRIDGE@\n1 _LAA_PROVENANCE')
  .replace('1 FAMS @F_LAA_PRIVATE_2@\n0 @I2@', '1 FAMS @F_LAA_PRIVATE_2@\n1 BIRT\n2 DATE 1819\n0 @I2@')
  .replace('0 @N_LAA_PRIVATE_RESEARCH_001@', `0 @I5@ INDI
1 NAME Public /Bridge/
1 FAMS @F_LAA_PRIVATE_BRIDGE@
0 @F_LAA_PRIVATE_BRIDGE@ FAM
1 _LAA_PRIVATE Y
1 HUSB @I5@
1 WIFE @I_LAA_PRIVATE_3@
0 @N_LAA_PRIVATE_RESEARCH_001@`);
const bridgeViews = extractGedcomAuthoringViews(bridgeSource);
const bridgePublic = projectReviewedHistoricalGraph(bridgeViews, ['I5']);
const bridgePrivate = projectApprovedFamilyPayload(bridgeViews, ['I5'], ['I1','I2']);
assert.deepEqual(bridgePrivate.families.filter(f=>f.reviewedAnchor).map(f=>[f.id,f.husb,f.wife]),
  [['F1','I2','I1'],['F_LAA_PRIVATE_2',undefined,'I1']]);
assert(!JSON.stringify(bridgePublic).includes('I_LAA_PRIVATE'));
assert(!JSON.stringify(bridgePrivate).includes('1819'));
assert.throws(()=>projectApprovedFamilyPayload(bridgeViews,['I5'],['I1']), /incompatible/);
assert.throws(()=>mergePrivateFamily(bridgePublic,bridgePrivate), /not applied/);
const bridgeGraph = mergePrivateFamily(bridgePublic,bridgePrivate,{allowReviewedAnchors:true});
assert.equal(bridgeGraph.people.length,5);
assert.deepEqual(bridgeGraph.families.find(f=>f.id==='F1').children,['I_LAA_PRIVATE_3']);
assert.deepEqual(bridgeGraph.families.find(f=>f.id==='F_LAA_PRIVATE_2').children,['I_LAA_PRIVATE_4']);
function checkRejectedBridge(edit) {
  const candidate = structuredClone(bridgePrivate);
  edit(candidate);
  assert.throws(()=>mergePrivateFamily(bridgePublic,candidate,{allowReviewedAnchors:true}), /not applied/);
}
checkRejectedBridge(p=>p.families=p.families.filter(f=>f.id!=='F_LAA_PRIVATE_BRIDGE'));
checkRejectedBridge(p=>p.families.find(f=>f.id==='F1').wife='I_LAA_PRIVATE_4');
checkRejectedBridge(p=>p.families.find(f=>f.id==='F1').marriage={date:'1841'});
checkRejectedBridge(p=>p.people.find(x=>x.id==='I2').death={date:'1888'});
checkRejectedBridge(p=>p.families.find(f=>f.id==='F_LAA_PRIVATE_2').reviewedAnchor=false);
checkRejectedBridge(p=>p.families.push({id:'F_LAA_PRIVATE_FORGED',husb:'I2',wife:'I5',children:[],reviewedAnchor:true}));
const runtimeBridgePublic = {...bridgePublic, metadata:{historicalFocusId:'I5'}};
const bridgeConfig = {supabaseUrl:'https://example.invalid',supabasePublishableKey:'fixture',useReviewedHistoricalTree:true};
const bridgeSession = {token:'fixture-token',valid:()=>true,activate:()=>true};
const fixtureResponse = async (_url,request) => {
  assert.equal(request.cache,'no-store');
  assert.equal(request.headers.Authorization,'Bearer fixture-token');
  return {ok:true,json:async()=>[{payload:bridgePrivate}]};
};
assert.equal(await addAuthorizedPrivateFamily(runtimeBridgePublic,bridgeConfig,{...bridgeSession,token:null},
  async()=>{assert.fail('unsigned viewer fetched private data');}), runtimeBridgePublic);
assert.equal(await addAuthorizedPrivateFamily(runtimeBridgePublic,bridgeConfig,bridgeSession,async()=>({ok:false})),runtimeBridgePublic);
assert.equal(await addAuthorizedPrivateFamily(runtimeBridgePublic,{...bridgeConfig,useReviewedHistoricalTree:false},bridgeSession,fixtureResponse),
  runtimeBridgePublic);
assert.equal(await addAuthorizedPrivateFamily(runtimeBridgePublic,bridgeConfig,{...bridgeSession,activate:()=>false},fixtureResponse),
  runtimeBridgePublic);
assert.equal((await addAuthorizedPrivateFamily(runtimeBridgePublic,bridgeConfig,bridgeSession,fixtureResponse)).people.length,5);
const namespacedViews = extractGedcomAuthoringViews(bridgeSource.replaceAll('@I2@','@I_LAA_SYNTHETIC_ANCHOR@'));
const namespacedOverlay = projectApprovedFamilyPayload(namespacedViews,['I5'],['I1','I_LAA_SYNTHETIC_ANCHOR']);
assert.equal(mergePrivateFamily(bridgePublic,namespacedOverlay,{allowReviewedAnchors:true}).people.length,5);
assert.throws(()=>projectApprovedFamilyPayload(namespacedViews,['I5'],['I1','I_LAA_PRIVATE_3']), /invalid/);
