import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadFamily,applyReleasedHistoricalEvents} from '../src/data.js';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph} from '../src/gedcom-family-parser.js';

const source = fs.readFileSync(new URL('../Poirier - Hillman - Kauppila - Eilola - Bucco - Sortonen - Perreault - Stella families..ged', import.meta.url),'utf8');
const view = {
  person_id:'I40538616667',old_birth:'1681',old_death:'May 1681',
  death_date:'17 MAY 1681',death_place:'Bettaincourt-sur-Rognon, Haute-Marne, France',
  burial_date:'17 MAY 1681',burial_place:'Roches-sur-Rognon, Haute-Marne, France',
  source_url:'https://recherche.archives.haute-marne.fr/viewer/series/E/1E/AD52_1E0044_001_01/?img=AD52_1E0044_001_01_0003.jpg',
};
const effective = reconcileGedcom(source);
const before = parseGedcomFamilies(effective);
const control = before.individuals.get(view.person_id);
assert.equal(control.birth.date,'1681');
assert.equal(control.death.date,'May 1681');
const valid = applyReleasedHistoricalEvents(parseGedcomFamilies(effective),[view]);
assert.deepEqual(validateGedcomFamilyGraph(valid),[]);
assert.deepEqual(valid.relationships,before.relationships);
assert.equal(valid.individuals.size,before.individuals.size);
assert.equal(valid.individuals.get(view.person_id).birth.date,undefined);
assert.equal(valid.individuals.get(view.person_id).death.date,view.death_date);
for (const rows of [[view,view],[{...view,old_death:'May 1682'}],[{...view,source_url:'https://example.com/'}],[{...view,death_place:'<img>'}],[{...view,person_id:'I_LAA_PRIVATE_TEST'}]]) {
  applyReleasedHistoricalEvents(before,rows);
  assert.equal(control.birth.date,'1681');
}

globalThis.document={baseURI:'https://example.test/'};
globalThis.window={LAZY_ACRES_ANCESTRY_CONFIG:{supabaseUrl:'https://db.example.test',supabasePublishableKey:'pk'}};
let unavailable=false;
globalThis.fetch=async (url,options)=>{
  if (String(url).includes('/rest/v1/')) {
    assert.equal(options.credentials,'omit');
    assert.equal(options.cache,'no-store');
    return unavailable ? new Response(null,{status:502}) : Response.json([view]);
  }
  return new Response(source);
};
const live = await loadFamily();
const person = live.people.find(p=>p.id===view.person_id);
assert.equal(person.birth.date,undefined);
assert.equal(person.death.date,view.death_date);
assert.equal(person.living,false);
assert.equal(person.burials.at(-1).place,view.burial_place);
assert.ok(person.rawGedcom.saved_records.some(record=>record.url===view.source_url));
unavailable=true;
const fallback = await loadFamily();
assert.equal(fallback.people.find(p=>p.id===view.person_id).birth.date,'1681');
assert.deepEqual(live.relationships,fallback.relationships);
console.log('Canonical historical facts reach the real tree loader; stable relationships, source and fallback verified.');
