import assert from 'node:assert/strict';
import {displayPhotoCount, linkedPhotosForPerson} from '../src/gedcom.js';
import {parseGedcomFamilies, savedRecordsForIndividual} from '../src/gedcom-family-parser.js';
import {missingPortraitQueue} from '../src/profile-photos.js';

const url = 'https://archive.example.org/issue.pdf#page=12';
const family = parseGedcomFamilies([
  '0 @I1@ INDI', '1 NAME One /Person/', '1 SOUR @S1@', '1 SOUR @S2@', '1 SOUR @S3@', '1 SOUR @S4@',
  '0 @I2@ INDI', '1 NAME Other /Person/', '1 SOUR @S1@',
  '0 @S1@ SOUR', '1 TITL Named Portrait', '1 WWW '+url, '1 _PHOTO @I1@',
  '0 @S2@ SOUR', '1 TITL Another citation for the same photo', '1 WWW '+url, '1 _PHOTO @I1@',
  '0 @S3@ SOUR', '1 TITL Photograph mentioned but URL missing', '1 _PHOTO @I1@',
  '0 @S4@ SOUR', '1 TITL Different photograph on another page', '1 WWW '+url.replace('12','13'), '1 _PHOTO @I1@',
  '0 TRLR',
].join('\n'));
const makePerson = id => ({ id, rawGedcom:{saved_records:savedRecordsForIndividual(family.individuals.get(id), family.sources)} });
const person = makePerson('I1');
const links = linkedPhotosForPerson(person);
assert.deepEqual(links.map(photo=>photo.url), [url,url.replace('12','13')]);
assert.equal(links[0].title,'Named Portrait');
assert.equal(linkedPhotosForPerson(makePerson('I2')).length,0);
assert.equal(linkedPhotosForPerson({...person,privateRelative:true}).length,0);
assert.equal(linkedPhotosForPerson({...person,living:true}).length,0);
const counted = {...person,linkedPhotoCount:links.length};
assert.equal(displayPhotoCount(counted),2);
assert.equal(displayPhotoCount(counted,3),5);
assert.equal(displayPhotoCount({...counted,privateRelative:true},3),0);
assert.equal(missingPortraitQueue([counted],()=>false).length,0);
assert.equal(missingPortraitQueue([{...counted,photoCount:1}],()=>false).length,1);
console.log('Linked photos are verified by subject, count once, and stay out of archive cropping');
