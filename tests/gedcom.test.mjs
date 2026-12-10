import assert from 'node:assert/strict';
import { compactDateLabel, extractAlternateNames, extractSavedRecords } from '../src/gedcom.js';

import { GlobeScene } from '../src/scene-core.js';

const raw = {
  alternate_names: ['Jane Smith', 'Jane Smith', 'Janie Smith'],
  sources: [
    { title: '1900 United States Federal Census', page: 'Ward 3, page 14', url: 'https://example.com/record/1' },
    { titl: 'Michigan Death Records', date: '12 May 1950', repository: 'State archive' },
  ],
};

const records = extractSavedRecords(raw);
assert.equal(records.length, 2);
assert.equal(records[0].title, '1900 United States Federal Census');
assert.match(records[0].detail, /Ward 3/);
assert.equal(records[0].url, 'https://example.com/record/1');
assert.equal(records[1].title, 'Michigan Death Records');
assert.deepEqual(extractAlternateNames(raw), ['Jane Smith', 'Janie Smith']);
assert.deepEqual(extractSavedRecords({ birth: {}, death: {}, alternate_names: [] }), []);

const labels = [
  ['BEF 1905', 'Before 1905'],
  ['AFT 27 FEB 1870', 'After 1870'],
  ['abT 1900', 'About 1900'],
  ['CAL MAR 1875', 'Calculated 1875'],
  ['EST 1769', 'Estimated 1769'],
  ['BET 4 APR 1725 AND 10 MAY 1728', 'Between 1725 and 1728'],
  ['FROM 1850 TO 1853', 'From 1850 to 1853'],
  ['FROM 1840', 'From 1840'],
  ['TO 1840', 'To 1840'],
  ['MAR 1875', '1875'],
  ['16 DEC 789', '789'],
  ['12/10/02', '2002'],
  ['(late 1700s)', '(late 1700s)'],
  ['INT 1900 (Estimated by index)', 'INT 1900 (Estimated by index)'],
  ['@#DJULIAN@ 2 FEB 1699/00', '@#DJULIAN@ 2 FEB 1699/00'],
  [null, ''],
];
for (const [date, label] of labels) assert.equal(compactDateLabel(date), label, String(date));

const person = { id: 'test-person', name: 'Historical Test', birth: { date: 'BEF 1905' } };
const hover = { hoverCard: {}, homeId: person.id, people: [person], relationships: [] };
GlobeScene.prototype.renderHoverCard.call(hover, person);
assert.match(hover.hoverCard.innerHTML, /Before 1905–\?/);
assert.match(hover.hoverCard.innerHTML, /No death recorded/);
assert.doesNotMatch(hover.hoverCard.innerHTML, /Living/);
GlobeScene.prototype.renderHoverCard.call(hover, { ...person, death: { date: 'AFT 1950' } });
assert.match(hover.hoverCard.innerHTML, /Before 1905–After 1950/);

console.log('gedcom record extraction and date labels ok');
