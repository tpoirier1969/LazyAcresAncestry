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

// The previous and candidate projections must represent the same audience
// (anonymous or approved). Run separately for each. A dropped profile with
// dependencies still gets reported, even if omission was approved for the
// graph. Review the result locally; this is not authorization to publish.
export function auditGedcomReleaseDependencies(previous, candidate) {
  const result = {
    absentPeopleWithDependencies: [],
    missingPortraits: [],
    missingPortraitCrops: [],
    missingRecordLinks: [],
    missingRecordDetails: [],
    missingAlternateNames: [],
    missingRecordedSurnames: [],
    changedHistoricalBadges: [],
  };
  const byId = new Map(candidate.people.map(person => [person.id, person]));
  const aliases = new Map(candidate.aliases || []);
  const portraits = p => new Set([p?.photo, p?.historicalPortrait?.url].filter(
    value => typeof value === 'string' && value.trim()
  ));
  const records = p => (p?.rawGedcom?.saved_records || []).filter(
    record => typeof record?.url === 'string' && record.url.trim()
  );
  const key = record => JSON.stringify([record.kind || '', record.title || '', record.url]);
  const detail = record => typeof record.detail === 'string' && record.detail.trim() ? record.detail : '';
  const badgeFields = ['royalTitle','nobleTitle','militaryRole','clergyRole','atlanticSettlement'];
  const badgeValue = (p, field) => field === 'atlanticSettlement' && p?.[field]
    ? [p[field].birthPlace,p[field].settlementPlace,p[field].evidence] : p?.[field];
  const strings = values => new Set((Array.isArray(values) ? values : [])
    .filter(value => typeof value === 'string' && value.trim()));
  for (const old of previous.people) {
    const now = byId.get(old.id) || byId.get(aliases.get(old.id));
    const oldPortraits = portraits(old), oldRecords = records(old);
    const oldNames = strings(old.rawGedcom?.alternate_names), oldSurnames = strings(old.recordedSurnames);
    const oldBadges = badgeFields.filter(field => badgeValue(old,field));
    if (!oldPortraits.size && !oldRecords.length && !oldNames.size && !oldSurnames.size && !oldBadges.length) continue;
    if (!now) {
      result.absentPeopleWithDependencies.push(old.id);
      continue;
    }
    const newNames = strings(now.rawGedcom?.alternate_names), newSurnames = strings(now.recordedSurnames);
    for (const name of oldNames) if (!newNames.has(name)) result.missingAlternateNames.push([old.id,name]);
    for (const surname of oldSurnames) if (!newSurnames.has(surname)) result.missingRecordedSurnames.push([old.id,surname]);
    for (const field of oldBadges) {
      if (JSON.stringify(badgeValue(old,field)) !== JSON.stringify(badgeValue(now,field))) {
        result.changedHistoricalBadges.push([old.id,field]);
      }
    }
    const newPortraits = portraits(now);
    for (const url of oldPortraits) if (!newPortraits.has(url)) {
      result.missingPortraits.push([old.id,url]);
    }
    const oldCrop = old.historicalPortrait?.focalCrop;
    if (oldCrop && old.historicalPortrait.url === now.historicalPortrait?.url &&
        JSON.stringify(oldCrop) !== JSON.stringify(now.historicalPortrait.focalCrop)) {
      result.missingPortraitCrops.push(old.id);
    }
    const newRecords = new Map();
    for (const record of records(now)) {
      const id = key(record);
      if (!newRecords.has(id)) newRecords.set(id,new Set());
      newRecords.get(id).add(detail(record));
    }
    const noticed = new Set();
    for (const record of oldRecords) {
      const id = key(record), note = detail(record);
      const details = newRecords.get(id);
      const loss = !details ? 'missingRecordLinks' : note && !details.has(note) ? 'missingRecordDetails' : null;
      if (!loss) continue;
      const entry = loss === 'missingRecordLinks' ? [old.id,id] : [old.id,id,note];
      const unique = JSON.stringify(entry);
      if (noticed.has(unique)) continue;
      noticed.add(unique);
      result[loss].push(entry);
    }
  }
  return result;
}
