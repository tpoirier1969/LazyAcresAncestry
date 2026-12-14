import assert from 'node:assert/strict';
import { peopleReviewState, identityProposal, proposalGroups, actionLabel, REVIEW_COMPLETE, approvedPhotoFields, photoCollection, photoCollections } from '../src/photo-research.js';
const f = n => ({'People count (prior estimate)':n});
assert.equal(peopleReviewState(f(null),0).countUnreviewed,true);
assert.equal(peopleReviewState(f(''),0).unnamed,false);
assert.equal(peopleReviewState(f('0'),0).countUnreviewed,false);
assert.equal(peopleReviewState(f('0'),0).unnamed,false);
assert.equal(peopleReviewState(f('3'),0).unnamed,true);
assert.equal(peopleReviewState(f('3'),1).partial,true);
assert.equal(peopleReviewState(f('3'),3).partial,false);
assert.equal(peopleReviewState(f('2'),4).partial,false);
assert.equal(peopleReviewState(f('unknown'),0).countUnreviewed,true);
const marker = {annotation_type:'person',author_id:'researcher',proposed_changes:{value:REVIEW_COMPLETE}};
assert.equal(peopleReviewState(f(3),1,[{...marker,status:'approved'}]).reviewed,true);
assert.equal(peopleReviewState(f(3),1,[{...marker,status:'needs_review'}]).reviewed,false);
assert.equal(peopleReviewState(f(3),1,[{...marker,author_id:null,status:'approved'}]).reviewed,false);
assert.equal(peopleReviewState(f(3),1,[{...marker,status:'proposed'}]).pending,true);
assert.equal(peopleReviewState(f(3),1,[{annotation_type:'person',status:'proposed',proposed_changes:{value:'identity:flag'}}]).conflict,true);
assert.equal(peopleReviewState(f(3),1,[{annotation_type:'person',status:'rejected',proposed_changes:{value:'identity:flag'}}]).conflict,false);
const prior={key:'I1',label:'Catalog person'},chosen={key:'I2',label:'Other person'};
assert.ok(identityProposal({action:'identify'}).error);
assert.equal(identityProposal({action:'identify',chosen}).gedcomId,'I2');
assert.equal(identityProposal({action:'confirm',prior}).gedcomId,'I1');
assert.equal(identityProposal({action:'confirm',prior:{key:'tag:unknown',label:'Catalog name'}}).gedcomId,null);
assert.ok(identityProposal({action:'correct',prior,chosen:prior}).error);
const correction=identityProposal({action:'correct',prior,chosen,note:'Family inscription'});
assert.equal(correction.changes.previous_gedcom_id,'I1');
assert.equal(correction.gedcomId,'I2');
assert.match(correction.note,/Catalog person → Other person/);
assert.match(correction.note,/Family inscription/);
assert.ok(identityProposal({action:'flag',prior}).error);
assert.equal(identityProposal({action:'flag',prior,note:'Dates contradict'}).changes.value,'identity:flag');
assert.equal(actionLabel('identity:correct'),'Correct an existing identification');
const groups=proposalGroups([
 {label:'Caption',k:'Existing LR caption',before:'Old',after:'New'},
 {label:'Date from (year)',k:'Date from (year)',before:'1900',after:'1903'},
 {label:'Date to (year)',k:'Date to (year)',before:'1910',after:'1910'},
 {label:'Keywords',k:'Existing LR keywords',before:'a',after:'a; b'},
 {label:'Keywords to remove',k:'',before:'',after:'a'},
 {label:'Rating',k:'LR rating',before:'4',after:'4'},
]);
assert.equal(groups.length,3);
assert.deepEqual(Object.keys(groups[0]),['Date from (year)','Date to (year)']);
assert.deepEqual(Object.keys(groups[1]),['Keywords','Keywords to remove']);
assert.deepEqual(Object.keys(groups[2]),['Caption']);
assert.deepEqual(proposalGroups([{label:'Caption',before:'x',after:'x'}]),[]);
console.log('People review classification, identification actions, and independent metadata proposals passed');

// The existing public archive collection filter reads only approved collection assignments.
const onlineCollectionChange = {
  annotation_type: 'general',
  proposed_changes: { fields: { Collection: { field: 'Collection', before: '', after: 'images-from-online' } } },
};
assert.deepEqual(photoCollections.find(([id]) => id === 'images-from-online'), ['images-from-online', 'Images from online']);
assert.equal(photoCollection(approvedPhotoFields({}, [{ ...onlineCollectionChange, status: 'approved' }])), 'images-from-online');
assert.equal(photoCollection(approvedPhotoFields({}, [{ ...onlineCollectionChange, status: 'proposed' }])), 'unassigned');
assert.equal(photoCollection({ Collection: 'private-edf1856d-2e37-4564-876f-249b2ee50273' }), 'unassigned');
assert.equal(photoCollection({ Collection: 'hillman-kauppila' }), 'hillman-kauppila');
