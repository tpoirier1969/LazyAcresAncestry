import assert from 'node:assert/strict';
import {mergeCatalogPersonEntries,approvedPhotoPeople} from '../src/photo-research.js';
const old=[{id:'I1',label:'Existing name'},{id:'I2',label:''}];
const links=[{gedcom_id:'I1',label:'Recovered variant',source_label:'Raw label'},{gedcom_id:'I2',label:'Second name'},{gedcom_id:'I3',label:'New recovered name'},{gedcom_id:'I3',label:'New recovered name'},{gedcom_id:'bad',label:'Invalid'}];
assert.deepEqual(mergeCatalogPersonEntries(old,links),[{id:'I1',label:'Existing name'},{id:'I2',label:'Second name'},{id:'I3',label:'New recovered name'}]);
const people=mergeCatalogPersonEntries(old,links).map(x=>({key:x.id,label:x.label}));
const corrected=approvedPhotoPeople(people,[{status:'approved',gedcom_id:'I4',proposed_changes:{value:'identity:correct',previous_gedcom_id:'I3',person_name:'Correction'}}]);
assert.equal(corrected.some(x=>x.key==='I3'),false);assert.equal(corrected.some(x=>x.key==='I4'),true);
console.log('Recovered Lightroom links preserve existing associations, deduplicate, and respect approved corrections');
