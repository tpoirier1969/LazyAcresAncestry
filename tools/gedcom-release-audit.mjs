// Offline only. Compare the combined runtime release to the canonical master
// and require an explicit disposition for every omitted person. The caller
// keeps the audit result private: it contains stable record IDs.
export function auditGedcomRelease(views, runtime, {withheldIds = [], reviewedAnchorIds = [], publicRuntime = null} = {}) {
  const withheld = new Set(withheldIds), anchors = new Set(reviewedAnchorIds);
  const privatePeople = new Set(views.approved.people.map(p => p.id));
  const masterIds = new Set([...views.unmarked.individuals.keys(), ...privatePeople]);
  const visible = new Set(runtime.people.map(p => p.id));
  const result = {
    unexpectedOmissions: [], unexpectedPeople: [], missingRelationships: [], unexpectedRelationships: [],
    missingAliases: [], unexpectedAliases: [], invalidDispositions: [], exposedProtectedGraph: [],
  };
  if (publicRuntime) {
    const nonpublic = id => privatePeople.has(id) || withheld.has(id) || anchors.has(id);
    for (const p of publicRuntime.people) if (nonpublic(p.id)) result.exposedProtectedGraph.push(p.id);
    for (const f of publicRuntime.families) if ([f.husb,f.wife,...f.children].some(nonpublic)) {
      result.exposedProtectedGraph.push(f.id);
    }
    for (const e of publicRuntime.relationships) if (nonpublic(e.from) || nonpublic(e.to)) {
      result.exposedProtectedGraph.push(e.familyId);
    }
    for (const [from,to] of publicRuntime.aliases || []) if (nonpublic(from) || nonpublic(to)) {
      result.exposedProtectedGraph.push(from);
    }
  }
  for (const id of masterIds) {
    if (!visible.has(id) && !withheld.has(id)) result.unexpectedOmissions.push(id);
  }
  for (const id of visible) if (!masterIds.has(id)) result.unexpectedPeople.push(id);
  for (const id of withheld) if (visible.has(id) || !masterIds.has(id) || privatePeople.has(id)) {
    result.invalidDispositions.push(id);
  }
  const edge = e => [e.familyId,e.type,e.from,e.to,e.pedigree || null];
  const key = e => JSON.stringify(edge(e));
  const expected = new Map();
  for (const e of views.unmarked.relationships) expected.set(key(e), edge(e));
  // Protected children may hang from a public family or a separately
  // protected household; compare both sets of parent links after merging.
  for (const f of views.approved.families) {
    const fam = views.unmarked.families.get(f.id);
    const husb = f.husb || fam?.husb, wife = f.wife || fam?.wife;
    for (const child of f.children) for (const parent of [husb, wife].filter(Boolean)) {
      const type = child.pedigree && child.pedigree !== 'birth' ? 'alternate-parent' : 'parent';
      const e = edge({familyId:f.id,from:parent,to:child.id,type,pedigree:child.pedigree});
      expected.set(JSON.stringify(e),e);
    }
    if (husb && wife) {
      const e = edge({familyId:f.id,from:husb,to:wife,type:'spouse'});
      expected.set(JSON.stringify(e),e);
    }
  }
  // An authenticated anchor is a display-only bridge, not authorization
  // to expose the rest of that person's relationships.
  for (const [k, e] of expected) {
    const [,type,from,to] = e;
    if (withheld.has(from) || withheld.has(to) ||
        (anchors.has(from) || anchors.has(to)) && type !== 'spouse' && !privatePeople.has(to)) {
      expected.delete(k);
    }
  }
  const actual = new Map(runtime.relationships.map(e => [key(e),edge(e)]));
  for (const [k,e] of expected) if (!actual.has(k)) result.missingRelationships.push(e);
  for (const [k,e] of actual) if (!expected.has(k)) result.unexpectedRelationships.push(e);
  const aliases = new Map(runtime.aliases || []);
  for (const [from,to] of views.aliases) {
    if (!withheld.has(to) && !anchors.has(to) && aliases.get(from) !== to) result.missingAliases.push([from,to]);
  }
  for (const [from,to] of aliases) if (anchors.has(to) || views.aliases.get(from) !== to) result.unexpectedAliases.push([from,to]);
  // Redact this list before sharing any release or diagnosis publicly.
  return result;
}
