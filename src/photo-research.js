// Research classification and proposal helpers. Catalog names and approved notes
// remain distinct from verified photographic identifications.
export const REVIEW_COMPLETE = 'people_review_complete';
export const identityLabels = Object.freeze({
  identify: 'Identify an unnamed person',
  confirm: 'Confirm an existing identification',
  correct: 'Correct an existing identification',
  flag: 'Flag a possibly incorrect identification',
});
const pending = n => n.status === 'proposed' || n.status === 'needs_review';
export function peopleReviewState(fields, namedCount, notes = []) {
  const raw = String(fields['People count (prior estimate)'] ?? '').trim();
  const count = /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : null;
  const personNotes = notes.filter(n => n.annotation_type === 'person');
  const markers = personNotes.filter(n => n.proposed_changes?.value === REVIEW_COMPLETE && n.author_id);
  const reviewed = markers.some(n => n.status === 'approved');
  const conflict = /(?:conflict|mismatch|wrong|contradict)/i.test(fields['People ID confidence'] || '') ||
    personNotes.some(n => n.status !== 'rejected' && ['identity:flag','identity:correct'].includes(n.proposed_changes?.value));
  return {
    count, countUnreviewed: count === null,
    unnamed: count !== null && count > 0 && namedCount === 0,
    partial: count !== null && count > namedCount && namedCount > 0,
    conflict,
    pending: personNotes.some(n => pending(n)),
    reviewed,
  };
}
export function identityProposal({action, prior, chosen, note = ''}) {
  const label = identityLabels[action];
  if (!label) return {error: 'Choose an identification action.'};
  const needsPrior = action !== 'identify';
  const needsReplacement = action === 'identify' || action === 'correct';
  if (needsPrior && !prior) return {error: 'Choose the existing recorded person.'};
  if (needsReplacement && !chosen) return {error: 'Choose a person from the family tree search results.'};
  if (action === 'correct' && (prior.key === chosen.key || String(prior.label).trim().toLowerCase() === String(chosen.label).trim().toLowerCase())) return {error: 'Choose a different person for the correction.'};
  if (action === 'flag' && !String(note).trim()) return {error: 'Explain why the existing identification may be wrong.'};
  const person = needsReplacement ? chosen : prior;
  const changes = {value: 'identity:' + action, person_name: person.label};
  if (needsPrior) {
    changes.previous_person_name = prior.label;
    if (/^I\d+$/i.test(prior.key)) changes.previous_gedcom_id = prior.key;
  }
  const description = label + ': ' + (action === 'correct' ? prior.label + ' → ' + person.label : person.label);
  const message = [description, String(note).trim()].filter(Boolean).join('\n');
  if (message.length > 3000) return {error: 'The identification note is too long.'};
  return {note: message, gedcomId: /^I\d+$/i.test(person.key) ? person.key : null, changes};
}
// Keep the two ends of a date interval and related keyword edits together.
// Unrelated field proposals are independent, so the existing approval RPC
// can review them separately without altering the original metadata.
export function proposalGroups(inputs) {
  const entries = inputs.map(x => [x.label, {field:x.k || x.label, before:String(x.before ?? ''), after:String(x.after ?? '').trim()}]);
  const changed = entries.filter(([, v]) => v.before.trim() !== v.after);
  const groups = [];
  const coupled = [
    ['Date from (year)', 'Date to (year)'],
    ['Keywords', 'Keywords to remove'],
  ];
  const grouped = new Set();
  for (const keys of coupled) {
    if (!changed.some(([label]) => keys.includes(label))) continue;
    const parts = entries.filter(([label]) => keys.includes(label));
    groups.push(Object.fromEntries(parts));
    keys.forEach(k => grouped.add(k));
  }
  for (const [label, value] of changed) if (!grouped.has(label)) groups.push({[label]:value});
  return groups;
}
export function actionLabel(value) {
  if (value === REVIEW_COMPLETE) return 'People review complete';
  if (typeof value === 'string' && value.startsWith('identity:')) return identityLabels[value.slice(9)] || value;
  return value;
}

// Approved corrections are a reversible projection of the authoritative review
// records, not destructive edits to Lightroom metadata.
const reviewKey = v=>String(v??'').normalize('NFKC').trim().toLowerCase();
const reviewSplit = v=>String(v??'').split(';').map(x=>x.trim()).filter(Boolean);
export const orderedApprovals = notes=>[...(notes||[])].filter(n=>n.status==='approved').sort((a,b)=>String(a.reviewed_at||a.created_at||'').localeCompare(String(b.reviewed_at||b.created_at||''))||String(a.id).localeCompare(String(b.id)));
const effectiveKeys=new Set(['Person-like tags (not verified)','Existing LR caption','Existing LR keywords','Date from (year)','Date to (year)','Historic location (proposed)','Setting / subjects (prior thumbnail finding)','Collection']);
export function proposalFieldStatus(note,key){return note.proposed_changes?.field_decisions?.[key]?.status||note.status;}
export function approvedPhotoFields(original,notes){
 const f={...original};
 for(const n of orderedApprovals((notes||[]).map(n=>n.proposed_changes?.field_decisions&&Object.values(n.proposed_changes.field_decisions).some(d=>d.status==='approved')?{...n,status:'approved',proposed_changes:{...n.proposed_changes,fields:Object.fromEntries(Object.entries(n.proposed_changes.fields||{}).filter(([k])=>proposalFieldStatus(n,k)==='approved')),value:undefined}}:n))){
  const p=n.proposed_changes||{};
  const changes=Object.values(p.fields||{});
  for(const v of changes){
   if(typeof v?.after!=='string')continue;
   if(effectiveKeys.has(v.field))f[v.field]=v.after;
   if(v.field==='Inscription')f['Approved inscription']=v.after;
   if(v.field==='Folder'||v.field==='Current folder (relative)')f['Approved folder suggestion']=v.after;
   if(v.field==='Current folder era label')f['Approved era suggestion']=v.after;
   if(['LR rating','Restoration type / action','Damage types','Duplicate / related group'].includes(v.field))f[v.field]=v.after;
  }
  const addition=changes.find(v=>v?.field==='Keywords to add');
  if(addition)f['Existing LR keywords']=[...new Set([...reviewSplit(f['Existing LR keywords']),...reviewSplit(addition.after)])].join('; ');
  const removal=changes.find(v=>v?.field==='Keywords to remove');
  if(removal){const keys=new Set(reviewSplit(removal.after).map(reviewKey));f['Existing LR keywords']=reviewSplit(f['Existing LR keywords']).filter(x=>!keys.has(reviewKey(x))).join('; ');}
  if(typeof p.value==='string'&&!p.value.startsWith('identity:')){
   if(n.annotation_type==='location'&&p.value)f['Historic location (proposed)']=p.value;
   if(n.annotation_type==='inscription'&&p.value)f['Approved inscription']=p.value;
   if(n.annotation_type==='damage'&&p.value)f['Damage types']=p.value;
   if(n.annotation_type==='duplicate'&&p.value)f['Duplicate / related group']=p.value;
   if(n.annotation_type==='date'){const m=p.value.trim().match(/^((?:17|18|19|20)\d{2})(?:\s*[-–—]\s*((?:17|18|19|20)\d{2}))?$/);if(m&&(!m[2]||+m[1]<=+m[2])){f['Date from (year)']=m[1];f['Date to (year)']=m[2]||m[1];}}
  }
 }
 return f;
}
export function approvedPhotoPeople(original,notes){
 let people=original.map(x=>({...x}));
 for(const n of orderedApprovals(notes)){
  const p=n.proposed_changes||{},action=p.value;
  if(!['identity:identify','identity:correct','identity:confirm'].includes(action))continue;
  if(action==='identity:correct'){
   const priorId=reviewKey(p.previous_gedcom_id),prior=reviewKey(p.previous_person_name);
   people=people.filter(x=>!(priorId&&reviewKey(x.key)===priorId)&&!(prior&&reviewKey(x.label)===prior));
  }
  const label=String(p.person_name||'').trim(),id=String(n.gedcom_id||'').replace(/^@|@$/g,'').toUpperCase();
  if(!label)continue;
  const key=/^I\d+$/.test(id)?id:'tag:'+reviewKey(label);
  if(!people.some(x=>x.key===key||reviewKey(x.label)===reviewKey(label)))people.push({key,label,birthYear:''});
 }
 return people;
}
export const photoCollections=Object.freeze([['all','All family photos'],['hillman-kauppila','Hillman / Kauppila'],['bucco-poirier','Bucco / Poirier'],['kim','Kim’s extended family'],['images-from-online','Images from online'],['unassigned','Unassigned']]);
export function photoCollection(fields){
 const explicit=String(fields.Collection||'').trim().toLowerCase();
 if(photoCollections.some(([id])=>id!=='all'&&id===explicit))return explicit;
 const root=String(fields['Current folder (relative)']||'').split(/[\\/]/)[0];
 if(['From Kim','DONE From Kim - Special folder'].includes(root))return 'kim';
 // Generic Photos is a provisional collection assignment, not a surname inference.
 if(root==='Photos')return 'hillman-kauppila';
 return 'unassigned';
}

// Missing means no effective browseable value, not an empty original catalog tag.
export const MISSING_FACET = '__missing__';
export const missingFacetLabels = Object.freeze({
 locationFilter:'No location', familyFilter:'No family name',
 personFilter:'No named individuals', keywordFilter:'No keywords',
 decadeFilter:'Undated'
});
export function facetKeys(values){return values.length?values:[MISSING_FACET];}
export function matchesFacet(values,selected){return !selected||facetKeys(values).includes(selected);}
export function personInFamily(families,selected){
 return !selected||matchesFacet([...(families||[])],selected);
}

// Recovered user-entered Lightroom face labels have been reconciled against
// the actual GEDCOM name/date records in Supabase. Preserve original catalog
// associations, add missing links, and retain a single entry per GEDCOM ID.
export function mergeCatalogPersonEntries(original, recovered){
 const entries=new Map();
 for(const item of original||[])if(/^I\d+$/i.test(item?.id||'')){
  const id=item.id.toUpperCase();entries.set(id,{id,label:String(item.label||'').trim()});
 }
 for(const item of recovered||[]){
  const id=String(item?.gedcom_id||'').toUpperCase(),label=String(item?.label||'').trim();
  if(!/^I\d+$/.test(id)||!label)continue;
  if(!entries.get(id)?.label)entries.set(id,{id,label});
 }
 return [...entries.values()];
}
