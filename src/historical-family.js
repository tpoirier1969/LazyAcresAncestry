// Adapter for the reviewed, already public projection. Never send the master
// GEDCOM or rely on this client module to decide who can be public.
const personId = /^(?!I_LAA_PRIVATE_)[A-Za-z][A-Za-z0-9_]{0,90}$/;
const familyId = /^(?!F_LAA_PRIVATE_)[A-Za-z][A-Za-z0-9_]{0,90}$/;
const pedigrees = new Set([null, 'birth', 'adopted', 'step', 'foster', 'guardian', 'sealing']);
const invalid = () => { throw Error('Invalid reviewed historical tree'); };
const isId = (value, format) => typeof value === 'string' && format.test(value);
const string = v => typeof v === 'string' ? v : '';
const event = v => ({ ...(string(v?.date) ? {date:v.date} : {}), ...(string(v?.place) ? {place:v.place} : {}) });
const pair = (a,b) => [a,b].sort().join('|');

export function buildHistoricalFamily(graph, focusId, citationEntries = []) {
  if (!Array.isArray(graph?.people) || !Array.isArray(graph.families) ||
      !Array.isArray(graph.relationships) || !Array.isArray(graph.aliases) ||
      !Array.isArray(citationEntries)) invalid();
  const people = new Map(), families = new Map(), citations = new Map();
  const expected = new Set(), expectedSpouses = new Set();
  const primaryParents = new Map();
  for (const p of graph.people) {
    if (!isId(p?.id, personId) || people.has(p.id) || !string(p.name).trim()) invalid();
    people.set(p.id, p);
  }
  if (!people.has(focusId)) invalid();
  const names = new Map();
  if (graph.names !== undefined && !Array.isArray(graph.names)) invalid();
  for (const entry of graph.names ?? []) {
    if (!people.has(entry?.id) || names.has(entry.id) ||
        Object.keys(entry).some(key => !['id', 'alternateNames', 'surnames'].includes(key))) invalid();
    const copy = {};
    for (const field of ['alternateNames', 'surnames']) {
      const values = entry[field];
      if (values === undefined) continue;
      if (!Array.isArray(values) || !values.length || new Set(values).size !== values.length ||
          values.some(value => typeof value !== 'string' || value !== value.trim() ||
            !value || value.length > 300 || /[\x00-\x1f\x7f]/.test(value))) invalid();
      copy[field] = [...values];
    }
    if (!copy.alternateNames && !copy.surnames) invalid();
    names.set(entry.id, copy);
  }
  for (const f of graph.families) {
    if (!isId(f?.id, familyId) || families.has(f.id) || !Array.isArray(f.children) ||
        new Set(f.children).size !== f.children.length) invalid();
    const parents = [f.husb, f.wife].filter(id => id != null);
    if (!parents.length || new Set(parents).size !== parents.length ||
        parents.some(id => !people.has(id)) ||
        f.children.some(id => !people.has(id) || parents.includes(id))) invalid();
    for (const id of f.children) for (const parent of parents) expected.add(f.id+'|'+parent+'|'+id);
    if (parents.length === 2) expectedSpouses.add(f.id+'|'+pair(...parents));
    families.set(f.id, {
      id:f.id, husb:f.husb ?? null, wife:f.wife ?? null, children:[...f.children],
      marriage:parents.length === 2 ? event(f.marriage) : {}, sourceChildCount:f.children.length,
    });
  }
  const relationships = graph.relationships.map(r => {
    if (!r || !['spouse','parent','alternate-parent'].includes(r.type)) invalid();
    const { type, from, to, familyId:id } = r;
    if (!families.has(id) || !people.has(from) || !people.has(to) || from === to) invalid();
    const spouse = type === 'spouse', key = id+'|'+(spouse ? pair(from,to) : from+'|'+to);
    if (!(spouse ? expectedSpouses.delete(key) : expected.delete(key)) ||
        (!spouse && !pedigrees.has(r.pedigree ?? null))) invalid();
    if (type === 'parent') {
      if (!primaryParents.has(to)) primaryParents.set(to,[]);
      primaryParents.get(to).push(from);
    }
    return {type,from,to,familyId:id,...(r.pedigree === undefined || spouse ? {} : {pedigree:r.pedigree})};
  });
  if (expected.size || expectedSpouses.size) invalid();
  for (const entry of citationEntries) {
    if (!people.has(entry?.id) || citations.has(entry.id) || !Array.isArray(entry.records)) invalid();
    citations.set(entry.id,entry.records.map(r => {
      if (!string(r?.kind).trim() || !string(r.title).trim()) invalid();
      const url = string(r.url);
      if (url) {
        let u;
        try { u = new URL(url); } catch { invalid(); }
        if (u.protocol !== 'https:' || u.username || u.password) invalid();
      }
      return {kind:r.kind,title:r.title,url};
    }));
  }
  const aliasFrom = new Set();
  const aliases = graph.aliases.map(entry => {
    if (!Array.isArray(entry) || entry.length !== 2) invalid();
    const [from,to] = entry;
    if (!isId(from,personId) || aliasFrom.has(from) || people.has(from) || !people.has(to)) invalid();
    aliasFrom.add(from);
    return [from,to];
  });

  const depth = new Map([[focusId,0]]), queue = [focusId];
  for (let i=0;i<queue.length;i++) for (const p of primaryParents.get(queue[i]) || []) {
    if (depth.has(p)) continue;
    depth.set(p,depth.get(queue[i])+1);
    queue.push(p);
  }
  return {
    people:[...people.values()].map(p => ({
      id:p.id,name:p.name,sex:['M','F','U'].includes(p.sex) ? p.sex : 'U',
      birth:event(p.birth),death:event(p.death),
      burials:Array.isArray(p.burials) ? p.burials.map(event) : [],
      living:false,role:p.id===focusId ? 'root' : 'relative',branch:'center',
      generationHint:depth.get(p.id) ?? 0,directAncestorDepth:depth.get(p.id) ?? null,
      photo:null,
      ...(names.get(p.id)?.surnames ? {recordedSurnames:names.get(p.id).surnames} : {}),
      rawGedcom:{saved_records:citations.get(p.id) || [],
        ...(names.get(p.id)?.alternateNames ? {alternate_names:names.get(p.id).alternateNames} : {})},
    })),
    families:[...families.values()],relationships,aliases,
    metadata:{expectedPeople:people.size,historicalFocusId:focusId},
    source:`Historical family tree · ${people.size} people`,
  };
}
