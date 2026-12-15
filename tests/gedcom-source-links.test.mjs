import assert from 'node:assert/strict';
import { ancestryRecordUrlFromApid, parseGedcomFamilies, savedRecordsForIndividual } from '../src/gedcom-family-parser.js';

assert.equal(
  ancestryRecordUrlFromApid('1,7602::2771226'),
  'https://www.ancestry.com/discoveryui-content/view/2771226:7602',
  'Ancestry _APID values should resolve to the corresponding discovery record URL',
);
assert.equal(
  ancestryRecordUrlFromApid('7602::2771226'),
  'https://www.ancestry.com/discoveryui-content/view/2771226:7602',
  'APID parsing should also accept exports without the leading type/version prefix',
);
assert.equal(ancestryRecordUrlFromApid('not-an-apid'), '', 'unknown identifiers must not fabricate a record URL');

const individual = {
  citations: [
    {
      sourceId: 'S1',
      context: 'birth',
      page: 'Page 14',
      apids: ['1,7602::2771226'],
    },
  ],
};
const sources = new Map([
  ['S1', { title: 'Example Ancestry Collection', author: '', publisher: '' }],
]);
const records = savedRecordsForIndividual(individual, sources);
assert.equal(records.length, 1);
assert.equal(records[0].title, 'Example Ancestry Collection');
assert.equal(records[0].url, 'https://www.ancestry.com/discoveryui-content/view/2771226:7602');
assert.match(records[0].detail, /Ancestry record reference/);

console.log('Ancestry _APID saved records receive deterministic direct record links');

const archiveUrl='https://archives.example.org/issue.pdf#page=40';
const archiveSource=(url)=>parseGedcomFamilies([
  '0 @I1@ INDI','1 NAME Robert /Example/','1 SOUR @S1@',
  '2 PAGE Clipping, page 40','0 @S1@ SOUR','1 TITL Example clipping',
  '1 WWW '+url,'0 TRLR',
].join('\n'));
for (const candidate of [archiveUrl,'javascript:alert(1)','https://person:pass@archives.example.org/reference','http://archives.example.org/reference']) {
  const archive=archiveSource(candidate);
  const [entry]=savedRecordsForIndividual(archive.individuals.get('I1'),archive.sources);
  assert.equal(entry.url, candidate===archiveUrl ? archiveUrl : '');
}

const exactVa = 'https://www.familysearch.org/ark:/61903/1:2:7HNH-VD6Z';
const recordWithAlternative = url => parseGedcomFamilies([
  '0 @I1@ INDI','1 NAME Joe /Example/','1 SOUR @S1@',
  '2 DATA','3 WWW '+url,'2 _APID 1,61861::4137118',
  '0 @S1@ SOUR','1 TITL VA Master Index','0 TRLR',
].join('\n'));
for (const [candidate,expected] of [
  [exactVa,exactVa],
  ['https://familysearch.org/ark:/61903/1:2:7HNH-VD6Z',exactVa],
  ['https://familysearch.org/search/collection/2968245','https://www.ancestry.com/discoveryui-content/view/4137118:61861'],
  ['https://familysearch.org.example.org/ark:/61903/1:2:7HNH-VD6Z','https://www.ancestry.com/discoveryui-content/view/4137118:61861'],
]) {
  const result = recordWithAlternative(candidate);
  const [record] = savedRecordsForIndividual(result.individuals.get('I1'), result.sources);
  assert.equal(record.url, expected);
  assert.match(record.detail, /Ancestry record reference/);
}
const {savedRecordLinkLabel} = await import('../src/gedcom.js');
assert.match(savedRecordLinkLabel({url:exactVa}),/free account may be required/);
assert.match(savedRecordLinkLabel({url:'https://www.ancestry.com/test'}),/subscription may be required/);
assert.equal(savedRecordLinkLabel({url:archiveUrl}),'Open record');
assert.equal(savedRecordLinkLabel({kind:'linked-photo',url:archiveUrl}),'Open photo source');

const naraA = 'https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/mi/example-county/ed/84-1111/m-t0627-01873-00593.jpg';
const oldCensus = 'https://www.ancestry.com/discoveryui-content/view/42:2442';
function censusWithSchedules({roll='1873',district='84-1111',sheet='4A',conflict=false,rollPrefix='T627_'}={}) {
  const lines = [
    '0 @I2@ INDI','1 NAME Person /Example/','1 RESI','2 SOUR @S2@',
    '3 PAGE Year: 1940; Census Place: Detroit, Wayne, Michigan; Roll: '+rollPrefix+roll+'; Page: '+sheet+'; Enumeration District: '+district,
    '3 _APID 1,2442::42','0 @S2@ SOUR','1 TITL 1940 United States Federal Census',
    '0 @S_LAA_NARA_1940_TEST_A@ SOUR','1 TITL Detroit, ED 84-1111, sheet 4A','1 PUBL '+naraA,
  ];
  if (conflict) lines.push('0 @S_LAA_NARA_1940_TEST_B@ SOUR','1 TITL Detroit, ED 84-1111, sheet 4A','1 WWW '+naraA.replace('00593','00601'));
  const parsed = parseGedcomFamilies(lines.join('\n'));
  return savedRecordsForIndividual(parsed.individuals.get('I2'), parsed.sources)[0].url;
}
assert.equal(censusWithSchedules(),naraA);
assert.equal(censusWithSchedules({rollPrefix:'m-t0627-',roll:'01873'}),naraA);
for (const mismatch of [{roll:'1874'},{district:'84-1112'},{sheet:'4B'},{conflict:true}]) assert.equal(censusWithSchedules(mismatch),oldCensus);
for (const [candidate,expected] of [
  ['https://www.findagrave.com/memorial/181854623/joseph-didace-poirier','https://www.findagrave.com/memorial/181854623'],
  ['https://gw.geneanet.org/eerosuni?n=alin&oc=&p=otto+alfred','https://gw.geneanet.org/eerosuni?n=alin&oc=&p=otto+alfred'],
  ['https://archive.org/details/14thcensusofpopu818unit/page/n683/mode/1up','https://archive.org/details/14thcensusofpopu818unit/page/n683/mode/1up'],
]) {
  const parsed = recordWithAlternative(candidate);
  assert.equal(savedRecordsForIndividual(parsed.individuals.get('I1'),parsed.sources)[0].url,expected);
}

// The release's verified 1940 schedules must apply to the effective dataset.
const fs = await import('node:fs');
const {reconcileGedcom} = await import('../src/gedcom-reconciliation.js');
const archiveName = fs.readdirSync(new URL('../', import.meta.url)).find(name => name.endsWith('.ged'));
const raw = fs.readFileSync(new URL('../' + archiveName, import.meta.url), 'utf8');
const reconciled = reconcileGedcom(raw);
const effective = parseGedcomFamilies(reconciled);
const ish = 'https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/mi/marquette-county/ed/52-19/m-t0627-01786-';
for (const [id, frame] of [['I40538615171','00440'],['I40538615359','00444'],['I40538615480','00447']]) {
  const cited = savedRecordsForIndividual(effective.individuals.get(id), effective.sources);
  assert.ok(cited.some(record => record.url === ish + frame + '.jpg' && /Ancestry record reference/.test(record.detail)));
}
assert.equal(effective.sources.has('S_LAA_NARA_1940_MI_MARQUETTE_ED52_19_61A'), false, 'Leave the uncertain overwritten sheet out');

for (const [id, district, frame] of [
  ['I40538615169', '18', '00422'],
  ['I40538615537', '14', '00342'],
  ['I40538615706', '18', '00423'],
  ['I40538616272', '14', '00320'],
  ['I40538616310', '18', '00417'],
  ['I40538616377', '18', '00418'],
  ['I40538616427', '18', '00416'],
  ['I40538616431', '14', '00338'],
  ['I350021532709', '14', '00341'],
]) {
  const records = savedRecordsForIndividual(effective.individuals.get(id), effective.sources);
  const url = ish.replace('52-19', '52-' + district) + frame + '.jpg';
  assert.ok(records.some(record => record.url === url && /Ancestry record reference/.test(record.detail)));
}

for (const [id, county, district, image] of [
  ['I40538614999','marquette-county','52-37','m-t0627-01787-00291.jpg'],
  ['I40538615393','houghton-county','31-41','m-t0627-01757-00594.jpg'],
]) {
  const records = savedRecordsForIndividual(effective.individuals.get(id), effective.sources);
  const url = `https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/mi/${county}/ed/${district}/${image}`;
  assert.ok(records.some(record => record.url === url && /Ancestry record reference/.test(record.detail)));
}

for (const [id, county, district, frame] of [
  ['I40538615398','houghton','31-25','01757-00093'],
  ['I40538616961','houghton','31-13','01756-00403'],
  ['I350116793945','baraga','7-9','01725-00218'],
  ['I40538615385','houghton','31-22','01756-00636'],
  ['I40538615417','houghton','31-22','01756-00637'],
  ['I352058536389','houghton','31-22','01756-00650'],
  ['I350101092821','baraga','7-3','01725-00065'],
  ['I350132668440','marquette','52-46','01787-00523'],
  ['I40538615782','marquette','52-46','01787-00527'],
]) {
  const url = `https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/mi/${county}-county/ed/${district}/m-t0627-${frame}.jpg`;
  assert.ok(savedRecordsForIndividual(effective.individuals.get(id), effective.sources)
    .some(record => record.url === url && /Ancestry record reference/.test(record.detail)));
}

// Five additional originals substitute only on profiles with a recorded death date.
// Existing paywall provenance remains in the citation, and no public source is assigned to an undated profile.
for (const [id, path] of [
  ['I40538616223', 'mi/washtenaw-county/ed/81-7/m-t0627-01823-00260.jpg'],
  ['I40538616166', 'wi/brown-county/ed/5-45/m-t0627-04461-00071.jpg'],
  ['I352018494382', 'wi/milwaukee-county/ed/72-258/m-t0627-04551-00319.jpg'],
  ['I40538615610', 'mn/itasca-county/ed/31-44/m-t0627-01928-00777.jpg'],
  ['I350198011006', 'mn/hennepin-county/ed/89-52/m-t0627-01977-00483.jpg'],
]) {
  const individual = effective.individuals.get(id);
  const url = 'https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/' + path;
  assert.ok(individual.death.date);
  assert.ok(savedRecordsForIndividual(individual, effective.sources)
    .some(record => record.url === url && /Ancestry record reference/.test(record.detail)));
  const noConfirmedDeath = { ...individual, death: {} };
  const records = savedRecordsForIndividual(noConfirmedDeath, effective.sources);
  assert.ok(!records.some(record => record.url === url));
  assert.ok(records.some(record => /Ancestry record reference/.test(record.detail)
    && record.url.startsWith('https://www.ancestry.com/')));
}

// One inspected original sheet serves the eight identified Hillman household profiles.
const hillman1910 = 'https://archive.org/download/13thcensus1910po662unit/page/n213.jpg';
const hillmanIds = ['I40538615578','I40538615582','I40538615585','I40538615600',
  'I40538615602','I40538615615','I40538615631','I40538615635'].sort();
const matchedHillmans = [];
for (const [id, individual] of effective.individuals) {
  if (!savedRecordsForIndividual(individual, effective.sources)
    .some(record => record.url === hillman1910 && /Ancestry record reference/.test(record.detail))) continue;
  matchedHillmans.push(id);
  assert.ok(individual.death.date);
  const noRecordedDeath = { ...individual, death: {} };
  assert.ok(!savedRecordsForIndividual(noRecordedDeath, effective.sources)
    .some(record => record.url === hillman1910));
}
assert.deepEqual(matchedHillmans.sort(), hillmanIds);

// Exact 1910 originals replace only the verified household citations.
const verifiedSchedules1910 = new Map([
  ['https://archive.org/download/13thcensus1910po1477unit/page/n803.jpg', new Map([['I79005193382','26795862'], ['I79005194417','170627122'], ['I79005194419','170627123'], ['I79005299026','170627124'], ['I79005865805','170627125']])],
  ['https://archive.org/download/13thcensus1910po1483unit/page/n781.jpg', new Map([['I79005194994','26872066'], ['I79005194167','157476970'], ['I79005194999','157476971'], ['I79005194997','157476972'], ['I79005194998','157476973']])],
  ['https://archive.org/download/13thcensus1910po1483unit/page/n768.jpg', new Map([['I79007524870','26871675'], ['I79005193657','157476295'], ['I79007525425','157476297'], ['I79007525430','157476298']])],
  ['https://archive.org/download/13thcensus1910po634unit/page/n285.jpg', new Map([['I40538615865','11849067'], ['I40538615803','196601781'], ['I350084096648','196601784'], ['I350084096930','196601785']])],
  ['https://archive.org/download/13thcensus1910po646unit/page/n975.jpg', new Map([['I350094864127','12071670'], ['I40538615536','197206385'], ['I40538616960','197206386'], ['I40538616961','197206387'], ['I40538616967','197206388']])],
  ['https://archive.org/download/13thcensus1910po662unit/page/n262.jpg', new Map([['I40538616105','197963521'],['I40538616106','197963523'],['I350114266116','197963517'],['I350114266160','12356307'],['I352051065918','197963522'],['I352051065920','197963518'],['I352051065922','197963519'],['I352051065923','197963520']])],
  ['https://archive.org/download/13thcensus1910po1485unit/page/n42.jpg', new Map([['I40538615983','26887866'],['I40538615579','157484230'],['I40538616738','157484231'],['I40538616018','157484232'],['I40538615985','157484233'],['I40538615984','157484234']])],
  ['https://archive.org/download/13thcensus1910po1156unit/page/n600.jpg', new Map([['I352093458973','21180215'],['I352093461326','135098353'],['I352093461342','135098354'],['I352093461328','135098355'],['I352093461331','135098357'],['I352093461334','135098358']])],
  ['https://archive.org/download/13thcensus1910po647unit/page/n936.jpg', new Map([['I79011541716','12086534'],['I79011541718','197255101'],['I40538615850','197255103'],['I79011541719','197255102'],['I79011541720','197255105']])],
  ['https://archive.org/download/13thcensus1910po647unit/page/n400.jpg', new Map([['I350163632709','12079030'],['I350163632754','197230054'],['I350164093875','197230053'],['I350164093884','197230056'],['I350164093886','197230059'],['I350164499723','197230057']])],
  ['https://archive.org/download/13thcensus1910po647unit/page/n375.jpg', new Map([['I40538615419','12078703'],['I40538615453','197228892'],['I40538615394','197228893'],['I40538615416','197228894'],['I40538615398','197228895'],['I40538615375','197228896'],['I40538615395','197228897'],['I40538615389','197228898']])],
  ['https://archive.org/download/13thcensus1910po647unit/page/n424.jpg', new Map([['I40538616845','12079334'],['I40538616861','197231159'],['I40538616852','197231160'],['I40538615415','197231161'],['I40538615386','197231162'],['I40538615393','197231163'],['I40538615436','197231164'],['I40538616857','197231165'],['I40538615399','197231166'],['I40538615374','197231167']])],
  ['https://archive.org/download/13thcensus1910po662unit/page/n253.jpg', new Map([['I40567197121','12356197'],['I40538616349','197963053'],['I40567197140','197963054'],['I40567197124','197963055'],['I40567197130','197963056'],['I40567197122','197963059']])],
  ['https://archive.org/download/13thcensus1910po662unit/page/n257.jpg', new Map([['I40538616472','12356238'],['I40538616347','197963277'],['I40538616468','197963278'],['I40538616435','197963279'],['I40538616395','197963280'],['I40538616428','197963282'],['I40538616440','197963283']])],
  ['https://archive.org/download/13thcensus1910po662unit/page/n258.jpg', new Map([['I40538616393','197963284'],['I40538616464','197963285'],['I40538616562','197963286'],['I40538616385','197963287'],['I40538616541','197963288'],['I40538616424','197963289'],['I350170826905','12356262'],['I350170826908','197963319'],['I350170826926','197963320'],['I350170826917','197963322']])],
  ['https://archive.org/download/13thcensus1910po662unit/page/n27.jpg', new Map([['I40538616850','12353036'],['I40538615782','197952303'],['I40538615826','197952304'],['I40538615837','197952305'],['I40538615776','197952306']])],
  ['https://archive.org/download/13thcensus1910po662unit/page/n35.jpg', new Map([['I350048194056', '12353137'], ['I350048194135', '197952725'], ['I350048194202', '197952726'], ['I350048188020', '197952727']])],
  ['https://archive.org/download/13thcensus1910po647unit/page/n324.jpg', new Map([['I40538616865', '12077817'], ['I352058000757', '197226491'], ['I352058001005', '197226492']])],
  ['https://archive.org/download/13thcensus1910po662unit/page/n565.jpg', new Map([['I350132668941', '12361033'], ['I350132668942', '197977207'], ['I350132668440', '197977209'], ['I350132668435', '197977211']])],
  ['https://archive.org/download/13thcensus1910po647unit/page/n934.jpg', new Map([['I40538616863','197255019'],['I79002718476','12086510'],['I79003192167','12086512']])],
  ['https://archive.org/download/13thcensus1910po662unit/page/n41.jpg', new Map([['I40538616840','12353256'],['I40538615819','197952999'],['I40538614995','197953000'],['I40538615828','197953001'],['I40538615798','197953002'],['I40538615814','197953003'],['I40538615805','197953004'],['I40538615836','197953005']])],
]);
const foundVerifiedSchedules1910 = new Map([...verifiedSchedules1910.keys()].map(url => [url, new Set()]));
for (const [id, person] of effective.individuals) {
  for (const row of savedRecordsForIndividual(person, effective.sources)) {
    if (!foundVerifiedSchedules1910.has(row.url) || !/Ancestry record reference/.test(row.detail)) continue;
    const apid = verifiedSchedules1910.get(row.url).get(id);
    assert.ok(apid && person.death.date && person.citations.some(c => c.apids.includes('1,7884::' + apid)), id);
    foundVerifiedSchedules1910.get(row.url).add(id);
    const undated = savedRecordsForIndividual({...person, death: {}}, effective.sources);
    assert.ok(!undated.some(record => record.url === row.url && /Ancestry record reference/.test(record.detail)));
    assert.ok(undated.some(record => record.url.endsWith('/' + apid + ':7884')));
  }
}
for (const [id, apid] of [['I350065045884','197255021'],['I350065046022','197255022']]) {
  const portageOther = savedRecordsForIndividual(effective.individuals.get(id), effective.sources);
  assert.ok(portageOther.some(row => row.url.endsWith('/' + apid + ':7884')), id);
  assert.ok(!portageOther.some(row => row.url.endsWith('/n934.jpg')), id);
}
for (const [id, apid, page] of [
  ['I352058001006','197226493','n324'],
  ['I350132668943','197977208','n565'],
  ['I350132668945','197977210','n565'],
]) {
  const rows = savedRecordsForIndividual(effective.individuals.get(id), effective.sources);
  assert.ok(rows.some(row => row.url.endsWith('/' + apid + ':7884')), id);
  assert.ok(!rows.some(row => row.url.endsWith('/' + page + '.jpg')), id);
}
for (const [url, expected] of verifiedSchedules1910) {
  assert.deepEqual([...foundVerifiedSchedules1910.get(url)].sort(), [...expected.keys()].sort(), url);
}

// Match abbreviated 1930 EDs only on the exact reel and in the right county.
const verifiedSchedules1930 = new Map([
  ['https://archive.org/download/michigancensus00reel1010/page/n292.jpg', new Map([['I40538615166','11018487'],['I40538615168','11018488'],['I40538615169','11018475'],['I40538615174','11018503']])],
  ['https://archive.org/download/michigancensus00reel972/page/n293.jpg', new Map([['I40538615803','13096794'],['I40538615865','13096824'],['I350084096648','13096805'],['I350084096930','13096803'],['I350084097073','13096827'],['I350084097079','13096810'],['I350084097080','13096830']])],
  ['https://archive.org/download/michigancensus00reel993/page/n1184.jpg', new Map([['I40538615398','14261164'],['I40538615400','14261189'],['I40538615419','14261174'],['I40538615453','14261184'],['I40538615850','14261166']])],
  ['https://archive.org/download/michigancensus00reel994/page/n479.jpg', new Map([['I40538615372','14509232'],['I40538615399','90906487'],['I40538615415','14509244'],['I40538615425','14509722'],['I40538616845','90906490'],['I40538616857','14509731'],['I40538616861','14509231']])],
  ['https://archive.org/download/michigancensus00reel1010/page/n162.jpg', new Map([['I40538616931','11030748'],['I79023678912','11030751'],['I79023678914','11030774'],['I79023679381','11030762'],['I79023679383','11030734']])],
  ['https://archive.org/download/michigancensus00reel1010/page/n544.jpg', new Map([['I40538615837','10853997'],['I40538615869','90708407'],['I40538615871','10854001'],['I40538615877','10853985'],['I79016271819','10853984']])],
  ['https://archive.org/download/michigancensus00reel1010/page/n293.jpg', new Map([['I40538616347','1105753008'],['I40538616377','1105753009'],['I40538616431','1105753010'],['I40538616440','1105753012'],['I40538616472','1105753007'],['I40538616541','1105753011']])],
  ['https://archive.org/download/michigancensus00reel1010/page/n308.jpg', new Map([['I350048188020','11022112'],['I350048194056','90784297'],['I350048194135','11022118'],['I350048194202','11022116'],['I350048194227','11022101']])],
  ['https://archive.org/download/michigancensus00reel1010/page/n318.jpg', new Map([['I40538615606','11022536'],['I40538615607','11022568'],['I40538615608','11022547'],['I40538615614','11022559'],['I40538615622','11022553'],['I40538615626','11022558'],['I40538616789','11022575'],['I40538616976','11022560']])],
  ['https://archive.org/download/michigancensus00reel1010/page/n328.jpg', new Map([['I40538615779','11022002'],['I40538615798','90784317'],['I40538615812','11022003'],['I40538615819','90784328'],['I40538615828','11022027'],['I40538615834','11022006'],['I40538615835','90784319'],['I40538615836','90784326'],['I40538616077','90784337'],['I40538616080','90784318'],['I40538616084','11022016'],['I40538616102','11022032'],['I40538616106','11022019'],['I40538616840','11022018']])],
]);
const foundVerifiedSchedules1930 = new Map([...verifiedSchedules1930.keys()].map(url => [url, new Set()]));
for (const [id, person] of effective.individuals) {
  for (const row of savedRecordsForIndividual(person, effective.sources)) {
    if (!foundVerifiedSchedules1930.has(row.url) || !/Ancestry record reference/.test(row.detail)) continue;
    const apid = verifiedSchedules1930.get(row.url).get(id);
    assert.ok(apid && person.death.date && person.citations.some(c => c.apids.includes('1,6224::' + apid)), id);
    foundVerifiedSchedules1930.get(row.url).add(id);
    const undated = savedRecordsForIndividual({...person, death: {}}, effective.sources);
    assert.ok(!undated.some(record => record.url === row.url && /Ancestry record reference/.test(record.detail)));
    assert.ok(undated.some(record => record.url.endsWith('/' + apid + ':6224')));
  }
}
for (const [url, expected] of verifiedSchedules1930) {
  assert.deepEqual([...foundVerifiedSchedules1930.get(url)].sort(), [...expected.keys()].sort(), url);
}
const roy1930 = effective.individuals.get('I40538616541');
const royCitation1930 = roy1930.citations.find(c => c.apids.includes('1,6224::1105753011'));
assert.ok(royCitation1930);
for (const [page, expectFree] of [
  [royCitation1930.page.replace('0016','52-16'), true],
  [royCitation1930.page.replace('0016','53-16'), false],
  [royCitation1930.page.replace('Marquette','Houghton'), false],
  [royCitation1930.page.replace('1010','1011'), false],
  [royCitation1930.page.replace('Michigan','Wisconsin'), false],
]) {
  const [result] = savedRecordsForIndividual({...roy1930, citations: [{...royCitation1930, page}]}, effective.sources);
  assert.equal(result?.url, expectFree
    ? 'https://archive.org/download/michigancensus00reel1010/page/n293.jpg'
    : 'https://www.ancestry.com/discoveryui-content/view/1105753011:6224', page);
}

// Same roll, district and page identify an exact 1900 original. The
// neighboring Hillman household is not added to anyone's genealogy.
const hillman1900 = 'https://archive.org/download/12thcensusofpopu728unit/page/n507.jpg';
const matched1900 = [];
for (const [id, person] of effective.individuals) {
  const links = savedRecordsForIndividual(person, effective.sources);
  if (!links.some(record => record.url === hillman1900 && /Ancestry record reference/.test(record.detail))) continue;
  matched1900.push(id);
  assert.ok(person.death.date);
  const undated = savedRecordsForIndividual({ ...person, death: {} }, effective.sources);
  assert.ok(!undated.some(record => record.url === hillman1900));
  assert.ok(undated.some(record => /Ancestry record reference/.test(record.detail) && /:7602$/.test(record.url)));
}
assert.deepEqual(matched1900.sort(), [
  'I40538615582', 'I40538615585', 'I40538615608', 'I40538615631', 'I40538615635',
]);
for (const patch of [
  { page: 'Year: 1900; Roll: 728; Page: 16A; Enumeration District: 0109;' },
  { page: 'Year: 1900; Roll: 731; Page: 16B; Enumeration District: 0109;' },
  { page: 'Year: 1900; Roll: 728; Page: 16B; Enumeration District: 0110;' },
  { apids: ['1,2442::25122453'] },
]) {
  const person = effective.individuals.get('I40538615585');
  const original = person.citations.find(c => c.apids.includes('1,7602::25122453'));
  assert.ok(original);
  const links = savedRecordsForIndividual({ ...person, citations: [{ ...original, ...patch }] }, effective.sources);
  assert.ok(!links.some(record => record.url === hillman1900));
}

// One Poirier household spans the bottom of sheet 8A and the top of 8B.
for (const [frame, expected] of [
  [722, ['I40538616472','I40538616347','I40538616468']],
  [723, ['I40538616393','I40538616395','I40538616428','I40538616435','I40538616440','I40538616543']],
]) {
  const url = `https://archive.org/download/12thcensusofpopu728unit/page/n${frame}.jpg`;
  const matched = [];
  for (const [id, person] of effective.individuals) {
    if (!savedRecordsForIndividual(person, effective.sources)
      .some(record => record.url === url && /Ancestry record reference/.test(record.detail))) continue;
    matched.push(id);
    assert.ok(person.death.date);
    assert.ok(!savedRecordsForIndividual({ ...person, death: {} }, effective.sources)
      .some(record => record.url === url));
  }
  assert.deepEqual(matched.sort(), expected.sort());
}

// Exact 1940 census schedules, public only for already cited people
// with recorded deaths. The original citation, identity and events stay intact.
const replacements1940 = new Map([
  ['mi/marquette-county/ed/52-11/m-t0627-01786-00244.jpg',new Map([
    ['I40538616931','84357594'],['I79023678912','84357586'],['I79023678914','84357590'],
    ['I79023679381','84357596'],['I79023679383','84357592'],
  ])],
  ['mi/alger-county/ed/2-8/m-t0627-01720-00249.jpg',new Map([
    ['I350084096648','75943753'],['I350084097079','75943755'],['I350084097080','75943757'],
    ['I350084097240','75943751'],['I350084249063','75943759'],
  ])],
  ['mi/wayne-county/ed/84-1016/m-t0627-01870-00494.jpg',new Map([
    ['I350076796921','84307170'],['I350103118641','84307165'],['I350103118814','84307168'],
  ])],
  ['mn/st.-louis-county/ed/69-89/m-t0627-01956-00838.jpg',new Map([['I40538615580','96717144'],['I40538615646','96717145'],['I40538615613','96717147']])],
  ['mn/itasca-county/ed/31-11/m-t0627-01928-00134.jpg',new Map([['I350106116880','97918070'],['I350078943014','97918071'],['I350106116885','97918072']])],
  ['mn/itasca-county/ed/31-11/m-t0627-01928-00145.jpg',new Map([['I350180230083','97918512'],['I350180220934','97918514'],['I40538615581','97918515']])],
  ['oh/belmont-county/ed/7-5/m-t0627-03028-00145.jpg',new Map([['I352094788860','37328705'],['I352094789274','37328707'],['I352094789063','37328709']])],
  ['sd/meade-county/ed/47-16/m-t0627-03862-00114.jpg',new Map([['I40538616021','112220144'],['I40538616018','112220148'],['I40538616020','112220151']])],
  ['mi/marquette-county/ed/52-10/m-t0627-01786-00195.jpg',new Map([['I40538616105','84353087'],['I350013146984','84353091'],['I350013146985','84353096']])],
  ['mi/marquette-county/ed/52-3/m-t0627-01786-00066.jpg',new Map([['I350061433413','84345043'],['I350061433414','84345045'],['I350050327919','84345048']])],
  ['mi/washtenaw-county/ed/81-14/m-t0627-01823-00457.jpg',new Map([['I40539308556','83021643'],['I40538615614','83021644'],['I40538616976','83021646']])],
  ['wi/brown-county/ed/5-45/m-t0627-04461-00088.jpg',new Map([['I40538616562','85546339'],['I40538616178','85546341'],['I40538616535','85546343']])],
  ['wa/king-county/ed/40-219/m-t0627-04380-00550.jpg',new Map([
    ['I352045804549','64734949'],['I40538615451','64734930'],['I40538615633','64734948'],['I40538615634','64734929'],
  ])],
  ['mn/hennepin-county/ed/27-32/m-t0627-01925-00375.jpg',new Map([
    ['I40538615600','96668675'],['I40538616025','96668672'],['I40538616028','96668685'],['I40538616031','96668678'],
  ])],
  ['mi/washtenaw-county/ed/81-9/m-t0627-01823-00372.jpg',new Map([
    ['I40538615635','83018635'],['I40538616773','83018636'],['I40538616775','83018638'],['I40538616790','83018634'],
  ])],
  ['oh/belmont-county/ed/7-7/m-t0627-03028-00203.jpg',new Map([
    ['I352094788944','37334457'],['I352095630396','37334458'],['I352095630480','37334461'],['I352281450550','37334465'],
  ])],
]);
const nara1940 = 'https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/';
const found1940 = new Map([...replacements1940.keys()].map(path=>[nara1940+path,[]]));
for (const [id,person] of effective.individuals) {
  for (const row of savedRecordsForIndividual(person,effective.sources)) {
    if (!found1940.has(row.url)) continue;
    found1940.get(row.url).push(id);
    assert.ok(person.death.date && /Ancestry record reference/.test(row.detail));
    const apid = replacements1940.get(row.url.slice(nara1940.length)).get(id);
    assert.ok(apid && person.citations.some(c=>c.apids.includes('1,2442::'+apid)));
    const undated = savedRecordsForIndividual({...person,death:{}},effective.sources);
    assert.ok(!undated.some(record=>record.url===row.url));
    assert.ok(undated.some(record=>record.url.endsWith('/'+apid+':2442')));
  }
}
for (const [path,expected] of replacements1940) {
  assert.deepEqual(found1940.get(nara1940+path).sort(),[...expected.keys()].sort());
}

const replacements1920 = new Map([
  ['https://archive.org/download/14thcensusofpopu1716unit/page/n302.jpg', new Map([['I79005193382','69467331'], ['I79005194417','69467332'], ['I79005194419','69467333']])],
  ['https://archive.org/download/14thcensusofpopu1721unit/page/n380.jpg', new Map([['I79007524870','53166157'], ['I79005193657','53166158'], ['I79007525425','53166160'], ['I79007525430','53166161'], ['I79007525432','53166163']])],
  ['https://archive.org/download/14thcensusofpopu2011unit/page/n323.jpg', new Map([['I350010613930','28223086'], ['I350016018587','28223088'], ['I350016018588','28223089'], ['I350016018590','28223090'], ['I350016018591','28223091']])],
  ['https://archive.org/download/14thcensusofpopu848unit/page/n544.jpg', new Map([['I40538615615','65617771'], ['I350198010876','65617772'], ['I350198011098','65617773'], ['I350198010946','65617774'], ['I350198011006','65617775'], ['I350198011043','65617776']])],
  ['https://archive.org/download/14thcensusofpopu762unit/page/n85.jpg', new Map([['I350008414399','17542109'], ['I350008414401','17542110']])],
  ['https://archive.org/download/14thcensusofpopu762unit/page/n86.jpg', new Map([['I350008256531','17542112'], ['I350172985873','17542113'], ['I350172986049','17542114'], ['I350172985875','17542115'], ['I350172985877','17542116'], ['I350172985872','17542118']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n582.jpg', new Map([['I40538616106','40494804'],['I350114266116','40494801'],['I350114266160','40494800'],['I352051065920','40494802'],['I352051065922','40494803']])],
  ['https://archive.org/download/14thcensusofpopu1975unit/page/n1020.jpg', new Map([['I350101094282','71476427'],['I350101094762','71476429'],['I350101094765','71476430'],['I350101094767','71476431']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n1107.jpg', new Map([['I40538615869','40519292'],['I40538615837','40519293']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n904.jpg', new Map([['I40538616824','40509676'],['I40538615173','40509677'],['I40538615171','40509678'],['I40538615174','40509679'],['I40538615169','40509680'],['I40538615168','40509681']])],
  ['https://archive.org/download/14thcensusofpopu762unit/page/n635.jpg', new Map([['I350101100547','17567649'],['I350101092821','17567650'],['I350101100548','17567652'],['I350101100550','17567653'],['I350101100549','17567654']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n1126.jpg', new Map([['I79013119395','40520178'],['I79013118517','40520179'],['I79013119938','40520180'],['I79013119937','40520181']])],
  ['https://archive.org/download/14thcensusofpopu769unit/page/n161.jpg', new Map([['I350094864127','74920951'],['I40538615536','74920952'],['I40538616961','74920953']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n474.jpg', new Map([['I350021532906','40489599'],['I350021532816','40489600'],['I40538615537','40489602']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n281.jpg', new Map([['I40538615608','40480723'],['I40538616789','40480724'],['I40538615614','40480725'],['I40538616976','40480726']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n282.jpg', new Map([['I40538616468','40480770'],['I40538616310','40480771'],['I40538616469','40480772'],['I40538616427','40480773'],['I40538616488','40480774']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n592.jpg', new Map([['I350132668941','40495182'],['I350132668942','40495183'],['I350132668440','40495184'],['I350132668435','40495186']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n1074.jpg', new Map([['I352138281861','40517750']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n1075.jpg', new Map([['I352138281867','40517751'],['I352241166518','40517752'],['I350048195584','40517753'],['I352241166520','40517754'],['I352241166522','40517755']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n1168.jpg', new Map([['I40538615015','40522132']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n1182.jpg', new Map([['I40538616059','40522800'],['I352284817619','40522795'],['I352284817620','40522796'],['I352284817621','40522797'],['I352284817623','40522799'],['I352284817624','40522793'],['I352284817625','40522794']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n605.jpg', new Map([['I40538616051','40495802'],['I350048188020','40495816'],['I350048194056','40495814'],['I350048194135','40495815'],['I350048194227','40495818']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n608.jpg', new Map([['I40538616850','40495974'],['I40538615782','40495975'],['I40538615776','40495976'],['I40538616840','40495977'],['I40538615819','40495978'],['I40538615798','40495979'],['I40538615836','40495980'],['I40538615779','40495981'],['I40538615812','40495982'],['I40538615834','40495983']])],
  ['https://archive.org/download/14thcensusofpopu768unit/page/n885.jpg', new Map([['I352058536338','68509203'],['I40538616865','68509204'],['I352058000757','68509205'],['I352058001005','68509206'],['I352058536389','68509208']])],
  ['https://archive.org/download/14thcensusofpopu860unit/page/n633.jpg', new Map([['I40538615580','47959951'],['I40538615646','47959952'],['I40538615584','47959953'],['I40538615613','47959954']])],
  ['https://archive.org/download/14thcensusofpopu768unit/page/n847.jpg', new Map([['I40538615419','68507659'],['I40538615453','68507660'],['I40538615416','68507661'],['I40538615398','68507662'],['I40538615375','68507663'],['I40538615395','68507664'],['I40538615389','68507665']])],
  ['https://archive.org/download/14thcensusofpopu1721unit/page/n465.jpg', new Map([['I40538615579','53169928'],['I40538615983','53169927'],['I40538615984','53169932'],['I40538615985','53169931'],['I40538616018','53169930'],['I40538616738','53169929']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n604.jpg', new Map([['I352022022989','40495798'],['I352022023555','40495795'],['I352022023591','40495796'],['I352158392876','40495797'],['I352158392879','40495799'],['I352158392880','40495800'],['I352158392883','40495801']])],
  ['https://archive.org/download/14thcensusofpopu860unit/page/n631.jpg', new Map([['I40538615604','47959839'],['I40538615610','47959834'],['I40538615617','47959832'],['I40538615624','47959838'],['I40538615633','47959836'],['I40538615634','47959835'],['I40538616787','47959833'],['I352046460860','47959837']])],
  ['https://archive.org/download/14thcensusofpopu769unit/page/n716.jpg', new Map([['I40538615850','74946278'],['I79011541716','74946276'],['I79011541718','74946277'],['I79011541719','74946279'],['I79011541720','74946280'],['I79011541722','74946281']])],
  ['https://archive.org/download/14thcensusofpopu1350unit/page/n624.jpg', new Map([['I352093458973','112141282'],['I352093461326','112141283'],['I352093461327','112141292'],['I352093461328','112141285'],['I352093461329','112141286'],['I352093461331','112141287'],['I352093461332','112141289'],['I352093461334','112141288'],['I352093461339','112141290'],['I352093461341','112141293'],['I352093461342','112141284'],['I352094298862','112141291']])],
  ['https://archive.org/download/14thcensusofpopu769unit/page/n962.jpg', new Map([['I40538615372','74957663'],['I40538615374','74957661'],['I40538615393','74957657'],['I40538615399','74957660'],['I40538615415','74957656'],['I40538615425','74957662'],['I40538615436','74957658'],['I40538616845','74957654'],['I40538616857','74957659'],['I40538616861','74957655']])],
  ['https://archive.org/download/14thcensusofpopu784unit/page/n585.jpg', new Map([['I40538616347','40494922'],['I40538616428','40494923'],['I40538616431','40494930'],['I40538616472','40494921'],['I40538616541','40494929'],['I40538616377','40494931'],['I40538616385','40494928'],['I40538616393','40494925'],['I40538616440','40494924'],['I40538616464','40494926'],['I40538616562','40494927']])],
]);
const laPointeUndatedRows = savedRecordsForIndividual(effective.individuals.get('I350101094768'), effective.sources);
assert.ok(laPointeUndatedRows.some(row => row.url.endsWith('/71476428:6061')), 'La Pointe profile without a recorded death retains the legacy census link');
assert.ok(!laPointeUndatedRows.some(row => row.url.endsWith('/n1020.jpg')));
const found1920 = new Map([...replacements1920.keys()].map(url => [url, []]));
for (const [id, person] of effective.individuals) {
  for (const row of savedRecordsForIndividual(person, effective.sources)) {
    if (!found1920.has(row.url) || !/Ancestry record reference/.test(row.detail)) continue;
    const apid = replacements1920.get(row.url).get(id);
    assert.ok(apid && person.death.date, id);
    found1920.get(row.url).push(id);
    const alternate = savedRecordsForIndividual({...person, death: {}}, effective.sources);
    assert.ok(!alternate.some(record => record.url === row.url && /Ancestry record reference/.test(record.detail)));
    assert.ok(alternate.some(record => record.url.endsWith('/' + apid + ':6061')));
  }
}
for (const [url, expected] of replacements1920) {
  assert.deepEqual([...new Set(found1920.get(url))].sort(), [...expected.keys()].sort(), url);
}

// The original Kuortane marriage and communion book agree on November.
// Keep the existing family intact and do not turn census estimates into weddings.
const makiFamily = effective.families.get('F2090');
assert.equal(makiFamily.husb, 'I350114266160');
assert.equal(makiFamily.wife, 'I350114266116');
assert.equal(makiFamily.marriage.date, '9 NOV 1879');
assert.ok(makiFamily.citations.some(c => c.sourceId === 'S_LAA_KUORTANE_SELKA_MARRIAGE_1879' && c.context === 'marr'));
assert.deepEqual([...makiFamily.children].sort(),
  ['I352289214258','I352051065920','I352051065922','I352051065923','I40538616105','I352289215326','I352051065918','I40538616106','I352289214257'].sort());
assert.equal(effective.individuals.get('I350114266160').name,'William Maki');
const makiBirth = effective.individuals.get('I350114266160').birth;
assert.equal(makiBirth.date,'28 Apr 1853');
assert.ok(effective.individuals.get('I350114266160').citations.some(c=>c.sourceId==='S_LAA_KUORTANE_WILHELM_BIRTH_1853' && c.context==='birt'));
const susannaMaki = effective.individuals.get('I350114266116');
assert.equal(susannaMaki.birth.date, '11 JUL 1855');
assert.equal(susannaMaki.birth.place, 'Seppälä, Kuortane, Finland');
assert.equal(susannaMaki.rawLines.filter(line => line === '1 BIRT').length, 1);
assert.ok(susannaMaki.rawLines.join('\n').includes('1 CHR\n2 DATE 15 JUL 1855'));
assert.ok(susannaMaki.rawLines.some(line => line.includes('Maria Ulrika Eriksdotter Anttila') && line.includes('no father named')));
for (const oldDate of ['4 July 1855', 'March 1855']) {
  assert.ok(susannaMaki.rawLines.some(line => line.includes(oldDate)));
}
assert.equal(effective.families.get('F2965').husb, 'I352133967182');
assert.ok(effective.families.get('F2965').children.includes(susannaMaki.id));
const susannaMother = effective.individuals.get('I_LAA_MARIA_ULRIKA_ERIKSDOTTER_ANTTILA');
const susannaBirthFamily = effective.families.get('F_LAA_MARIA_ULRIKA_ANTTILA_SUSANNA');
assert.equal(susannaMother.name, 'Maria Ulrika Eriksdotter Anttila');
const anttila = effective.families.get('F_LAA_ERIK_SIHTALA_MAJA_THOMASDOTTER');
assert.deepEqual([anttila.husb, anttila.wife], ['I_LAA_ERIK_CHRISTOFFERSSON_SIHTALA_ANTTILA', 'I_LAA_MAJA_THOMASDOTTER_ANTTILA']);
assert.equal(anttila.marriage.date, '26 OCT 1817');
const anttilaBirths = [["I_LAA_JOHANNES_SIHTALA_18181224", "24 DEC 1818", "26 DEC 1818"], ["I_LAA_JOHAN_SIHTALA_18270904", "4 SEP 1827", "4 SEP 1827"], ["I_LAA_SUSANNA_ANTTILA_18320112", "12 JAN 1832", "16 JAN 1832"], ["I_LAA_UNNAMED_ANTTILA_TWIN_18320112", "12 JAN 1832", ""]];
assert.deepEqual(anttila.children, [...anttilaBirths.map(([id]) => id), susannaMother.id]);
for (const [id, born, baptized] of anttilaBirths) {
  const sibling = effective.individuals.get(id);
  assert.equal(sibling.birth.date, born);
  assert.equal(sibling.famc[0].familyId, anttila.id);
  if (baptized) assert.ok(sibling.rawLines.join('\n').includes(`1 CHR\n2 DATE ${baptized}`));
  else assert.ok(!sibling.rawLines.includes('1 CHR'));
}
assert.equal(effective.individuals.get(anttilaBirths[0][0]).death.date,'1820');

assert.deepEqual(susannaMother.famc.map(f => [f.familyId, f.pedigree]), [[anttila.id, 'birth']]);
assert.equal(effective.individuals.get(anttila.husb).birth.date, '1799');
assert.equal(effective.individuals.get(anttila.wife).death.date, '27 JAN 1844');
assert.equal(effective.individuals.get(anttila.husb).famc.length, 0);
assert.equal(effective.individuals.get(anttila.wife).famc.length, 0);
assert.ok(savedRecordsForIndividual(susannaMother, effective.sources).some(row => row.url.endsWith('/vihityt_1754-1850_uk83/23.htm')));

assert.equal(susannaMother.birth.date, '1 APR 1834');
assert.ok(susannaMother.rawLines.join('\n').includes('1 CHR\n2 DATE 2 APR 1834'));
assert.ok(susannaMother.rawLines.join('\n').includes('2 TYPE Parish departure for Kuortane\n2 DATE 1849'));
assert.ok(savedRecordsForIndividual(susannaMother, effective.sources).some(row => row.url.endsWith('/syntyneet_1821-1839_uk83/67.htm')));
assert.ok(savedRecordsForIndividual(susannaMother, effective.sources).some(row => row.url.endsWith('/muuttaneet_1837-1862_uk84/45.htm')));
assert.equal(susannaMother.death.date, '17 FEB 1867');
assert.ok(susannaMother.rawLines.join('\n').includes('1 BURI\n2 DATE 24 FEB 1867'));
assert.equal(susannaBirthFamily.wife, susannaMother.id);
assert.ok(!susannaBirthFamily.husb);
assert.deepEqual(susannaMaki.famc.map(f => [f.familyId,f.pedigree]), [[susannaBirthFamily.id,'birth'],['F2965','step']]);
assert.deepEqual(effective.relationships.filter(r => r.to === susannaMaki.id && ['parent','alternate-parent'].includes(r.type)).map(r => [r.from,r.type,r.pedigree]).sort(), [
  ['I352133967182','alternate-parent','step'], [susannaMother.id,'parent','birth']
].sort());

const williamSavedRecords = savedRecordsForIndividual(effective.individuals.get('I350114266160'), effective.sources);
for (const fragment of ['13thcensus1910po662unit/page/n262.jpg', '14thcensusofpopu784unit/page/n582.jpg']) {
  assert.equal(williamSavedRecords.filter(row => row.url.endsWith(fragment)).length, 1);
}
assert.ok(savedRecordsForIndividual(susannaMaki, effective.sources).some(row => row.url.endsWith('/syntyneet_1809-1855_uk331/309.htm')));
assert.equal(susannaMaki.death.date,'1927');
assert.ok(susannaMaki.rawLines.some(line=>line.includes('5 March 1956')));
assert.ok(susannaMaki.citations.some(c=>c.sourceId==='S_LAA_ISHPEMING_CEMETERY_MAKI_14_59' && c.context==='deat'));
for (const id of ['I350114266160','I350114266116']) {
  assert.ok(savedRecordsForIndividual(effective.individuals.get(id),effective.sources).some(row=>row.url.endsWith('/vihityt_1856-1884_uk331/33.htm')));
}

// Chocolay ED 105 sheet 1A exists twice (standard and supplemental).
// The exact archived person citation, not the sheet number alone, selects the supplemental scan.
const mongooseSchedule = 'https://archive.org/details/12thcensusofpopu728unit/page/n439/mode/1up';
const mongooseRecords = new Map([["I350101094191", "25119616"], ["I350101094282", "25119617"], ["I350101094757", "25119620"], ["I350101094759", "25119619"], ["I350101094762", "25119623"], ["I350101094765", "25119625"], ["I350101094767", "25119626"], ["I350101094769", "25119624"]]);
const mongooseProjected = [];
for (const person of effective.individuals.values()) {
  for (const citation of person.citations) {
    if ((citation.urls || []).includes(mongooseSchedule)) {
      mongooseProjected.push(person.id);
      assert.ok(person.death?.date, person.id);
      assert.equal(citation.context, 'resi', person.id);
      assert.ok(citation.apids.includes('1,7602::' + mongooseRecords.get(person.id)), person.id);
      assert.ok(citation.page.endsWith('Enumeration District: 0105; FHL microfilm: 1240728'));
      assert.equal(savedRecordsForIndividual(person, effective.sources).filter(x => x.url === mongooseSchedule).length, 1, person.id);
    }
  }
}
assert.deepEqual(mongooseProjected.sort(), [...mongooseRecords.keys()].sort());
assert.ok(!savedRecordsForIndividual({id:'unrelated',death:{date:'1961'},citations:[{sourceId:'S_435255807',page:'Year: 1900; Census Place: Chocolay, Marquette, Michigan; Roll: 728; Page: 1A; Enumeration District: 0105; FHL microfilm: 1240728',apids:['1,7602::99999']}]},effective.sources).some(x=>x.url===mongooseSchedule));

const roll714Households = [["https://archive.org/download/12thcensusofpopu714unit/page/n693.jpg", [["I40538615375", "75841359"], ["I40538615394", "75841356"], ["I40538615398", "75841358"], ["I40538615416", "75841357"], ["I40538615419", "75841354"], ["I40538615453", "75841355"]]], ["https://archive.org/download/12thcensusofpopu714unit/page/n281.jpg", [["I40538615536", "75821333"], ["I40538616960", "75821334"], ["I40538616961", "75821335"], ["I40538616967", "75821336"], ["I350094864127", "75821332"]]]];
for (const [url, people] of roll714Households) {
  for (const [id, apid] of people) {
    const person = effective.individuals.get(id);
    assert.ok(person.death?.date);
    const record = savedRecordsForIndividual(person, effective.sources).find(row => row.url === url);
    assert.ok(record, id);
    assert.ok(person.citations.some(c => c.apids.includes('1,7602::' + apid)), id);
  }
  const decedent = effective.individuals.get(people[0][0]);
  assert.ok(!savedRecordsForIndividual({...decedent, death: undefined}, effective.sources).some(row => row.url === url));
}

// These separately verified sheets preserve every original APID.
const verifiedAdditional1900 = new Map([
  ['https://archive.org/download/12thcensusofpopu1551unit/page/n314.jpg', new Map([['I79005193382','59815879']])],
  ['https://archive.org/download/12thcensusofpopu1551unit/page/n315.jpg', new Map([['I79005194417','59815880'], ['I79005194419','59815881'], ['I79005299026','59815882'], ['I79005865805','59815883']])],
  ['https://archive.org/download/12thcensusofpopu727unit/page/n695.jpg', new Map([['I40538615332','64629254'], ['I40538615330','64629257'], ['I40538615331','64629258'], ['I48582359696','64629259']])],
  ['https://archive.org/download/12thcensusofpopu715unit/page/n285.jpg', new Map([['I350163632709','53379308']])],
  ['https://archive.org/download/12thcensusofpopu715unit/page/n286.jpg', new Map([['I350164093875','53379309'], ['I350164093887','53379310'], ['I350163632754','53379311'], ['I350164499723','53379312'], ['I350164093884','53379313']])],
  ['https://archive.org/download/12thcensusofpopu1812unit/page/n839.jpg', new Map([['I40538616271','63995839'], ['I40538615863','63995840'], ['I350010613930','63995841'], ['I350010614270','63995842'], ['I350015963814','63995843']])],
]);
const matchedAdditional1900 = new Map([...verifiedAdditional1900.keys()].map(url => [url, new Set()]));
for (const [id, person] of effective.individuals) {
  for (const row of savedRecordsForIndividual(person, effective.sources)) {
    if (!matchedAdditional1900.has(row.url) || !/Ancestry record reference/.test(row.detail)) continue;
    const apid = verifiedAdditional1900.get(row.url).get(id);
    assert.ok(apid && person.death?.date && person.citations.some(c => c.apids.includes('1,7602::' + apid)), id);
    matchedAdditional1900.get(row.url).add(id);
    const undated = savedRecordsForIndividual({ ...person, death: {} }, effective.sources);
    assert.ok(!undated.some(record => record.url === row.url));
    assert.ok(undated.some(record => record.url.endsWith('/' + apid + ':7602')));
  }
}
for (const [url, expected] of verifiedAdditional1900) {
  assert.deepEqual([...matchedAdditional1900.get(url)].sort(), [...expected.keys()].sort(), url);
}


// Civil birth entries distinguish the two Kosola households without settling the conflicting Elvera edges.
const archivedKosolaGraph = parseGedcomFamilies(raw);
for (const [id, urls] of [
  ['I352123196725', ["https://apps.sd.gov/ph14over100birthrec/resultDetail.aspx?args=B7173D5000910C4994EA3F845648022262D80C1AD6C2C61B932490CA1A7C471EBAC5C6139C8F18BD0317D39E522898C2", 'https://www.legacy.com/us/obituaries/rapidcity/name/hazel-jaukkuri-obituary?id=28453148']],
  ['I352123196728', ["https://apps.sd.gov/ph14over100birthrec/resultDetail.aspx?args=B7173D5000910C4994EA3F8456480222F20FD0FF4504B91C345A93A550C2D1AB7A66E22DAA8D76FE217E2C885DF42E40", "https://apps.sd.gov/ph14over100birthrec/resultDetail.aspx?args=B7173D5000910C4994EA3F8456480222F20FD0FF4504B91C9DD7C82C7252F6D3855E713C91F226C3558D4C53AB17AD45"]],
  ['I79007435935', ['https://archive.sturgisgov.com/docs/Public/Genealogy%20Information/Obituary_Index_SturgisPublicLibrary.pdf#page=109']],
]) {
  const person = effective.individuals.get(id);
  const records = savedRecordsForIndividual(person, effective.sources);
  for (const url of urls) assert.ok(records.some(row => row.url === url), id + ' ' + url);
  assert.ok(!records.some(row => urls.includes(row.url) && row.kind === 'linked-photo'));
  assert.deepEqual(person.famc, archivedKosolaGraph.individuals.get(id).famc);
  assert.deepEqual(person.fams, archivedKosolaGraph.individuals.get(id).fams);
}
const noreenKosola = effective.individuals.get('I352123196726');
const noreenPhotoSource = 'https://www.kinkadefunerals.com/obituaries/noreen-richards';
assert.ok(savedRecordsForIndividual(noreenKosola, effective.sources).some(row => row.kind === 'linked-photo' && row.url === noreenPhotoSource));
assert.ok(!savedRecordsForIndividual(effective.individuals.get('I352123196725'), effective.sources).some(row => row.url === noreenPhotoSource));
assert.deepEqual(noreenKosola.famc, archivedKosolaGraph.individuals.get(noreenKosola.id).famc);
assert.ok(effective.individuals.has('I352123196729'));
assert.ok(effective.individuals.has('I79006781077'));


const howardKosola = effective.individuals.get('I79006781078');
assert.equal(howardKosola.birth.date, '1 MAR 1923');
assert.deepEqual(howardKosola.famc.map(f => f.familyId), ['F1172']);
assert.ok(effective.families.get('F1172').children.includes(howardKosola.id));
assert.ok(!effective.families.get('F2892').children.includes(howardKosola.id));

for (const id of ['I79006781081','I352123196723','I352123196721']) {
 assert.deepEqual(effective.individuals.get(id).famc.map(f=>f.familyId), ['F1172']);
 assert.ok(effective.families.get('F1172').children.includes(id));
 assert.ok(!effective.families.get('F2892').children.includes(id));
 assert.deepEqual(effective.relationships.filter(r=>r.to===id&&r.type==='parent').map(r=>r.from).sort(), ['I352123196717','I79005865805']);
}
assert.equal(effective.families.get('F2892').husb,'I79006781077');
for (const id of ['I79006781083','I79006781079']) assert.ok(!effective.individuals.has(id));
const victorCensus1940 = "https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/sd/butte-county/ed/10-34/m-t0627-03850-00353.jpg";
const jennieCensus1950 = "https://nara-1950-census.s3.us-east-2.amazonaws.com/1950census/43290879-South_Dakota/43290879-South_Dakota-012707/43290879-South_Dakota-012707-0002.jpg";
for (const id of ["I352123196717", "I79005865805", "I352123196723", "I79006781078", "I352123196721", "I79006781081", "I352123196726"]) {
 assert.ok(savedRecordsForIndividual(effective.individuals.get(id),effective.sources).some(row=>row.url===victorCensus1940), id);
}
for (const id of ["I79005865805", "I79006781078", "I79006781081", "I352123196726"]) {
 assert.ok(savedRecordsForIndividual(effective.individuals.get(id),effective.sources).some(row=>row.url===jennieCensus1950), id);
}
assert.ok(!savedRecordsForIndividual(effective.individuals.get('I352123196728'),effective.sources).some(row=>[victorCensus1940,jennieCensus1950].includes(row.url)));

for (const [id, url] of [
 ['I79006781078', "https://apps.sd.gov/ph14over100birthrec/resultDetail.aspx?args=B7173D5000910C4994EA3F84564802224FD45C78211CA9DADBB36F745F7ACF7B73EC80B216EEC75484939F2436821C3A"],
 ['I352123196723', "https://apps.sd.gov/ph14over100birthrec/resultDetail.aspx?args=B7173D5000910C4994EA3F845648022234D7896589B1367F9188ED5B8990A4EBC9532113169133FC160478AD372B567F"],
 ['I352123196721', "https://apps.sd.gov/ph14over100birthrec/resultDetail.aspx?args=B7173D5000910C4994EA3F84564802224AA88BF1221D058DF60E394E8781BAA693ECBB3401761948115F18367FBE816A"],
 ['I352123196721', "https://www.vlm.cem.va.gov/HAROLDWILLIAMKOSOLA/E5F95C1"],
 ['I79006781081', "https://www.vlm.cem.va.gov/MARVINHENRYKOSOLA/970595E"],
 ['I352123196728', "https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/sd/butte-county/ed/10-26/m-t0627-03850-00321.jpg"],
]) {
 assert.ok(savedRecordsForIndividual(effective.individuals.get(id), effective.sources).some(row => row.url === url && row.kind !== 'linked-photo'), id);
}
assert.equal(effective.individuals.get('I79006781081').death.date, '4 APR 1998');
assert.equal(effective.individuals.get('I352123196721').death.date, '19 March 1995');
assert.ok(effective.individuals.get('I352123196721').rawLines.includes('1 MILI U.S. Army, corporal'));
assert.ok(effective.individuals.get('I79006781081').rawLines.includes('1 MILI U.S. Army, sergeant'));

// Move the older sister's 1910 citation without merging either sibling.
const olderAladalo = effective.individuals.get('I79007525425');
const youngerAladalo = effective.individuals.get('I79008109403');
const originalHelenBlock = raw.match(/^0 @I79008109403@ INDI\r?\n[\s\S]*?(?=^0 )/m)?.[0] || '';
const projectedHelenBlock = reconciled.match(/^0 @I79008109403@ INDI\r?\n[\s\S]*?(?=^0 )/m)?.[0] || '';
assert.equal((originalHelenBlock.match(/157476297/g) || []).length, 5);
assert.ok(projectedHelenBlock && !projectedHelenBlock.includes('157476297'));
assert.ok(!/^2 DATE 1910\r?$/m.test(projectedHelenBlock));
assert.ok(projectedHelenBlock.includes('26 may 1910'));
for (const id of ['O833','O151','O245','F1420']) assert.ok(projectedHelenBlock.includes('@'+id+'@'), id);
const originalAliceBlock = raw.match(/^0 @I79007525425@ INDI\r?\n[\s\S]*?(?=^0 )/m)?.[0] || '';
const projectedAliceBlock = reconciled.match(/^0 @I79007525425@ INDI\r?\n[\s\S]*?(?=^0 )/m)?.[0] || '';
assert.deepEqual(projectedAliceBlock.match(/^1 OBJE .+/gm), originalAliceBlock.match(/^1 OBJE .+/gm));
const correctHelen = savedRecordsForIndividual(youngerAladalo, effective.sources);
assert.ok(correctHelen.some(r => r.url === 'https://archive.org/download/14thcensusofpopu1721unit/page/n380.jpg' && !/Ancestry record reference/.test(r.detail)));
assert.ok(!correctHelen.some(r => r.url?.includes('157476297') || r.url?.includes('page/n768.jpg')));
assert.ok(savedRecordsForIndividual(olderAladalo, effective.sources).some(r => r.url === 'https://archive.org/download/13thcensus1910po1483unit/page/n768.jpg'));

assert.ok(correctHelen.some(r => r.url === 'https://apps.sd.gov/ph14over100birthrec/resultDetail.aspx?args=B7173D5000910C4994EA3F8456480222560C7555F0F55D4036AE7D624E6183E9EBD285B1E47F350D1943FBD8F907BB6B' && r.kind === 'source'));
assert.ok(savedRecordsForIndividual(olderAladalo, effective.sources).some(r => r.url === 'https://apps.sd.gov/ph14over100birthrec/resultDetail.aspx?args=B7173D5000910C4994EA3F8456480222CC689D6F7D43DB59E50CE4615C20C56676135501E8366A4F9201B19F01FABD63' && r.kind === 'source'));

// Two separate sisters in Terraville; Blaine still shows both under the same parents.
const fannieDrew = effective.individuals.get('I79005299026');
const jennieHentila = effective.individuals.get('I79005865805');
assert.equal(fannieDrew.birth.date, '14 October 1893');
assert.equal(fannieDrew.death.date, '8 June 1962');
assert.ok(fannieDrew.rawLines.includes('2 DATE 11 JUN 1962'));
assert.ok(fannieDrew.rawLines.includes('2 DATE Oct 1894'));
assert.ok(!fannieDrew.rawLines.some(line => /_APID .*59815883/.test(line)));
assert.ok(jennieHentila.rawLines.some(line => /_APID .*59815883/.test(line)));
assert.deepEqual(fannieDrew.fams, ['F1321','F1322']);
for (const url of ["https://archive.org/download/12thcensusofpopu1551unit/page/n315.jpg", "https://archive.org/download/13thcensus1910po1477unit/page/n803.jpg", "https://www.interment.net/data/us/sd/butte/pineslope/surnames-c-f.htm"]) {
 assert.ok(savedRecordsForIndividual(fannieDrew,effective.sources).some(row=>row.url===url),url);
}
assert.ok(savedRecordsForIndividual(jennieHentila,effective.sources).some(row=>row.url==="https://archive.org/download/12thcensusofpopu1551unit/page/n315.jpg"));
assert.ok(!savedRecordsForIndividual(jennieHentila,effective.sources).some(row=>row.url==="https://www.interment.net/data/us/sd/butte/pineslope/surnames-c-f.htm"));
