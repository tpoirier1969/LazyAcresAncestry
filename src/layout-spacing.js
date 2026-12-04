import { tangentPoint } from './geometry.js';

export const FAMILY_VIEW_SPACING = Object.freeze({
  COUPLE_GAP: 1.72,
  SIBLING_UNIT_GAP: 2.60,
  FAMILY_BLOCK_GAP: 4.60,
  MIN_PERSON_GAP: 1.65,
  EXTRA_BLOCK_GAP: 2.4,
});

export function spreadFamilyLayout(positions, people, relationships, radius, fullRelationships = relationships) {
  if (!positions?.size || !people?.length) return positions;

  const planar = new Map();
  positions.forEach((unit, id) => {
    const point = surfaceXY(unit, radius);
    if (point) planar.set(id, point);
  });

  const byId = new Map(people.map(person => [person.id, person]));
  const rowIds = new Map();
  planar.forEach((point, id) => {
    const key = rowKey(point.y);
    if (!rowIds.has(key)) rowIds.set(key, []);
    rowIds.get(key).push(id);
  });

  const spouseAdjacency = buildSpouseAdjacency(relationships);
  const originFamily = buildOriginFamilyMap(relationships);
  const parentingFamilies = buildParentingFamilyMap(relationships);
  const childrenByFamily = buildChildrenByFamilyMap(relationships);

  // Lay out younger rows before their parents. A parent/couple block can then
  // center itself over its own recorded children instead of being packed into
  // one wide sibling block with an aunt/uncle family beside it. That prevents
  // collateral family connectors from visually masquerading as extra parents.
  const rows = [...rowIds.entries()].sort((a, b) => Number(a[0]) - Number(b[0]));
  const orderedBlocks = [];
  rows.forEach(([, ids]) => {
    if (ids.length < 2) return;
    const anchorIds = ids.filter(id => Number.isFinite(byId.get(id)?.directAncestorDepth));
    const anchorBefore = anchorIds.length
      ? average(anchorIds.map(id => planar.get(id).x))
      : null;
    const rowSet = new Set(ids);
    const components = buildSpouseComponents(
      ids,
      rowSet,
      spouseAdjacency,
      planar,
      byId,
      originFamily,
      parentingFamilies,
      childrenByFamily,
    );
    prioritizeHomeSiblingOrder(components, byId, fullRelationships);
    const blocks = buildOriginBlocks(components);
    if (!blocks.length) return;
    orderedBlocks.push(blocks.map(block=>({ids:block.components.flatMap(component=>component.members), pinned:block.components.some(component=>component.members.some(id=>Number.isFinite(byId.get(id)?.directAncestorDepth)||byId.get(id)?.role==='root'))})));

    const centers = packCenters(blocks, FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP);
    blocks.forEach((block, blockIndex) => {
      let cursor = centers[blockIndex] - block.width / 2;
      block.components.forEach((component, componentIndex) => {
        if (componentIndex > 0) cursor += FAMILY_VIEW_SPACING.SIBLING_UNIT_GAP;
        const componentCenter = cursor + component.width / 2;
        component.members.forEach(id => {
          const point = planar.get(id);
          if (point) point.x = componentCenter + (component.offsets.get(id) || 0);
        });
        cursor += component.width;
      });
    });

    enforceMinimumGap(ids, planar, FAMILY_VIEW_SPACING.MIN_PERSON_GAP);

    if (anchorIds.length) {
      const anchorAfter = average(anchorIds.map(id => planar.get(id).x));
      const shift = anchorBefore - anchorAfter;
      ids.forEach(id => { planar.get(id).x += shift; });
    }
  });

  reduceFamilyBlockCrossings(planar, orderedBlocks, relationships);
  alignSingleChildHouseholds(planar, relationships, spouseAdjacency);

  const out = new Map();
  planar.forEach((point, id) => out.set(id, tangentPoint(point.x, point.y, radius)));
  return out;
}

// Move a one-child household beneath its visible parent(s) when there is
// sufficient empty space. Do not reorder the siblings in larger families.
function alignSingleChildHouseholds(planar, relationships, spouseAdjacency) {
  const parentsByChild = new Map();
  const childrenByParent = new Map();
  for (const link of relationships) {
    if (link.type !== 'parent' || !planar.has(link.from) || !planar.has(link.to)) continue;
    if (!parentsByChild.has(link.to)) parentsByChild.set(link.to, new Set());
    if (!childrenByParent.has(link.from)) childrenByParent.set(link.from, new Set());
    parentsByChild.get(link.to).add(link.from);
    childrenByParent.get(link.from).add(link.to);
  }
  const moved = new Set();
  for (const [childId, parents] of parentsByChild) {
    const siblings = new Set();
    for (const parent of parents) for (const id of childrenByParent.get(parent) || []) siblings.add(id);
    if (siblings.size !== 1) continue;
    const child = planar.get(childId);
    const parentPoints = [...parents].map(id => planar.get(id));
    const target = average(parentPoints.map(point => point.x));
    const household = new Set([childId]);
    for (const spouse of spouseAdjacency.get(childId) || []) {
      if (planar.has(spouse) && Math.abs(planar.get(spouse).y - child.y) < 0.02) household.add(spouse);
    }
    if ([...household].some(id => moved.has(id))) continue;
    const center = average([...household].map(id => planar.get(id).x));
    const shift = target - center;
    if (Math.abs(shift) < 0.01 || Math.abs(shift) > FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP) continue;
    const clear = [...household].every(id => {
      const point = planar.get(id);
      const nextX = point.x + shift;
      return [...planar.entries()].every(([otherId, other]) =>
        household.has(otherId) || Math.abs(other.y - point.y) > 0.02
        || Math.abs(other.x - nextX) >= FAMILY_VIEW_SPACING.MIN_PERSON_GAP);
    });
    if (!clear) continue;
    for (const id of household) {
      planar.get(id).x += shift;
      moved.add(id);
    }
  }
}

function buildSpouseAdjacency(relationships) {
  const map = new Map();
  (relationships || []).forEach(link => {
    if (link.type !== 'spouse') return;
    if (!map.has(link.from)) map.set(link.from, new Set());
    if (!map.has(link.to)) map.set(link.to, new Set());
    map.get(link.from).add(link.to);
    map.get(link.to).add(link.from);
  });
  return map;
}

function buildOriginFamilyMap(relationships) {
  const counts = new Map();
  (relationships || []).forEach(link => {
    if (link.type !== 'parent' || !link.familyId) return;
    if (!counts.has(link.to)) counts.set(link.to, new Map());
    const byFamily = counts.get(link.to);
    byFamily.set(link.familyId, (byFamily.get(link.familyId) || 0) + 1);
  });
  const result = new Map();
  counts.forEach((byFamily, childId) => {
    result.set(childId, [...byFamily.entries()]
      .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0]);
  });
  return result;
}

function buildParentingFamilyMap(relationships) {
  const result = new Map();
  (relationships || []).forEach(link => {
    if (link.type !== 'parent' || !link.familyId) return;
    if (!result.has(link.from)) result.set(link.from, new Set());
    result.get(link.from).add(String(link.familyId));
  });
  return result;
}

function buildChildrenByFamilyMap(relationships) {
  const result = new Map();
  (relationships || []).forEach(link => {
    if (link.type !== 'parent' || !link.familyId) return;
    const familyId = String(link.familyId);
    if (!result.has(familyId)) result.set(familyId, new Set());
    result.get(familyId).add(link.to);
  });
  return result;
}

function buildSpouseComponents(
  ids,
  rowSet,
  spouseAdjacency,
  planar,
  byId,
  originFamily,
  parentingFamilies,
  childrenByFamily,
) {
  const visited = new Set();
  const components = [];
  [...ids].sort((a, b) => planar.get(a).x - planar.get(b).x).forEach(startId => {
    if (visited.has(startId)) return;
    const stack = [startId];
    const discovered = [];
    visited.add(startId);
    while (stack.length) {
      const id = stack.pop();
      discovered.push(id);
      for (const spouseId of spouseAdjacency.get(id) || []) {
        if (!rowSet.has(spouseId) || visited.has(spouseId)) continue;
        visited.add(spouseId);
        stack.push(spouseId);
      }
    }

    const layout = spouseComponentLayout(discovered, spouseAdjacency, planar);
    const members = layout.members;
    const lineageMember = [...members].sort((a, b) => lineagePriority(byId.get(a)) - lineagePriority(byId.get(b)))[0];
    const parentingFamilyIds = parentingFamilyIdsForMembers(members, parentingFamilies);
    const familyKey = parentingFamilyIds.length
      ? `parenting:${parentingFamilyIds.join('|')}`
      : originFamily.get(lineageMember)
        || members.map(id => byId.get(id)?.cluster).find(Boolean)
        || `unit:${members.join('|')}`;
    const childCenter = childFamilyCenter(parentingFamilyIds, childrenByFamily, planar);
    components.push({
      members,
      offsets: layout.offsets,
      familyKey,
      desiredCenter: Number.isFinite(childCenter) ? childCenter : layout.desiredCenter,
      width: layout.width,
    });
  });
  return components;
}

// Keep the home person's sibling household at the right edge of the
// sibling set, so the home spouse's parents can approach from outside.
function prioritizeHomeSiblingOrder(components, byId, relationships) {
  const root = [...byId.values()].find(person => person.role === 'root');
  if (!root) return;
  const home = components.find(component => component.members.includes(root.id));
  if (!home || home.members.length !== 2) return;
  const spouse = home.members.find(id => id !== root.id);
  const parentIds = new Set(relationships.filter(link =>
    link.type === 'parent' && link.to === root.id).map(link => link.from));
  const siblingIds = new Set(relationships.filter(link =>
    link.type === 'parent' && parentIds.has(link.from) && link.to !== root.id).map(link => link.to));
  const siblings = components.filter(component => component !== home &&
    component.members.some(id => siblingIds.has(id)));
  if (!siblings.length) return;

  // Stable household order is determined from the complete genealogy,
  // including ancestors that are currently collapsed. Place siblings to
  // the left of the home couple, with the spouse on its outside edge.
  const gap = FAMILY_VIEW_SPACING.COUPLE_GAP / 2;
  home.members = [root.id, spouse];
  home.offsets = new Map([[root.id, -gap], [spouse, gap]]);
  const familyKey = `home-siblings:${root.id}`;
  const ordered = [...siblings].sort((a, b) =>
    String(a.members.find(id => siblingIds.has(id))).localeCompare(
      String(b.members.find(id => siblingIds.has(id)))));
  const group = [...ordered, home];
  const width = group.reduce((total, component) => total + component.width, 0)
    + FAMILY_VIEW_SPACING.SIBLING_UNIT_GAP * (group.length - 1);
  const center = home.desiredCenter - width / 2 + home.width / 2;
  let cursor = center - width / 2;
  group.forEach(component => {
    component.familyKey = familyKey;
    component.desiredCenter = cursor + component.width / 2;
    cursor += component.width + FAMILY_VIEW_SPACING.SIBLING_UNIT_GAP;
  });
}

function parentingFamilyIdsForMembers(members, parentingFamilies) {
  const ids = new Set();
  members.forEach(id => {
    for (const familyId of parentingFamilies.get(id) || []) ids.add(String(familyId));
  });
  return [...ids].sort();
}

function childFamilyCenter(familyIds, childrenByFamily, planar) {
  if (!familyIds.length) return null;
  const childIds = new Set();
  familyIds.forEach(familyId => {
    for (const childId of childrenByFamily.get(familyId) || []) childIds.add(childId);
  });
  const xs = [...childIds].map(id => planar.get(id)?.x).filter(Number.isFinite);
  return xs.length ? average(xs) : null;
}

function spouseComponentLayout(ids, spouseAdjacency, planar) {
  const ordered = [...ids].sort((a, b) => planar.get(a).x - planar.get(b).x || String(a).localeCompare(String(b)));
  if (ordered.length <= 1) {
    const id = ordered[0];
    return {
      members: ordered,
      offsets: new Map(id ? [[id, 0]] : []),
      desiredCenter: id ? planar.get(id).x : 0,
      width: 0,
    };
  }

  if (ordered.length === 2) {
    const halfGap = FAMILY_VIEW_SPACING.COUPLE_GAP / 2;
    return {
      members: ordered,
      offsets: new Map([[ordered[0], -halfGap], [ordered[1], halfGap]]),
      desiredCenter: average(ordered.map(id => planar.get(id).x)),
      width: FAMILY_VIEW_SPACING.COUPLE_GAP,
    };
  }

  const memberSet = new Set(ordered);
  const spouseDegree = id => [...(spouseAdjacency.get(id) || [])]
    .filter(spouseId => memberSet.has(spouseId)).length;
  const hub = [...ordered].sort((a, b) => (
    spouseDegree(b) - spouseDegree(a)
    || Math.abs(planar.get(a).x) - Math.abs(planar.get(b).x)
    || String(a).localeCompare(String(b))
  ))[0];
  const spouses = ordered.filter(id => id !== hub);
  const offsets = new Map([[hub, 0]]);
  let leftIndex = 0;
  let rightIndex = 0;
  spouses.forEach((id, index) => {
    if (index % 2 === 0) {
      leftIndex += 1;
      offsets.set(id, -FAMILY_VIEW_SPACING.COUPLE_GAP * leftIndex);
    } else {
      rightIndex += 1;
      offsets.set(id, FAMILY_VIEW_SPACING.COUPLE_GAP * rightIndex);
    }
  });

  const sortedMembers = [...ordered].sort((a, b) => offsets.get(a) - offsets.get(b));
  const values = [...offsets.values()];
  return {
    members: sortedMembers,
    offsets,
    desiredCenter: planar.get(hub).x,
    width: Math.max(...values) - Math.min(...values),
  };
}

function buildOriginBlocks(components) {
  const grouped = new Map();
  components.forEach(component => {
    if (!grouped.has(component.familyKey)) grouped.set(component.familyKey, []);
    grouped.get(component.familyKey).push(component);
  });

  return [...grouped.entries()].map(([familyKey, group]) => {
    group.sort((a, b) => a.desiredCenter - b.desiredCenter);
    let width = 0;
    group.forEach((component, index) => {
      if (index > 0) width += FAMILY_VIEW_SPACING.SIBLING_UNIT_GAP;
      width += component.width;
    });
    return {
      familyKey,
      components: group,
      width,
      desiredCenter: average(group.map(component => component.desiredCenter)),
    };
  }).sort((a, b) => a.desiredCenter - b.desiredCenter || String(a.familyKey).localeCompare(String(b.familyKey)));
}

function packCenters(blocks, gap) {
  if (!blocks.length) return [];
  const desired = blocks.map(block => block.desiredCenter);
  const forward = [desired[0]];
  for (let i = 1; i < blocks.length; i += 1) {
    forward[i] = Math.max(desired[i], forward[i - 1] + separation(blocks[i - 1], blocks[i], gap));
  }
  const backward = new Array(blocks.length);
  backward[blocks.length - 1] = desired[blocks.length - 1];
  for (let i = blocks.length - 2; i >= 0; i -= 1) {
    backward[i] = Math.min(desired[i], backward[i + 1] - separation(blocks[i], blocks[i + 1], gap));
  }
  const aligned = forward.map((value, index) => (value + backward[index]) / 2);
  const packed = [aligned[0]];
  for (let i = 1; i < aligned.length; i++) {
    const atMost = separation(blocks[i - 1], blocks[i], gap) + FAMILY_VIEW_SPACING.EXTRA_BLOCK_GAP;
    packed.push(packed[i - 1] + Math.min(aligned[i] - aligned[i - 1], atMost));
  }
  // Keep the row near its linked children while limiting empty space between
  // households. Couple and sibling order and minimum room for rails are intact.
  const offset = average(aligned) - average(packed);
  return packed.map(center => center + offset);
}

function separation(a, b, gap) {
  return a.width / 2 + b.width / 2 + gap;
}

function enforceMinimumGap(ids, planar, minimum) {
  const ordered = [...ids].filter(id => planar.has(id)).sort((a, b) => planar.get(a).x - planar.get(b).x);
  if (ordered.length < 2) return;
  const xs = ordered.map(id => planar.get(id).x);
  for (let i = 1; i < xs.length; i += 1) xs[i] = Math.max(xs[i], xs[i - 1] + minimum);
  for (let i = xs.length - 2; i >= 0; i -= 1) xs[i] = Math.min(xs[i], xs[i + 1] - minimum);
  const before = average(ordered.map(id => planar.get(id).x));
  const after = average(xs);
  const shift = before - after;
  ordered.forEach((id, index) => { planar.get(id).x = xs[index] + shift; });
}

function lineagePriority(person) {
  const kind = person?.proofExpansionKind || '';
  if (['spouse', 'co-parent', 'descendant-co-parent'].includes(kind)) return 10;
  if (person?.role === 'one-step-spouse') return 10;
  return 0;
}

function rowKey(y) {
  return String(Math.round((Number(y) || 0) * 1000) / 1000);
}

function surfaceXY(unit, radius) {
  if (!unit) return null;
  const theta = Math.acos(clamp(-unit.z, -1, 1));
  const s = Math.sin(theta);
  if (Math.abs(s) < 1e-7) return { x: 0, y: 0 };
  const d = radius * theta;
  return { x: d * unit.x / s, y: d * unit.y / s };
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}


// Adjacent whole-household block swaps reduce inversions between generations.
// Never separate spouses, sibling blocks, or move the direct-line anchor.
// A strict improvement is required, preventing oscillation.
export function reduceFamilyBlockCrossings(planar, rows, relationships, passes=4) {
  const incident=new Map();
  for(const link of relationships||[]){
    if(link.type!=='parent'||!planar.has(link.from)||!planar.has(link.to))continue;
    const a=planar.get(link.from),b=planar.get(link.to);
    if(Math.abs(a.y-b.y)<.02)continue;
    for(const [id,other] of [[link.from,link.to],[link.to,link.from]]){
      if(!incident.has(id))incident.set(id,[]);
      incident.get(id).push({other,family:link.familyId||null});
    }
  }
  const edges=block=>block.ids.flatMap(id=>incident.get(id)||[]);
  let swaps=0;
  for(let pass=0;pass<passes;pass++){
    let changed=false;
    for(const row of pass%2?[...rows].reverse():rows){
      const pairs=Array.from({length:Math.max(0,row.length-1)},(_,i)=>i);
      if(pass%2)pairs.reverse();
      for(const i of pairs){
        const a=row[i],b=row[i+1];
        if(a.pinned||b.pinned||!a.ids.length||!b.ids.length)continue;
        let current=0,reversed=0;
        for(const e of edges(a))for(const f of edges(b)){
          if(e.other===f.other||(e.family&&e.family===f.family))continue;
          const p=planar.get(e.other),q=planar.get(f.other);
          if(!p||!q||Math.abs(p.y-q.y)>.02)continue;
          if(p.x>q.x+.01)current++;
          else if(p.x<q.x-.01)reversed++;
        }
        if(current<=reversed)continue;
        const ax=a.ids.map(id=>planar.get(id).x),bx=b.ids.map(id=>planar.get(id).x);
        const al=Math.min(...ax),ar=Math.max(...ax),bl=Math.min(...bx),br=Math.max(...bx);
        if(bl<ar)continue;
        // Preserve both block widths, internal order, outer bounds and gap.
        const moveB=al-bl,moveA=br-ar;
        for(const id of b.ids)planar.get(id).x+=moveB;
        for(const id of a.ids)planar.get(id).x+=moveA;
        row[i]=b;row[i+1]=a;swaps++;changed=true;
      }
    }
    if(!changed)break;
  }
  return swaps;
}
