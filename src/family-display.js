// View-only household choices. Recorded family keys and parent edges stay intact.
export function familyDisplayIndex(people, links) {
  const known = new Set(people.map(p => p.id));
  const families = new Map(), byParent = new Map(), byChild = new Map();
  const key = l => l.familyId ? String(l.familyId)
    : l.type === 'spouse' ? 'spouse:' + [l.from, l.to].sort().join('|') : 'parent:' + l.from + '>' + l.to;
  for (const l of links) {
    if (!known.has(l.from) || !known.has(l.to) || l.from === l.to || !['parent','spouse'].includes(l.type)) continue;
    const id = key(l);
    if (!families.has(id)) families.set(id, {id, parents:new Set(), children:new Set()});
    const group = families.get(id);
    group.parents.add(l.from);
    if (l.type === 'spouse') group.parents.add(l.to);
    else {
      group.children.add(l.to);
      if (!byChild.has(l.to)) byChild.set(l.to, new Set());
      byChild.get(l.to).add(l.from);
    }
  }
  for (const g of families.values()) for (const id of g.parents) {
    if (!byParent.has(id)) byParent.set(id, []);
    byParent.get(id).push(g);
  }
  return {byParent, byChild, families, key};
}

export function familyPartnerOptions(index, personId) {
  const items = new Map();
  for (const family of index.byParent.get(personId) || []) for (const partner of family.parents) {
    if (partner === personId) continue;
    if (!items.has(partner)) items.set(partner, []);
    items.get(partner).push(family.id);
  }
  return items;
}

// The household picker is a reveal control, not a permanent family badge.
// Ordinary branch arrows handle single-partner and partnerless households.
export function hasHiddenFamilyOptions(index, personId, visibleIds) {
  if (!index || !visibleIds?.has(personId)) return false;
  const partners = familyPartnerOptions(index, personId);
  if (partners.size < 2) return false;
  for (const partnerId of partners.keys()) if (!visibleIds.has(partnerId)) return true;
  return (index.byParent.get(personId) || []).some(group =>
    [...group.children].some(childId => !visibleIds.has(childId)));
}

export function projectFamilyDisplay(index, links, choices, originIds, legacyExpanded = new Set()) {
  if (!choices?.size) return {links, expanded:legacyExpanded};
  // A household selection doesn't erase the root's own ancestry or a
  // separately expanded origin. Those people can remain for independent reasons.
  const origins = new Set(originIds), queue = [...origins];
  for (let i=0; i<queue.length; i++) for (const parent of index.byChild.get(queue[i]) || []) {
    if (!origins.has(parent)) { origins.add(parent); queue.push(parent); }
  }
  const filters = new Map(), expanded = new Set(legacyExpanded);
  for (const [person, choice] of choices) for (const group of index.byParent.get(person) || []) {
    if (!filters.has(group.id)) filters.set(group.id, {selected:false, all:new Set()});
    const f = filters.get(group.id);
    if (choice.familyIds.has(group.id)) f.selected = true;
    if (choice.allChildren) f.all.add(person);
  }
  for (const [id, choice] of filters) {
    if (choice.selected || choice.all.size) expanded.add(id);
    else expanded.delete(id);
  }
  const allChildrenFamilies = new Map([...filters].filter(([, f]) => !f.selected && f.all.size)
    .map(([id, f]) => [id, f.all]));
  return {expanded, allChildrenFamilies, links:links.filter(link => {
    if (link.type !== 'parent' && link.type !== 'spouse') return true;
    const f = filters.get(index.key(link));
    if (!f || f.selected) return true;
    if (link.type === 'spouse') return false;
    return f.all.has(link.from) || origins.has(link.to);
  })};
}

// This runs only after deciding which people are visible. An unchecked
// spouse stays hidden unless another open branch already shows them.
export function visibleHouseholdParentLinks(index, recorded, projection, visible) {
  if (!projection.allChildrenFamilies?.size) return projection.links;
  const present = new Set(projection.links);
  const shown = new Map();
  for (const link of projection.links) {
    if (link.type !== 'parent' || !visible.has(link.from) || !visible.has(link.to)) continue;
    const key = index.key(link);
    if (!projection.allChildrenFamilies.get(key)?.has(link.from)) continue;
    if (!shown.has(key)) shown.set(key, new Set());
    shown.get(key).add(link.to);
  }
  if (!shown.size) return projection.links;
  const result = recorded.filter(link => present.has(link) || (link.type === 'parent'
    && visible.has(link.from) && shown.get(index.key(link))?.has(link.to)));
  return result.length === projection.links.length ? projection.links : result;
}
