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
