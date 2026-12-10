import { plaqueTexture } from './plaque.js';
import { TREE_BADGES, MANUAL_BADGE_NOTE_LIMIT, normalizeManualBadges, hasRecordedBadge, hasTreeBadge } from './manual-badges.js';

const make = (name, text) => {
  const el = document.createElement(name);
  if (text != null) el.textContent = text;
  return el;
};

export function openManualBadgeEditor(person, { store, onSave, opener }) {
  const existing = normalizeManualBadges(store.rows.get(person.id));
  const dialog = make('dialog');
  dialog.className = 'manual-badge-editor';
  dialog.setAttribute('aria-labelledby', 'manualBadgeTitle');
  const title = make('h2', 'Edit badges for ' + person.name);
  title.id = 'manualBadgeTitle';
  const form = make('form'), fieldset = make('fieldset');
  fieldset.append(make('legend', 'Badges'));
  const checks = new Map();
  for (const [kind, label] of Object.entries(TREE_BADGES)) {
    const labelEl = make('label'), check = make('input');
    const recorded = hasRecordedBadge(person, kind);
    check.type = 'checkbox';
    check.name = kind;
    const manuallyAdded = existing.badges.includes(kind);
    const manualEditable = !recorded || manuallyAdded;
    check.checked = recorded || manuallyAdded;
    check.disabled = !manualEditable;
    const qualifier = recorded ? (manuallyAdded ? ' (Also based on tree records)' : ' (Based on tree records)') : '';
    labelEl.append(check, make('span', label + qualifier));
    fieldset.append(labelEl);
    checks.set(kind, {check, manualEditable});
  }
  const inheritLabel = make('label'), inherit = make('input');
  inherit.type = 'checkbox';
  inherit.name = 'inherit-indigenous';
  inherit.checked = existing.inherit_indigenous;
  inheritLabel.append(inherit, make('span', 'Show the manually added feather on recorded descendants, up to six generations'));
  const noteLabel = make('label', 'Source or note (optional)'), note = make('textarea');
  note.name = 'badge-note';
  note.rows = 3;
  note.maxLength = MANUAL_BADGE_NOTE_LIMIT;
  note.value = existing.note;
  noteLabel.append(note);
  const preview = make('canvas');
  preview.setAttribute('aria-label','Preview of the person’s tree card');
  const summary = make('p');
  summary.className = 'manual-badge-summary';
  summary.setAttribute('role','status');
  const previewWrap = make('section');
  previewWrap.className = 'manual-badge-preview';
  previewWrap.append(make('h3','Preview'),preview,summary);
  const controls = make('div');
  controls.className = 'manual-badge-controls';
  const cancel = make('button','Cancel'), save = make('button','Save badges'), error = make('p');
  cancel.type = 'button';
  save.type = 'submit';
  error.setAttribute('role','alert');
  error.className = 'manual-badge-error';
  controls.append(cancel,save);
  const body = make('div'), inputs = make('div');
  body.className = 'manual-badge-layout';
  inputs.append(fieldset,inheritLabel,noteLabel);
  body.append(inputs,previewWrap);
  form.append(body,error,controls);
  dialog.append(title,form);
  function draft() {
    return normalizeManualBadges({
      badges:[...checks].filter(([,x])=>x.manualEditable && x.check.checked).map(([kind])=>kind),
      note:note.value, inherit_indigenous:inherit.checked,
    });
  }
  function paint() {
    const value = draft();
    inherit.disabled = !value.badges.includes('indigenous');
    if (inherit.disabled) inherit.checked = false;
    note.disabled = !value.badges.length;
    const mock = { ...person, manualBadgeKinds: value.badges };
    const texture = plaqueTexture(mock, 240);
    preview.width = texture.width;
    preview.height = texture.height;
    preview.getContext('2d').drawImage(texture,0,0);
    const shown = Object.keys(TREE_BADGES).filter(kind=>hasTreeBadge(mock,kind)).map(kind=>TREE_BADGES[kind]);
    const current = shown.length ? shown.join(', ') : 'No badges';
    if (summary.textContent !== current) summary.textContent = current;
  }
  let saving = false;
  cancel.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  dialog.addEventListener('close',()=>{window.removeEventListener('ancestry-photo-loaded',paint);dialog.remove();if(opener?.isConnected)opener.focus();},{once:true});
  form.addEventListener('change',paint);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(saving)return;
    const value = draft();
    saving = save.disabled = cancel.disabled = true;
    fieldset.disabled = true;
    inherit.disabled = note.disabled = true;
    error.textContent = '';
    try {
      await store.save(person.id,value);
      dialog.close();
      onSave();
    } catch(err) {
      error.textContent = err.message || 'Could not save badges.';
      fieldset.disabled = saving = save.disabled = cancel.disabled = false;
      paint();
    }
  });
  window.addEventListener('ancestry-photo-loaded',paint);
  document.body.append(dialog);
  paint();
  dialog.showModal();
}
