import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadFamily } from '../src/data.js';

const dir = new URL('../', import.meta.url);
const file = fs.readdirSync(dir).find(x => x.endsWith('.ged'));
globalThis.document = { baseURI: 'https://example.test/' };
globalThis.fetch = async () => ({ ok: true, text: async () => fs.readFileSync(new URL(file, dir), 'utf8') });
const tree = await loadFamily();
const pair = [
  ['I350157018120', 'Conrad II of the Salian dynasty', 'Holy Roman Emperor', /mgh\.de/],
  ['I352545065634', 'Conrad III of Hohenstaufen', 'King of the Romans', /gda\.bayern\.de/],
];
for (const [id, name, title, source] of pair) {
  const person = tree.people.find(person => person.id === id);
  assert.equal(person.name, name);
  assert.equal(person.royalTitle, title);
  assert(person.rawGedcom.saved_records.some(record => source.test(record.url)));
}
const salian = tree.people.find(person => person.id === pair[0][0]);
assert.match(salian.historicalPortrait?.description, /manuscript|miniature/i);

const artois = tree.people.find(p => p.id === 'I350039327941');
assert.equal(artois.name, 'Robert I of Artois');
assert.equal(artois.nobleTitle, 'Count of Artois');
assert.ok(!artois.royalTitle, 'the incorrect imported kingship is not a distinction');
assert(artois.rawGedcom.saved_records.some(record => /thesauri\.unicaen\.fr/.test(record.url)));
assert(artois.rawGedcom.saved_records.some(record => /archivespasdecalais\.fr/.test(record.url)));
const links = tree.relationships.filter(link => link.from === artois.id || link.to === artois.id);
assert(links.some(link => link.type === 'parent' && link.from === 'I350039328018' && link.to === artois.id));
assert(links.some(link => link.type === 'parent' && link.from === 'I350057370801' && link.to === artois.id));
assert(links.some(link => link.type === 'spouse' &&
  [link.from, link.to].includes('I350057339026') && link.familyId === 'F2193'));

assert.equal(artois.photo, artois.historicalPortrait.url, 'reuse the known image as the default display portrait');
assert.match(artois.historicalPortrait.url, /\/archive\/c\/c0\/20251104054451%21RobertArtois_maly\.jpg$/);
assert.match(artois.historicalPortrait.description, /retrospective.*Ms\. 450.*191r.*O456/);
assert.equal(artois.historicalPortrait.rights, 'Public domain historical artwork');
const original = fs.readFileSync(new URL(file, dir), 'utf8').replace(/\r\n/g, '\n');
assert.match(original, /0 @I350039327941@ INDI\n(?:(?!\n0 )[\s\S])*?\n1 OBJE @O456@/);
assert.match(original, /0 @O456@ OBJE\n(?:(?!\n0 )[\s\S])*?3 _SIZE 7894\n3 _WDTH 163\n3 _HGHT 148\n2 TITL RobertArtois_maly/);

const fillesDuRoi = [
  ['I_LAA_JEANNE_SAVONNET', 'F_LAA_MIVILLE_SAVONNET', 1670, 894],
  ['I40538615025', 'F292', 1670, 472], ['I40538616666', 'F641', 1666, 826],
  ['I350123959218', 'F1022', 1671, 818], ['I350022561757', 'F1699', 1671, 551],
  ['I350122432013', 'F1772', 1670, 333], ['I350025058931', 'F1918', 1668, 131],
  ['I350187306520', 'F2003', 1670, 592], ['I352251012733', 'F942', 1667, 235],
  ['I350025262566', 'F2233', 1671, 100], ['I48574664157', 'F559', 1670, 380],
  ['I48574661187', 'F1417', 1670, 881],
  ['I350134546048', 'F1265', 1667, 214],
  ['I350134546022', 'F1264', 1672, 594],
];
assert.equal(tree.people.filter(person => person.filleDuRoi).length, fillesDuRoi.length);
for (const [id, family, arrivalYear, rosterEntry] of fillesDuRoi) {
  const person = tree.people.find(row => row.id === id);
  assert(person && !person.living);
  assert.equal(person.filleDuRoi.arrivalYear, arrivalYear);
  assert.equal(person.filleDuRoi.rosterEntry, rosterEntry);
  assert.match(person.filleDuRoi.source, /^https:\/\/www\.histoirefillesroy\.ca\//);
  assert(tree.relationships.some(row => row.type === 'spouse' && row.familyId === family &&
    [row.from, row.to].includes(id)));
}
for (const id of ['I40538615907', 'I40538616204', 'I40538615350']) {
  const person = tree.people.find(row => row.id === id);
  assert(person && !person.filleDuRoi, 'neither a Canadian-born namesake nor an earlier immigrant matches the roster');
}

const lecomte = tree.people.find(person => person.id === 'I350134546022');
assert.equal(lecomte.birth.date, '1641');
assert.equal(lecomte.death.date, 'BEF 22 NOV 1700');
assert(lecomte.burials.some(event => event.date === '21 NOV 1700' && /Montréal/.test(event.place)));
assert(tree.relationships.some(row => row.type === 'spouse' && row.familyId === 'F1264' &&
  [row.from, row.to].includes('I48571016608') && [row.from, row.to].includes(lecomte.id)));
assert(tree.relationships.some(row => row.type === 'spouse' && row.familyId === 'F1265' &&
  [row.from, row.to].includes('I350134546048') && ![row.from, row.to].includes(lecomte.id)));

const chevalier = tree.people.find(person => person.id === 'I350134546048');
assert.equal(chevalier.death.date, 'BEF 1701');
assert(!chevalier.death.place);
assert(!chevalier.burials?.length);
assert(chevalier.rawGedcom.saved_records.some(record => /septentrion\.qc\.ca/.test(record.url)));
assert.match(original, /0 @I350134546048@ INDI\n(?:(?!\n0 )[\s\S])*?\n1 OBJE @O219@/);
assert.equal(tree.families.find(row => row.id === 'F1265').marriage.date, '19 APR 1668');
assert(!tree.families.find(row => row.id === 'F1264').marriage.date, 'notarial contract not treated as parish wedding');


const fulk = tree.people.find(person => person.id === 'I352549396620');
assert.equal(fulk.royalTitle, 'King of Jerusalem');
assert.equal(fulk.historicalPortrait.rights, 'Public domain historical artwork');
assert.match(fulk.historicalPortrait.description, /retrospective miniature.*Français 9084, fol\. 169/);
assert.equal(fulk.photo, fulk.historicalPortrait.url);
assert.match(fulk.photo, /\/7\/7c\/Couronnement_de_Foulque_de_J%C3%A9rusalem\.jpg$/);
assert.deepEqual(fulk.historicalPortrait.focalCrop, [272/690, 132/809, 143/690, 167/809]);
assert(tree.relationships.some(row => row.type === 'spouse' && row.familyId === 'F1894' &&
  [row.from, row.to].includes('I352549396773') && [row.from, row.to].includes(fulk.id)));
assert.match(original, /0 @I352549396620@ INDI\n(?:(?!\n0 )[\s\S])*?\n1 OBJE @O721@/);


const barbarossa = tree.people.find(person => person.id === 'I352546292797');
assert.match(barbarossa.name, /Frederick I "Barbarossa"/);
assert.equal(barbarossa.royalTitle, 'Holy Roman Emperor');
assert.equal(barbarossa.birth.date, 'ABT 1122');
assert(!barbarossa.birth.place);
assert.deepEqual(barbarossa.death, { date: '10 JUN 1190', place: 'Saleph River, Cilicia' });
assert(barbarossa.rawGedcom.alternate_names.some(name => /Barbarossa.*III$/.test(name)));
assert(barbarossa.rawGedcom.saved_records.some(r => r.url === 'https://www.deutsche-biographie.de/sfz69823.html'));
assert.equal(barbarossa.photo, barbarossa.historicalPortrait.url);
assert.match(barbarossa.photo, /\/Barbarossa\.jpg$/);
assert.match(barbarossa.historicalPortrait.description, /Vat\. lat\. 2001, fol\. 1r.*O2203/);
assert.deepEqual(barbarossa.historicalPortrait.focalCrop, [183/591, 38/800, 157/591, 157/800]);
const barbarossaParents = tree.relationships.filter(r => r.type === 'parent' && r.to === barbarossa.id);
assert.equal(barbarossaParents.length, 2);
assert(barbarossaParents.every(r => r.familyId === 'F1687'));
assert.deepEqual(barbarossaParents.map(r => r.from).sort(), ['I352545065327','I352546292742']);
assert.match(original, /0 @I352546292797@ INDI\n(?:(?!\n0 )[\s\S])*?\n1 OBJE @O721@(?:(?!\n0 )[\s\S])*?\n1 OBJE @O2203@/);
