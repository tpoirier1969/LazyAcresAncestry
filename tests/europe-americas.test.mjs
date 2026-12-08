import assert from 'node:assert/strict';
import { settleAcrossAtlantic } from '../src/europe-americas.js';
import { parseGedcomFamilies } from '../src/gedcom-family-parser.js';

const classify = (birth, rawLines) => settleAcrossAtlantic({
  birth: { place: birth }, rawLines: rawLines.split('\n'),
});

assert.deepEqual(classify('Kyyjärvi, Finland', '1 RESI\n2 DATE 1910\n2 PLAC Ishpeming, Michigan, U.S.A.'), {
  birthPlace: 'Kyyjärvi, Finland', settlementPlace: 'Ishpeming, Michigan, U.S.A.', evidence: 'Residence · 1910',
});
assert.deepEqual(classify('England', '1 NATU Y\n2 PLAC Québec, Canada'), {
  birthPlace: 'England', settlementPlace: 'Québec, Canada', evidence: 'Naturalization',
});
assert.equal(classify('France', '1 NATU\n2 PLAC Québec\n1 RESI\n2 PLAC Ishpeming, Michigan\n2 DATE 1924').evidence,
  'Residence · 1924');
assert.equal(classify('Italy', '1 RESI\n2 DATE 1921\n2 PLAC Brazil\n1 NATU\n2 DATE 1924\n2 PLAC Brazil').evidence,
  'Naturalization · 1924');
assert.equal(classify('Canada', '1 RESI\n2 PLAC Michigan'), null);
assert.equal(classify('Plymouth', '1 RESI\n2 PLAC Michigan'), null);
assert.equal(classify('Finland', '1 RESI\n2 PLAC Plymouth, New England'), null);
assert.equal(classify('Finland', '1 RESI\n2 PLAC Ishpeming, US'), null);
assert.equal(classify('Finland', '1 RESI\n2 PLAC Tbilisi, Georgia'), null);
assert.equal(classify('Finland', '1 DEAT\n2 PLAC Michigan'), null);
assert.equal(classify('Finland', '1 IMMI\n2 PLAC New York, USA'), null);
assert.equal(classify('Finland', '1 NATU N\n2 PLAC Michigan'), null);
assert.equal(classify('Finland', '1 RESI\n2 SOUR @S1@\n3 PLAC Michigan\n1 DEAT\n2 PLAC Michigan'), null);
assert.equal(classify('Finland', '1 BIRT\n2 SOUR @S1@\n3 PLAC Finland\n1 RESI\n2 PLAC Wisconsin'), null);
assert.equal(classify('Finland', '1 BIRT\n2 PLAC Michigan\n3 PLAC Finland\n1 RESI\n2 PLAC Wisconsin'), null);
assert.equal(classify('Finland', '1 BIRT\n2 PLAC Michigan\n1 BIRT\n2 PLAC Finland\n1 RESI\n2 PLAC Wisconsin'), null);
assert.equal(classify('Finland', '1 RESI\n2 PLAC Michigan\n2 SOUR @S1@\n3 DATE 1920').evidence, 'Residence');
const { individuals } = parseGedcomFamilies([
  '0 @I1@ INDI', '1 BIRT', '2 PLAC Helsinki, Finland', '1 RESI', '2 PLAC Ontario',
].join('\n'));
assert.equal(settleAcrossAtlantic(individuals.get('I1')).settlementPlace, 'Ontario');
assert.equal(settleAcrossAtlantic(), null);
