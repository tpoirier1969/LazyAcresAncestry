// The public archive and the approved private graph have independent transport.
// Do not add personal data here or cache the protected response.
export const ARCHIVE_SESSION_KEY = 'lazy-acres-ancestry-archive-session';

export function normalizeArchiveSession(s, now = Date.now) {
  if (typeof s?.access_token !== 'string' || !s.access_token) return null;
  const expiresAt = Number(s.expires_at);
  const ttl = Number(s.expires_in);
  const expires_at = Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt
    : Number.isFinite(ttl) && ttl > 0 ? Math.floor(now()/1000) + ttl : null;
  return expires_at === null ? null : { ...s, expires_at };
}

const personId = /^I_LAA_PRIVATE_[A-Z0-9_]{1,64}$/;
export const reviewedAnchorPersonId = /^(?:I[0-9]{1,64}|I_LAA_(?!PRIVATE_)[A-Z0-9_]{1,84})$/;
const familyId = /^F_LAA_PRIVATE_[A-Z0-9_]{1,64}$/;
const pedigrees = new Set([null, 'birth', 'adopted', 'step', 'foster', 'guardian']);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const fail = () => { throw Error('Private family data was not applied'); };

// Explicitly reviewed, exact GEDCOM event dates only. Do not infer death
// from age, a bare DEAT tag, or the presence of legacy free-form fields.
const vitalMonths = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
function exactVitalEvent(value) {
  if (!isObject(value) || Object.keys(value).some(key => !['date','place'].includes(key)) ||
      typeof value.date !== 'string') fail();
  const parts = /^(0?[1-9]|[12][0-9]|3[01]) (JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) ([1-9][0-9]{3})$/
    .exec(value.date.trim().toUpperCase());
  if (!parts) fail();
  const [, day, month, year] = parts;
  const time = Date.UTC(+year, vitalMonths.indexOf(month), +day);
  if (new Date(time).getUTCDate() !== +day || time > Date.now()) fail();
  const result = {date: Number(day) + ' ' + month + ' ' + year};
  if (Object.hasOwn(value, 'place')) {
    if (typeof value.place !== 'string') fail();
    const place = value.place.trim().normalize('NFC');
    if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’()–-]{0,149}$/u.test(place)) fail();
    result.place = place;
  }
  return {result,time};
}

// Only the branch and documented veteran status are shared, not free-form
// service prose (which can contain names, units, or source details).
export function normalizePrivateMilitaryRole(value) {
  if (typeof value !== 'string' || value.length > 60) fail();
  const branch = /^(?:U\.?S\.?|United States) (army|navy|air force|marine corps|coast guard|space force) veteran$/i
    .exec(value.trim())?.[1].toLowerCase();
  if (!branch) fail();
  return 'U.S. ' + branch.replace(/\b[a-z]/g, first=>first.toUpperCase()) + ' veteran';
}

export function normalizeVerifiedPrivateVitals(person) {
  if (person?.verifiedDeceased !== true) fail();
  const death = exactVitalEvent(person.death);
  const birth = Object.hasOwn(person, 'birth') ? exactVitalEvent(person.birth) : null;
  if (birth && birth.time > death.time) fail();
  return {verifiedDeceased:true, ...(birth ? {birth:birth.result} : {}), death:death.result,
    ...(Object.hasOwn(person, 'militaryRole') ? {militaryRole:normalizePrivateMilitaryRole(person.militaryRole)} : {})};
}

export function readArchiveSession(host = globalThis) {
  try {
    const s = JSON.parse(host.localStorage.getItem(ARCHIVE_SESSION_KEY) ||
      host.sessionStorage.getItem(ARCHIVE_SESSION_KEY) || 'null');
    return Number(s?.expires_at) > 0 ? normalizeArchiveSession(s) : null;
  } catch { return null; }
}

export function watchPrivateFamilySession(host = globalThis, now = Date.now) {
  const captured = readArchiveSession(host);
  const token = captured?.access_token;
  let changed = false;
  let shown = false;
  let timer;
  function valid() {
    return !!token && !changed && captured.expires_at * 1000 > now() &&
      readArchiveSession(host)?.access_token === token;
  }
  function concealAndReload() {
    // Cover canvas, panels and search results together; the page reload discards
    // every in-memory copy (including relationship/search structures).
    changed = true;
    host.document.documentElement.hidden = true;
    host.location.reload();
  }
  function verify() {
    if (changed && host.document.documentElement.hidden) return;
    // Restored or background tabs can miss the storage event.
    if ((readArchiveSession(host)?.access_token || null) !== (token || null)) {
      concealAndReload();
      return;
    }
    if (!valid()) {
      changed = true;
      if (shown) concealAndReload();
    }
  }
  host.addEventListener('storage', (event) => {
    if (event.key !== ARCHIVE_SESSION_KEY && event.key !== null) return;
    if ((readArchiveSession(host)?.access_token || null) !== (token || null)) {
      // A different tab may have signed in or out. Start a clean load.
      concealAndReload();
    }
  });
  host.addEventListener('focus', verify);
  host.document.addEventListener('visibilitychange', () => {
    if (!host.document.hidden) verify();
  });
  host.addEventListener('pagehide', () => {
    if (shown) host.document.documentElement.hidden = true;
  });
  host.addEventListener('pageshow', (event) => {
    if (event.persisted && shown) concealAndReload();
    else verify();
  });
  function checkExpiry() {
    verify();
    if (valid()) timer = host.setTimeout(checkExpiry,
      Math.min(2_147_483_647, captured.expires_at * 1000 - now()));
  }
  return {
    token: valid() ? token : null,
    valid,
    activate() {
      if (!valid()) return false;
      shown = true;
      if (timer === undefined) checkExpiry();
      return true;
    },
  };
}

export async function fetchPrivateFamily(config, session, request = fetch) {
  const { supabaseUrl, supabasePublishableKey, tablePrefix = 'lazy_acres_ancestry_' } = config;
  if (!session.token || !session.valid() || !supabaseUrl || !supabasePublishableKey) return null;
  try {
    const response = await request(
      new URL('/rest/v1/' + tablePrefix + 'private_family_graph?select=payload&slot=eq.true', supabaseUrl), {
        method: 'GET',
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        headers: { apikey: supabasePublishableKey, Authorization: 'Bearer ' + session.token },
      },
    );
    if (!response.ok || !session.valid()) return null;
    const rows = await response.json();
    return session.valid() && Array.isArray(rows) && rows.length === 1 ? rows[0]?.payload ?? null : null;
  } catch { return null; }
}

export function mergePrivateFamily(base, payload, { allowReviewedAnchors = false, allowExistingChildRelinks = false } = {}) {
  if (!isObject(payload) || !Array.isArray(payload.people) || !Array.isArray(payload.families) ||
      !payload.people.length || !payload.families.length || payload.people.length > 1000 ||
      payload.families.length > 2000) fail();
  const publicIds = new Set(base.people.map(p => p.id));
  const people = new Map(base.people.map(p => [p.id, p]));
  const added = [];
  const reviewedAnchors = new Set();
  const usedAnchors = new Set();
  const retiredIds = new Set((Array.isArray(base.aliases) ? base.aliases : []).map(([id]) => id));
  for (const person of payload.people) {
    const legacyAnchor = allowReviewedAnchors && person?.reviewedAnchor === true &&
      typeof person.id === 'string' && reviewedAnchorPersonId.test(person.id);
    if (!isObject(person) || typeof person.id !== 'string' || (!legacyAnchor && !personId.test(person.id)) ||
        ('reviewedAnchor' in person && !legacyAnchor) ||
        (legacyAnchor && Object.keys(person).some(key => !['id','name','sex','reviewedAnchor'].includes(key))) ||
        retiredIds.has(person.id) ||
        people.has(person.id) || typeof person.name !== 'string' ||
        !person.name.trim() || person.name.length > 150) fail();
    const vital = Object.hasOwn(person, 'verifiedDeceased') ? normalizeVerifiedPrivateVitals(person) : null;
    const p = {
      id: person.id, name: person.name.trim(), sex: ['M', 'F', 'U'].includes(person.sex) ? person.sex : 'U',
      living: !vital, privateRelative: true, role: 'relative', branch: 'center', generationHint: 0,
      birth: vital?.birth ?? {}, death: vital?.death ?? {}, photo: null,
      ...(vital?.militaryRole ? {militaryRole:vital.militaryRole} : {}),
    };
    if (legacyAnchor) reviewedAnchors.add(p.id);
    people.set(p.id, p);
    added.push(p);
  }
  const originalFamilies = new Map(base.families.map(f => [f.id, f]));
  const families = new Map(originalFamilies);
  const relationships = [...base.relationships];
  const combinedFamilyIds = new Set();
  const parentByChild = new Set();
  const existingChildEdges = [];
  const privateEdges = new Map();
  function join(a, b) {
    if (!privateEdges.has(a)) privateEdges.set(a, new Set());
    if (!privateEdges.has(b)) privateEdges.set(b, new Set());
    privateEdges.get(a).add(b);
    privateEdges.get(b).add(a);
  }
  for (const f of payload.families) {
    if (!isObject(f) || typeof f.id !== 'string' || combinedFamilyIds.has(f.id) ||
        !Array.isArray(f.children) || f.children.length > 100) fail();
    combinedFamilyIds.add(f.id);
    const original = originalFamilies.get(f.id);
    if (Object.hasOwn(f, 'addPrivateMother')) {
      if (!allowExistingChildRelinks || f.addPrivateMother !== true ||
          Object.keys(f).some(key => !['id','wife','children','addPrivateMother'].includes(key)) ||
          !original || !/^F(?:[0-9]{1,64}|_LAA_(?!PRIVATE_)[A-Z0-9_]{1,84})$/.test(f.id) ||
          original.wife || !publicIds.has(original.husb) || !people.get(original.husb)?.death?.date || people.get(original.husb)?.living === true ||
          !personId.test(f.wife ?? '') || publicIds.has(f.wife) || people.get(f.wife)?.sex !== 'F' ||
          !f.children.length || f.children.length !== original.children?.length) fail();
      const reviewed = new Set();
      for (const c of f.children) {
        if (!isObject(c) || Object.keys(c).some(key => !['id','pedigree','existingChild'].includes(key)) ||
            c.existingChild !== true || c.pedigree !== 'birth' ||
            !reviewedAnchorPersonId.test(c.id ?? '') || !publicIds.has(c.id) ||
            !original.children.includes(c.id) || reviewed.has(c.id) || parentByChild.has(c.id) ||
            c.id === original.husb) fail();
        const primary = base.relationships.filter(l => l.type === 'parent' && l.to === c.id);
        if (primary.length !== 1 || primary[0].familyId !== f.id || primary[0].from !== original.husb ||
            ![null,undefined,'birth'].includes(primary[0].pedigree)) fail();
        reviewed.add(c.id);
        parentByChild.add(c.id);
        relationships.push({type:'parent',from:f.wife,to:c.id,familyId:f.id,pedigree:'birth'});
        existingChildEdges.push([f.wife,c.id]);
        join(f.wife,c.id);
      }
      relationships.push({type:'spouse',from:original.husb,to:f.wife,familyId:f.id});
      join(original.husb,f.wife);
      families.set(f.id, {...original,wife:f.wife});
      continue;
    }
    const restoredAnchorFamily = allowReviewedAnchors && !original && f.reviewedAnchor === true &&
      (/^F[0-9]{1,64}$/.test(f.id) || familyId.test(f.id));
    if ((!original && !familyId.test(f.id) && !restoredAnchorFamily) || ('reviewedAnchor' in f && !restoredAnchorFamily)) fail();
    // A public family's partners can never be replaced. The overlay may add
    // only private children there; new families have independent stable IDs.
    if (original && ('husb' in f || 'wife' in f || !f.children.length)) fail();
    const husb = original?.husb || f.husb || null;
    const wife = original?.wife || f.wife || null;
    const parents = [husb, wife].filter(Boolean);
    if (!parents.length || parents.some(id => !people.has(id)) ||
        (husb && husb === wife) || (parents.length === 1 && !f.children.length)) fail();
    if (restoredAnchorFamily) {
      const anchors = parents.filter(id => reviewedAnchors.has(id));
      if (!anchors.length || Object.keys(f).some(key => !['id','husb','wife','children','reviewedAnchor'].includes(key))) fail();
      if (familyId.test(f.id)) {
        // New private families must actually include a namespaced member.
        if (!f.children.length && !parents.some(id => personId.test(id))) fail();
      } else if (parents.length !== 2 || !f.children.length ||
          parents.some(id => !publicIds.has(id) && !reviewedAnchors.has(id))) fail();
      for (const id of anchors) usedAnchors.add(id);
    } else if (parents.some(id => reviewedAnchors.has(id))) fail();
    if (!original && husb && wife) {
      if (publicIds.has(husb) && publicIds.has(wife) && !f.children.length) fail();
      relationships.push({ type: 'spouse', from: husb, to: wife, familyId: f.id });
      join(husb, wife);
    }
    const children = [...(original?.children || [])];
    for (const c of f.children) {
      if (!isObject(c) || !people.has(c.id) || reviewedAnchors.has(c.id) ||
          parents.includes(c.id) || children.includes(c.id) || !pedigrees.has(c.pedigree)) fail();
      if (Object.hasOwn(c, 'existingChild') || publicIds.has(c.id)) fail();
      // Explicit null means documented parentage with the kind of link unknown.
      const primary = c.pedigree === null || c.pedigree === 'birth';
      if (primary) {
        if (parentByChild.has(c.id)) fail();
        parentByChild.add(c.id);
      }
      children.push(c.id);
      for (const id of parents) {
        relationships.push({
          type: primary ? 'parent' : 'alternate-parent',
          from: id, to: c.id, familyId: f.id, pedigree: c.pedigree,
        });
        if (primary) join(id, c.id);
      }
    }
    families.set(f.id, { ...original, id: f.id, husb, wife, children,
      marriage: original?.marriage || {}, sourceChildCount: children.length });
  }
  if (usedAnchors.size !== reviewedAnchors.size) fail();
  const queue = [...privateEdges.keys()].filter(id => publicIds.has(id));
  const reached = new Set(queue);
  for (let i = 0; i < queue.length; i++) {
    for (const id of privateEdges.get(queue[i]) || []) {
      if (!reached.has(id)) { reached.add(id); queue.push(id); }
    }
  }
  if (added.some(p => !reached.has(p.id))) fail();
  // Existing graph has no edges to the new identities. Check the new ancestral
  // edges for a cycle before passing data to the layout.
  const incoming = new Map(added.map(p => [p.id, 0]));
  const outgoing = new Map(added.map(p => [p.id, []]));
  for (const l of relationships.slice(base.relationships.length)) {
    if (l.type !== 'spouse' && outgoing.has(l.from) && incoming.has(l.to)) {
      outgoing.get(l.from).push(l.to);
      incoming.set(l.to, incoming.get(l.to) + 1);
    }
  }
  const ready = [...incoming.keys()].filter(id => incoming.get(id) === 0);
  for (let i = 0; i < ready.length; i++) {
    for (const id of outgoing.get(ready[i])) {
      incoming.set(id, incoming.get(id) - 1);
      if (incoming.get(id) === 0) ready.push(id);
    }
  }
  if (ready.length !== added.length) fail();
  if (existingChildEdges.length) {
    // A restored edge can close a path through the public graph or one of
    // the other overlay families. Check all ancestry edges, not only new IDs.
    const descendants = new Map();
    for (const l of relationships) {
      if (l.type === 'spouse') continue;
      if (!descendants.has(l.from)) descendants.set(l.from, []);
      descendants.get(l.from).push(l.to);
    }
    for (const [parent, child] of existingChildEdges) {
      const reached = new Set([child]), queue = [child];
      for (let i = 0; i < queue.length; i++) {
        if (queue[i] === parent) fail();
        for (const next of descendants.get(queue[i]) ?? []) {
          if (!reached.has(next)) {
            reached.add(next);
            queue.push(next);
          }
        }
      }
    }
  }
  return {
    ...base, people: [...people.values()], families: [...families.values()], relationships,
    metadata: { ...base.metadata, expectedPeople: people.size },
  };
}

export async function addAuthorizedPrivateFamily(base, config, session, request) {
  const data = await fetchPrivateFamily(config, session, request);
  if (!data) return base;
  if (Array.isArray(data.people) && !data.people.length &&
      Array.isArray(data.families) && !data.families.length) {
    return session.activate() ? { ...base, privateFamilyAccess: true } : base;
  }
  try {
    const family = mergePrivateFamily(base, data, {
      allowExistingChildRelinks: true,
      allowReviewedAnchors: config.useReviewedHistoricalTree === true && Boolean(base.metadata?.historicalFocusId),
    });
    return session.activate() ? { ...family, privateFamilyAccess: true } : base;
  } catch { return base; }
}
