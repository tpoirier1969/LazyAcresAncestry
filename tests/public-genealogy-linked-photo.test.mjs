import assert from 'node:assert/strict';
import {applyPublicGenealogyRelease} from '../src/public-genealogy-release.js';
import {parseGedcomFamilies,savedRecordsForIndividual} from '../src/gedcom-family-parser.js';
const base='0 HEAD\n0 TRLR\n';
const source={id:'S_LAA_TEST_PHOTO',kind:'SOUR',before:null,drop:[],add:['1 TITL Historical labeled photograph','1 WWW https://example.org/photo','1 _PHOTO @I_LAA_TEST_DECEASED@']};
const person={id:'I_LAA_TEST_DECEASED',kind:'INDI',before:null,drop:[],add:['1 NAME Historical /Subject/','1 DEAT\n2 DATE 1902','1 SOUR @S_LAA_TEST_PHOTO@']};
const release=(p,s)=>({schema:1,entries:[p,s]});
const result=parseGedcomFamilies(await applyPublicGenealogyRelease(base,release(person,source)));
const rec=savedRecordsForIndividual(result.individuals.get(person.id),result.sources);
assert.equal(rec.length,1);assert.equal(rec[0].kind,'linked-photo');assert.equal(rec[0].url,'https://example.org/photo');
for(const bad of [
  release({...person,add:person.add.filter(x=>!x.startsWith('1 DEAT'))},source),
  release({...person,add:person.add.filter(x=>!x.startsWith('1 SOUR'))},source),
  release(person,{...source,add:source.add.map(x=>x.startsWith('1 _PHOTO')?'1 _PHOTO @I_LAA_MISSING@':x)}),
  release(person,{...source,add:source.add.map(x=>x.startsWith('1 _PHOTO')?'1 _PHOTO @I_LAA_PRIVATE_123@':x)}),
  release({...person,add:[...person.add,'1 _PHOTO @I_LAA_TEST_DECEASED@']},source),
  release(person,{...source,add:source.add.filter(x=>!x.startsWith('1 WWW'))})
]) await assert.rejects(applyPublicGenealogyRelease(base,bad),/Invalid or stale/);
console.log('Reviewed deceased linked photograph accepted; missing source, living, wrong record kind, unresolved and protected subjects rejected.');
