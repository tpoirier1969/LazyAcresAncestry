import { tangentPoint } from './geometry.js';

export const LAYOUT_GAPS = Object.freeze({
  COUPLE_GAP: 1.34,
  SIBLING_GAP: 1.62,
  MIN_PERSON_CLEARANCE: 1.26,
  BETWEEN_FAMILY_GAP: 2.28,
  GENERATION_GAP: 3.6,
});

const BRANCH_ORDER = Object.freeze({ paternal: 0, center: 1, maternal: 2 });
const ROLE_LEVEL = Object.freeze({
  'great-grandparent': 3,
  grandparent: 2,
  'grandparent-sibling': 2,
  parent: 1,
  root: 0,
  spouse: 0,
  sibling: 0,
  'sibling-descendant': -1,
});

export function layoutSample(people, radius, relationships = [], lateralLinks = [], referenceRelationships = relationships) {
  const positions = new Map();
  if (!people.length) return positions;
  const graph = relationships.length ? relationships : (people.relationships || []);
  const byId = new Map(people.map(person => [person.id, person]));
  const known = new Set(byId.keys());
  const parentLinks = graph.filter(link => link.type === 'parent' && known.has(link.from) && known.has(link.to));
  const spouseLinks = graph.filter(link => link.type === 'spouse' && known.has(link.from) && known.has(link.to));
  const root = people.find(person => person.role === 'root') || people[0];
  const levels = assignGenerations(people, root.id, parentLinks, spouseLinks, lateralLinks, referenceRelationships);
  const parentsByChild = collectParents(parentLinks);
  const originFamilyKeys = collectOriginFamilyKeys(parentLinks);
  const spouseAdjacency = collectSpouses(spouseLinks);
  const distances = graphDistances(root.id, people, parentLinks, spouseLinks);
  const unitsByLevel = buildGenerationUnits(
    people,
    levels,
    parentsByChild,
    spouseAdjacency,
    distances,
    root.id,
    originFamilyKeys,
  );

  const { blocksByLevel, blockByPerson } = buildFamilyBlocks(unitsByLevel);
  connectBlockNeighbors(parentLinks, blockByPerson);
  const planar = placeFamilyBlocks(blocksByLevel, root.id);
  separateRootSpouseAncestry(planar, root.id, spouseAdjacency, parentsByChild);
  centerDirectAncestorPeople(planar, people, levels);
  const rootPoint = planar.get(root.id) || { x: 0, y: 0 };

  // Only the actual direct-ancestor people are centered on the ancestry spine.
  // Collateral people in the same generation keep the positions chosen by the
  // family layout, so a niece/nephew family cannot be dragged sideways merely
  // because the home person's ancestor row needs centering.
  for (const person of people) {
    const point = planar.get(person.id);
    if (!point) continue;
    positions.set(person.id, tangentPoint(point.x - rootPoint.x, point.y - rootPoint.y, radius));
  }

  return positions;
}

// Preserve an outward corridor for each side of the selected home couple.
// A sibling may be shifted with the root's family, but should not sit between
// the root couple and the spouse's visible parents.
function separateRootSpouseAncestry(planar, rootId, spouseAdjacency, parentsByChild) {
  const rootPoint = planar.get(rootId);
  if (!rootPoint) return;
  const spouses = [...(spouseAdjacency.get(rootId) || [])].filter(id => planar.has(id));
  if (spouses.length !== 1) return;
  const spouseId = spouses[0];
  const spousePoint = planar.get(spouseId);
  if (!spousePoint || spousePoint.x <= rootPoint.x) return;
  const spouseParents = [...(parentsByChild.get(spouseId) || [])].filter(id => planar.has(id));
  if (!spouseParents.length) return;
  const rootParents = new Set(parentsByChild.get(rootId) || []);
  const siblingIds = new Set();
  for (const [id, parentIds] of parentsByChild) {
    if (id === rootId || id === spouseId || !planar.has(id)) continue;
    if ([...parentIds].some(parentId => rootParents.has(parentId))) siblingIds.add(id);
  }
  // Move siblings and their partners away from the spouse-side corridor.
  const toMove = new Set(siblingIds);
  for (const siblingId of siblingIds) {
    for (const partnerId of spouseAdjacency.get(siblingId) || []) {
      if (planar.has(partnerId) && partnerId !== rootId && partnerId !== spouseId) toMove.add(partnerId);
    }
  }
  const leftEdge = rootPoint.x - LAYOUT_GAPS.SIBLING_GAP;
  const crowded = [...toMove].filter(id => planar.get(id).x > leftEdge);
  if (!crowded.length) return;
  const maxX = Math.max(...crowded.map(id => planar.get(id).x));
  const shift = maxX - leftEdge;
  for (const id of toMove) {
    const point = planar.get(id);
    if (point) point.x -= shift;
  }
}

function assignGenerations(people, rootId, parentLinks, spouseLinks, lateralLinks, referenceRelationships) {
  const add = (adjacency, from, to, shift) => {
    if (!adjacency.has(from)) adjacency.set(from, []);
    if (!adjacency.has(to)) adjacency.set(to, []);
    adjacency.get(from).push([to, shift]);
    adjacency.get(to).push([from, -shift]);
  };
  const adjacency = new Map();
  parentLinks.forEach(({from, to}) => add(adjacency, from, to, -1));
  [...spouseLinks, ...lateralLinks].forEach(({from, to}) => add(adjacency, from, to, 0));

  const levels = new Map([[rootId, 0]]);
  propagateLevels(adjacency, levels, [rootId]);
  if (levels.size === people.length) return levels;

  // A fold can hide the only visible path to a household. Use the unchanged
  // genealogy to place that household in time, without reopening any branch.
  // Seed only one member of each detached component, then follow its visible
  // edges. Seeding every member from its hint pins unrelated generations to 0.
  const reference = new Map();
  for (const {type, from, to} of referenceRelationships) {
    if (type === 'parent' || type === 'spouse') add(reference, from, to, type === 'parent' ? -1 : 0);
  }
  const referenceLevels = new Map([[rootId, 0]]);
  propagateLevels(reference, referenceLevels, [rootId]);
  const seed = (id, level) => {
    if (levels.has(id)) return;
    levels.set(id, level);
    propagateLevels(adjacency, levels, [id]);
  };
  for (const [id, level] of referenceLevels) {
    if (adjacency.has(id)) seed(id, level);
  }
  for (const person of people) {
    const hint = Number.isFinite(person.generationHint) ? person.generationHint : ROLE_LEVEL[person.role];
    if (hint != null) seed(person.id, hint);
  }
  for (const person of people) seed(person.id, 0);
  return levels;
}

function propagateLevels(adjacency, levels, queue) {
  while (queue.length) {
    const id = queue.shift();
    const base = levels.get(id);
    for (const [neighbor, delta] of adjacency.get(id) || []) {
      if (levels.has(neighbor)) continue;
      levels.set(neighbor, base + delta);
      queue.push(neighbor);
    }
  }
}

function collectParents(parentLinks) {
  const map = new Map();
  parentLinks.forEach(link => {
    if (!map.has(link.to)) map.set(link.to, new Set());
    map.get(link.to).add(link.from);
  });
  return map;
}

function collectOriginFamilyKeys(parentLinks) {
  const familyCountsByChild = new Map();
  const fallbackParentsByChild = new Map();

  parentLinks.forEach(link => {
    if (!fallbackParentsByChild.has(link.to)) fallbackParentsByChild.set(link.to, new Set());
    fallbackParentsByChild.get(link.to).add(link.from);
    if (!link.familyId) return;
    if (!familyCountsByChild.has(link.to)) familyCountsByChild.set(link.to, new Map());
    const counts = familyCountsByChild.get(link.to);
    counts.set(link.familyId, (counts.get(link.familyId) || 0) + 1);
  });

  const result = new Map();
  fallbackParentsByChild.forEach((parents, childId) => {
    const counts = familyCountsByChild.get(childId);
    if (counts?.size) {
      const familyId = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0];
      result.set(childId, `fam:${familyId}`);
      return;
    }
    result.set(childId, `parents:${[...parents].sort().join('|')}`);
  });
  return result;
}

function collectSpouses(spouseLinks) {
  const map = new Map();
  spouseLinks.forEach(link => {
    if (!map.has(link.from)) map.set(link.from, new Set());
    if (!map.has(link.to)) map.set(link.to, new Set());
    map.get(link.from).add(link.to);
    map.get(link.to).add(link.from);
  });
  return map;
}

function graphDistances(rootId, people, parentLinks, spouseLinks) {
  const adjacency = new Map(people.map(person => [person.id, new Set()]));
  [...parentLinks, ...spouseLinks].forEach(link => {
    adjacency.get(link.from)?.add(link.to);
    adjacency.get(link.to)?.add(link.from);
  });

  const distances = new Map([[rootId, 0]]);
  const queue = [rootId];
  while (queue.length) {
    const id = queue.shift();
    const distance = distances.get(id);
    for (const neighbor of adjacency.get(id) || []) {
      if (distances.has(neighbor)) continue;
      distances.set(neighbor, distance + 1);
      queue.push(neighbor);
    }
  }
  return distances;
}

function buildGenerationUnits(
  people,
  levels,
  parentsByChild,
  spouseAdjacency,
  distances,
  rootId,
  originFamilyKeys,
) {
  const byId = new Map(people.map(person => [person.id, person]));
  const peopleByLevel = new Map();
  people.forEach(person => {
    const level = levels.get(person.id) ?? 0;
    if (!peopleByLevel.has(level)) peopleByLevel.set(level, []);
    peopleByLevel.get(level).push(person.id);
  });

  const unitsByLevel = new Map();

  for (const [level, ids] of peopleByLevel) {
    const levelSet = new Set(ids);
    const visited = new Set();
    const units = [];

    [...ids].sort().forEach(id => {
      if (visited.has(id)) return;
      const component = [];
      const stack = [id];
      visited.add(id);
      while (stack.length) {
        const current = stack.pop();
        component.push(current);
        for (const spouse of spouseAdjacency.get(current) || []) {
          if (levelSet.has(spouse) && !visited.has(spouse)) {
            visited.add(spouse);
            stack.push(spouse);
          }
        }
      }

      const members = orderUnitMembers(
        component,
        rootId,
        byId,
        spouseAdjacency,
        parentsByChild,
        distances,
      );
      const anchorMember = [...members].sort((a, b) => (
        (distances.get(a) ?? 1e9) - (distances.get(b) ?? 1e9)
        || memberSeed(a, b, byId, rootId)
      ))[0];
      const branches = members.map(member => byId.get(member)?.branch).filter(Boolean);
      const birthYears = members.map(member => birthYear(byId.get(member))).filter(Number.isFinite);
      const labels = members.map(member => byId.get(member)?.name || member).sort();
      const clusters = members.map(member => byId.get(member)?.cluster).filter(Boolean);
      const anchorCluster = byId.get(anchorMember)?.cluster || null;
      const originFamilyKey = originFamilyKeys.get(anchorMember)
        || (anchorCluster ? `fam:${anchorCluster}` : null);
      const unit = {
        id: `${level}:${units.length}`,
        level,
        members,
        anchorMember,
        originFamilyKey,
        branch: mostCommon(branches),
        cluster: mostCommon(clusters),
        birthYear: birthYears.length ? Math.min(...birthYears) : 9999,
        label: labels[0] || '',
      };
      units.push(unit);
    });

    unitsByLevel.set(level, units);
  }

  return unitsByLevel;
}

function memberSeed(a, b, byId, rootId) {
  if (a === rootId) return -1;
  if (b === rootId) return 1;
  const yearA = birthYear(byId.get(a));
  const yearB = birthYear(byId.get(b));
  if (yearA !== yearB) return yearA - yearB;
  return String(byId.get(a)?.name || a).localeCompare(String(byId.get(b)?.name || b));
}

function orderUnitMembers(component, rootId, byId, spouseAdjacency, parentsByChild, distances) {
  const members = [...component];
  // For the home couple, put the root's own ancestry toward the left
  // and the spouse's ancestry toward the right. This leaves a clear
  // outward route for the spouse's parents beside the sibling group.
  if (members.length === 2 && members.includes(rootId)) {
    const spouseId = members.find(id => id !== rootId);
    return [rootId, spouseId];
  }
  if (members.length === 2) {
    // A spouse should not switch sides just because their parents have been
    // hidden. Pair order comes from stable person data, not visible edges.
    return members.sort((a, b) => {
      const left = byId.get(a), right = byId.get(b);
      const sides = (BRANCH_ORDER[left?.branch] ?? 3) - (BRANCH_ORDER[right?.branch] ?? 3);
      return sides || memberSeed(a, b, byId, rootId) || String(a).localeCompare(String(b));
    });
  }
  const baseSort = (a, b) => {
    if (a === rootId) return -1;
    if (b === rootId) return 1;
    const distanceA = distances.get(a) ?? 1e9;
    const distanceB = distances.get(b) ?? 1e9;
    if (distanceA !== distanceB) return distanceA - distanceB;
    const lineageA = parentsByChild.get(a)?.size ? 0 : 1;
    const lineageB = parentsByChild.get(b)?.size ? 0 : 1;
    if (lineageA !== lineageB) return lineageA - lineageB;
    return memberSeed(a, b, byId, rootId);
  };

  members.sort(baseSort);
  if (members.length < 2) return members;

  const memberSet = new Set(members);
  const degree = id => [...(spouseAdjacency.get(id) || [])]
    .filter(spouse => memberSet.has(spouse)).length;
  const hub = [...members].sort((a, b) => degree(b) - degree(a) || baseSort(a, b))[0];
  const others = members.filter(id => id !== hub).sort(baseSort);
  const leftCount = Math.ceil(others.length / 2);
  return [...others.slice(0, leftCount), hub, ...others.slice(leftCount)];
}

function buildFamilyBlocks(unitsByLevel) {
  const blocksByLevel = new Map();
  const blockByPerson = new Map();

  for (const [level, units] of unitsByLevel) {
    const groups = new Map();
    for (const unit of units) {
      const key = unit.originFamilyKey
        ? `family:${unit.originFamilyKey}`
        : `unit:${unit.id}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(unit);
    }

    const blocks = [...groups.entries()].map(([key, groupUnits]) => {
      groupUnits.sort(compareSeed);
      const placements = blockPlacements(groupUnits);
      const branches = groupUnits.map(unit => unit.branch).filter(Boolean);
      const clusters = groupUnits.map(unit => unit.cluster).filter(Boolean);
      const block = {
        id: `${level}:${key}`,
        level,
        units: groupUnits,
        branch: mostCommon(branches),
        cluster: mostCommon(clusters),
        birthYear: Math.min(...groupUnits.map(unit => unit.birthYear)),
        label: groupUnits.map(unit => unit.label).sort()[0] || '',
        placements,
        span: placements.span,
        upNeighborIds: new Set(),
        downNeighborIds: new Set(),
      };
      placements.entries.forEach(entry => blockByPerson.set(entry.personId, block));
      return block;
    });

    blocksByLevel.set(level, blocks);
  }

  return { blocksByLevel, blockByPerson };
}

function connectBlockNeighbors(parentLinks, blockByPerson) {
  for (const link of parentLinks) {
    const parentBlock = blockByPerson.get(link.from);
    const childBlock = blockByPerson.get(link.to);
    if (!parentBlock || !childBlock || parentBlock === childBlock) continue;
    parentBlock.downNeighborIds.add(link.to);
    childBlock.upNeighborIds.add(link.from);
  }
}

function blockPlacements(units) {
  const entries = [];
  let x = 0;
  let started = false;

  for (const unit of units) {
    if (started) x += LAYOUT_GAPS.SIBLING_GAP;
    unit.members.forEach((personId, index) => {
      if (index > 0) x += LAYOUT_GAPS.COUPLE_GAP;
      entries.push({ personId, unitId: unit.id, x });
      started = true;
    });
  }

  const span = entries.length ? entries[entries.length - 1].x - entries[0].x : 0;
  const midpoint = entries.length ? (entries[0].x + entries[entries.length - 1].x) / 2 : 0;
  entries.forEach(entry => { entry.offset = entry.x - midpoint; });
  return { entries, span };
}

function placeFamilyBlocks(blocksByLevel, rootId) {
  const planar = new Map();
  const levels = [...blocksByLevel.keys()].sort((a, b) => b - a);
  // Branch expansions change horizontal demand, not the distance between generations.
  const generationGap = LAYOUT_GAPS.GENERATION_GAP;

  const placeLevel = (level, neighborDirection) => {
    const blocks = blocksByLevel.get(level);
    blocks.forEach(block => {
      const ids = neighborDirection === 'up' ? block.upNeighborIds : block.downNeighborIds;
      const xs = [...ids].map(id => planar.get(id)?.x).filter(Number.isFinite);
      block.desiredX = xs.length ? average(xs) : null;
    });

    blocks.sort((a, b) => {
      const hasA = Number.isFinite(a.desiredX);
      const hasB = Number.isFinite(b.desiredX);
      if (hasA && hasB && a.desiredX !== b.desiredX) return a.desiredX - b.desiredX;
      if (hasA !== hasB) return hasA ? -1 : 1;
      return compareSeed(a, b);
    });

    const centers = packedCenters(blocks);
    const y = level * generationGap;
    blocks.forEach((block, index) => {
      const center = centers[index];
      for (const entry of block.placements.entries) planar.set(entry.personId, { x: center + entry.offset, y });
    });
  };

  for (const level of levels) placeLevel(level, 'up');
  for (let pass = 0; pass < 4; pass += 1) {
    for (const level of [...levels].reverse()) placeLevel(level, 'down');
    for (const level of levels) placeLevel(level, 'up');
  }

  const root = planar.get(rootId);
  if (root) {
    const rootX = root.x;
    for (const point of planar.values()) point.x -= rootX;
  }
  return planar;
}

function centerDirectAncestorPeople(planar, people, levels) {
  const idsByLevel = new Map();
  people.forEach(person => {
    if (!Number.isFinite(person.directAncestorDepth)) return;
    const level = levels.get(person.id) ?? 0;
    if (!idsByLevel.has(level)) idsByLevel.set(level, []);
    idsByLevel.get(level).push(person.id);
  });

  idsByLevel.forEach(ids => {
    const points = ids.map(id => planar.get(id)).filter(Boolean);
    if (!points.length) return;
    const anchorX = average(points.map(point => point.x));
    ids.forEach(id => {
      const point = planar.get(id);
      if (point) point.x -= anchorX;
    });
  });
}

function packedCenters(blocks) {
  if (!blocks.length) return [];
  const desired = [];
  let cursor = 0;

  blocks.forEach((block, index) => {
    if (Number.isFinite(block.desiredX)) cursor = block.desiredX;
    else if (index === 0) cursor = 0;
    else cursor = desired[index - 1] + blockSeparation(blocks[index - 1], block);
    desired.push(cursor);
  });

  const forward = [desired[0]];
  for (let index = 1; index < blocks.length; index += 1) {
    forward[index] = Math.max(desired[index], forward[index - 1] + blockSeparation(blocks[index - 1], blocks[index]));
  }

  const backward = new Array(blocks.length);
  backward[blocks.length - 1] = desired[blocks.length - 1];
  for (let index = blocks.length - 2; index >= 0; index -= 1) {
    backward[index] = Math.min(desired[index], backward[index + 1] - blockSeparation(blocks[index], blocks[index + 1]));
  }

  return forward.map((value, index) => (value + backward[index]) / 2);
}

function blockSeparation(a, b) {
  const descendantPressure = (a.downNeighborIds.size ? 0.12 : 0) + (b.downNeighborIds.size ? 0.12 : 0);
  return a.span / 2 + b.span / 2 + LAYOUT_GAPS.BETWEEN_FAMILY_GAP + descendantPressure;
}

function compareSeed(a, b) {
  const branchA = BRANCH_ORDER[a.branch] ?? 3;
  const branchB = BRANCH_ORDER[b.branch] ?? 3;
  if (branchA !== branchB) return branchA - branchB;
  const clusterA = String(a.cluster || '');
  const clusterB = String(b.cluster || '');
  if (clusterA !== clusterB) return clusterA.localeCompare(clusterB);
  if (a.birthYear !== b.birthYear) return a.birthYear - b.birthYear;
  return a.label.localeCompare(b.label);
}

function birthYear(person) {
  const match = String(person?.birth?.date || '').match(/\b(1[0-9]{3}|20[0-9]{2}|21[0-9]{2})\b/);
  return match ? Number(match[1]) : 9999;
}

function mostCommon(values) {
  if (!values.length) return null;
  const counts = new Map();
  values.forEach(value => counts.set(value, (counts.get(value) || 0) + 1));
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0];
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
