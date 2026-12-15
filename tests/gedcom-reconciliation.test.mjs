import fs from 'node:fs';
import assert from 'node:assert/strict';
import { parseGedcomFamilies, savedRecordsForIndividual } from '../src/gedcom-family-parser.js';
import { approvedMerges, approvedFamilyMerges, reconcileGedcom } from '../src/gedcom-reconciliation.js';
import { loadFamily } from '../src/data.js';
import { resolveTreePersonLink } from '../src/browser-tree-view.js';

const path = fs.readdirSync(new URL('../', import.meta.url)).find(p => p.endsWith('.ged'));
const source = fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const rawPeople = new Set(), rawFamilies = new Map();
let current = null;
for (const line of source.split(/\r?\n/)) {
  const header = line.match(/^0 @([^@]+)@ (INDI|FAM)\s*$/);
  if (header) {
    current = null;
    if (header[2] === 'INDI') {
      assert.ok(!rawPeople.has(header[1]), 'duplicate person ID in archival source');
      rawPeople.add(header[1]);
    } else {
      assert.ok(!rawFamilies.has(header[1]), 'duplicate family ID in archival source');
      current = { husb: null, wife: null, children: [] };
      rawFamilies.set(header[1], current);
    }
  } else if (/^0 /.test(line)) current = null;
  else if (current) {
    const member = line.match(/^1 (HUSB|WIFE|CHIL) @([^@]+)@\s*$/);
    if (member?.[1] === 'CHIL') current.children.push(member[2]);
    else if (member) current[member[1].toLowerCase()] = member[2];
  }
}

const aliases = new Map(approvedMerges.map(({ remove, keep }) => [remove, keep]));
assert.equal(aliases.size, approvedMerges.length, 'an archival ID has multiple approved mappings');
for (const [remove, keep] of aliases) {
  assert.ok(rawPeople.has(remove) && rawPeople.has(keep), 'approved mapping must connect source IDs');
}
function canonicalId(id) {
  const seen = new Set();
  while (aliases.has(id)) {
    assert.ok(!seen.has(id), 'approved mappings must not contain a cycle');
    seen.add(id);
    id = aliases.get(id);
  }
  return id;
}

function relationshipKey(type, familyId, from, to) {
  const endpoints = type === 'spouse' ? [from, to].sort() : [from, to];
  return JSON.stringify([type, familyId, ...endpoints]);
}

function assertSameSet(actual, expected, label) {
  const missing = [...expected].filter(value => !actual.has(value));
  const extra = [...actual].filter(value => !expected.has(value));
  assert.deepEqual({ missing, extra }, { missing: [], extra: [] }, label);
}

const parsed = parseGedcomFamilies(source);
assert.equal(parsed.warnings.length, 0, 'archival parser emitted warnings');
for (const [id, person] of parsed.individuals) {
  for (const { familyId } of person.famc) {
    assert.ok(rawFamilies.get(familyId)?.children.includes(id), 'archival child reference is not reciprocal');
  }
  for (const familyId of person.fams) {
    const family = rawFamilies.get(familyId);
    assert.ok(family && [family.husb, family.wife].includes(id), 'archival spouse reference is not reciprocal');
  }
}

globalThis.document = { baseURI: 'https://example.invalid/' };
globalThis.fetch = async () => ({ ok: true, text: async () => source });
const tree = await loadFamily();
// The separate approved-corrections test independently verifies every archival-to-effective change.
const effective = parseGedcomFamilies(reconcileGedcom(source));
const takaloMathias = effective.individuals.get('I40538616879');
assert.ok(takaloMathias);
assert.deepEqual(takaloMathias.famc.map(({ familyId }) => familyId), ['F816']);
assert.ok(takaloMathias.rawLines.join('\n').includes('1 BIRT\n2 DATE 2 MAR 1810'));
assert.ok(takaloMathias.rawLines.join('\n').includes('1 BAPM\n2 DATE 5 MAR 1810'));
assert.ok(savedRecordsForIndividual(takaloMathias, effective.sources).some(record =>
  record.url.includes('syntyneet-vihityt-kuolleet_1782-1840_ik337/66.htm')));
assert.ok(takaloMathias.rawLines.join('\n').includes('1 BURI\n2 DATE 30 NOV 1823'));
assert.ok(savedRecordsForIndividual(takaloMathias, effective.sources).some(record => record.url.endsWith('/176.htm')));
const takaloHelena = effective.individuals.get('I40538616875');
assert.equal(takaloHelena.death.date, '9 FEB 1838');
assert.equal(takaloHelena.rawLines.filter(line => line === '1 DEAT').length, 1);
assert.ok(savedRecordsForIndividual(takaloHelena, effective.sources).some(record => record.url.endsWith('/183.htm')));
assert.equal(takaloHelena.birth.date, '17 JUN 1768');
assert.ok(takaloHelena.rawLines.join('\n').includes('1 BAPM\n2 DATE 19 JUN 1768'));
assert.ok(savedRecordsForIndividual(takaloHelena, effective.sources).some(record => record.url.endsWith('/5882166659/50')));
assert.deepEqual(takaloHelena.famc.map(({ familyId }) => familyId), ['F158']);
assert.ok(takaloHelena.rawLines.includes('2 SOUR @S_LAA_PYHAJOKI_TAKALO_EILOLA_1763_1768@'));
assert.ok(savedRecordsForIndividual(takaloHelena, effective.sources).some(record => record.url.endsWith('/134.htm')));
const helenaParents = effective.families.get('F158');
assert.equal(helenaParents.husb, 'I40538616876');
assert.equal(helenaParents.wife, 'I40538616024');
assert.equal(helenaParents.marriage.date, '11 DEC 1765');
assert.ok(helenaParents.rawLines.includes('2 SOUR @S_LAA_PYHAJOKI_TAKALO_LANGILA_MARR_1765@'));
const eiloProbate = effective.families.get('F824');
assert.equal(eiloProbate.husb, 'I40538616880');
assert.equal(eiloProbate.wife, 'I40538615720');
const eiloHeirs = ['I40538615383','I40538616876','I40538615432','I40538615414','I40538615424'];
assert.deepEqual(eiloProbate.children, eiloHeirs);
for (const id of [eiloProbate.husb, eiloProbate.wife, ...eiloHeirs]) {
  const p = effective.individuals.get(id);
  assert.ok(savedRecordsForIndividual(p, effective.sources).some(record => record.url.endsWith('/5457951587/329')), id);
}
assert.ok(effective.individuals.get(eiloProbate.husb).rawLines.includes('1 OCCU Taxpaying farmer'));
assert.equal(effective.individuals.get(eiloProbate.husb).death.date, '19 MAY 1765');
assert.equal(effective.individuals.get(eiloProbate.wife).death.date, '8 OCT 1759');
assert.ok(effective.individuals.get('I40538615383').rawLines.some(line => line.includes('second entry under 4 April 1764')));
const boomsCemetery = 'St. Anthony Catholic Cemetery, Helena, Huron, Michigan, USA';
for (const [id, date, page] of [
  ['I_LAA_HELEN_EPPENBROCK_BOOMS', '9 JAN 2000', 11],
  ['I_LAA_LEROY_BOOMS_1910', '31 MAY 1993', 12],
  ['I_LAA_VIRGINIA_WRUBEL_BOOMS', '3 SEP 2005', 12],
]) {
  const person = effective.individuals.get(id);
  assert.equal(person.death.date, date);
  assert.ok(person.rawLines.join('\n').includes('1 BURI\n2 PLAC ' + boomsCemetery));
  assert.ok(savedRecordsForIndividual(person, effective.sources).some(record => record.url.endsWith('b-obituaries.pdf#page=' + page)));
}
const boomsFamily = effective.families.get('F_LAA_LEROY_BOOMS_HELEN_EPPENBROCK');
assert.deepEqual(boomsFamily.children, ['I_LAA_MARVIN_BOOMS_1936']);
assert.equal(boomsFamily.wife, 'I_LAA_HELEN_EPPENBROCK_BOOMS');
assert.equal(boomsFamily.husb, 'I_LAA_LEROY_BOOMS_1910');
assert.equal(boomsFamily.marriage.date, 'ABT 29 MAY 1935');
assert.match(boomsFamily.marriage.place, /^Saints Peter and Paul Catholic Church, Ruth,/);
assert.ok(boomsFamily.rawLines.includes('2 SOUR @S_LAA_HARBOR_BEACH_TIMES_BOOMS_WEDDING_1935@'));
assert.ok(boomsFamily.rawLines.includes('2 SOUR @S_LAA_GENTNER_BOOMS_MARRIAGE_12834@'));
for (const id of [boomsFamily.wife, boomsFamily.husb, 'I_LAA_ROMANUS_EPPENBROCK_1907']) {
  const person = effective.individuals.get(id);
  assert.ok(savedRecordsForIndividual(person, effective.sources).some(record => record.url.includes('ad355f0b-eff9-4bfd-938c-6db18b4b85ec')));
}

const boomsBirthFamily = effective.families.get('F_LAA_JOHN_BOOMS_ELIZABETH_BISCHER');
assert.equal(boomsBirthFamily.husb, 'I_LAA_JOHN_BOOMS_HUSBAND_OF_ELIZABETH');
assert.equal(boomsBirthFamily.wife, 'I_LAA_ELIZABETH_BISCHER_BOOMS');
assert.deepEqual(boomsBirthFamily.children, ["I_LAA_ROMAN_BOOMS_CHILD_OF_JOHN", "I_LAA_CLARA_BOOMS_CHILD_OF_JOHN", "I_LAA_ARTHUR_BOOMS_CHILD_OF_JOHN", "I_LAA_LORETTA_BOOMS_CHILD_OF_JOHN", "I_LAA_WILFRED_BOOMS_CHILD_OF_JOHN", "I_LAA_ALMA_BOOMS_CHILD_OF_JOHN", "I_LAA_BERNETTA_BOOMS_CHILD_OF_JOHN", "I_LAA_LEROY_BOOMS_1910", "I_LAA_ROSALINE_BOOMS_CHILD_OF_JOHN", "I_LAA_EMMA_BOOMS_CHILD_OF_JOHN", "I_LAA_MARGARET_BOOMS_CHILD_OF_JOHN", "I_LAA_BERNARD_BOOMS_CHILD_OF_JOHN", "I_LAA_LEONARD_BOOMS_CHILD_OF_JOHN"]);
for (const id of [boomsBirthFamily.husb, boomsBirthFamily.wife, ...boomsBirthFamily.children]) {
  const person = effective.individuals.get(id);
  assert.ok(person.death, id + ' is documented deceased');
  assert.ok(savedRecordsForIndividual(person, effective.sources).some(record => record.url.endsWith('/n607/mode/1up')), id);
  assert.ok(person.rawLines.includes('2 PLAC Sherman Township, Huron, Michigan, USA'), id);
}
const linkedLeroy = effective.individuals.get('I_LAA_LEROY_BOOMS_1910');
assert.deepEqual(linkedLeroy.famc.map(({ familyId }) => familyId), ['F_LAA_JOHN_BOOMS_ELIZABETH_BISCHER']);
assert.ok(linkedLeroy.rawLines.includes('1 FAMS @F_LAA_LEROY_BOOMS_HELEN_EPPENBROCK@'));

const messingFamily = effective.families.get('F_LAA_BERNARD_MESSING_ROSALINE_BOOMS');
assert.equal(messingFamily.husb, 'I_LAA_BERNARD_MESSING_19100130');
assert.equal(messingFamily.wife, 'I_LAA_ROSALINE_BOOMS_CHILD_OF_JOHN');
assert.deepEqual(messingFamily.children, ['I_LAA_RICHARD_ARTHUR_MESSING_19380411', 'I_LAA_FREDERICK_MESSING_SON_OF_BERNARD']);
assert.equal(messingFamily.marriage.date, '23 MAY 1936');
assert.match(messingFamily.marriage.place, /^St[.] Anthony Catholic Church, Helena,/);
assert.deepEqual(effective.individuals.get('I_LAA_ROSALINE_BOOMS_CHILD_OF_JOHN').famc.map(x=>x.familyId), ['F_LAA_JOHN_BOOMS_ELIZABETH_BISCHER']);
for (const id of ['I_LAA_BERNARD_MESSING_19100130', 'I_LAA_ROSALINE_BOOMS_CHILD_OF_JOHN', 'I_LAA_RICHARD_ARTHUR_MESSING_19380411']) {
  const row = effective.individuals.get(id);
  assert.ok(savedRecordsForIndividual(row,effective.sources).some(r=>r.url.endsWith('00815.jpg')));
}
assert.ok(savedRecordsForIndividual(effective.individuals.get('I_LAA_RICHARD_ARTHUR_MESSING_19380411'),effective.sources).some(r=>r.url.endsWith('Messing_Richard_2025-06-08.jpg')));
assert.equal(effective.individuals.get('I_LAA_FREDERICK_MESSING_SON_OF_BERNARD').death.date, 'BEF 3 FEB 2006');
assert.match(effective.individuals.get('I_LAA_HELEN_EPPENBROCK_BOOMS').rawLines.join('\n'), /1 DEAT\n2 DATE 9 JAN 2000\n2 PLAC Harbor Beach/);

const takaloWedding = effective.families.get('F816');
assert.equal(takaloWedding.marriage.date, '18 DEC 1794');
assert.ok(takaloWedding.rawLines.includes('2 SOUR @S_LAA_MERIJARVI_KAUPPILA_EILOLA_MARR_1794@'));
assert.equal(takaloWedding.husb, 'I40538615716');
assert.equal(takaloWedding.wife, 'I40538616875');
const people = new Set(tree.people.map(person => person.id));
const families = new Map(tree.families.map(family => [family.id, family]));
assert.equal(people.size, tree.people.length, 'duplicate person ID in app');
assert.equal(families.size, tree.families.length, 'duplicate family ID in app');
assertSameSet(people, new Set(effective.individuals.keys()), 'app people differ from effective GEDCOM IDs');
// Every existing approved identity alias follows the same bookmark policy as
// the app. A historical record still marked potentially living is excluded.
const publicIds = new Set(tree.people.filter(p => !p.privateRelative).map(p => p.id));
const personById = new Map(tree.people.map(p => [p.id, p]));
const georgeCostello = effective.individuals.get('I_LAA_GEORGE_COSTELLO_SPOUSE_LORRAINE');
const lorraineCostello = effective.individuals.get('I_LAA_LORRAINE_THERESA_GENTNER_1931');
assert.ok(georgeCostello.rawLines.includes('2 DATE 7 FEB 1929'));
assert.ok(georgeCostello.rawLines.includes('2 DATE 22 OCT 2007'));
assert.ok(!georgeCostello.rawLines.includes('2 DATE 21 OCT 2001'), 'exclude the other George');
for (const [person, id] of [[georgeCostello, '21016740'], [lorraineCostello, '21016741']]) {
  assert.deepEqual(person.fams, ['F_LAA_GEORGE_COSTELLO_LORRAINE_GENTNER']);
  assert.ok(person.rawLines.includes('1 BURI'));
  assert.ok(person.rawLines.includes('2 PLAC Resurrection Cemetery, Clinton Township, Macomb, Michigan, USA'));
  assert.ok(savedRecordsForIndividual(person, effective.sources).some(record => record.url.includes(id)));
}
const wygockiHousehold = effective.families.get('F_LAA_JAN_WYGOCKI_THERESIA_DYSARSZ');
assert.deepEqual(wygockiHousehold.marriage, {
  date: '22 OCT 1888', place: 'St. Albertus Catholic Church, Detroit, Wayne County, Michigan, USA',
});
assert.deepEqual([wygockiHousehold.husb, wygockiHousehold.wife, ...wygockiHousehold.children], [
  'I_LAA_JAN_WYGOCKI_DETROIT', 'I_LAA_THERESIA_DYSARZ_WYSIN_1869', 'I_LAA_WILHELM_WYGOCKI_18891113',
  'I_LAA_CLARA_WYGOCKI_18990127', 'I_LAA_JOHN_WYGOCKI_D19140613', 'I_LAA_RICHARD_WYGOCKI_19111019',
]);
for (const id of [wygockiHousehold.husb, wygockiHousehold.wife]) {
  const person = effective.individuals.get(id);
  assert.ok(person.fams.includes(wygockiHousehold.id));
  assert.ok(savedRecordsForIndividual(person, effective.sources)
    .some(record => record.url.endsWith('Marriage_Extractions_1872-1912.pdf#page=34')));
}
const cussonHousehold = effective.families.get('F774');
const originalCussonHousehold = parsed.families.get('F774');
assert.deepEqual([cussonHousehold.husb, cussonHousehold.wife, cussonHousehold.children, cussonHousehold.marriage], [originalCussonHousehold.husb, originalCussonHousehold.wife, originalCussonHousehold.children, originalCussonHousehold.marriage]);
assert.ok(cussonHousehold.rawLines.includes('1 MARC'), 'distinguish the contract from the performed marriage');
for (const id of ['I352484824510', 'I352484824527']) {
  const individual = effective.individuals.get(id);
  assert.deepEqual(individual.famc, parsed.individuals.get(id).famc);
  assert.ok(publicIds.has(id) && !personById.get(id).militaryRole);
  const record = savedRecordsForIndividual(individual, effective.sources).find(entry => entry.title.includes('Batiscan marriage contract'));
  assert.match(record.title, /3 March 1672$/);
  assert.match(record.url, /erBq4k5cqUEFwg2ISrL8uQ/);
}
const pierreSoldier = personById.get('I40538615493');
assert.equal(pierreSoldier.militaryRole, 'Soldier');
assert.ok(publicIds.has(pierreSoldier.id) && !pierreSoldier.living);
assert.deepEqual(effective.individuals.get(pierreSoldier.id).fams, parsed.individuals.get(pierreSoldier.id).fams);
assert.ok(effective.individuals.get(pierreSoldier.id).rawLines.includes('1 TITL (Soldat de Desgrais)'));
const pierreServiceRecord = savedRecordsForIndividual(effective.individuals.get(pierreSoldier.id), effective.sources)
  .find(record => record.title.includes('Pierre Généreux and Françoise Dessureau'));
assert.match(pierreServiceRecord.url, /#page=14$/);
assert.match(pierreServiceRecord.detail, /figure 4/);
for (const {remove} of approvedMerges) {
  const keep = canonicalId(remove);
  assert(!people.has(remove), 'retired bookmark ID must not come back as a second tree record');
  const retained = personById.get(keep);
  const expected = retained && publicIds.has(keep) && !retained.living ? keep : null;
  const resolved = resolveTreePersonLink('@' + remove.toLowerCase() + '@', tree.people, publicIds, approvedMerges);
  assert.equal(resolved?.id ?? null, expected, 'legacy bookmark policy for ' + remove);
}

assertSameSet(new Set(families.keys()), new Set(effective.families.keys()), 'app families differ from effective GEDCOM IDs');

const expectedEdges = new Set();
const affectedEdges = new Set();
function expectEdge(type, familyId, from, to) {
  const key = relationshipKey(type, familyId, canonicalId(from), canonicalId(to));
  expectedEdges.add(key);
  if (aliases.has(from) || aliases.has(to)) affectedEdges.add(key);
}
for (const [id, raw] of effective.families) {
  const family = families.get(id);
  assert.equal(family.husb, canonicalId(raw.husb), 'husband role changed in ' + id);
  assert.equal(family.wife, canonicalId(raw.wife), 'wife role changed in ' + id);
  const children = new Set(family.children);
  assert.equal(children.size, family.children.length, 'duplicate child in app family ' + id);
  assertSameSet(children, new Set(raw.children.map(canonicalId)), 'children changed in ' + id);
  for (const parent of [raw.husb, raw.wife].filter(Boolean)) {
    for (const child of raw.children) expectEdge('parent', id, parent, child);
  }
  if (raw.husb && raw.wife) expectEdge('spouse', id, raw.husb, raw.wife);
}

const edges = new Set(tree.relationships.map(({ type, familyId, from, to }) => {
  assert.ok(['spouse', 'parent', 'alternate-parent'].includes(type), 'unexpected app relationship type');
  return relationshipKey(type === 'spouse' ? type : 'parent', familyId, from, to);
}));
assert.equal(edges.size, tree.relationships.length, 'duplicate app relationship');
assertSameSet(edges, expectedEdges, 'app relationships differ from effective GEDCOM relationships');
const familyAliases = new Map(approvedFamilyMerges.map(({ remove, keep }) => [remove, keep]));
// Continue explicitly checking all links involving the approved identity aliases.
for (const [id, family] of rawFamilies) {
  for (const parent of [family.husb, family.wife].filter(Boolean)) {
    for (const child of family.children) if (aliases.has(parent) || aliases.has(child)) {
      const k=relationshipKey('parent',familyAliases.get(id)??id,canonicalId(parent),canonicalId(child));
      // The original baptism places this duplicate in F1967, not in the father's first union.
      if(id==='F798'&&child==='I40538616851'){
        assert.ok(!edges.has(k),'contradicted parent link survived the Merijärvi correction');
        continue;
      }
      if(id==='F1253'&&child==='I352058970749'){
        assert.ok(!edges.has(k),'contradicted parent link survived the Karstula correction');
        continue;
      }
      if(id==='F2892'&&['I79006781083','I79006781079'].includes(child)){
        assert.ok(!edges.has(k),'contradicted Kosola duplicate parent link survived');
        continue;
      }
      assert.ok(edges.has(k), 'approved identity merge lost parent link '+k); affectedEdges.add(k);
    }
  }
  if (family.husb && family.wife && (aliases.has(family.husb)||aliases.has(family.wife))) {
    const k=relationshipKey('spouse',familyAliases.get(id)??id,canonicalId(family.husb),canonicalId(family.wife));
    assert.ok(edges.has(k),'approved identity merge lost spouse link '+k); affectedEdges.add(k);
  }
}
const lorraineOrigin = effective.families.get('F_LAA_ORRIN_GENTNER_MARY_ROSE_COOK');
const lorraineMarriage = effective.families.get('F_LAA_GEORGE_COSTELLO_LORRAINE_GENTNER');
const lorraine = effective.individuals.get('I_LAA_LORRAINE_THERESA_GENTNER_1931');
const george = effective.individuals.get('I_LAA_GEORGE_COSTELLO_SPOUSE_LORRAINE');
assert.deepEqual(lorraineOrigin.children, [
  'I_LAA_BEATRICE_A_GENTNER_1924', 'I_LAA_MARVIN_A_GENTNER_1926',
  'I_LAA_LORRAINE_THERESA_GENTNER_1931',
]);
assert.deepEqual(lorraine.famc.map(link => link.familyId), [lorraineOrigin.id]);
assert.deepEqual(lorraine.fams, [lorraineMarriage.id]);
assert.deepEqual(george.fams, [lorraineMarriage.id]);
assert.equal(lorraine.birth.date, '30 JUL 1931');
assert.equal(lorraine.death.date, '28 MAR 2011');
assert.equal(george.death.date, '22 OCT 2007');
assert.equal(lorraineMarriage.marriage.date, '19 JUL 1952');
assert.deepEqual(lorraineMarriage.children, []);
// Donna's Gentner collateral household: two deceased profiles and documented Navy service.
const gerald = effective.individuals.get('I_LAA_GERALD_JEROME_OMARA_1941');
const lawrence = effective.individuals.get('I_LAA_LAWRENCE_OMARA_RITA');
const rita = effective.individuals.get('I_LAA_RITA_OMARA_GENTNER');
const omaraHousehold = families.get('F_LAA_LAWRENCE_OMARA_RITA_GENTNER');
assert.deepEqual(gerald.famc.map(link => link.familyId), [omaraHousehold.id]);
assert.deepEqual(lawrence.fams, [omaraHousehold.id]);
assert.ok(rita.fams.includes(omaraHousehold.id));
assert.ok(rita.famc.some(link => link.familyId === 'F_LAA_AUGUST_GENTNER_CAROLINE_HUNSINGER'));
assert.deepEqual(omaraHousehold.children, [gerald.id]);
assert.equal(omaraHousehold.husb, lawrence.id);
assert.equal(omaraHousehold.wife, rita.id);
assert.ok(!omaraHousehold.marriage?.date);
assert.equal(gerald.birth.date, '4 JAN 1941');
const censusSource = 'S_LAA_NARA_1950_PORT_HURON_OMARA';
for (const person of [gerald, rita]) {
  assert.match(person.rawLines.join('\n'), /^1 RESI\n2 DATE 1950\n2 PLAC Port Huron Township, St. Clair, Michigan, USA/m);
  assert.ok(savedRecordsForIndividual(person, effective.sources).some(record => record.url.includes('148819-0038.jpg')));
}
assert.ok(rita.rawLines.includes('2 SOUR @' + censusSource + '@'));
assert.ok(lawrence.rawLines.includes('1 OCCU Electrician'));
assert.ok(lawrence.rawLines.includes("1 NAME Lawrence A. /O'Mara/"));

assert.equal(gerald.death.date, '17 OCT 2020');
assert.equal(tree.people.find(person => person.id === gerald.id)?.militaryRole, 'U.S. Navy, Petty Officer Second Class');
assert.ok(savedRecordsForIndividual(gerald, effective.sources).some(record => record.url.includes('serenitycovington.com')));
assert.ok(savedRecordsForIndividual(gerald, effective.sources).some(record => record.url.includes('page=614')));
console.log('GEDCOM_RECONCILIATION ' + JSON.stringify({
  rawPeople: rawPeople.size,
  treePeople: people.size,
  families: families.size,
  relationships: edges.size,
  approvedAliases: aliases.size,
  preservedAliasAffectedRelationships: affectedEdges.size,
}));
