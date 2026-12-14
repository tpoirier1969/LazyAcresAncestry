import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseGedcomFamilies, primaryFamilyOfOrigin, validateGedcomFamilyGraph, savedRecordsForIndividual } from '../src/gedcom-family-parser.js';
import { reconcileGedcom } from '../src/gedcom-reconciliation.js';
import { recordedServiceRoles } from '../src/historical-distinction.js';

const original = fs.readFileSync(new URL('../Poirier - Hillman - Kauppila - Eilola - Bucco - Sortonen - Perreault - Stella families..ged', import.meta.url), 'utf8');
const raw = parseGedcomFamilies(original);
const effective = parseGedcomFamilies(reconcileGedcom(original));

// F1955 contained two exports of the same Wayne register entry. Preserve the
// more complete dated event and test the location the application actually reads.
const archivedMitchell = raw.families.get('F1955');
const datedMitchell = effective.families.get('F1955');
assert.equal(archivedMitchell.marriage.place, 'Wayne');
assert.deepEqual(datedMitchell.marriage, {date: '4 Aug 1934', place: 'Detroit, Wayne, Michigan, USA'});
for (const field of ['husb', 'wife', 'children']) assert.deepEqual(datedMitchell[field], archivedMitchell[field]);
const mitchellBlock = reconcileGedcom(original).split(/(?=^0 @)/m).find(block=>block.startsWith('0 @F1955@ FAM'));
assert.equal(mitchellBlock.match(/^1 MARR$/gm)?.length, 1);
for (const ref of ['_HPID 1,9093::1944267', '_WPID 1,9093::4755543']) assert(mitchellBlock.includes(ref));

const stanleyDarcy = effective.individuals.get('I352464242899');
const stanleyRaw = raw.individuals.get('I352464242899');
assert.match(stanleyDarcy.rawLines.join('\n'), /S_LAA_NARA_1920_DETROIT_PETRONELA[\s\S]+lines 54 and 61\. Stanislaw, five, born in Michigan/);
assert.deepEqual(stanleyDarcy.birth, stanleyRaw.birth);
assert.deepEqual(stanleyDarcy.death, stanleyRaw.death);
assert.deepEqual(stanleyDarcy.famc, stanleyRaw.famc);
assert.deepEqual(stanleyDarcy.fams, stanleyRaw.fams);

const joseph1914 = effective.individuals.get('I352464242896');
const josephArchive = raw.individuals.get('I352464242896');
const josephLines = joseph1914.rawLines.join('\n');
assert.match(josephLines, /^1 NAME Joseph \/Izydorczyk\/$/m);
assert.equal(joseph1914.birth.date, '11 Feb 1913');
assert.equal(joseph1914.birth.place, 'New Castle, Lawrence County, Pennsylvania, USA');
assert.equal(josephLines.match(/^1 BIRT$/gm)?.length, 1);
assert.match(josephLines, /1 BURI\n2 PLAC Mount Olivet Cemetery/);
assert.match(josephLines, /archival 12 February transcription/);
assert.match(josephLines, /S_LAA_MI_JOSEPH_IZYDORCZYK_DEATH_1914/);
assert.deepEqual(joseph1914.death.date, josephArchive.death.date);
assert.deepEqual(joseph1914.famc, josephArchive.famc);
assert.deepEqual(joseph1914.fams, josephArchive.fams);

const frankDarcyJr = effective.individuals.get('I352464242907');
const frankDarcyRaw = raw.individuals.get('I352464242907');
assert.equal(frankDarcyJr.birth.date, frankDarcyRaw.birth.date);
assert.equal(frankDarcyJr.birth.place, 'Pittsburgh, Allegheny County, Pennsylvania, USA');
assert.equal(frankDarcyRaw.birth.place, 'New Castle, Lawrence, Pennsylvania, USA');
assert.match(frankDarcyJr.rawLines.join('\n'), /certificate 139792/);
assert.deepEqual(frankDarcyJr.famc, frankDarcyRaw.famc);
assert.deepEqual(frankDarcyJr.fams, frankDarcyRaw.fams);
assert.deepEqual(frankDarcyJr.death, frankDarcyRaw.death);

const annBielicki = effective.individuals.get('I352464242891');
const annLines = annBielicki.rawLines.join('\n');
assert.equal(annBielicki.death.date, '20 Jan 1978');
assert.equal(annLines.match(/^1 DEAT$/gm)?.length, 1);
assert.match(annLines, /uncited 29 January 1978/);
assert.match(annLines, /californiadeathrecords\.com\/death\/ann_bielicki_born_1905_died_1978_5125807/);
assert.match(raw.individuals.get('I352464242891').rawLines.join('\n'), /^2 DATE 29 Jan 1978$/m);
assert.deepEqual(annBielicki.famc, raw.individuals.get('I352464242891').famc);
assert.deepEqual(annBielicki.fams, raw.individuals.get('I352464242891').fams);

const albert1950 = effective.individuals.get('I_LAA_ALBERT_ANTHONY_LEWANDOWSKI_1965');
const mary1950 = effective.individuals.get('I_LAA_MARY_ANN_CEBULSKI_19000804');
const lewandowskiFamily = effective.families.get('F_LAA_ALBERT_LEWANDOWSKI_MARY_CEBULSKI');
assert.equal(albert1950.birth.date, 'ABT 1889');
assert(!albert1950.birth.place, 'census country label is not a verified hometown');
assert.equal(albert1950.death.date, '1965');
assert.match(albert1950.rawLines.join('\n'), /1 OCCU Assembler at a tile company\n2 DATE 1950/);
assert.match(mary1950.rawLines.join('\n'), /1 RESI\n2 DATE 1950[^]*?S_LAA_OWOSSO_LEWANDOWSKI_1950/);
assert.equal(mary1950.birth.date, '4 AUG 1900');
assert.deepEqual([lewandowskiFamily.husb, lewandowskiFamily.wife, lewandowskiFamily.children],
  ['I_LAA_ALBERT_ANTHONY_LEWANDOWSKI_1965', 'I_LAA_MARY_ANN_CEBULSKI_19000804', ['I_LAA_ERWIN_S_LEWANDOWSKI_19210204']]);
assert(effective.sources.has('S_LAA_OWOSSO_LEWANDOWSKI_1950'));

const erwin = effective.individuals.get('I_LAA_ERWIN_S_LEWANDOWSKI_19210204');
assert.equal(erwin.birth.date, '4 FEB 1921');
assert.equal(erwin.death.date, '4 SEP 2003');
assert.equal(primaryFamilyOfOrigin(erwin), 'F_LAA_ALBERT_LEWANDOWSKI_MARY_CEBULSKI');
assert.match(erwin.rawLines.join('\n'), /1 OCCU Airplane mechanic and corporal, U.S. Army Air Forces, World War II/);
assert.match(erwin.rawLines.join('\n'), /1 BURI\n2 PLAC St\. Paul Cemetery, Owosso[^]*?S_LAA_ERWIN_LEWANDOWSKI_VA_NGL/);
assert.doesNotMatch(erwin.rawLines.join('\n'), /1 BURI\n2 DATE|^1 (OBJE|FAMS)\b/m, 'no burial date, image or spouse inferred');
assert(effective.sources.has('S_LAA_ERWIN_LEWANDOWSKI_VA_NGL'));
assert(effective.sources.has('S_LAA_OWOSSO_ERWIN_S_LEWANDOWSKI_2003'));

const janego1950Id = 'S_LAA_OWOSSO_JANEGO_1950';
const janegoFrank = effective.individuals.get('I_LAA_FRANK_R_JANEGO_19160920');
const janegoHelen = effective.individuals.get('I_LAA_HELEN_A_CEBULSKI_19151201');
for (const spouse of [janegoFrank, janegoHelen]) {
  assert.match(spouse.rawLines.join('\n'), /1 RESI\n2 DATE 1950\n2 PLAC Owosso[^]*?S_LAA_OWOSSO_JANEGO_1950/);
}
assert.match(janegoFrank.rawLines.join('\n'), /1 OCCU Trimmed car interiors at an automobile plant\n2 DATE 1950/);
assert.match(janegoHelen.rawLines.join('\n'), /1 OCCU Motor inspector at an electric-motor plant\n2 DATE 1950/);
assert.equal(janegoFrank.birth.date, '20 SEP 1916');
assert.equal(janegoHelen.birth.date, '1 DEC 1915');
assert.deepEqual(effective.families.get('F_LAA_FRANK_JANEGO_HELEN_CEBULSKI').children, []);
assert(effective.sources.has(janego1950Id));

const celia1950 = effective.individuals.get('I_LAA_CECILIA_JANKOWIAK_CEBULSKI_19560501');
assert.match(celia1950.rawLines.join('\n'), /1 RESI\n2 DATE 1950[^]*?S_LAA_OWOSSO_CELIA_CEBULSKI_1950/);
assert(!celia1950.birth?.place, 'the 1950 country label does not establish a precise birthplace');
assert.equal(celia1950.death.date, '1 MAY 1956');
assert(effective.sources.has('S_LAA_OWOSSO_CELIA_CEBULSKI_1950'));
const joseph1950 = effective.individuals.get('I_LAA_JOSEPH_F_CEBULSKI_1910');
assert.match(joseph1950.rawLines.join('\n'), /1 OCCU Maintenance in automobile manufacturing\n2 DATE 1950/);
assert.equal(joseph1950.death.date, '1962');
assert.deepEqual(effective.families.get('F_LAA_JOSEPH_CEBULSKI_HELEN_KUSSY').children, ['I_LAA_ROBERT_D_CEBULSKI_19500203']);

const eduard = effective.individuals.get('I_LAA_EDUARD_WROBLEWSKI_18980811');
assert(!raw.individuals.has(eduard.id), 'Eduard was missing from the archival tree');
assert.equal(eduard.name, 'Eduard Wróblewski');
assert.equal(eduard.birth.date, '11 AUG 1898');
assert(!eduard.birth.place, 'the baptism location is not a separate birthplace');
assert.match(eduard.rawLines.join('\n'), /1 BAPM\n2 DATE 14 AUG 1898\n2 PLAC St\. Albertus/);
assert.match(eduard.rawLines.join('\n'), /S_LAA_ST_ALBERTUS_WROBLEWSKI_BAPTISMS/);
assert.deepEqual(eduard.famc.map(entry => entry.familyId), ['F1559']);
assert.deepEqual(effective.families.get('F1559').children, [...raw.families.get('F1559').children, eduard.id]);
assert.equal(effective.families.get('F1559').husb, raw.families.get('F1559').husb);
assert.equal(effective.families.get('F1559').wife, raw.families.get('F1559').wife);

const diana = effective.individuals.get('I352435524214');
assert.equal(diana.birth.date, '29 JUL 1939');
assert.equal(diana.death.date, '28 OCT 2025');
assert.equal(raw.individuals.get(diana.id).birth.date, 'abt 1939');
assert.notEqual(diana.name, '');
assert(effective.individuals.get('I352464229895').alternateNames.includes('Mary Paulikis'));
assert.equal(effective.families.get('F1018').marriage.date, '19 MAY 1923', 'the citation’s record date is not the couple’s marriage');
assert.equal(effective.families.get('F1974').marriage.date, '1847');
assert.match(effective.families.get('F1974').marriage.place, /^Pogorzelica/);
assert.match(effective.families.get('F2374').marriage.place, /^Nietrzanowo/);
const casimirMarriage = effective.families.get('F2313');
assert.equal(raw.families.get('F2313').marriage.date, undefined);
assert.equal(casimirMarriage.marriage.date, '5 AUG 1928');
assert.match(casimirMarriage.marriage.place, /^Keturvalakiai/);
assert.match(casimirMarriage.rawLines.join('\n'), /1722\/1\/3, folio 58, act 32/);
assert.match(casimirMarriage.rawLines.join('\n'), /does not name Joseph Liepinaitis/);
assert.ok(effective.sources.has('S_LAA_KETURVALAKIAI_1928_LIEPINAITIS_JAKUBYNAITE'));
for (const id of ['F1018', 'F2352', 'F1974', 'F2374', 'F2313', 'F2007']) {
  const parentChildren = f => [f.husb, f.wife, f.children];
  assert.deepEqual(parentChildren(effective.families.get(id)), parentChildren(raw.families.get(id)),
    'facts are enriched on established IDs without changing the family links');
}
const later = effective.families.get('F_LAA_PIOTR_BACHOR_JOZEFA_LISIECKA');
assert.equal(later.husb, 'I_LAA_PIOTR_BACHOR_KRETKOW');
assert.equal(later.wife, 'I_LAA_JOZEFA_LISIECKA_PAKULSKA');
assert.match(later.rawLines.join('\n'), /BaSIA 3242371/);
const children = [
  ['I_LAA_MARYANNA_BACHOR_1877', '1877', 2415201],
  ['I_LAA_JOHANN_BACHOR_1878', '1878', 1197442],
  ['I_LAA_BALBINA_BACHOR_1882', '1882', 1206146],
];
assert.deepEqual(later.children, children.map(([id]) => id));
for (const [id, year, index] of children) {
  const p = effective.individuals.get(id);
  assert(!raw.individuals.has(id));
  assert.equal(p.birth.date, year);
  assert.match(p.rawLines.join('\n'), new RegExp('BaSIA ' + index));
}
assert.deepEqual(effective.families.get('F_LAA_ANTONI_PAKULSKI_JOZEFA_LISIECKA').children,
  ['I_LAA_WERONIKA_PAKULSKA_1886'], 'Weronika remains in the earlier household');
const janice = effective.individuals.get('I352507544314');
const lauretta = effective.individuals.get('I352466056882');
assert.equal(janice.name, 'Janice Marie Guzdzial');
assert.equal(janice.birth.date, '12 OCT 1943');
assert.equal(janice.death.date, '13 APR 2024');
assert(janice.alternateNames.includes('Janice Marie Badder'));
assert(janice.alternateNames.includes('Janice M Gugdzial'));
assert.equal(lauretta.name, 'Lauretta A Guzdzial');
assert(lauretta.alternateNames.includes('Lauretta A Gugdzial'));
assert(lauretta.alternateNames.includes('Laurie Mazur'));
assert.deepEqual(lauretta.death, raw.individuals.get(lauretta.id).death);
assert.deepEqual(effective.families.get('F2021').children, raw.families.get('F2021').children);
assert.match(janice.rawLines.join('\n'), /S_LAA_NARA_1950_SOUTHFIELD_GUZDZIAL/);
const angeline = effective.individuals.get('I352466056881');
const ellis = effective.families.get('F_LAA_ANGELINE_GUZDZIAL_JACK_ELLIS');
const jack = effective.individuals.get('I_LAA_JACK_ELLIS_1946');
const earlierJack = effective.individuals.get('I_LAA_JACK_ELLIS_ANGELINE');
const marcie = effective.individuals.get('I_LAA_MARCI_E_BIRK_ELLIS');
const jackChildren = effective.families.get('F_LAA_JACK_ELLIS_1946_CHILD');
assert(angeline.alternateNames.includes('Angeline D. Ellis'));
assert.match(angeline.rawLines.join('\n'), /1 FAMC @F982@/);
assert.match(angeline.rawLines.join('\n'), /1 OBJE @O320@/);
assert.deepEqual(effective.families.get('F982').children, raw.families.get('F982').children);
assert.equal(ellis.wife, angeline.id);
assert.equal(ellis.husb, earlierJack.id);
assert.deepEqual(ellis.children, [jack.id]);
assert.notEqual(jack.id, earlierJack.id);
assert.equal(jack.birth.date, '6 OCT 1946');
assert.equal(jack.death.date, '23 FEB 2026');
assert.equal(jackChildren.husb, jack.id);
assert(!jackChildren.wife, 'no second parent inferred');
assert.deepEqual(jackChildren.children, [marcie.id]);
assert(marcie.alternateNames.includes('Marcia Birk'));
assert.equal(marcie.death.date, 'BEF 27 DEC 2017');
assert(effective.sources.has('S_LAA_ELLIS_JACK_FUNERAL_2026'));
const dennis = effective.individuals.get('I352465322650');
const archivedDennis = raw.individuals.get(dennis.id);
assert.equal(dennis.name, 'Dennis E. Smallwood');
assert(dennis.alternateNames.includes('Dennis Janish I. Smallwood'));
assert.deepEqual(dennis.famc, archivedDennis.famc);
assert.deepEqual(dennis.birth, archivedDennis.birth);
assert.deepEqual(dennis.death, archivedDennis.death);
assert.match(dennis.rawLines.join('\n'), /1 OBJE @O2236@/);
assert(effective.sources.has('S_LAA_UCSD_DENNIS_SMALLWOOD_MEMORIAL'));
// Original census locates the household; preserve the archived family and identifiers.
const southfieldSource = 'S_LAA_NARA_1950_SOUTHFIELD_OZARZAK';
for (const [id, line, image] of [
  ['I352464252278', '4', 'O1042'],
  ['I352464438784', '5', 'O1095'],
  ['I352464438792', '6', 'O1467'],
  ['I352464438793', '7', 'O2925'],
]) {
  const person = effective.individuals.get(id);
  const originalPerson = raw.individuals.get(id);
  const lines = person.rawLines.join('\n');
  assert(lines.includes('SOUR @' + southfieldSource + '@'));
  assert(lines.includes('dwelling 569, line ' + line + '.'));
  assert(lines.includes('1 OBJE @' + image + '@'));
  if (id !== 'I352464438784') assert.deepEqual(person.famc, originalPerson.famc);
  assert.deepEqual(person.birth, originalPerson.birth);
}

const gentnerSource = 'S_LAA_NARA_1900_SAND_BEACH_GENTNER';
const gentnerOrigin = 'F_LAA_JACOB_GENTNER_MAGDALENA_ESSENMACHER';
const laurettaCensus = effective.individuals.get('I352464438784');
const archivedLaurettaCensus = raw.individuals.get('I352464438784');
assert.deepEqual(archivedLaurettaCensus.famc, []);
assert.equal(primaryFamilyOfOrigin(laurettaCensus), gentnerOrigin);
assert.deepEqual(laurettaCensus.fams, archivedLaurettaCensus.fams);
assert.deepEqual(laurettaCensus.birth, archivedLaurettaCensus.birth);
assert.deepEqual(laurettaCensus.death, archivedLaurettaCensus.death);
assert.deepEqual(laurettaCensus.rawLines.filter(line => /^1 OBJE /.test(line)), archivedLaurettaCensus.rawLines.filter(line => /^1 OBJE /.test(line)));
const gentnerHousehold = effective.families.get(gentnerOrigin);
assert.equal(gentnerHousehold.husb, 'I_LAA_JACOB_GENTNER_1867');
assert.equal(gentnerHousehold.wife, 'I_LAA_MAGDALENA_ESSENMACHER_1870');
const gentnerLaterChildren = ["I_LAA_EDNA_IRENE_GENTNER_1900","I_LAA_GENEVIEVE_M_GENTNER_1903","I_LAA_NORMAN_L_GENTNER_1905","I_LAA_BERNETTA_ROSE_GENTNER_1907"];
assert.deepEqual(gentnerHousehold.children, ["I_LAA_AUGUST_GENTNER_1891","I_LAA_ORRIN_GENTNER_1893","I_LAA_ARTHUR_GENTNER_1896","I352464438784",...gentnerLaterChildren]);
for (const id of gentnerHousehold.children) assert.equal(primaryFamilyOfOrigin(effective.individuals.get(id)), gentnerOrigin);
assert.match(effective.individuals.get('I_LAA_JACOB_GENTNER_1867').rawLines.join('\n'), /1 OCCU Farmer[\s\S]+1 IMMI\n2 DATE 1872/);
const jacobGentner = effective.individuals.get('I_LAA_JACOB_GENTNER_1867');
assert.equal(jacobGentner.birth.date, 'FEB 1867');
assert.deepEqual(jacobGentner.death, {date:'29 OCT 1940',place:'Home for the Aged, Detroit, Wayne, Michigan, USA'});
assert.deepEqual(jacobGentner.burials, [{date:'2 NOV 1940',place:'Mount Olivet Cemetery, Detroit, Wayne, Michigan, USA'}]);
assert(savedRecordsForIndividual(jacobGentner, effective.sources).some(record => record.url?.includes('Jacob-Gentner-21218052')));
assert(savedRecordsForIndividual(jacobGentner, effective.sources).some(record => record.url?.includes('a49bbdbf-4c33-4337-b91b-bf1ea0ed449c')));

assert.match(effective.individuals.get('I_LAA_JACOB_GENTNER_1867').rawLines.join(' '), /1 OCCU Carpenter 2 DATE 1925/);
const magdalenaObituary = effective.individuals.get('I_LAA_MAGDALENA_ESSENMACHER_1870');
assert.equal(magdalenaObituary.birth.date, 'MAR 1870');
assert.equal(magdalenaObituary.death.date, '2 AUG 1925');
assert.match(magdalenaObituary.death.place, /^Harbor Beach Hospital, Harbor Beach/);
assert.deepEqual(magdalenaObituary.burials, [{place:'Mount Olivet Cemetery, Detroit, Wayne, Michigan, USA'}]);
assert(magdalenaObituary.alternateNames.includes('Magdalene Gentner'));
assert.doesNotMatch(magdalenaObituary.rawLines.join('\n'), /^1 (FAMC|OBJE)\b/m);
const magdalenaRecords = savedRecordsForIndividual(magdalenaObituary, effective.sources);
for (const locator of ['IO_b1e99ba7-912e-4d0d-8866-10d57bc1db02','Magdalene-Gentner-21218053']) {
  assert(magdalenaRecords.some(record => record.url?.includes(locator)));
}
assert.match(magdalenaObituary.rawLines.join(' '), /2 DATE ABT 1921 2 PLAC Detroit/);
assert(effective.sources.has('S_LAA_HARBOR_BEACH_TIMES_MAGDALENA_GENTNER_19250807'));
assert.match(laurettaCensus.rawLines.join('\n'), /S_LAA_NARA_1900_SAND_BEACH_GENTNER[\s\S]+household 125, line 36/);
assert(effective.sources.has(gentnerSource));
assert(effective.sources.has('S_LAA_NARA_1910_SAND_BEACH_GENTNER'));
for (const id of gentnerLaterChildren) assert(effective.individuals.get(id).rawLines.some(line => line.includes('S_LAA_NARA_1910_SAND_BEACH_GENTNER')));
assert.match(effective.individuals.get('I_LAA_GENEVIEVE_M_GENTNER_1903').rawLines.join('\n'), /Daughter marked G/);
assert.equal(effective.individuals.get('I_LAA_EDNA_IRENE_GENTNER_1900').death.date, '4 MAY 1986');

const zickelHousehold = effective.families.get('F_LAA_HARRY_ZICKEL_GENEVIEVE_GENTNER');
const harryZickel = effective.individuals.get('I_LAA_HARRY_PARKER_ZICKEL');
const genevieveZickel = effective.individuals.get('I_LAA_GENEVIEVE_M_GENTNER_1903');
assert.equal(zickelHousehold.husb, harryZickel.id);
assert.equal(zickelHousehold.wife, genevieveZickel.id);
assert.deepEqual(zickelHousehold.children, []);
assert.equal(zickelHousehold.marriage?.date, '26 NOV 1931');
assert.equal(zickelHousehold.marriage?.place, undefined);
assert.equal(primaryFamilyOfOrigin(genevieveZickel), gentnerOrigin);
assert(genevieveZickel.fams.includes(zickelHousehold.id));
assert(genevieveZickel.alternateNames.includes('Genevieve M. Zickel'));
assert.equal(harryZickel.death.date, '15 AUG 1965');
assert.equal(harryZickel.death.place, undefined);
assert(effective.sources.has('S_LAA_HARBOR_BEACH_TIMES_ZICKEL_1965'));

const h1950 = effective.families.get('F_LAA_GERALD_HIGGINS_BERNETTA_GENTNER');
const b1950 = effective.families.get('F_LAA_ALOYSIUS_BARNOFF_EDNA_GENTNER');
assert.equal(h1950.husb, 'I_LAA_GERALD_W_HIGGINS_1906');
assert.equal(h1950.wife, 'I_LAA_BERNETTA_ROSE_GENTNER_1907');
assert.deepEqual(h1950.children, ['I_LAA_BLAIR_W_HIGGINS_1929', 'I_LAA_JAMES_A_HIGGINS_1932']);
const blair = effective.individuals.get('I_LAA_BLAIR_W_HIGGINS_1929');
assert.equal(primaryFamilyOfOrigin(blair), 'F_LAA_GERALD_HIGGINS_BERNETTA_GENTNER');
assert.equal(blair.death.date, '1994');
assert.equal(blair.death.place, undefined);
assert.match(blair.rawLines.join(' '), /Sheet 5B, line 50/);
assert(effective.individuals.get('I_LAA_JAMES_A_HIGGINS_1932').alternateNames.includes('Allan Higgins'));
assert.match(effective.individuals.get('I_LAA_NORMAN_L_GENTNER_1905').rawLines.join(' '), /brother-in-law of Gerald Higgins/);
assert(effective.sources.has('S_LAA_NARA_1940_SOUTHFIELD_GENTNER_SIBLINGS'));
assert.equal(b1950.husb, 'I_LAA_ALOYSIUS_BARNOFF_1901');
assert.equal(b1950.wife, 'I_LAA_EDNA_IRENE_GENTNER_1900');
assert.deepEqual(b1950.children, []);
assert.equal(primaryFamilyOfOrigin(effective.individuals.get('I_LAA_JAMES_A_HIGGINS_1932')), 'F_LAA_GERALD_HIGGINS_BERNETTA_GENTNER');
assert.equal(effective.individuals.get('I_LAA_ALOYSIUS_BARNOFF_1901').death.date, '16 DEC 1968');
assert(effective.individuals.get('I_LAA_BERNETTA_ROSE_GENTNER_1907').alternateNames.includes('Bernarda R. Higgins'));
assert(effective.individuals.get('I_LAA_EDNA_IRENE_GENTNER_1900').alternateNames.includes('Edna Irene Barnoff'));
assert.match(effective.individuals.get('I_LAA_EDNA_IRENE_GENTNER_1900').rawLines.join('\n'), /1 OCCU Bookkeeper at a paving contractor/);
assert(effective.sources.has('S_LAA_NARA_1950_SOUTHFIELD_GENTNER_SISTERS'));
const sheila = effective.individuals.get('I352464438793');
assert(sheila.alternateNames.includes('Sheila Bice'));
assert.equal(sheila.death.date, '31 May 2003');
assert.equal(sheila.death.place, 'Southfield, Oakland, Michigan, USA');
assert.match(sheila.rawLines.join('\n'), /Providence Hospital/);
assert.match(effective.individuals.get('I352464438792').rawLines.join('\n'), /1 OCCU Bricklayer in home construction/);
assert(effective.sources.has(southfieldSource));
assert(effective.sources.has('S_LAA_FARMINGTON_OBSERVER_BICE_20030605'));
assert.deepEqual(effective.families.get('F2022').children, raw.families.get('F2022').children);
assert.deepEqual(effective.families.get('F1078').children, raw.families.get('F1078').children);
const samuelsHousehold = effective.families.get('F1020');
const originalSamuels = raw.families.get('F1020');
assert.equal(samuelsHousehold.husb, originalSamuels.husb);
assert.equal(samuelsHousehold.wife, originalSamuels.wife);
assert.deepEqual(samuelsHousehold.children, ['I352464367000', 'I352435524214']);
assert.match(samuelsHousehold.rawLines.join('\n'), /_FREL adopted/);
assert.deepEqual(effective.families.get('F1018').children, raw.families.get('F1018').children);
assert.deepEqual(effective.families.get('F2007').children, raw.families.get('F2007').children);
for (const [id, relationship] of [['I352464367000','stepson'], ['I352435524214','stepdaughter']]) {
  const child = effective.individuals.get(id);
  assert.deepEqual(child.famc, [{familyId:'F1018',pedigree:null},{familyId:'F1020',pedigree:'step'}]);
  assert.equal(primaryFamilyOfOrigin(child), 'F1018');
  assert(child.rawLines.join('\n').includes(relationship));
  assert(effective.relationships.some(r => r.familyId === 'F1020' && r.from === samuelsHousehold.husb &&
     r.to === id && r.type === 'alternate-parent' && r.pedigree === 'step'));
}
for (const [id,line] of [['I352464367185','10'], ['I352464229895','11']]) {
  const notes = effective.individuals.get(id).rawLines.join('\n');
  assert.match(notes, /S_LAA_NARA_1950_DETROIT_SAMUELS/);
  assert(notes.includes('dwelling 220, line ' + line));
}
assert(effective.sources.has('S_LAA_NARA_1950_DETROIT_SAMUELS'));
const originalSources = {
  'I352464221724': ['1920', '1930'],
  'I352464229895': ['1930', '1940'],
  'I352464367000': ['1930', '1940'],
  'I352435524214': ['1940'],
};
for (const [id, years] of Object.entries(originalSources)) {
  const person = effective.individuals.get(id);
  for (const year of years) {
    const key = 'S_LAA_NARA_' + year + '_DETROIT_LIEPINAITIS';
    assert(effective.sources.has(key));
    assert(person.rawLines.join('\n').includes('SOUR @' + key + '@'));
  }
}
const elderJoseph = effective.individuals.get('I352464221724');
const elderLines = elderJoseph.rawLines.join('\n');
assert.match(elderLines, /1 OCCU Laborer in an automobile factory/);
assert.match(elderLines, /1 OCCU Carpenter in automobile manufacturing/);
assert.equal((elderLines.match(/2 TYPE Arrival\n2 DATE 1913/g) || []).length, 1);
assert.deepEqual(elderJoseph.birth, raw.individuals.get(elderJoseph.id).birth);
assert.deepEqual(elderJoseph.famc, raw.individuals.get(elderJoseph.id).famc);
assert.deepEqual(effective.families.get('F2007').children, raw.families.get('F2007').children);
const stateCard = 'S_LAA_MICHIGAN_WWI_JOE_LIEPINAITIE_450492';
assert(effective.sources.has(stateCard));
assert.match(elderLines, /1 _MILT\n2 DATE 11 May 1918\n2 PLAC Detroit, Wayne, Michigan, USA/);
assert.match(elderLines, /2 DATE 14 DEC 1918\n2 NOTE Appointed sergeant/);
assert.match(elderLines, /No overseas service recorded on this card/);
assert.match(elderLines, /Card corroborates 25 February 1887/);
assert.match(raw.individuals.get(elderJoseph.id).rawLines.join('\n'), /2 DATE 11 May 1918\n2 PLAC St. Louis/);
const miamiSource = 'S_LAA_NARA_1950_MIAMI_BEACH_DYSARZ';
assert.ok(effective.sources.has(miamiSource));
for (const id of ['I352464591391', 'I352464242894', 'I352464734257']) {
  const profile = effective.individuals.get(id);
  assert.ok(profile.rawLines.join('\n').includes('2 SOUR @' + miamiSource + '@'));
  if (id === 'I352464591391') {
    assert.deepEqual(profile.birth, {date:'27 SEP 1897',place:'Buffalo, Erie, New York, USA'});
    assert.deepEqual(profile.famc, [{familyId:'F_LAA_JOSEPH_DYSARZ_ANTONINA_MALEWSKA',pedigree:null}]);
    assert.match(profile.rawLines.join('\n'), /S_LAA_PGSNYS_LEONARD_DYSARZ_BAPTISM_1897/);
  } else {
    assert.deepEqual(profile.birth, raw.individuals.get(id).birth);
    assert.deepEqual(profile.famc, raw.individuals.get(id).famc);
  }
  assert.deepEqual(profile.fams, raw.individuals.get(id).fams);
}
const art = effective.individuals.get('I352464734257').rawLines.join('\n');
assert.match(art, /1 OCCU Pianist\n2 DATE 1950/);
assert.match(art, /does not establish whether the concert went ahead/);
assert.ok(effective.sources.has('S_LAA_MIDLAND_REPORTER_TELEGRAM_ART_DARCY_1992'));
assert.deepEqual(effective.families.get('F1274'), raw.families.get('F1274'));
const bielicki1940 = 'S_LAA_NARA_1940_DETROIT_BIELICKI';
const bielicki1950 = 'S_LAA_NARA_1950_DETROIT_BIELICKI';
for (const sourceId of [bielicki1940, bielicki1950]) assert.ok(effective.sources.has(sourceId));
for (const id of ['I352464591365', 'I352464242891', 'I352464242904', 'I352465259841']) {
  const person = effective.individuals.get(id);
  assert.deepEqual(person.fams, raw.individuals.get(id).fams);
  assert.deepEqual(person.famc, raw.individuals.get(id).famc);
  assert.deepEqual(person.birth, raw.individuals.get(id).birth);
}
assert.match(effective.individuals.get('I352464591365').rawLines.join('\n'), /1 OCCU Property management/);
assert.match(effective.individuals.get('I352464242891').rawLines.join('\n'), /1 OCCU Bookkeeping machine operator/);
const harry = effective.individuals.get('I352464242904').rawLines.join('\n');
assert.match(harry, /1 NAME Harry \/Darcy\//);
assert.match(harry, /2 DATE 5 APR 1940/);
assert.match(harry, /does not resolve the competing biological parent claims/);
for (const id of ['F1276', 'F2083', 'F1987']) assert.deepEqual(effective.families.get(id), raw.families.get(id));
const polishAnna = effective.individuals.get('I352464244439');
const archivedAnna = raw.individuals.get(polishAnna.id);
assert.equal(polishAnna.name, archivedAnna.name);
assert.ok(polishAnna.alternateNames.includes('Anna Namysłowska'));
assert.equal(polishAnna.death.date, '1912');
assert.ok(!polishAnna.death.place);
assert.match(polishAnna.rawLines.join('\n'), /death entry 131 of 1912/);
assert.match(archivedAnna.death.place, /Detroit/);
const polishIgnatz = effective.individuals.get('I352464244404');
assert.equal(polishIgnatz.death.date, '1918');
assert.ok(!polishIgnatz.death.place);
assert.match(polishIgnatz.rawLines.join('\n'), /death entry 91 of 1918/);
assert.deepEqual(polishIgnatz.famc, raw.individuals.get(polishIgnatz.id).famc);
assert.deepEqual(polishIgnatz.fams, raw.individuals.get(polishIgnatz.id).fams);
assert.deepEqual(effective.individuals.get('I352464242887').death, raw.individuals.get('I352464242887').death);
assert.deepEqual(polishAnna.famc, archivedAnna.famc);
assert.deepEqual(polishAnna.fams, archivedAnna.fams);
for (const id of ['F2444', 'F2094']) {
  const family = effective.families.get(id);
  const archivalFamily = raw.families.get(id);
  assert.deepEqual(family.children, archivalFamily.children);
  assert.equal(family.husband, archivalFamily.husband);
  assert.equal(family.wife, archivalFamily.wife);
  assert.equal(family.marriage.date, archivalFamily.marriage.date);
  assert.equal(family.marriage.place, archivalFamily.marriage.place);
}
assert.match(effective.families.get('F2444').rawLines.join('\n'), /Kretków Roman Catholic marriage, entry 3 of 1867/);
assert.match(effective.families.get('F2094').rawLines.join('\n'), /Żerków civil register entry 30 of 1899/);
const kapralyFamily = effective.families.get('F_LAA_JOSEPH_KAPRALY_SOPHIE_BORON');
assert.equal(kapralyFamily.husb, 'I_LAA_JOSEPH_J_KAPRALY');
assert.equal(kapralyFamily.wife, 'I352465264968');
assert.deepEqual(kapralyFamily.children, ['I_LAA_SUSAN_MARIE_MCCONNELL']);
assert.ok(!kapralyFamily.marriage?.date);
assert.deepEqual(effective.families.get('F1709'), raw.families.get('F1709'));
const sophieBoron = effective.individuals.get(kapralyFamily.wife);
assert.deepEqual(sophieBoron.famc, raw.individuals.get(sophieBoron.id).famc);
assert.ok(sophieBoron.fams.includes(kapralyFamily.id));
assert.ok(sophieBoron.alternateNames.includes('Sophie Kapraly'));
const susan = effective.individuals.get(kapralyFamily.children[0]);
assert.equal(susan.birth.date, '18 OCT 1950');
assert.equal(susan.death.date, '9 JAN 2021');
assert.equal(susan.fams.length, 0);
assert.ok(effective.sources.has('S_LAA_NARA_1950_NEW_CASTLE_BORON'));
assert.ok(effective.sources.has('S_LAA_MCCONNELL_FAMILY_NOTICE_2021'));
assert.ok(!effective.sources.get('S_LAA_MCCONNELL_FAMILY_NOTICE_2021').rawLines.join('\n').includes('http'));
const indexedPolishChildren = [
  ['I352464242887', '1546631'], ['I352464381734', '1507623'],
  ['I352464381736', '1549241'], ['I352464381737', '922418'],
  ['I352464381733', '1242910'], ['I352464381738', '1013294'],
  ['I352464381743', '1150628'],
];
for (const [id, record] of indexedPolishChildren) {
  const current = effective.individuals.get(id), archived = raw.individuals.get(id);
  assert.ok(current.rawLines.join('\n').includes('BaSIA ' + record));
  assert.deepEqual(current.birth, archived.birth);
  assert.deepEqual(current.death, archived.death);
  assert.deepEqual(current.famc, archived.famc);
}
assert.ok(effective.sources.has('S_LAA_BASIA_KRETKOW_ZERKOW_IZYDORCZYK_SIBLINGS'));
for (const id of ['I352465264966', 'I352464381743', 'I352465264973', 'I352465264968', 'I352465264971']) {
  const current = effective.individuals.get(id), archived = raw.individuals.get(id);
  assert.match(current.rawLines.join('\n'), /2 DATE 11 APR 1940[\s\S]*?S_LAA_NARA_1940_NEW_CASTLE_BORON/);
  assert.deepEqual(current.birth, archived.birth);
  assert.deepEqual(current.death, archived.death);
  assert.deepEqual(current.famc, archived.famc);
}
assert.match(sophieBoron.rawLines.join('\n'), /1 OCCU Sorter in a bronze works/);
const josephBoron = effective.individuals.get('I352465264971').rawLines.join('\n');
assert.match(josephBoron, /1 OCCU Truck driver/);
assert.match(josephBoron, /distinct from Sophie’s later husband Joseph Kapraly/);

const boronCensus1920 = 'S_LAA_NARA_1920_NEW_CASTLE_BORON';
const boronCensus1930 = 'S_LAA_NARA_1930_NEW_CASTLE_BORON';
assert.match(effective.sources.get(boronCensus1920).rawLines.join('\n'), /T625 reel 1586, dwelling 164, family 200/);
assert.match(effective.sources.get(boronCensus1930).rawLines.join('\n'), /T626 reel 2060, dwelling 146, family 159/);
for (const [id, line1920, line1930] of [
  ['I352465264966', 32, 44], ['I352464381743', 33, 45], ['I352465264971', 34, 46],
  ['I352465264980', 35, 47], ['I352465264973', 36, 48], ['I352465264968', null, 49],
]) {
  const current = effective.individuals.get(id), archived = raw.individuals.get(id);
  const lines = current.rawLines.join('\n');
  const place = 'New Castle, Lawrence County, Pennsylvania, USA';
  if (line1920 === null) assert.ok(!lines.includes(boronCensus1920));
  else assert.ok(lines.includes(`1 RESI\n2 DATE 10 JAN 1920\n2 PLAC ${place}\n2 SOUR @${boronCensus1920}@\n3 PAGE Line ${line1920}:`));
  assert.ok(lines.includes(`1 RESI\n2 DATE 10 APR 1930\n2 PLAC ${place}\n2 SOUR @${boronCensus1930}@\n3 PAGE Line ${line1930}:`));
  assert.deepEqual(current.birth, archived.birth);
  assert.deepEqual(current.death, archived.death);
  assert.deepEqual(current.famc, archived.famc);
}

assert.ok(effective.sources.has('S_LAA_PA_ARCHIVES_BORON_BIRTH_INDEXES'));
assert.ok(effective.sources.has('S_LAA_PA_ARCHIVES_GABRIEL_BORON_1958'));
for (const [id, reference, sourceId] of [
  ['I352465264971', 'file 222823', 'S_LAA_PA_ARCHIVES_BORON_BIRTH_INDEXES'],
  ['I352465264980', 'file 155792', 'S_LAA_PA_ARCHIVES_BORON_BIRTH_INDEXES'],
  ['I352465264973', 'file 212426', 'S_LAA_PA_ARCHIVES_BORON_BIRTH_INDEXES'],
  ['I352465264966', 'state file 46327', 'S_LAA_PA_ARCHIVES_GABRIEL_BORON_1958'],
]) {
  const current = effective.individuals.get(id), archived = raw.individuals.get(id);
  const lines = current.rawLines.join('\n');
  assert.ok(lines.includes(reference) && lines.includes(sourceId));
  assert.deepEqual(current.birth, archived.birth);
  assert.deepEqual(current.death, archived.death);
  assert.deepEqual(current.famc, archived.famc);
}
const gertrudeBoron = effective.individuals.get('I352465264973');
assert.match(gertrudeBoron.rawLines.join('\n'), /18 December 1916 rather than the archived 15 December/);

const maryDarcy = effective.individuals.get('I352464594220');
const archivedMaryDarcy = raw.individuals.get('I352464594220');
assert.deepEqual(maryDarcy.birth, archivedMaryDarcy.birth);
assert.deepEqual(maryDarcy.death, archivedMaryDarcy.death);
assert.deepEqual(maryDarcy.famc, archivedMaryDarcy.famc);
assert.deepEqual(maryDarcy.fams, archivedMaryDarcy.fams);
assert.ok(maryDarcy.alternateNames.includes('Mary Traverso'));
assert.match(maryDarcy.rawLines.join('\n'), /April 19 county and May 3 city memorials/);
assert.ok(effective.sources.has('S_LAA_SIR17_DARCY_TRAVERSO_2021'));
assert.ok(effective.sources.has('S_LAA_SANTA_ROSA_MARY_TRAVERSO_2016'));
assert.deepEqual(effective.families.get('F1032'), raw.families.get('F1032'));

const stadlerObituary = 'S_LAA_NORTHVILLE_RECORD_HENRIETTA_STADLER_2001';
const henriettaStadler = effective.individuals.get('I352464242903');
const albertStadler = effective.individuals.get('I352464594281');
assert.ok(henriettaStadler.alternateNames.includes('Henrietta A. Stadler'));
assert.equal(henriettaStadler.birth.place, 'Union Township, Lawrence County, Pennsylvania, USA');
assert.deepEqual(henriettaStadler.death, raw.individuals.get(henriettaStadler.id).death);
assert.match(henriettaStadler.rawLines.join('\n'), /1 BURI\n2 PLAC Mount Olivet Cemetery, Detroit/);
assert.equal(albertStadler.death.date, '1993');
assert.ok(!albertStadler.death.place);
assert.ok(effective.sources.has(stadlerObituary));
assert.ok(!effective.sources.get(stadlerObituary).rawLines.join('\n').includes('http'));
assert.deepEqual(effective.families.get('F1956'), raw.families.get('F1956'));

const alo = effective.individuals.get('I352464252415');
const ire = effective.individuals.get('I352464438533');
const groSource = 'S_LAA_GRO_OWCZARZAK_DEATH_INDEX';
assert.ok(effective.sources.has(groSource));
assert.equal(alo.death.place, 'Doncaster registration district, South Yorkshire, England');
assert.equal(alo.death.date, '1977');
assert.match(alo.rawLines.join('\n'), /Doncaster, volume 3, page 592/);
assert.deepEqual(ire.death, raw.individuals.get(ire.id).death);
assert.match(ire.rawLines.join('\n'), /Barnsley, register 411B, page 153/);
assert.ok(alo.alternateNames.includes('Alois Charles Owczarzak'));
assert.ok(ire.alternateNames.includes('Irene Owczarzak'));
for (const p of [alo, ire]) {
  assert.deepEqual(p.birth, raw.individuals.get(p.id).birth);
  assert.deepEqual(p.famc, raw.individuals.get(p.id).famc);
  assert.deepEqual(p.fams, raw.individuals.get(p.id).fams);
}
assert.deepEqual(effective.families.get('F1959'), raw.families.get('F1959'));
const njMary = effective.individuals.get('I352464253034');
const njRoy = effective.individuals.get('I352464435557');
assert.equal(njMary.death.date, raw.individuals.get(njMary.id).death.date);
assert.equal(njMary.death.place, 'Sayreville, Middlesex County, New Jersey, USA');
assert.match(raw.individuals.get(njMary.id).death.place, /^Rahway,/);
assert.match(njMary.rawLines.join('\n'), /48429.*1260 \(Sayreville\).*1278/);
assert.deepEqual(njRoy.death, raw.individuals.get(njRoy.id).death);
assert.match(njRoy.rawLines.join('\n'), /51388.*12786/);
const royObituary = 'S_LAA_ROY_MCMICHAEL_OBITUARY_1955';
assert.match(njRoy.rawLines.join('\n'), /2 SOUR @S_LAA_ROY_MCMICHAEL_OBITUARY_1955@\n3 PAGE 8 December 1955, printed and PDF page 7, column 1/);
const royObituarySource = effective.sources.get(royObituary);
assert.match(royObituarySource.title, /page 7, column 1/);
assert.equal(royObituarySource.url, 'https://www.digifind-it.com/woodbridge/data/newspapers/IndependentLeader/1955/1955-12-08.pdf#page=7');
assert.doesNotMatch(njMary.rawLines.join('\n'), /S_LAA_ROY_MCMICHAEL_OBITUARY_1955/);
for (const person of [njMary, njRoy]) {
  assert.deepEqual(person.famc, raw.individuals.get(person.id).famc);
  assert.deepEqual(person.fams, raw.individuals.get(person.id).fams);
  assert.deepEqual(person.birth, raw.individuals.get(person.id).birth);
}
assert.ok(effective.sources.has('S_LAA_NJ_STATE_DEATH_INDEX_MCMICHAEL'));
assert.deepEqual(effective.families.get('F182'), raw.families.get('F182'));
const peterMcM = effective.individuals.get('I352464435558');
const edwinMcM = effective.individuals.get('I352464435563');
assert.deepEqual(peterMcM.birth, raw.individuals.get(peterMcM.id).birth);
assert.deepEqual(peterMcM.death, raw.individuals.get(peterMcM.id).death);
assert.match(peterMcM.rawLines.join('\n'), /1 BIRT\n2 DATE 18 Nov 1917/);
assert.match(peterMcM.rawLines.join('\n'), /1 BIRT\n2 DATE 18 Nov 1916/);
assert.match(peterMcM.rawLines.join('\n'), /0012035/);
assert.ok(edwinMcM.alternateNames.includes('Edwin F. McMichael'));
assert.equal(recordedServiceRoles(edwinMcM).militaryRole, 'Captain, U.S. Army Air Corps');
assert.equal(recordedServiceRoles(raw.individuals.get(edwinMcM.id)).militaryRole, undefined);
assert.match(edwinMcM.rawLines.join('\n'), /21 missions over Europe before he was wounded/);
assert.match(edwinMcM.rawLines.join('\n'), /1 OCCU Bank employee, J.P. Morgan\/Chase\n2 NOTE Lehigh reports employment of more than 40 years/);
assert.deepEqual(edwinMcM.birth, raw.individuals.get(edwinMcM.id).birth);
assert.deepEqual(edwinMcM.rawLines.filter(l => l.startsWith('1 OBJE ')),raw.individuals.get(edwinMcM.id).rawLines.filter(l => l.startsWith('1 OBJE ')));
assert.deepEqual(edwinMcM.death, raw.individuals.get(edwinMcM.id).death);
assert.match(edwinMcM.rawLines.join('\n'), /1 EDUC Lehigh University, class of 1948\n2 DATE 1 FEB 1948/);
for (const p of [peterMcM, edwinMcM]) {
  assert.deepEqual(p.famc, raw.individuals.get(p.id).famc);
  assert.deepEqual(p.fams, raw.individuals.get(p.id).fams);
}
const weddingMcM = effective.families.get('F1205');
const archiveWeddingMcM = raw.families.get('F1205');
for (const k of ['husband','wife','children']) assert.deepEqual(weddingMcM[k],archiveWeddingMcM[k]);
assert.match(weddingMcM.rawLines.join('\n'), /31 JAN 1948\n2 PLAC Trinity Methodist Church, Rahway/);
assert.deepEqual(effective.families.get('F182'), raw.families.get('F182'));
const leonMcM = effective.individuals.get('I352464435559');
const lillianMcM = effective.individuals.get('I352464435837');
assert.ok(leonMcM.alternateNames.includes('Roy Leon McMichael'));
assert.ok(lillianMcM.alternateNames.includes('Lillian Nelsina McMichael'));
for (const p of [leonMcM, lillianMcM]) {
  for (const k of ['name','famc','fams','birth','death']) assert.deepEqual(p[k],raw.individuals.get(p.id)[k]);
}
const leonWedding = effective.families.get('F1200');
for (const k of ['husband','wife','children']) assert.deepEqual(leonWedding[k],raw.families.get('F1200')[k]);
assert.match(leonWedding.rawLines.join('\n'), /23 Apr 1938\n2 PLAC First Presbyterian Church, Woodbridge/);
assert.ok(effective.sources.has('S_LAA_WOODBRIDGE_LEADER_JOURNAL_NIER_MCMICHAEL_1938'));
const dorothyMcM = effective.individuals.get('I352464435963');
const archivedDorothyMcM = raw.individuals.get(dorothyMcM.id);
for (const k of ['name','famc','fams','birth','death']) assert.deepEqual(dorothyMcM[k],archivedDorothyMcM[k]);
assert.ok(dorothyMcM.alternateNames.includes('Dorothy T. McMichael'));
assert.ok(dorothyMcM.alternateNames.includes('Dorothy Tompkins'));
assert.match(dorothyMcM.rawLines.join('\n'), /0035541.*Elizabeth death/);
const peterMarriageMcM = effective.families.get('F1199');
for (const k of ['husband','wife','children','marriage']) assert.deepEqual(peterMarriageMcM[k],raw.families.get('F1199')[k]);
assert.match(peterMarriageMcM.rawLines.join('\n'), /Dorothy Tompkins and Peter A\. McMichael/);
assert.match(leonWedding.rawLines.join('\n'), /Lillian Nier and Roy L\. McMichael/);
assert.ok(effective.sources.has('S_LAA_NJ_DEATH_INDEX_DOROTHY_MCMICHAEL_1988'));
for (const [id, alias, source, observation] of [
  ['I352464436762', 'Peter Frank Schultz', 'S_LAA_BURTON_PETER_SCHULTZ_1941', /age code 146/],
  ['I352464252915', 'Frances M. Schultz', 'S_LAA_KOKOMO_INDEX_FRANCES_SCHULTZ_1970', /died 13 December 1970/],
  ['I352464436763', 'Rita Patricia (Pat) Corbett', 'S_LAA_CRYSTAL_LAKE_INDEX_RITA_CORBETT_1994', /age 81 conflicts with archival age 72/],
]) {
  const p = effective.individuals.get(id);
  for (const k of ['name','famc','fams','birth','death']) assert.deepEqual(p[k],raw.individuals.get(id)[k]);
  assert.ok(p.alternateNames.includes(alias));
  assert.ok(effective.sources.has(source));
  assert.match(p.rawLines.join('\n'), observation);
}
for (const f of ['F1518','F1519','F1244']) assert.deepEqual(effective.families.get(f),raw.families.get(f));
const henryCorbett = effective.individuals.get('I352464437957');
for (const k of ['name','famc','fams','birth','death']) assert.deepEqual(henryCorbett[k],raw.individuals.get(henryCorbett.id)[k]);
assert.ok(henryCorbett.alternateNames.includes('Henry F. Corbett'));
assert.match(henryCorbett.rawLines.join('\n'), /Pueblo Chieftain on 22 March 1992/);
assert.ok(effective.sources.has('S_LAA_PUEBLO_CHIEFTAIN_HENRY_CORBETT_1992_INDEX'));
assert.match(henryCorbett.rawLines.join('\n'), /Henry F\. and Annie F\./);
assert.ok(effective.sources.has('S_LAA_QUINCY_BIRTH_REGISTER_HENRY_CORBETT_1916'));
for (const [id, alias] of [
  ['I352464252568', 'John Owczarzak'],
  ['I352464437370', 'Gertrude Overpack'],
  ['I352464437372', 'Herbert Owczarzak'],
]) {
  const p = effective.individuals.get(id);
  for (const k of ['name','famc','fams','death']) assert.deepEqual(p[k],raw.individuals.get(id)[k]);
  if (id!=='I352464252568') assert.deepEqual(p.birth,raw.individuals.get(id).birth);
  assert.ok(p.alternateNames.includes(alias));
  assert.match(p.rawLines.join('\n'), /1 BURI\n2 PLAC Holy Cross Cemetery/);
  assert.match(p.rawLines.join('\n'), /lot 20, section W/);
}
assert.deepEqual(effective.families.get('F1658'),raw.families.get('F1658'));
assert.ok(effective.sources.has('S_LAA_HOLY_CROSS_OWCZARZAK_BURIAL_INDEX'));
const stAl = effective.families.get('F2269');
for (const k of ['husband','wife']) assert.deepEqual(stAl[k],raw.families.get('F2269')[k]);
assert.deepEqual(stAl.marriage,{date:'1882',place:'Środa Wielkopolska, Poland'});
assert.deepEqual(new Set(stAl.children),new Set([...raw.families.get('F2269').children,'I_LAA_KATARZYNA_OWCZARCZAK_18920123','I_LAA_EDMUND_OWCZARZAK_19030613']));
const jcParish = effective.individuals.get('I352464252568');
const emParish = effective.individuals.get('I352464252093');
assert.equal(jcParish.birth.date,'18 MAR 1895');
assert.ok(jcParish.rawLines.includes('2 DATE 18 Mar 1896'));
assert.equal(emParish.birth.date,'8 MAY 1902');
assert.ok(emParish.rawLines.includes('2 DATE 28 May 1902'));
for (const [id,d] of [['I352464252657','5 MAR 1893'],['I352464252415','8 MAY 1898'],['I352464252278','15 APR 1900'],['I352464221714','28 JAN 1905']]) {
 const q=effective.individuals.get(id);
 for(const k of ['name','famc','fams','birth']) assert.deepEqual(q[k],raw.individuals.get(id)[k]);
 if (id==='I352464252415') assert.equal(q.death.place,'Doncaster registration district, South Yorkshire, England');
 else assert.deepEqual(q.death,raw.individuals.get(id).death);
 assert.ok(q.rawLines.join('\n').includes('1 BAPM\n2 DATE '+d));
}
const kaParish=effective.individuals.get('I_LAA_KATARZYNA_OWCZARCZAK_18920123');
const edParish=effective.individuals.get('I_LAA_EDMUND_OWCZARZAK_19030613');
assert.equal(kaParish.birth.date,'23 JAN 1892');
assert.equal(edParish.birth.date,'13 JUN 1903');
assert.equal(edParish.death.date,'31 MAR 1907');
assert.ok(edParish.rawLines.join('\n').includes('1 BURI\n2 DATE 3 APR 1907'));
for(const r of [kaParish,edParish]) assert.equal(primaryFamilyOfOrigin(r),'F2269');
assert.deepEqual(effective.individuals.get('I352464438780'),raw.individuals.get('I352464438780'));
const pelagiaShip = effective.individuals.get('I352464253092');
assert.deepEqual(pelagiaShip.birth,raw.individuals.get(pelagiaShip.id).birth);
assert.deepEqual(pelagiaShip.famc,raw.individuals.get(pelagiaShip.id).famc);
assert.equal(pelagiaShip.death.date,'1891');
assert.equal(pelagiaShip.death.place,'At sea, on a voyage from Bremen to Baltimore');
assert.match(pelagiaShip.rawLines.join('\n'), /Reported age seven differs/);
assert.ok(stAl.citations.some(c=>c.sourceId==='S_LAA_BASIA_SRODA_OWCZARZAK_1882_1891'));
assert.match(stAl.rawLines.join('\n'), /Lucas Owczarzak and Magdalena Filary.*Martin Cebulski and Antonina Olejniczak/);

assert.ok(effective.sources.has('S_LAA_NARA_1940_DETROIT_HARTLAND_SCHAEFER'));
for (const [id,line] of [['I352464252657',15],['I352464437119',13],['I352507557714',14]]) {
  const p = effective.individuals.get(id);
  const archival = raw.individuals.get(id);
  for (const k of ['name','birth','death','famc','fams']) assert.deepEqual(p[k],archival[k]);
  assert.match(p.rawLines.join('\n'), new RegExp('sheet 64A, household 217, line '+line));
}
assert.match(effective.individuals.get('I352464252657').rawLines.join('\n'), /Joseph Schaefer, age 48, Michigan-born, widowed/);
assert.deepEqual(effective.families.get('F1586'),raw.families.get('F1586'));
assert.deepEqual(effective.families.get('F1579'),raw.families.get('F1579'));

const harryOriginals = effective.individuals.get('I352464242904');
assert.match(harryOriginals.rawLines.join('\n'), /Henryk, age about four, Michigan-born, recorded as son/);
assert.match(harryOriginals.rawLines.join('\n'), /Harry Izydorczyk, 14, Michigan-born/);
assert.match(harryOriginals.rawLines.join('\n'), /Harry A\. Darcy, age 34/);
for (const sid of ['1920_DETROIT_PETRONELA','1930_DETROIT_HARRY_BIELICKI','1950_FORT_WORTH_DARCY']) {
  assert.ok(effective.sources.has('S_LAA_NARA_'+sid));
  assert.ok(harryOriginals.rawLines.includes('2 SOUR @S_LAA_NARA_'+sid+'@'));
}
for (const k of ['name','birth','death','famc','fams'])
  assert.deepEqual(harryOriginals[k],raw.individuals.get(harryOriginals.id)[k]);
assert.deepEqual(effective.individuals.get('I352465259841'),raw.individuals.get('I352465259841'));
for (const fid of ['F2094','F2083','F1987'])
  for (const k of ['husb','wife','children','marriage'])
    assert.deepEqual(effective.families.get(fid)[k],raw.families.get(fid)[k]);

for (const [id,need] of [
  ['I352464221714', /Harry, age five, Michigan-born, son in the household of Frank and Maggie/],
  ['I352464229812', /Mary, three, Pennsylvania-born, daughter[\s\S]+Maryanna, twelve, Pennsylvania-born/],
  ['I352464242887', /Michael, 26, recorded as brother of the head/]
]) {
  const current=effective.individuals.get(id);
  for(const k of ['name','birth','death','famc','fams']) assert.deepEqual(current[k],raw.individuals.get(id)[k]);
  assert.match(current.rawLines.join('\n'),need);
}
for (const id of ['S_LAA_NARA_1910_PITTSBURGH_IZYDORCZYK','S_LAA_NARA_1910_DETROIT_OWCZARZAK'])
  assert.ok(effective.sources.has(id));
assert.deepEqual(effective.families.get('F915'),raw.families.get('F915'));

assert.ok(effective.sources.has('S_LAA_MACOMB_OBITUARY_INDEX_SCHAFFER_1970_1971'));
assert.match(effective.individuals.get('I352464221714').rawLines.join('\n'), /Jerome J\. Schaffer, age 65, indexed on 30 October 1970/);
assert.match(effective.individuals.get('I352464229812').rawLines.join('\n'), /Darzy is the index’s possible maiden name, not proof of an additional marriage/);

for(const [id,expected] of [
 ['I352464252278',/line 69: Leo, 19, Michigan-born/],
 ['I352464221714',/line 70: Harry, Michigan-born/],
 ['I352464438786',/line 20: Geraldine G\. Guzdzial, 26/],
 ['I352464595814',/mechanic’s helper at an arsenal/],
 ['I352465322648',/Harry R\. Janish Sr\., age 66, indexed under code SHGHS on 2 April 1986/]
]) {
 const a=effective.individuals.get(id), b=raw.individuals.get(id);
 for(const k of ['name','birth','death','famc','fams']) assert.deepEqual(a[k],b[k]);
 assert.match(a.rawLines.join('\n'),expected);
}
for(const fid of ['F1751','F2021','F2022','F2024'])
  for(const k of ['husb','wife','children','marriage'])
    assert.deepEqual(effective.families.get(fid)[k],raw.families.get(fid)[k]);
for (const [id, date, job, scan] of [
  ['I_LAA_SEBASTIAN_GENTNER_1876', '17 APR 1910', 'Farmer', 100],
  ['I_LAA_DAVID_GENTNER_CHILD_OF_ANTHONY', '21 APR 1910', 'Laborer, odd jobs', 103],
]) {
  const person = effective.individuals.get(id);
  const lines = person.rawLines.join('\n');
  assert.ok(lines.includes('1 RESI\n2 DATE ' + date + '\n2 PLAC Ruth, Sherman Township, Huron, Michigan, USA'));
  assert.ok(lines.includes('1 OCCU ' + job + '\n2 DATE ' + date));
  assert.deepEqual(person.famc.map(link => link.familyId), ['F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH']);
  assert.deepEqual(person.fams, scan === 100 ? ['F_LAA_SEBASTIAN_GENTNER_LOUISE'] : []);
  assert.match(lines, scan === 100 ? /Line 53: household head/ : /Line 44: David is the single son/);
}
assert.equal(effective.individuals.get('I_LAA_SEBASTIAN_GENTNER_1876').birth.date, 'MAR 1876');
assert.equal(effective.individuals.get('I_LAA_DAVID_GENTNER_CHILD_OF_ANTHONY').birth.date, 'BEF 1905');

assert.deepEqual(validateGedcomFamilyGraph(effective), []);
console.log('Donna’s verified family details, citation dates, stable links and archive checked');

const stellaBurial = effective.individuals.get('I40538616824');
assert.match(stellaBurial.rawLines.join('\n'), /1 BURI\n2 DATE 31 DEC 1927\n2 PLAC St\. John's Cemetery/);
assert.match(stellaBurial.rawLines.join('\n'), /Paulina Bucco, 1887–1927, shares lot and block 31-28 St\.J\./);
assert.deepEqual(stellaBurial.famc, raw.individuals.get(stellaBurial.id).famc);
assert.ok(effective.sources.has('S_LAA_ISHPEMING_CEMETERY_2025'));
for (const [id, marker] of [['I352464242908', 'IMG0669'], ['I352464594277', 'IMG0670']]) {
  const person = effective.individuals.get(id);
  const entry = person.rawLines.join('\n');
  assert.match(entry, /1 BURI\n2 PLAC Lauderdale Memorial Park/);
  assert.equal(person.rawLines.filter(line => line === '1 BURI').length, 1);
  assert.ok(entry.includes(marker));
  assert.deepEqual(person.death, raw.individuals.get(id).death);
  assert.deepEqual(person.fams, raw.individuals.get(id).fams);
}
assert.ok(effective.sources.has('S_LAA_LAUDERDALE_MEMORIAL_MITCHELL_MARKERS'));

const annHamblin = effective.individuals.get('I352464594310');
const annOriginal = raw.individuals.get(annHamblin.id);
assert.deepEqual(annHamblin.birth, annOriginal.birth);
assert.equal(annOriginal.death.date, undefined);
assert.equal(annHamblin.death.date, '12 AUG 2007');
assert.match(annHamblin.rawLines.join('\n'), /1 BURI\n2 DATE 16 AUG 2007\n2 PLAC Tridell Cemetery/);
assert.match(annHamblin.rawLines.join('\n'), /Unnamed female Hamblin/);
assert.deepEqual(annHamblin.famc, annOriginal.famc);
assert.deepEqual(annHamblin.fams, annOriginal.fams);
for (const id of ['F1931', 'F1789', 'F1835']) {
  const family = effective.families.get(id);
  const original = raw.families.get(id);
  assert.deepEqual([family.husb, family.wife, family.children, family.marriage], [original.husb, original.wife, original.children, original.marriage]);
}
assert.ok(effective.sources.has('S_LAA_UTAH_HAMBLIN_BIRTH_INDEX_H65'));
assert.ok(effective.sources.has('S_LAA_UTAH_TRIDELL_ANN_HAMBLIN_WISCH'));

for (const [id, year, work] of [
  ['I352465264966', '1903', 'Laborer in a car shop'],
  ['I352464381743', '1910', 'Garment factory laborer'],
]) {
  const person = effective.individuals.get(id);
  const original = raw.individuals.get(id);
  const block = person.rawLines.join('\n');
  assert.ok(block.includes('1 OCCU ' + work));
  assert.ok(block.includes('1 IMMI\n2 DATE ABT ' + year + '\n2 PLAC United States'));
  const immigration = block.split('1 IMMI\n')[1];
  assert.match(immigration, /S_LAA_NARA_1920_NEW_CASTLE_BORON/);
  if (year === '1910') assert.match(immigration, /S_LAA_NARA_1930_NEW_CASTLE_BORON/);
  for (const k of ['birth','death','famc','fams']) assert.deepEqual(person[k],original[k]);
}

for (const [id, indexed] of [
  ['I352465264966', '146459'], ['I352464381743', '213984'],
  ['I352465264973', '258824'], ['I352465264971', '214303'],
]) {
  const p = effective.individuals.get(id), a = raw.individuals.get(id);
  assert.ok(p.rawLines.some(line => line.includes(indexed)));
  for (const k of ['birth', 'death', 'famc']) assert.deepEqual(p[k],a[k]);
}
const boronMarriage = effective.families.get('F_LAA_JOSEPH_M_BORON_HELEN_BILLYK');
assert.equal(boronMarriage.husb, 'I352465264971');
assert.equal(boronMarriage.wife, 'I_LAA_HELEN_R_BILLYK');
assert.equal(boronMarriage.marriage.date, '1940');
assert.deepEqual(boronMarriage.children, []);
assert.equal(effective.individuals.get('I_LAA_HELEN_R_BILLYK').death.date, 'BEF 20 APR 1993');
assert.ok(effective.sources.has('S_LAA_NCPL_BORON_FAMILY_NEW_CASTLE_NEWS'));

const smallwoodNotice = 'S_LAA_CRAWFORD_AVALANCHE_EUGENE_SMALLWOOD_1997';
assert.ok(effective.sources.has(smallwoodNotice));
for (const id of ['I352464595858','I352464438785']) {
  const p = effective.individuals.get(id), orig = raw.individuals.get(id);
  const block = p.rawLines.join('\n');
  assert.match(block, /1 RESI\n2 DATE 1964\n2 PLAC Lovells/);
  assert.match(block, /1 EVEN\n2 TYPE Home purchase\n2 DATE MAY 1993\n2 PLAC Grayling Township/);
  assert.ok(block.includes('2 SOUR @' + smallwoodNotice + '@'));
  for (const k of ['birth','death','famc','fams']) assert.deepEqual(p[k],orig[k]);
}
assert.match(effective.individuals.get('I352464595858').rawLines.join('\n'), /1 OCCU Builder/);
assert.deepEqual(effective.families.get('F2024'),raw.families.get('F2024'));

const juneSource = 'S_LAA_CRAWFORD_AVALANCHE_JUNE_SMALLWOOD_2006';
const juneObit = effective.individuals.get('I352464438785');
const juneArchive = raw.individuals.get(juneObit.id);
const juneBlock = juneObit.rawLines.join('\n');
assert.ok(effective.sources.has(juneSource));
assert.match(juneBlock, /1 RESI\n2 DATE BEF 29 JAN 2006\n2 PLAC San Diego area, California, USA/);
assert.match(juneBlock, /Leo and Lauretta Gentner Ozarzak/);
assert.match(juneBlock, /1 DEAT\n2 DATE 29 Jan 2006\n2 PLAC San Diego County, California, USA\n2 SOUR @S_LAA_CRAWFORD_AVALANCHE_JUNE_SMALLWOOD_2006@/);
for (const k of ['birth','death','famc','fams']) assert.deepEqual(juneObit[k],juneArchive[k]);

const infantLeo = effective.individuals.get('I352464438794');
const infantArchive = raw.individuals.get(infantLeo.id);
const infantLeoBlock = infantLeo.rawLines.join('\n');
assert.ok(effective.sources.has('S_LAA_MI_LEO_OWCZARZAK_INFANT_DEATH_1924'));
assert.match(infantLeoBlock, /1 NAME Leo \/Owczarzak\//);
assert.match(infantLeoBlock, /1 BURI\n2 DATE 13 AUG 1924\n2 PLAC Mount Olivet Cemetery/);
assert.match(infantLeoBlock, /parents Leo Owczarzak and Lauretta Gentner/);
for (const k of ['name','birth','death','famc','fams']) assert.deepEqual(infantLeo[k],infantArchive[k]);
assert.equal(primaryFamilyOfOrigin(infantLeo),'F2022');

const teddyId = 'I_LAA_THEODORE_GENTNER_1914';
const teddyFamilyId = 'F_LAA_AUGUST_GENTNER_CAROLINE_HUNSINGER';
const teddy = effective.individuals.get(teddyId);
const teddyFamily = effective.families.get(teddyFamilyId);
assert.equal(raw.individuals.has(teddyId), false);
assert.equal(primaryFamilyOfOrigin(teddy), teddyFamilyId);
assert.deepEqual([teddyFamily.husb, teddyFamily.wife], ['I_LAA_AUGUST_GENTNER_SON_OF_ANTHONY', 'I_LAA_CAROLINE_HUNSINGER_GENTNER']);
assert.deepEqual(teddyFamily.children, ['I_LAA_AGNES_MATILDA_GENTNER_KOSAL', 'I_LAA_JOSEPH_A_GENTNER_1926', 'I_LAA_LAVERNE_GENTNER_1924', teddyId, 'I_LAA_RITA_OMARA_GENTNER', 'I_LAA_WILFRED_GENTNER_1918']);
assert.equal(teddy.birth.date, '25 NOV 1914');
assert.equal(teddy.death.date, '21 APR 1949');
assert.match(teddy.rawLines.join('\n'), /^1 BURI\n2 PLAC Saints Peter and Paul Catholic Cemetery, Ruth/m);
assert.match(teddy.rawLines.join('\n'), /^1 SOUR @S_LAA_TRIBUNE_AGNES_KOSAL_2003@$/m);
assert.ok(effective.sources.has('S_LAA_GENTNER_COMPILATION_AUGUST_HOUSEHOLD'));

const wilfredId = 'I_LAA_WILFRED_GENTNER_1918';
const wilfred = effective.individuals.get(wilfredId);
assert.equal(raw.individuals.has(wilfredId), false);
assert.equal(primaryFamilyOfOrigin(wilfred), teddyFamilyId);
assert.equal(wilfred.birth.date, '1918');
assert.equal(wilfred.death.date, '1978');
const wilfredRecord = wilfred.rawLines.join('\n');
assert.match(wilfredRecord, /^1 BURI\n2 PLAC Saints Peter and Paul Catholic Cemetery, Ruth/m);
assert.match(wilfredRecord, /^1 SOUR @S_LAA_TRIBUNE_AGNES_KOSAL_2003@$/m);
assert.match(wilfredRecord, /^1 SOUR @S_LAA_TRIBUNE_JOSEPH_A_GENTNER_2004@$/m);
assert.doesNotMatch(wilfredRecord, /^1 (FAMS|MILI|OBJE)\b/m);

const ritaGentner = effective.individuals.get('I_LAA_RITA_OMARA_GENTNER');
assert.equal(primaryFamilyOfOrigin(ritaGentner), teddyFamilyId);
assert.equal(ritaGentner.death.date, 'BEF 13 NOV 2003');
assert.equal(ritaGentner.birth.date, 'ABT 1921');
assert.equal(ritaGentner.birth.place, 'Michigan, USA');
assert.match(ritaGentner.rawLines.join('\n'), /^1 OCCU Waitress at a lunch counter$/m);
assert.doesNotMatch(ritaGentner.rawLines.join('\n'), /^1 BURI/m);
assert.deepEqual(ritaGentner.fams, ['F_LAA_LAWRENCE_OMARA_RITA_GENTNER']);
const lanny = effective.individuals.get('I_LAA_LANNY_GENTNER_JOSEPH_JOYCE');
const lannyFamilyId = 'F_LAA_JOSEPH_A_GENTNER_JOYCE_DROPIEWSKI';
const lannyFamily = effective.families.get(lannyFamilyId);
assert.equal(primaryFamilyOfOrigin(lanny), lannyFamilyId);
assert.deepEqual([lannyFamily.husb,lannyFamily.wife,lannyFamily.children], ['I_LAA_JOSEPH_A_GENTNER_1926','I_LAA_JOYCE_E_DROPIEWSKI_GENTNER',[lanny.id]]);
assert.equal(lanny.death.date,'BEF 29 OCT 2004');
assert.doesNotMatch(lanny.rawLines.join('\n'), /^1 (?:BIRT|BURI)/m);
assert.match(lanny.rawLines.join('\n'), /S_LAA_TRIBUNE_JOSEPH_A_GENTNER_2004.*\n.*\n2 SOUR @S_LAA_THUMBNET_JOYCE_GENTNER_2018@/);

// Verify the documented deceased members of Orrin and Mary Rose’s household.
const orrinId = 'I_LAA_ORRIN_GENTNER_1893';
const orrinFamilyId = 'F_LAA_ORRIN_GENTNER_MARY_ROSE_COOK';
const orrinFamily = effective.families.get(orrinFamilyId);
assert.deepEqual([orrinFamily.husb, orrinFamily.wife, orrinFamily.children], [orrinId, 'I_LAA_MARY_ROSE_COOK_1896', ['I_LAA_BEATRICE_A_GENTNER_1924', 'I_LAA_MARVIN_A_GENTNER_1926', 'I_LAA_LORRAINE_THERESA_GENTNER_1931']]);
assert.equal(primaryFamilyOfOrigin(effective.individuals.get(orrinId)), 'F_LAA_JACOB_GENTNER_MAGDALENA_ESSENMACHER');
for (const id of orrinFamily.children) assert.equal(primaryFamilyOfOrigin(effective.individuals.get(id)), orrinFamilyId);
const maryRose = effective.individuals.get(orrinFamily.wife);
assert.deepEqual(maryRose.birth, {date: '25 MAR 1896', place: 'Harbor Beach, Huron, Michigan, USA'});
assert.equal(maryRose.death.date, '3 FEB 1999');
assert.deepEqual(maryRose.fams, [orrinFamilyId]);
const orrinBurialRecord = effective.individuals.get(orrinId).rawLines.join('\n');
assert.match(orrinBurialRecord, /1 BURI\n2 PLAC Mt\. Olivet Cemetery, Detroit/);
assert.match(orrinBurialRecord, /3 PAGE Section 15, lot 879, space 4/);
assert.match(maryRose.rawLines.join('\n'), /3 PAGE Section 15, lot 879, space 3/);
assert.equal(effective.individuals.get(orrinId).death.date, undefined);
for (const [id, expected] of [
  ['S_LAA_MOUNT_OLIVET_ORRIN_GENTNER', 'Orrin-A-Gentner-21098369'],
  ['S_LAA_MOUNT_OLIVET_MARY_ROSE_GENTNER', 'Mary-Rose-Gentner-21098368'],
]) {
  assert.match(effective.sources.get(id).rawLines.join('\n'), new RegExp(expected));
}

const maryRoseText = maryRose.rawLines.join('\n');
assert.match(maryRoseText, /1 RESI\n2 DATE ABT 1906\n2 PLAC Detroit, Wayne, Michigan, USA/);
assert.match(maryRoseText, /1 RESI\n2 DATE 1976\n2 PLAC Center Line, Macomb, Michigan, USA/);
const macombResolutionId = 'S_LAA_MACOMB_MARY_GENTNER_RESOLUTION_1996';
assert.equal(maryRoseText.match(new RegExp(`^2 SOUR @${macombResolutionId}@$`, 'gm'))?.length, 3);
assert.ok(effective.sources.has(macombResolutionId));
assert.match(orrinFamily.rawLines.join('\n'), /S_LAA_MARY_ROSE_GENTNER_NOTICE_1999/);
assert.doesNotMatch(orrinFamily.rawLines.join('\n'), /^1 MARR/m);
assert(effective.sources.has('S_LAA_MARY_ROSE_GENTNER_NOTICE_1999'));

// Original Ruth household and distinct namesakes; no inferred wedding.

const maryJosephine = effective.individuals.get('I_LAA_MARIA_JOSEPHA_HORMUTH');
const maryJosephineObituary = 'S_LAA_HARBOR_BEACH_TIMES_MARY_JOSEPHINE_GENTNER_19230615';
assert.equal(maryJosephine.birth.date, 'NOV 1839');
assert.deepEqual(maryJosephine.death, {date:'10 JUN 1923'});
assert(maryJosephine.alternateNames.includes('Mary Josephine Gentner'));
assert.doesNotMatch(maryJosephine.rawLines.join('\n'), /^1 (BURI|OBJE)\b/m);
assert(savedRecordsForIndividual(maryJosephine, effective.sources).some(record => record.url?.includes('e5262943-419b-4677-8ff8-78dde42dab7c')));
const maryJosephineFamily = effective.families.get('F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH');
assert.equal(maryJosephineFamily.wife, maryJosephine.id);
assert.equal(maryJosephineFamily.children.length, 11);
assert(maryJosephineFamily.citations.some(citation => citation.sourceId === maryJosephineObituary));
const ruthSebastian = effective.individuals.get('I_LAA_SEBASTIAN_GENTNER_1876');
const ruthLouise = effective.individuals.get('I_LAA_LOUISE_GENTNER_WIFE_OF_SEBASTIAN');
const ruthGladys = effective.individuals.get('I_LAA_GLADYS_GENTNER_DAUGHTER_OF_SEBASTIAN');
const ruthGuy = effective.individuals.get('I_LAA_GUY_GENTNER_1910');
const ruthIrene = effective.individuals.get('I_LAA_IRENE_CECELIA_GENTNER_1911');
const ruthCecilia = effective.individuals.get('I_LAA_CECILIA_GENTNER_DROST_ABT1915');
const ruthHerbert = effective.individuals.get('I_LAA_HERBERT_GENTNER_ABT1921');
const ruthHousehold = effective.families.get('F_LAA_SEBASTIAN_GENTNER_LOUISE');
assert.equal(ruthSebastian.birth.date, 'MAR 1876');
const sebastianObituary = 'S_LAA_HARBOR_BEACH_TIMES_SEBASTIAN_GENTNER_19420626';
const sebastianLines = ruthSebastian.rawLines.join('\n');
assert.equal(ruthSebastian.death.date, '19 JUN 1942');
assert.equal(ruthSebastian.death.place, 'Bad Axe, Huron, Michigan, USA');
assert(sebastianLines.includes(`1 BURI\n2 DATE 22 JUN 1942\n2 PLAC Saints Peter and Paul Catholic Cemetery, Ruth, Huron, Michigan, USA\n2 SOUR @${sebastianObituary}@`));
assert.match(sebastianLines, /birth March 22, 1877, in Ruth; the 1900 census reports March 1876/);
assert(savedRecordsForIndividual(ruthSebastian, effective.sources).some(record => record.url?.includes('6ebc7132-3a09-4a39-aa1f-287f2340f2c5')));
const sebastianCertificate = 'S_LAA_MI_CERT_SEBASTIAN_GENTNER_1942';
assert.equal(sebastianLines.match(new RegExp(`^2 SOUR @${sebastianCertificate}@$`, 'gm'))?.length, 4);
assert(savedRecordsForIndividual(ruthSebastian, effective.sources).some(record => record.url?.includes('20454635-dfb1-4404-acee-47fb374e93c6')));
assert.equal(primaryFamilyOfOrigin(ruthSebastian), 'F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH');
assert.deepEqual([ruthHousehold.husb, ruthHousehold.wife, ...ruthHousehold.children],
  [ruthSebastian.id, ruthLouise.id, ruthGladys.id, ruthGuy.id, ruthIrene.id, ruthCecilia.id, ruthHerbert.id]);
for (const p of [ruthSebastian, ruthLouise]) assert(p.fams.includes(ruthHousehold.id));
for (const p of [ruthGladys, ruthGuy, ruthIrene, ruthCecilia, ruthHerbert]) assert.equal(primaryFamilyOfOrigin(p), ruthHousehold.id);
assert.equal(ruthLouise.birth.date, '25 DEC 1882');
assert.equal(ruthLouise.birth.place, 'Ruth, Huron, Michigan, USA');
assert.equal(ruthLouise.death.date, '30 JAN 1940');
assert.equal(ruthLouise.death.place, 'Detroit, Wayne, Michigan, USA');
const louiseLines = ruthLouise.rawLines.join('\n');
assert.match(louiseLines, /1 NAME Louise \/Kosal\//);
assert.match(louiseLines, /1 NAME Louise \/Gentner\//);
assert.match(louiseLines, /1 OCCU Housewife\n2 DATE 1940/);
assert.match(louiseLines, /2 PAGE State file 260924\..*Valentine Kosal and Minnie Brauck/);
assert.match(louiseLines, /^1 FAMC @F_LAA_VALENTINE_KOSAL_MINNIE_BRAUCK@$/m);
assert.doesNotMatch(louiseLines, /^1 BURI\b/m);
assert(savedRecordsForIndividual(ruthLouise, effective.sources).some(record => record.url?.includes('IO_91fdf151-cdb3-43ba-86ee-33caaa1a645c')));
assert.equal(ruthGladys.death.date, 'MAY 1985');
assert.equal(ruthGuy.birth.date, '10 JAN 1910');
assert.deepEqual(ruthGuy.death, {date:'11 AUG 1910',place:'Ruth, Sherman Township, Huron, Michigan, USA'});
assert(savedRecordsForIndividual(ruthGuy, effective.sources).some(record => record.url?.includes('a64e1e58-68c0-45df-942e-589a670ef0f4')));
assert.equal(ruthIrene.birth.date, '1911');
assert.equal(ruthIrene.death.date, '1988');
assert.deepEqual(ruthIrene.fams, []);
assert.equal(ruthHerbert.birth.date, 'ABT 1921');
assert.equal(ruthHerbert.death.date, '1984');
assert.ok(!ruthHerbert.death.place);
assert.deepEqual(ruthHerbert.fams, []);
assert.match(ruthHerbert.rawLines.join('\n'), /1 OCCU Farm laborer\n2 DATE 17 APR 1940/);
assert.ok(savedRecordsForIndividual(ruthHerbert, effective.sources).some(record => record.url?.includes('m-t0627-01758-00811')));
// The two original newspaper issues corroborate vital details and document school.
const louisaObituary = 'S_LAA_HARBOR_BEACH_TIMES_LOUISA_GENTNER_19400202';
const herbertGraduation = 'S_LAA_HARBOR_BEACH_TIMES_HERBERT_GENTNER_19350607';
assert(effective.sources.has(louisaObituary));
assert(effective.sources.has(herbertGraduation));
assert(louiseLines.includes('1 NAME Louisa H. /Gentner/'));
assert(louiseLines.includes('certificate’s burial destination of Ubly'));
assert(savedRecordsForIndividual(ruthLouise, effective.sources).some(record => record.url?.includes('49f943d5-9714-460e-9743-4a20dc9ed13c')));
assert(savedRecordsForIndividual(ruthHerbert, effective.sources).some(record => record.url?.includes('ad355f0b-eff9-4bfd-938c-6db18b4b85ec')));
assert(ruthHerbert.rawLines.join('\n').includes('1 EDUC Saints Peter and Paul parish school graduation\n2 DATE JUN 1935'));
const ruthIreneRecords = savedRecordsForIndividual(ruthIrene, effective.sources);
assert.ok(ruthIreneRecords.some(record => record.url?.includes('michigancensus00reel990/page/n102')));
assert.ok(ruthIreneRecords.some(record => record.url?.endsWith('/gentner/1038.html')));
assert.match(ruthGuy.rawLines.join('\n'), /1 BURI\n2 DATE 13 AUG 1910\n2 PLAC Saints Peter and Paul Catholic Cemetery/);
assert(!ruthHousehold.marriage?.date);
assert.match(ruthSebastian.rawLines.join('\n'), /S_LAA_NARA_1940_SHERMAN_SEBASTIAN_GENTNER/);
assert(effective.sources.has('S_LAA_NARA_1940_SHERMAN_SEBASTIAN_GENTNER'));
assert(effective.sources.has('S_LAA_GENTNER_COLLATERAL_GLADYS_LABEAU'));

const gentner1930 = 'S_LAA_NARA_1930_SHERMAN_SEBASTIAN_GENTNER';
assert(effective.sources.has(gentner1930));
for (const p of [ruthSebastian, ruthLouise]) {
  const lines = p.rawLines.join('\n');
  assert(lines.includes(`1 RESI\n2 DATE APR 1930\n2 PLAC Sherman Township, Huron, Michigan, USA\n2 SOUR @${gentner1930}@`));
  assert(lines.includes(`1 SOUR @${gentner1930}@\n2 PAGE Sheet 3A`));
}
assert(ruthSebastian.rawLines.join('\n').includes(`1 OCCU Farmer\n2 DATE APR 1930\n2 PLAC Sherman Township, Huron, Michigan, USA\n2 SOUR @${gentner1930}@`));

const stephenRuth = effective.individuals.get('I_LAA_STEPHEN_GENTNER_1879');
const mathildaRuth = effective.individuals.get('I_LAA_MATHILDA_GENTNER_WIFE_OF_STEPHEN');
const stephenMathilda = effective.families.get('F_LAA_STEPHEN_GENTNER_MATHILDA');
assert.deepEqual([stephenMathilda.husb, stephenMathilda.wife], [stephenRuth.id, mathildaRuth.id]);
const leoGentner = effective.individuals.get('I_LAA_LEO_GENTNER_1913');
assert.deepEqual(stephenMathilda.children, [leoGentner.id]);
assert.equal(primaryFamilyOfOrigin(leoGentner), stephenMathilda.id);
assert.deepEqual(leoGentner.birth, {date:'1913',place:'Huron, Michigan, USA'});
assert.deepEqual(leoGentner.death, {date:'23 MAR 1914',place:'Detroit, Wayne, Michigan, USA'});
assert.doesNotMatch(leoGentner.rawLines.join('\n'), /^1 (BURI|OBJE)\b/m);
assert(savedRecordsForIndividual(leoGentner, effective.sources).some(record => record.url?.includes('IO_f8f9ba84-71f1-4196-9e35-03df30cbd812')));
assert(stephenMathilda.citations.some(citation => citation.sourceId === 'S_LAA_MI_CERT_LEO_GENTNER_1914'));
assert.deepEqual(stephenMathilda.marriage, {date:'14 SEP 1909', place:'Saints Peter and Paul Catholic Church, Ruth, Sherman Township, Huron, Michigan, USA'});
assert.match(mathildaRuth.rawLines.join('\n'), /1 NAME Tillie \/Honsinger\//);
for (const person of [stephenRuth, mathildaRuth]) assert.ok(person.rawLines.join('\n').includes('@S_LAA_HURON_TRIBUNE_19090917_GENTNER@'));
assert.ok(effective.sources.has('S_LAA_HURON_TRIBUNE_19090917_GENTNER'));
assert.equal(primaryFamilyOfOrigin(stephenRuth), 'F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH');
assert.deepEqual(stephenRuth.fams, [stephenMathilda.id]);
assert.deepEqual(mathildaRuth.fams, [stephenMathilda.id]);
assert.equal(mathildaRuth.birth.date, 'ABT 1879');
assert(!mathildaRuth.death?.date);
assert.ok(stephenRuth.rawLines.join('\n').includes('1 OCCU Salesman, implement shop\n2 DATE APR 1910'));
assert.ok(effective.sources.has('S_LAA_NARA_1910_RUTH_STEPHEN_GENTNER'));

// New dated facts, not a new household or a resolution of Wilfred's age.
for (const [id, job] of [
  ['I_LAA_WILFRED_GENTNER_1918', 'Farmer'],
  ['I_LAA_AUGUST_GENTNER_SON_OF_ANTHONY', 'Farm helper'],
  ['I_LAA_CAROLINE_HUNSINGER_GENTNER', null],
  ['I_LAA_JOSEPH_A_GENTNER_1926', 'Farmer']
]) {
  const person = effective.individuals.get(id);
  const lines = person.rawLines.join('\n');
  assert.match(lines, /1 RESI\n2 DATE 3 APR 1950\n2 PLAC Sherman Township, Huron, Michigan, USA\n2 SOUR @S_LAA_NARA_1950_SHERMAN_AUGUST_GENTNER@/);
  if (job) assert(lines.includes(`1 OCCU ${job}\n2 DATE 3 APR 1950`));
}
assert.equal(effective.individuals.get('I_LAA_WILFRED_GENTNER_1918').birth.date, '1918');
assert.equal(effective.individuals.get('I_LAA_AUGUST_GENTNER_SON_OF_ANTHONY').birth.date, undefined);

// Separate the 1888 groom from the unrelated later same-name marriage.
const augustina = effective.individuals.get('I_LAA_AUGUSTINA_DYSARZ_WYSIN_1866');
const antoni = effective.individuals.get('I_LAA_ANTONI_MYSZKER_DETROIT');
const myszker = effective.families.get('F_LAA_ANTONI_MYSZKER_AUGUSTINA_DYSARZ');
assert.equal(myszker.husb, 'I_LAA_ANTONI_MYSZKER_DETROIT');
assert.equal(myszker.wife, 'I_LAA_AUGUSTINA_DYSARZ_WYSIN_1866');
assert.deepEqual(myszker.children, []);
assert.deepEqual(myszker.marriage, {date:'23 APR 1888',place:'St. Albertus Catholic Church, Detroit, Wayne, Michigan, USA'});
assert.match(augustina.rawLines.join('\n'), /1 FAMC @F_LAA_CARL_DYSARZ_FRANCISCA_ASZYK@/);
assert.deepEqual(augustina.death, {date:'6 FEB 1953',place:'Eloise, Wayne, Michigan, USA'});
assert.match(augustina.rawLines.join('\n'), /1 NAME Augusta \/Mishke\//);
const augustaRecord = savedRecordsForIndividual(augustina, effective.sources).find(record => record.title.includes('Augusta Mishke/Myszkier'));
assert.ok(augustaRecord?.url?.endsWith('#page=286'));
assert.match(augustaRecord.detail, /box 146, file 3/);
assert.match(antoni.rawLines.join('\n'), /1 FAMS @F_LAA_ANTONI_MYSZKER_AUGUSTINA_DYSARZ@/);
assert.match(myszker.rawLines.join('\n'), /2 SOUR @S_LAA_ST_ALBERTUS_DYSARZ_MYSZKER_1888@/);

// Neighboring cemetery plots corroborate the senior Dysarz couple, not exact vital dates.
const dysarzSeniorCemetery = effective.individuals.get('I_LAA_CARL_DYSARZ_WYSIN');
const dysarzAszykCemetery = effective.individuals.get('I_LAA_FRANCISCA_ASZYK_WYSIN');
assert.deepEqual(dysarzSeniorCemetery.burials, [{place: 'Mount Olivet Cemetery, Detroit, Wayne, Michigan, USA'}]);
assert.match(dysarzSeniorCemetery.rawLines.join('\n'), /1 DEAT\n2 DATE BEF 31 MAY 1919/);
assert.match(dysarzSeniorCemetery.rawLines.join('\n'), /1 NAME Charles \/Dysarz\/\n2 SOUR @S_LAA_MT_OLIVET_CHARLES_DYSARZ@/);
assert.match(dysarzSeniorCemetery.rawLines.join('\n'), /lot 33, space 3/);
assert.deepEqual(dysarzAszykCemetery.burials, [{date: '4 JUN 1919', place: 'Mount Olivet Cemetery, Detroit, Wayne, Michigan, USA'}]);
assert.match(dysarzAszykCemetery.rawLines.join('\n'), /lot 33, space 4/);
assert(!effective.individuals.get('I_LAA_CARL_DYSARZ_WYSIN_1871').rawLines.join('\n').includes('S_LAA_MT_OLIVET_CHARLES_DYSARZ'));


// One labeled historical photograph is cited on both senior profiles, not attributed to their son.
const seniorPortraitKey = 'S_LAA_PGSNYS_CARL_FRANCISCA_DYSARZ_PORTRAIT';
for (const person of [dysarzSeniorCemetery,dysarzAszykCemetery]) {
 const portrait = savedRecordsForIndividual(person,effective.sources).find(r => r.url?.includes('SearchersIssue65_Spring2014.pdf'));
 assert.ok(portrait?.url?.endsWith('#page=12'));
 assert.match(portrait.title,/Portrait of Carl Dysarz and Francisca Aszyk/);
 assert.match(portrait.detail,/Francisca is seated on the left and Carl on the right/);
 assert.ok(person.rawLines.includes('1 SOUR @' + seniorPortraitKey + '@'));
}
const youngerCarl = effective.individuals.get('I_LAA_CARL_DYSARZ_WYSIN_1871');
assert.ok(!savedRecordsForIndividual(youngerCarl,effective.sources).some(r => r.url?.includes('SearchersIssue65_Spring2014.pdf')));

// The signed manifest dates the senior couple's arrival without moving family edges.
for (const [person, row] of [[dysarzSeniorCemetery, 520], [dysarzAszykCemetery, 521]]) {
 const source = 'S_LAA_NARA_POLARIA_18820515_DYSARZ';
 const manifest = savedRecordsForIndividual(person, effective.sources).find(r => r.title.includes('Polaria passenger manifest'));
 assert.equal(manifest?.kind, 'source');
 assert.equal(manifest?.url, 'https://archive.org/details/passengerlistsof0451unit/page/n502/mode/1up');
 assert.ok(manifest.detail.includes('row ' + row));
 const arrival = person.rawLines.join('\n').match(/^1 IMMI\n2 DATE 15 MAY 1882\n2 PLAC New York, New York, USA\n2 SOUR @([^@]+)@/m);
 assert.equal(arrival?.[1], source);
 assert.deepEqual(person.fams, ['F_LAA_CARL_DYSARZ_FRANCISCA_ASZYK']);
 assert.deepEqual(person.birth, {});
}
assert.ok(!youngerCarl.rawLines.join('\n').includes('S_LAA_NARA_POLARIA_18820515_DYSARZ'));

// Reuse a single verified archival photo link on the named doctor only.
const stadiumSource = 'S_LAA_REUTHER_DYSARZ_STADIUM_GROUP_1936';
const doctor = effective.individuals.get('I_LAA_TEOFIL_DYSARZ_18880903');
const stadiumRecords = savedRecordsForIndividual(doctor, effective.sources).filter(r => r.title.includes('stadium groundbreaking'));
assert.equal(stadiumRecords.length, 1);
assert.equal(stadiumRecords[0].kind, 'linked-photo');
assert.match(stadiumRecords[0].url, /^https:\/\/michmemories\.org\/.*-mayor-1$/);
assert.deepEqual([...effective.sources.get(stadiumSource).photoSubjects], [doctor.id]);
assert.match(stadiumRecords[0].detail, /position is not established/);
assert.ok(!savedRecordsForIndividual(dysarzSeniorCemetery, effective.sources).some(r => r.title.includes('stadium groundbreaking')));

// Astoria records attach a named portrait and a documented service role, not combat.
const gertrudePalo = effective.individuals.get('I40538616282');
const royKinnunen = effective.individuals.get('I40538615862');
const gertrudePortrait = savedRecordsForIndividual(gertrudePalo, effective.sources).filter(r => r.title.includes('Kinnunen portrait'));
assert.equal(gertrudePortrait.length, 1);
assert.equal(gertrudePortrait[0].kind, 'linked-photo');
assert.match(gertrudePortrait[0].url, /2019-02-20\/ed-1\/seq-2\/$/);
assert.equal(recordedServiceRoles(royKinnunen).militaryRole, 'U.S. Navy, World War II');
assert.match(royKinnunen.rawLines.join('\n'), /The family obituary reports two years aboard USS Hulbert/);
assert.equal(recordedServiceRoles(raw.individuals.get(royKinnunen.id)).militaryRole, undefined);
assert.deepEqual(royKinnunen.birth, raw.individuals.get(royKinnunen.id).birth);
assert.deepEqual(royKinnunen.death, raw.individuals.get(royKinnunen.id).death);
const marriageKinnunen = effective.families.get('F113');
assert.deepEqual(marriageKinnunen.marriage, {date:'16 NOV 1947',place:'Clatsop County, Oregon, USA'});
for (const field of ['husb','wife','children']) assert.deepEqual(marriageKinnunen[field],raw.families.get('F113')[field]);
assert.match(marriageKinnunen.rawLines.join('\n'), /Original return not inspected/);

const healthOfficer = effective.individuals.get('I_LAA_TEOFIL_DYSARZ_18880903');
const healthOfficeLines = healthOfficer.rawLines.join('\n');
assert.match(healthOfficeLines, /1 OCCU Physician and municipal health officer\n2 DATE 1921\n2 PLAC Hamtramck[^\n]+\n2 SOUR @S_LAA_PHS_HAMTRAMCK_DYSARZ_HEALTH_1921@/);
assert.match(healthOfficeLines, /2 TYPE Succeeded as municipal health officer \(reported\)\n2 DATE MAR 1922/);
assert.match(healthOfficeLines, /2 TYPE Appointed municipal health officer\n2 DATE 1922/);
const healthRecords = savedRecordsForIndividual(healthOfficer, effective.sources);
assert(healthRecords.some(record => record.url === 'https://stacks.cdc.gov/view/cdc/68036/cdc_68036_DS1.pdf#page=25'));
assert(healthRecords.some(record => record.url.endsWith('journalofmichiga21unse%29.pdf#page=156')));
const hectorSailor = effective.individuals.get('I_LAA_ROBERT_D_CEBULSKI_19500203');
assert.match(hectorSailor.rawLines.join('\n'), /2 TYPE Assigned to Damage Control Division aboard USS Hector \(reported\)\n2 DATE 18 AUG 1971\n2 SOUR @S_LAA_CLINTON_COUNTY_ROBERT_CEBULSKI_PORTRAIT_1971@/);
assert.equal(savedRecordsForIndividual(hectorSailor,effective.sources)
  .filter(record => record.url === 'https://www.clinton-county.org/Archive/ViewFile/Item/902#page=40').length, 1);
