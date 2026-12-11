import { recordedFeatherDescendants, MAX_FEATHER_DESCENT_GENERATIONS } from './historical-distinction.js';

export const TREE_BADGES = Object.freeze({
  royalty: 'Royalty crown', nobility: 'Nobility fleur-de-lis', military: 'Military War Standard',
  clergy: 'Clergy mitre', indigenous: 'Indigenous eagle feather', settlement: 'Atlantic migration ship',
  'filles-du-roi': 'Filles du Roi chest',
});
const allowed = new Set(Object.keys(TREE_BADGES));
const idPattern = /^I[A-Za-z0-9_]{1,79}$/;
export const MANUAL_BADGE_NOTE_LIMIT = 600;
export const normalizeManualBadges = (value) => {
  const kinds = Object.keys(TREE_BADGES).filter(kind => Array.isArray(value?.badges) && value.badges.includes(kind));
  return {
    badges: kinds,
    note: kinds.length ? [...String(value?.note || '').trim()].slice(0, MANUAL_BADGE_NOTE_LIMIT).join('') : '',
    inherit_indigenous: kinds.includes('indigenous') && value?.inherit_indigenous === true,
  };
};
export function hasRecordedBadge(person, kind) {
  switch (kind) {
    case 'royalty': return Boolean(person.royalTitle);
    case 'nobility': return !person.royalTitle && Boolean(person.nobleTitle);
    case 'military': return Boolean(person.militaryRole);
    case 'clergy': return Boolean(person.clergyRole);
    case 'indigenous': return Boolean(person.indigenousIdentity);
    case 'settlement': return Boolean(person.atlanticSettlement);
    case 'filles-du-roi': return Boolean(person.filleDuRoi);
    default: return false;
  }
}
export function hasTreeBadge(person, kind) {
  if (!allowed.has(kind)) return false;
  if (person.manualBadgeKinds?.includes(kind)) return true;
  return hasRecordedBadge(person, kind) || (kind === 'indigenous' && Boolean(person.manualFeatherFrom));
}

const isPublicBadgeProfile = person => !person.privateRelative && !/^I_LAA_PRIVATE_/i.test(person.id);
const publicKinds = value => normalizeManualBadges(value).badges.filter(kind => kind !== 'indigenous');

// No account token, editor notes, or private inheritance flags are needed for
// display. Intersect with the public graph even if a retired ID remains stored.
export async function loadPublicBadges(config, request = fetch) {
  const {supabaseUrl, supabasePublishableKey, tablePrefix = 'lazy_acres_ancestry_'} = config;
  const rows = new Map();
  if (!supabaseUrl || !supabasePublishableKey) return rows;
  for (let offset = 0; ; offset += 500) {
    const url = new URL('/rest/v1/' + tablePrefix + 'public_tree_badges', supabaseUrl);
    url.search = '?select=person_id,badges&order=person_id.asc&limit=500&offset=' + offset;
    const response = await request(url, {
      cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000),
      headers: { apikey: supabasePublishableKey },
    });
    if (!response.ok) throw Error('Public badges unavailable');
    const page = await response.json();
    if (!Array.isArray(page)) throw Error('Invalid public badge response');
    for (const item of page) {
      if (!idPattern.test(item?.person_id) || rows.has(item.person_id)) continue;
      const kinds = publicKinds(item);
      if (kinds.length) rows.set(item.person_id, kinds);
    }
    if (page.length < 500) return rows;
  }
}

export function applyPublicBadges(family, rows) {
  for (const person of family.people) {
    if (!isPublicBadgeProfile(person)) continue;
    const kinds = rows.get(person.id);
    if (kinds?.length) person.manualBadgeKinds = kinds;
  }
}

// An in-memory presentation decoration, never a documented distinction or
// genealogy event. Scene and People index retain the same person references.
export function applyManualBadges(family, records) {
  if (!family.manualBadgeAccess) return false;
  const ids = new Map(family.people.map(person => [person.id, person]));
  for (const person of ids.values()) {
    delete person.manualBadgeKinds;
    delete person.manualBadgeNote;
    delete person.manualFeatherFrom;
  }
  for (const [id, row] of records) {
    const person = ids.get(id);
    if (!person || !row.badges.length) continue;
    person.manualBadgeKinds = row.badges;
    person.manualBadgeNote = row.note;
  }
  const edges = recordedFeatherDescendants(family, ids);
  const distance = new Map(), queue = [];
  for (const [id, row] of [...records].sort(([a],[b]) => a.localeCompare(b))) {
    if (!row.inherit_indigenous || !ids.has(id) || ids.get(id).ancestryResearch) continue;
    distance.set(id, { source: id, generation: 0 });
    queue.push(id);
  }
  for (let i = 0; i < queue.length; i++) {
    const current = distance.get(queue[i]);
    if (current.generation >= MAX_FEATHER_DESCENT_GENERATIONS) continue;
    for (const child of edges.get(queue[i]) || []) {
      if (distance.has(child)) continue;
      const generation = current.generation + 1;
      distance.set(child, { source: current.source, generation });
      ids.get(child).manualFeatherFrom = { id: current.source, name: ids.get(current.source).name, generation };
      queue.push(child);
    }
  }
  return true;
}

export function createManualBadgeStore(config, session, request = fetch) {
  const {supabaseUrl, supabasePublishableKey, tablePrefix = 'lazy_acres_ancestry_'} = config;
  const table = tablePrefix + 'tree_badge_assignments';
  const rows = new Map();
  let loaded = false;
  const canUse = () => Boolean(supabaseUrl && supabasePublishableKey && session?.token && session.valid());
  const call = async (query, options = {}) => {
    if (!canUse()) throw Error('Sign in to the archive to edit badges.');
    const response = await request(new URL('/rest/v1/' + table + query, supabaseUrl), {
      ...options, cache: 'no-store', signal: AbortSignal.timeout(8000),
      headers: { apikey: supabasePublishableKey, Authorization: 'Bearer ' + session.token, ...options.headers },
    });
    if (!response.ok || !canUse()) throw Error('Badge changes couldn’t be confirmed. Check your sign-in and try again.');
    return response.json();
  };
  const readId = (id) => {
    if (!idPattern.test(id)) throw Error('Invalid tree person.');
    return '?person_id=eq.' + encodeURIComponent(id);
  };
  return {
    rows,
    get loaded() { return loaded; },
    async load() {
      const collected = new Map();
      for (let offset = 0; ; offset += 500) {
        const page = await call('?select=person_id,badges,note,inherit_indigenous&order=person_id.asc&limit=500&offset=' + offset);
        if (!Array.isArray(page)) throw Error('Invalid badge response.');
        for (const item of page) {
          if (idPattern.test(item?.person_id) && !collected.has(item.person_id)) {
            collected.set(item.person_id, normalizeManualBadges(item));
          }
        }
        if (page.length < 500) break;
      }
      rows.clear();
      for (const [id, record] of collected) rows.set(id, record);
      loaded = true;
    },
    async save(id, input) {
      const query = readId(id);
      if (!loaded) throw Error('Load saved badges before making changes.');
      const record = normalizeManualBadges(input);
      if (!record.badges.length) {
        const deleted = await call(query, {method:'DELETE', headers:{Prefer:'return=representation'}});
        if (!Array.isArray(deleted) || (rows.has(id) && !deleted.some(item => item.person_id === id))) {
          throw Error('The badge was not removed. Refresh the profile and retry.');
        }
        rows.delete(id);
        return record;
      }
      const saved = await call('?on_conflict=person_id', {
        method:'POST', headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=representation'},
        body:JSON.stringify({person_id:id,...record}),
      });
      if (!Array.isArray(saved) || saved.length !== 1 || saved[0].person_id !== id ||
        JSON.stringify(normalizeManualBadges(saved[0])) !== JSON.stringify(record)) throw Error('The badge was not saved. Refresh the profile and retry.');
      rows.set(id,record);
      return record;
    },
  };
}
