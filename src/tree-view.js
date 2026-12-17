export const DEFAULT_VISIBLE_PEOPLE = 250;
export const MAX_EXPANDED_PEOPLE = 600;
export const COLLATERAL_GENERATION_LIMIT = 3;

export function lineageWindowIds(targetId, people = [], relationships = [], limit = DEFAULT_VISIBLE_PEOPLE) {
  const byId = new Map(people.map(person => [person.id, person]));
  const knownIds = new Set(byId.keys());
  const requestedLimit = Math.min(MAX_EXPANDED_PEOPLE, Math.max(1, Math.floor(Number(limit) || DEFAULT_VISIBLE_PEOPLE)));
  const target = byId.has(targetId)
    ? targetId
    : people.find(person => person.role === 'root')?.id || people[0]?.id || null;
  if (!target) return new Set();

  const { parents, children } = parentChildMaps(knownIds, relationships);
  const spouses = spouseNeighbors(knownIds, relationships);
  const ancestors = generationDepths(target, parents);
  const descendants = generationDepths(target, children);
  const vertical = new Set([...ancestors.keys(), ...descendants.keys()]);

  const visible = new Set();
  // A soft budget: never split a nuclear family just to hit a round number.
  // The budget applies between groups, not between siblings or spouses.
  const add = id => {
    if (!id || !knownIds.has(id) || visible.has(id)) return false;
    visible.add(id);
    return true;
  };
  const familyGroups = familyExpansionGroups(knownIds, relationships);
  const familiesByChild = new Map();
  for (const family of familyGroups.values()) {
    for (const childId of family.childIds) {
      if (!familiesByChild.has(childId)) familiesByChild.set(childId, []);
      familiesByChild.get(childId).push(family);
    }
  }
  const addGroup = ids => {
    const group = new Set(ids.filter(id => knownIds.has(id)));
    for (const id of [...group]) for (const spouseId of spouses.get(id) || []) group.add(spouseId);
    if (visible.size >= requestedLimit) return false;
    for (const id of group) add(id);
    return true;
  };
  const addWithSiblings = id => {
    const group = new Set([id]);
    for (const family of familiesByChild.get(id) || []) {
      family.parentIds.forEach(parentId => group.add(parentId));
      family.childIds.forEach(childId => group.add(childId));
    }
    return addGroup([...group]);
  };

  addWithSiblings(target);

  const verticalEntries = [];
  for (const [id, depth] of ancestors) {
    if (id !== target) verticalEntries.push({ id, depth, direction: 0 });
  }
  for (const [id, depth] of descendants) {
    if (id !== target) verticalEntries.push({ id, depth, direction: 1 });
  }
  verticalEntries.sort((a, b) => a.depth - b.depth || a.direction - b.direction || a.id.localeCompare(b.id));
  for (const entry of verticalEntries) addWithSiblings(entry.id);

  // Keep spouses/co-parents attached to the vertical spine before spending
  // the remaining display budget on collateral branches.
  for (const entry of verticalEntries) {
    if (visible.has(entry.id)) addGroup([entry.id]);
  }

  const collateral = new Map();
  for (const [ancestorId, targetDepth] of ancestors) {
    if (targetDepth < 1 || targetDepth > COLLATERAL_GENERATION_LIMIT) continue;
    const branchDepths = generationDepths(ancestorId, children, COLLATERAL_GENERATION_LIMIT);
    for (const [candidateId, candidateDepth] of branchDepths) {
      if (candidateDepth < 1 || candidateDepth > COLLATERAL_GENERATION_LIMIT) continue;
      if (vertical.has(candidateId)) continue;
      const span = Math.max(targetDepth, candidateDepth);
      if (span > COLLATERAL_GENERATION_LIMIT) continue;
      const score = targetDepth + candidateDepth;
      const existing = collateral.get(candidateId);
      if (!existing || score < existing.score || (score === existing.score && span < existing.span)) {
        collateral.set(candidateId, { id: candidateId, score, span, targetDepth, candidateDepth });
      }
    }
  }

  const collateralEntries = [...collateral.values()].sort((a, b) =>
    a.span - b.span
    || a.score - b.score
    || a.targetDepth - b.targetDepth
    || a.candidateDepth - b.candidateDepth
    || a.id.localeCompare(b.id));

  for (const entry of collateralEntries) addWithSiblings(entry.id);

  return visible;
}

export function visibleIdsForExpandedFamilies(baseVisibleIds, expandedFamilyIds, people = [], relationships = []) {
  const knownIds = new Set(people.map(person => person.id));
  const visible = new Set([...baseVisibleIds].filter(id => knownIds.has(id)));
  const expanded = expandedFamilyIds instanceof Set ? expandedFamilyIds : new Set(expandedFamilyIds || []);
  const families = familyExpansionGroups(knownIds, relationships);
  const spouses = spouseNeighbors(knownIds, relationships);
  const maxVisible = Math.max(MAX_EXPANDED_PEOPLE, visible.size);

  let changed = true;
  while (changed) {
    changed = false;
    for (const familyId of expanded) {
      const family = families.get(familyId);
      if (!family || !family.parentIds.some(id => visible.has(id))) continue;
      const group = new Set([...family.parentIds, ...family.childIds]);
      for (const personId of [...group]) {
        for (const spouseId of spouses.get(personId) || []) group.add(spouseId);
      }
      const newIds = [...group].filter(id => !visible.has(id));
      // Preserve complete family groups, even when the last expansion crosses 600.
      if (visible.size >= maxVisible && newIds.length) continue;
      for (const personId of newIds) changed = addVisible(visible, personId) || changed;
    }
  }

  return visible;
}

// Arrow ink follows the apparent plaque width, not the minimum hit radius.
export function branchControlRadius(hit) {
  const raw = hit.placement ? hit.placement.width * .17 : hit.r * .24;
  return Math.max(4.5, Math.min(10, raw));
}

// Compact portraits and their captions are drawn in screen space rather
// than as one tilted plaque. Supply the equivalent anchor for branch controls
// without changing the actual card's hit-testing geometry.
export function branchControlHit(hit) {
  if (hit?.placement) return hit;
  const portrait = hit?.compactPortrait;
  if (!portrait) return null;
  const boxes = [portrait, hit.compactName].filter(Boolean);
  const left = Math.min(...boxes.map(b => b.x - b.width / 2));
  const right = Math.max(...boxes.map(b => b.x + b.width / 2));
  const top = Math.min(...boxes.map(b => b.y - b.height / 2));
  const bottom = Math.max(...boxes.map(b => b.y + b.height / 2));
  const x = (left + right) / 2, y = (top + bottom) / 2;
  const width = right - left, height = bottom - top;
  return { ...hit, x, y, width, height, small: false,
    placement: { a: 1, b: 0, c: 0, d: 1, e: x, f: y, width: portrait.width, height } };
}

// Reserve a screen-space position only if it fits away from projected
// plaques, overview dots, and earlier controls. Work on actual tilted
// quadrilaterals rather than the deliberately generous person hit circles.
export function branchControlClearance(hits, width, height, overlays = []) {
  const polygons = [], dots = [], controls = [];
  const addPolygon = (p,u0,u1,v0,v1) => {
    const point=(u,v)=>[p.e+p.a*u+p.c*v,p.f+p.b*u+p.d*v];
    const corners=[point(u0,v0),point(u1,v0),point(u1,v1),point(u0,v1)];
    polygons.push({corners,x0:Math.min(...corners.map(c=>c[0])),x1:Math.max(...corners.map(c=>c[0])),
      y0:Math.min(...corners.map(c=>c[1])),y1:Math.max(...corners.map(c=>c[1]))});
  };
  for(const hit of hits) {
    if(hit.compactPortrait) {
      for(const box of [hit.compactPortrait,hit.compactName].filter(Boolean)) {
        addPolygon({a:1,b:0,c:0,d:1,e:box.x,f:box.y},-box.width/2,box.width/2,-box.height/2,box.height/2);
      }
      continue;
    }
    if(!hit.placement) {dots.push({x:hit.x,y:hit.y,r:hit.markerRadius??hit.r});continue;}
    const u=hit.width/2,v=hit.height/2;
    addPolygon(hit.placement,-u,u,-v,v);
    const plate=hit.nameplate;
    if(plate) addPolygon(hit.placement,plate.left,plate.right,plate.top,plate.bottom);
    if(hit.artHeight>hit.height) addPolygon(hit.placement,u*.45,u,v,hit.artHeight-v);
  }
  const overlaps=(x,y,rr,{corners,x0,x1,y0,y1})=>{
    if(x+rr<x0||x-rr>x1||y+rr<y0||y-rr>y1)return false;
    let positive=false,negative=false;
    for(let i=0;i<4;i++){
      const [a,b]=corners[i], [c,d]=corners[(i+1)%4];
      const dx=c-a,dy=d-b,ex=x-a,ey=y-b;
      const cross=dx*ey-dy*ex;
      positive ||= cross>0; negative ||= cross<0;
      const t=Math.max(0,Math.min(1,(ex*dx+ey*dy)/(dx*dx+dy*dy)));
      if((ex-t*dx)**2+(ey-t*dy)**2<rr*rr)return true;
    }
    return !(positive&&negative);
  };
  return {
    fits(x,y,r) {
      const rr=r+1.5;
      return x>=rr && y>=rr && x<=width-rr && y<=height-rr
        && !overlays.some(({left,right,top,bottom}) =>
          x+rr>left && x-rr<right && y+rr>top && y-rr<bottom)
        && !dots.some(p=>(x-p.x)**2+(y-p.y)**2<(p.r+rr)**2)
        && !controls.some(p=>(x-p.x)**2+(y-p.y)**2<(p.r+rr)**2)
        && !polygons.some(p=>overlaps(x,y,rr,p));
    },
    reserve(x,y,r){controls.push({x,y,r});},
  };
}

// Position a child control on its own household, never in another couple's gap.
// The companion outward arrow denotes a recorded but currently hidden co-parent.
export function descendantControlPosition(family, parentHits, spouseHits, slot = 0) {
  if (!parentHits.length || parentHits.length !== family.visibleParentIds.length) return null;
  const baseRadius = Math.max(...parentHits.map(hit => hit.r));
  const radius = Math.min(...parentHits.map(branchControlRadius));
  if (parentHits.length >= 2) {
    return { x: parentHits.reduce((sum, hit) => sum + hit.x, 0) / parentHits.length,
      y: parentHits.reduce((sum, hit) => sum + hit.y, 0) / parentHits.length + Math.max(radius + 2, baseRadius * 0.60),
      radius, side: 0, partnerArrow: false };
  }
  const hit = parentHits[0];
  const nearest = [...spouseHits].sort((a,b)=>Math.hypot(a.x-hit.x,a.y-hit.y)-Math.hypot(b.x-hit.x,b.y-hit.y))[0];
  const side = nearest ? (nearest.x >= hit.x ? -1 : 1) : 1;
  const partnerArrow = family.parentIds.length > family.visibleParentIds.length;
  const halfWidth = hit.placement ? Math.abs(hit.placement.a * hit.width / 2) + Math.abs(hit.placement.c * hit.height / 2) : hit.r;
  const x = hit.x + side * (Math.max(radius+4, halfWidth + radius + 4) + slot * (2*radius+8));
  const arrowY = hit.y + Math.max(radius*2 + 3, hit.r * 0.60);
  return { x, y: arrowY + (partnerArrow ? 2*radius+5 : 0), radius, side, partnerArrow, arrowY };
}

export function branchControlFamilies(visibleIds, expandedFamilyIds, people = [], relationships = [], displayedRelationships = relationships) {
  const knownIds = new Set(people.map(person => person.id));
  const visible = visibleIds instanceof Set ? visibleIds : new Set(visibleIds || []);
  const expanded = expandedFamilyIds instanceof Set ? expandedFamilyIds : new Set(expandedFamilyIds || []);
  const families = familyExpansionGroups(knownIds, relationships);
  const controls = [];
  const shownChildGroups = familyExpansionGroups(knownIds, displayedRelationships);

  for (const family of families.values()) {
    const visibleParents = family.parentIds.filter(id => visible.has(id));
    if (!visibleParents.length) continue;
    if (expanded.has(family.familyId)) {
      controls.push({ ...family, visibleParentIds: visibleParents, action: 'collapse' });
      continue;
    }
    // Once a child is actually shown under this couple, its own sibling
    // arrow reveals the rest. Keep outward controls for other households.
    const displayedChild = shownChildGroups.get(family.familyId)?.childIds.some(id => visible.has(id));
    if (visibleParents.length >= 2 && displayedChild) continue;
    if (family.childIds.some(id => !visible.has(id))) {
      controls.push({ ...family, visibleParentIds: visibleParents, action: 'expand' });
    }
  }

  return controls.sort((a, b) => a.familyId.localeCompare(b.familyId));
}

// Ancestor arrows belong to each person's plaque, never to the average
// position of siblings who happen to share an origin family.
export function parentBranchControls(visibleIds, people = [], relationships = [], closedIds = new Set()) {
  const known = new Set(people.map(person => person.id));
  const names = new Map(people.map(person => [person.id, person.name]));
  const parentsByChild = new Map();
  for (const link of relationships) {
    if (link.type !== 'parent' || !visibleIds.has(link.to) || !known.has(link.from) || link.from === link.to) continue;
    if (!parentsByChild.has(link.to)) parentsByChild.set(link.to, new Set());
    parentsByChild.get(link.to).add(link.from);
  }
  return [...parentsByChild].map(([personId, parents]) => ({
    personId,
    name: names.get(personId),
    parentIds: [...parents],
    expanded: !closedIds.has(personId) && [...parents].some(id => visibleIds.has(id)),
  }));
}

export function closedAncestorLink(link, closedIds) {
  return (link.type === 'parent' || link.type === 'alternate-parent') && closedIds.has(link.to);
}


// An explicit descendant expansion belongs to the parents. A child's
// folded ancestry must not detach it from that same already-visible family.
// Never reveal an older relative or restore a different family's edge.
export function displayedOriginFilter(visible, closedIds, expandedFamilies, relationships, inactiveSides) {
  if (!expandedFamilies?.size || !closedIds.size) return link => closedAncestorLink(link, closedIds);
  const parentIds = new Map();
  for (const {from,to,type,familyId} of relationships) {
    if (!expandedFamilies.has(familyId) || (type !== 'parent' && type !== 'spouse')) continue;
    if (!parentIds.has(familyId)) parentIds.set(familyId, new Set());
    parentIds.get(familyId).add(from);
    if (type === 'spouse') parentIds.get(familyId).add(to);
  }
  const complete = new Set([...parentIds].filter(([,ids]) =>
    [...ids].every(id => visible.has(id))).map(([familyId]) => familyId));
  return link => closedAncestorLink(link, closedIds)
    && !(link.type === 'parent' && visible.has(link.to)
      && complete.has(link.familyId) && !inactiveSides?.has(link.to));
}

// Only hide nodes cut off by closing an origin edge. In a pedigree with
// more than one route to a relative, keep the remaining route and its cards.
export function idsAfterAncestorFolds(candidateIds, closedIds, relationships, rootId) {
  if (!closedIds.size || !candidateIds.has(rootId)) return candidateIds;
  const adjacent = new Map();
  const parents = new Map();
  for (const link of relationships) {
    if (link.type !== 'parent' && link.type !== 'spouse') continue;
    if (!candidateIds.has(link.from) || !candidateIds.has(link.to)) continue;
    if (!adjacent.has(link.from)) adjacent.set(link.from, []);
    if (!adjacent.has(link.to)) adjacent.set(link.to, []);
    adjacent.get(link.from).push([link.to, link]);
    adjacent.get(link.to).push([link.from, link]);
    if (link.type === 'parent') {
      if (!parents.has(link.to)) parents.set(link.to, []);
      parents.get(link.to).push(link.from);
    }
  }
  const traceUp = (starts, respectFolds) => {
    const seen = new Set(starts), queue = [...seen];
    for (let i = 0; i < queue.length; i++) {
      if (respectFolds && closedIds.has(queue[i])) continue;
      for (const id of parents.get(queue[i]) || []) {
        if (seen.has(id)) continue;
        seen.add(id);
        queue.push(id);
      }
    }
    return seen;
  };
  // A shared ancestor must not reopen a folded branch by walking *down*
  // the other path through that ancestor. Remove exclusive ancestry first.
  // The focus's spouses have independent ancestry controls. A fold on one
  // side of the displayed couple must not remove a shared ancestor reachable
  // through another open parent branch on the spouse's side.
  const spouses = (adjacent.get(rootId) || []).filter(([, link]) => link.type === 'spouse').map(([id]) => id);
  const keptAncestors = traceUp([rootId, ...spouses], true);
  const excluded = traceUp(
    [...closedIds].flatMap(id => parents.get(id) || []), false,
  );
  for (const id of keptAncestors) excluded.delete(id);
  const walk = (start, respectFolds) => {
    const seen = new Set([start]), queue = [start];
    for (let i = 0; i < queue.length; i++) {
      for (const [id, link] of adjacent.get(queue[i]) || []) {
        if (seen.has(id) || (respectFolds && (excluded.has(id) || closedAncestorLink(link, closedIds)))) continue;
        seen.add(id);
        queue.push(id);
      }
    }
    return seen;
  };
  const connected = walk(rootId, false);
  const visible = walk(rootId, true);
  // Disconnected cards already present in the lineage window aren't part of
  // this fold. If there is an explicit fold there, handle its component too.
  for (const id of closedIds) {
    if (!candidateIds.has(id) || connected.has(id)) continue;
    for (const member of walk(id, false)) connected.add(member);
    for (const member of walk(id, true)) visible.add(member);
  }
  for (const id of candidateIds) if (!connected.has(id)) visible.add(id);
  return visible;
}

export function descendantFamilyIds(rootFamilyId, people = [], relationships = []) {
  const knownIds = new Set(people.map(person => person.id));
  const families = familyExpansionGroups(knownIds, relationships);
  const root = families.get(rootFamilyId);
  if (!root) return new Set();

  const familiesByParent = new Map();
  for (const family of families.values()) {
    for (const parentId of family.parentIds) {
      if (!familiesByParent.has(parentId)) familiesByParent.set(parentId, new Set());
      familiesByParent.get(parentId).add(family.familyId);
    }
  }

  const result = new Set();
  const peopleQueue = [...root.childIds];
  const visitedPeople = new Set();
  while (peopleQueue.length) {
    const personId = peopleQueue.shift();
    if (visitedPeople.has(personId)) continue;
    visitedPeople.add(personId);
    for (const familyId of familiesByParent.get(personId) || []) {
      if (familyId === rootFamilyId || result.has(familyId)) continue;
      result.add(familyId);
      for (const childId of families.get(familyId)?.childIds || []) peopleQueue.push(childId);
    }
  }
  return result;
}

export function familyExpansionGroups(knownIds, relationships = []) {
  const ids = knownIds instanceof Set ? knownIds : new Set(knownIds || []);
  const families = new Map();
  const ensure = key => {
    if (!families.has(key)) families.set(key, { familyId: key, parentIds: new Set(), childIds: new Set() });
    return families.get(key);
  };

  for (const link of relationships || []) {
    if (!ids.has(link.from) || !ids.has(link.to) || link.from === link.to) continue;
    if (link.type === 'parent') {
      const key = familyKey(link, 'parent');
      const family = ensure(key);
      family.parentIds.add(link.from);
      family.childIds.add(link.to);
    } else if (link.type === 'spouse' && link.familyId) {
      const family = ensure(String(link.familyId));
      family.parentIds.add(link.from);
      family.parentIds.add(link.to);
    }
  }

  return new Map(
    [...families.entries()]
      .filter(([, family]) => family.parentIds.size && family.childIds.size)
      .map(([key, family]) => [key, {
        familyId: key,
        parentIds: [...family.parentIds].sort(),
        childIds: [...family.childIds].sort(),
      }]),
  );
}

function familyKey(link, kind) {
  if (link.familyId) return String(link.familyId);
  return kind === 'parent'
    ? `parent:${String(link.from)}>${String(link.to)}`
    : `spouse:${[link.from, link.to].sort().join('|')}`;
}

function parentChildMaps(knownIds, relationships = []) {
  const parents = new Map([...knownIds].map(id => [id, new Set()]));
  const children = new Map([...knownIds].map(id => [id, new Set()]));
  for (const link of relationships || []) {
    if (link.type !== 'parent' || !knownIds.has(link.from) || !knownIds.has(link.to) || link.from === link.to) continue;
    children.get(link.from).add(link.to);
    parents.get(link.to).add(link.from);
  }
  return { parents, children };
}

function generationDepths(startId, adjacency, maxDepth = Infinity) {
  const depths = new Map([[startId, 0]]);
  let frontier = [startId];
  while (frontier.length) {
    const next = [];
    for (const id of frontier) {
      const depth = depths.get(id) || 0;
      if (depth >= maxDepth) continue;
      for (const relativeId of adjacency.get(id) || []) {
        if (depths.has(relativeId)) continue;
        depths.set(relativeId, depth + 1);
        next.push(relativeId);
      }
    }
    frontier = next;
  }
  return depths;
}

function spouseNeighbors(knownIds, relationships) {
  const spouses = new Map();
  const add = (a, b) => {
    if (!knownIds.has(a) || !knownIds.has(b) || a === b) return;
    if (!spouses.has(a)) spouses.set(a, new Set());
    spouses.get(a).add(b);
  };
  for (const link of relationships || []) {
    if (link.type !== 'spouse') continue;
    add(link.from, link.to);
    add(link.to, link.from);
  }
  return spouses;
}

function sortedIds(ids) {
  return [...ids].sort((a, b) => String(a).localeCompare(String(b)));
}

function addVisible(visible, id) {
  if (!id || visible.has(id)) return false;
  visible.add(id);
  return true;
}

// Sibling controls use recorded primary parent links, including shared-parent
// half siblings. These links guide visibility only; no genealogy is modified.
export function siblingBranchView(candidateIds, ancestryVisible, choices, closedAncestors, people, relationships, rootId, options = {}) {
  const known = new Set(people.map(person => person.id));
  const names = new Map(people.map(person => [person.id, person.name]));
  const { parents, children } = parentChildMaps(known, relationships);
  const siblingFacts = options.siblingRelationships ? parentChildMaps(known, options.siblingRelationships) : {parents, children};
  const spouses = spouseNeighbors(known, relationships);
  const visible = new Set(), direct = new Set();
  const siblingsOf = id => [...new Set([...(siblingFacts.parents.get(id) || [])].flatMap(parent => [...siblingFacts.children.get(parent)]))]
    .filter(relative => relative !== id);
  const addHousehold = (id, allowed = null) => {
    if (!known.has(id) || (allowed && !allowed.has(id))) return;
    visible.add(id);
    for (const mate of spouses.get(id) || []) if (!allowed || allowed.has(mate)) visible.add(mate);
  };

  // Preloaded collateral relatives are candidates, not visibility permission.
  // Follow the direct line up and down separately; only explicit sideways
  // controls may expose collateral households.
  const rootPartners = [...(spouses.get(rootId) || [])].filter(id => ancestryVisible.has(id));
  const walk = (starts, adjacency, upward) => {
    const seen = new Set(), queue = [...starts];
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      if (seen.has(id) || !ancestryVisible.has(id)) continue;
      seen.add(id); direct.add(id);
      addHousehold(id, ancestryVisible);
      if (upward && closedAncestors.has(id)) continue;
      for (const next of adjacency.get(id) || []) if (ancestryVisible.has(next)) queue.push(next);
    }
  };
  walk([rootId, ...rootPartners], parents, true);
  walk([rootId], children, false);

  const openedParents = options.openedAncestorIds || new Set();
  const expandedFamilies = options.expandedFamilyIds || new Set();
  const families = familyExpansionGroups(known, relationships);
  const expand = (includeSiblings) => {
    let changed = true;
    while (changed) {
      const before = visible.size;
      if (includeSiblings) for (const [id, open] of choices) {
        if (!open || !visible.has(id)) continue;
        for (const sibling of siblingsOf(id)) addHousehold(sibling);
      }
      for (const id of openedParents) {
        if (!visible.has(id) || closedAncestors.has(id)) continue;
        for (const parent of parents.get(id) || []) if (candidateIds.has(parent)) addHousehold(parent, candidateIds);
      }
      for (const familyId of expandedFamilies) {
        const family = families.get(familyId);
        if (!family || !family.parentIds.some(id => visible.has(id))) continue;
        for (const id of [...family.parentIds, ...family.childIds]) addHousehold(id);
      }
      changed = visible.size > before;
    }
  };
  // Relatives already present through independent ancestor/descendant
  // controls must not be removed by a sibling toggle.
  expand(false);
  const independent = new Set(visible);
  expand(true);

  const controls = [], lateralLinks = [], idsByPerson = new Map();
  for (const id of visible) {
    const siblings = siblingsOf(id);
    if (!siblings.length) continue;
    idsByPerson.set(id, siblings);
    const hasParent = [...parents.get(id)].some(parent => visible.has(parent) && !closedAncestors.has(id));
    for (const sibling of siblings) {
      if (visible.has(sibling) && id < sibling && (!hasParent || closedAncestors.has(sibling)
          || ![...parents.get(sibling)].some(parent => visible.has(parent) && parents.get(id).has(parent)))) {
        lateralLinks.push({ from: id, to: sibling });
      }
    }
    const actionable = siblings.filter(sibling => sibling !== rootId && !direct.has(sibling) && !independent.has(sibling));
    if (!actionable.length) continue;
    controls.push({ personId: id, name: names.get(id), actionableIds: actionable });
  }
  return { visible, controls: siblingControlsForVisible(controls, visible, idsByPerson), lateralLinks, idsByPerson, independent };
}

// Recalculate from the FINAL connected tree, not the pre-pruning candidate
// set. One visible actionable sibling is enough to make this a collapse
// control, even if some half-siblings or spouses are missing.
export function siblingControlsForVisible(controls, visible, idsByPerson) {
  return controls.filter(c => visible.has(c.personId)).map(c => {
    const shownIds = c.actionableIds.filter(id => visible.has(id));
    const shownCount = (idsByPerson.get(c.personId) || []).filter(id => visible.has(id)).length;
    return { ...c, shownIds, shownCount, expanded: shownIds.length > 0 };
  });
}

// Clear any explicit permission which would otherwise immediately reveal
// the same sibling again, including overlapping half-sibling requests.
export function collapseSiblingChoices(choices, personId, shownIds, people, relationships) {
  const targets = new Set(shownIds);
  const known = new Set(people.map(p => p.id));
  const {parents, children} = parentChildMaps(known, relationships);
  for (const [anchor, open] of choices) {
    if (!open) continue;
    if (anchor === personId || targets.has(anchor) ||
        [...(parents.get(anchor) || [])].some(parent =>
          [...(children.get(parent) || [])].some(id => id !== anchor && targets.has(id)))) {
      choices.delete(anchor);
    }
  }
  choices.set(personId, false);
}

// An expanded sibling can legitimately remain visible when the parents are
// folded. Connect those households with an explicitly lateral relationship,
// not an invented parent or spouse. Retain only the component of the target
// that can actually be drawn, leaving expansion choices intact for reopening.
export function connectedBranchView(visibleIds, relationships, closedIds, targetId,
    hiddenOrigin = link => closedAncestorLink(link, closedIds), siblingRelationships = relationships) {
  const ids=new Set(visibleIds);
  if(!ids.has(targetId)) return {visible:ids,lateralLinks:[]};
  const leader=new Map([...ids].map(id=>[id,id]));
  const find=id=>{
    let root=id;
    while(leader.get(root)!==root)root=leader.get(root);
    while(id!==root){const next=leader.get(id);leader.set(id,root);id=next;}
    return root;
  };
  const join=(a,b)=>{
    const x=find(a),y=find(b);
    if(x===y)return false;
    leader.set(y,x);return true;
  };
  const childrenByParent=new Map();
  for(const link of siblingRelationships) {
    if(link.type==='parent'&&ids.has(link.to)) {
      if(!childrenByParent.has(link.from))childrenByParent.set(link.from,new Set());
      childrenByParent.get(link.from).add(link.to);
    }
  }
  for(const link of relationships) {
    if(ids.has(link.from)&&ids.has(link.to)
      &&(link.type==='parent'||link.type==='spouse')&&!hiddenOrigin(link)) {
      join(link.from,link.to);
    }
  }
  const pairs=new Map();
  for(const children of childrenByParent.values()){
    const list=[...children].sort();
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const from=list[i],to=list[j],key=JSON.stringify([from,to]);
      if(!pairs.has(key))pairs.set(key,{from,to,shared:0});
      pairs.get(key).shared++;
    }
  }
  // Prefer full siblings; add only bridges, not a web of redundant rails.
  const candidates=[...pairs.values()].sort((a,b)=>b.shared-a.shared
    ||Number(b.from===targetId||b.to===targetId)-Number(a.from===targetId||a.to===targetId)
    ||String(a.from).localeCompare(String(b.from))||String(a.to).localeCompare(String(b.to)));
  const lateralLinks=[];
  for(const {from,to} of candidates)if(join(from,to))lateralLinks.push({from,to});
  const root=find(targetId),visible=new Set([...ids].filter(id=>find(id)===root));
  return {visible,lateralLinks:lateralLinks.filter(l=>visible.has(l.from)&&visible.has(l.to))};
}

// Last-line invariant for every layout and relationship-path view. Only edges
// that the renderer is able to draw may connect a plaque to the focal tree.
export function drawableComponentIds(ids, relationships, bridges, anchorId) {
  const known = new Set(ids);
  if (!known.size) return known;
  const anchor = known.has(anchorId) ? anchorId : known.values().next().value;
  const adjacency = new Map([...known].map(id => [id, new Set()]));
  const join = (from, to) => {
    if (!known.has(from) || !known.has(to) || from === to) return;
    adjacency.get(from).add(to);
    adjacency.get(to).add(from);
  };
  for (const link of relationships) {
    if (link.type === 'parent' || link.type === 'spouse') join(link.from, link.to);
  }
  for (const link of bridges) join(link.from, link.to);
  const visible = new Set([anchor]), queue = [anchor];
  for (let i = 0; i < queue.length; i++) {
    for (const id of adjacency.get(queue[i])) if (!visible.has(id)) {
      visible.add(id);
      queue.push(id);
    }
  }
  return visible;
}

// Track the recorded birth line from Home, not from the card currently
// selected or centered. Neither this index nor its cues change visibility.
function isBirthParent({type, pedigree}) {
  return type === 'parent' &&
    ['', 'birth', 'biological', 'natural'].includes(String(pedigree || '').trim().toLowerCase());
}

export const birthEdgeKey = ({from, to, familyId}) => JSON.stringify([from, to, familyId || '']);

export function directAncestryTrace(homeId, people, links) {
  const eligible = new Set(people.filter(p => !p.ancestryResearch).map(p => p.id));
  const parents = new Map(), children = new Map(), peopleOnLine = new Set(), edges = new Set();
  for (const link of links) {
    const {from, to} = link;
    if (!isBirthParent(link) || from === to || !eligible.has(from) || !eligible.has(to)) continue;
    if (!parents.has(to)) parents.set(to, []);
    if (!children.has(from)) children.set(from, new Set());
    parents.get(to).push(link);
    children.get(from).add(to);
  }
  const queue = eligible.has(homeId) ? [homeId] : [];
  if (queue.length) peopleOnLine.add(homeId);
  for (let i = 0; i < queue.length; i++) for (const link of parents.get(queue[i]) || []) {
    if (link.from === homeId) continue;
    edges.add(birthEdgeKey(link));
    if (!peopleOnLine.has(link.from)) { peopleOnLine.add(link.from); queue.push(link.from); }
  }
  // A collateral branch can lead back to this line through its parents.
  // Only mark the shortest upward routes to a shared direct ancestor.
  const distance = new Map(queue.map(id => [id, 0]));
  for (let i = 0; i < queue.length; i++) for (const child of children.get(queue[i]) || []) {
    if (!distance.has(child)) { distance.set(child, distance.get(queue[i]) + 1); queue.push(child); }
  }
  const isDirectEdge = link => isBirthParent(link) && edges.has(birthEdgeKey(link));
  return {
    people: peopleOnLine, isDirectEdge,
    ancestorHint(personId, shownEdges) {
      return (parents.get(personId) || []).some(link => !shownEdges.has(birthEdgeKey(link)) &&
        (peopleOnLine.has(personId) ? isDirectEdge(link) :
          distance.has(personId) && distance.get(link.from) === distance.get(personId) - 1));
    },
  };
}
