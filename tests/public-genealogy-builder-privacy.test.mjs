import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readdirSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';
import {applyPublicGenealogyRelease} from '../src/public-genealogy-release.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph} from '../src/gedcom-family-parser.js';

const fixture=`0 HEAD
0 @I_LAA_TEST_PRIVACY_1@ INDI
1 NAME Example /Parent/
1 FAMS @F_LAA_TEST_PRIVACY_1@
1 FAMS @F_LAA_PRIVATE_2@
0 @I_LAA_TEST_PRIVACY_2@ INDI
1 NAME Example /Public Child/
1 FAMC @F_LAA_TEST_PRIVACY_1@
0 @I_LAA_PRIVATE_1@ INDI
1 NAME Protected Mixed Child Sentinel
1 _LAA_PRIVATE Y
1 FAMC @F_LAA_TEST_PRIVACY_1@
0 @I_LAA_PRIVATE_2@ INDI
1 NAME Protected Family Child Sentinel
1 _LAA_PRIVATE Y
1 FAMC @F_LAA_PRIVATE_2@
0 @F_LAA_TEST_PRIVACY_1@ FAM
1 HUSB @I_LAA_TEST_PRIVACY_1@
1 CHIL @I_LAA_TEST_PRIVACY_2@
1 CHIL @I_LAA_PRIVATE_1@
2 _LAA_PRIVATE Y
2 _LAA_PEDIGREE unspecified
0 @F_LAA_PRIVATE_2@ FAM
1 _LAA_PRIVATE Y
1 HUSB @I_LAA_TEST_PRIVACY_1@
1 CHIL @I_LAA_PRIVATE_2@
2 _LAA_PRIVATE Y
2 _LAA_PEDIGREE unspecified
0 TRLR
`;
const cwd=mkdtempSync(join(tmpdir(),'laa-release-privacy-'));
try {
  const root=fileURLToPath(new URL('..',import.meta.url));
  const archived=join(root,readdirSync(root).find(file=>file.endsWith('.ged')));
  const baseline=reconcileGedcom(readFileSync(archived,'utf8'));
  const master=join(cwd,'master.txt'), review=join(cwd,'review.json'), output=join(cwd,'release.json');
  symlinkSync(archived,join(cwd,'baseline.ged'));
  writeFileSync(master,fixture);
  writeFileSync(review,JSON.stringify({people:[{id:'I_LAA_TEST_PRIVACY_1'},{id:'I_LAA_TEST_PRIVACY_2'}],families:[{id:'F_LAA_TEST_PRIVACY_1'}]}));
  const program=fileURLToPath(new URL('../tools/build-public-genealogy-release.mjs',import.meta.url));
  execFileSync(process.execPath,[program,master,review,output],{cwd});
  const json=readFileSync(output,'utf8');
  assert.doesNotMatch(json,/LAA_PRIVATE|Protected .* Sentinel/);
  const applied=await applyPublicGenealogyRelease(baseline,JSON.parse(json));
  assert.doesNotMatch(applied,/LAA_PRIVATE|Protected .* Sentinel/);
  const parsed=parseGedcomFamilies(applied);
  assert.deepEqual(parsed.families.get('F_LAA_TEST_PRIVACY_1').children,['I_LAA_TEST_PRIVACY_2']);
  assert.deepEqual(parsed.individuals.get('I_LAA_TEST_PRIVACY_1').fams,['F_LAA_TEST_PRIVACY_1']);
  assert.equal(parsed.families.size,parseGedcomFamilies(baseline).families.size+1);
  assert.deepEqual(validateGedcomFamilyGraph(parsed),[]);
  assert.equal(readFileSync(master,'utf8'),fixture);
} finally {
  rmSync(cwd,{recursive:true,force:true});
}
