import { TREE_CAMERA_GAP } from './camera-behavior.js';

export const normalizeTreePersonId = id => String(id || '').trim().replace(/^@|@$/g, '').toUpperCase();

// A centuries-old birth remains historical even when no reliable death date
// survived. This affects existing public-link routing, not access or death facts.
function historicBirthForPublicAlias(person) {
  const match=/^(?:(?:ABT|CAL|EST|BEF)\s+)?(?:(?:[0-3]?\d\s+)?(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+)?(\d{4})$/i.exec(person.birth?.date?.trim?.() || '');
  const year=Number(match?.[1]);
  return year>=1000 && year<=new Date().getUTCFullYear()-140;
}
export function resolveTreePersonLink(requestedId, people, publicIds, approvedMerges) {
  const requested = normalizeTreePersonId(requestedId);
  if (!requested) return null;
  const direct = people.find(person => normalizeTreePersonId(person.id) === requested);
  if (direct) return direct; // The caller has already applied its access checks.
  if (!/^I\d+$/.test(requested)) return null;

  // A retired public GEDCOM ID may have a saved link from before an approved
  // merge. Never add aliases to the tree or use them to reach protected people.
  const aliases = new Map(approvedMerges.map(({ remove, keep }) =>
    [normalizeTreePersonId(remove), normalizeTreePersonId(keep)]));
  const historicalReleaseAlias=approvedMerges.some(a=>normalizeTreePersonId(a.remove)===requested && a.historicalBirth===true);
  const independentlyHistorical = approvedMerges.some(a=>normalizeTreePersonId(a.remove)===requested &&
    a.historicalBirth===true && Number.isInteger(a.historicalYear) && a.historicalYear>=1000 && a.historicalYear<=new Date().getUTCFullYear()-140 &&
    !aliases.has(normalizeTreePersonId(a.keep)));
  const seen = new Set();
  let current = requested;
  while (aliases.has(current)) {
    if (seen.has(current)) return null;
    seen.add(current);
    current = aliases.get(current);
    if (!/^I(?:\d+|_LAA_(?!PRIVATE_)[A-Z0-9_]+)$/.test(current)) return null;
  }
  if (current === requested || !publicIds.has(current)) return null;
  return people.find(person => person.id === current && !person.privateRelative && (!person.living || independentlyHistorical || historicalReleaseAlias && historicBirthForPublicAlias(person))) || null;
}

// Browser-local preference, not a data store. Only stable IDs already in the
// public tree are persisted. Temporary connection views do not replace it.
const KEY = 'lazy_acres_ancestry_tree_view';
const SCHEMA = 1;
const MAX_IDS = 1500;
const MAX_BYTES = 180_000;
const PERSON_LISTS = ['revealedParentIds', 'openedAncestorIds', 'closedAncestorIds', 'visitedFamilySides'];

export function browserTreeViewStore(host, peopleIds, familyIds, retiredPerson = () => null) {
  let last = '';
  const clean = (value, strict) => {
    if (!value || value.schema !== SCHEMA) return null;
    // An approved merge may retire the selected person between visits. Reuse
    // the existing public alias policy on reads only, never on writes.
    const personId = id => {
      if (peopleIds.has(id)) return id;
      if (strict || typeof id !== 'string' || !/^I\d+$/.test(id)) return null;
      const retained = retiredPerson(id);
      return peopleIds.has(retained) ? retained : null;
    };
    const viewTargetId = personId(value.viewTargetId);
    if (!viewTargetId) return null;
    const focusedId = personId(value.focusedId) ?? viewTargetId;
    const seen = (id, allowed) => typeof id === 'string' && allowed.has(id);
    const list = (items, allowed) => {
      if (!Array.isArray(items) || items.length > MAX_IDS) return null;
      if (strict && items.some(id => !seen(id, allowed))) return null;
      return [...new Set(items.filter(id => seen(id, allowed)))];
    };
    const optional = id => id == null || peopleIds.has(id);
    if (strict && ![value.focusedId, value.selectedId, value.activeFamilySide].every(optional)) return null;
    const camera = value.camera;
    if (![camera?.yaw, camera?.pitch, camera?.gap].every(Number.isFinite)
        || Math.abs(camera.yaw) > 1e6 || Math.abs(camera.pitch) > Math.PI || !(camera.gap >= TREE_CAMERA_GAP.min && camera.gap <= TREE_CAMERA_GAP.max)) return null;
    const changedFocus = viewTargetId !== value.viewTargetId
      || (value.focusedId != null && focusedId !== value.focusedId);
    const result = {
      schema: SCHEMA,
      viewTargetId,
      focusedId,
      selectedId: personId(value.selectedId),
      panelOpen: value.panelOpen === true,
      activeFamilySide: personId(value.activeFamilySide) ?? viewTargetId,
      camera: changedFocus ? null : { yaw: camera.yaw, pitch: camera.pitch, gap: camera.gap },
    };
    for (const field of PERSON_LISTS) {
      result[field] = list(value[field], peopleIds);
      if (!result[field]) return null;
    }
    result.expandedFamilyIds = list(value.expandedFamilyIds, familyIds);
    if (!result.expandedFamilyIds || !Array.isArray(value.siblingChoices) || value.siblingChoices.length > MAX_IDS) return null;
    const choices = new Map();
    for (const pair of value.siblingChoices) {
      if (!Array.isArray(pair) || !seen(pair[0], peopleIds) || typeof pair[1] !== 'boolean') {
        if (strict) return null;
      } else choices.set(pair[0], pair[1]);
    }
    // Optional in schema 1: old saved views remain readable without a reset.
    if (value.familyChoices !== undefined) {
      if (!Array.isArray(value.familyChoices) || value.familyChoices.length > MAX_IDS) return null;
      const familyChoices = new Map();
      for (const row of value.familyChoices) {
        if (!Array.isArray(row) || !seen(row[0],peopleIds) || typeof row[2] !== 'boolean') {
          if (strict) return null;
          continue;
        }
        const selected = list(row[1],familyIds);
        if (!selected || (!strict && selected.length !== new Set(row[1]).size)) {
          if (strict) return null;
          continue;
        }
        familyChoices.set(row[0],[row[0],selected,row[2]]);
      }
      result.familyChoices = [...familyChoices.values()];
    }
    result.siblingChoices = [...choices];
    return result;
  };
  return {
    load() {
      try {
        const raw = host.localStorage.getItem(KEY);
        if (!raw || raw.length > MAX_BYTES) return null;
        const snapshot = clean(JSON.parse(raw), false);
        if (snapshot) last = raw;
        return snapshot;
      } catch { return null; }
    },
    save(state) {
      try {
        const snapshot = clean({ ...state, schema: SCHEMA }, true);
        if (!snapshot) return;
        const raw = JSON.stringify(snapshot);
        if (raw === last || raw.length > MAX_BYTES) return;
        host.localStorage.setItem(KEY, raw);
        last = raw;
      } catch { /* Storage denial or a full quota must never stop the tree. */ }
    },
  };
}
