import { tangentPoint } from './geometry.js';

export const FAMILY_VIEW_SPACING = Object.freeze({
  COUPLE_GAP: 1.72,
  SIBLING_UNIT_GAP: 2.60,
  FAMILY_BLOCK_GAP: 4.60,
  MIN_PERSON_GAP: 1.65,
  EXTRA_BLOCK_GAP: 2.4,
});

export function spreadFamilyLayout(positions, people, relationships, radius, fullRelationships = relationships, targetId, routeScoring) {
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
  const lineagePairs = routeScoring ? buildLineagePairs(
    targetId || people.find(p => p.role === 'root')?.id || people[0]?.id, relationships, spouseAdjacency
  ) : [];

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
    orderedBlocks.push(blocks.map(block => ({
      ids: block.components.flatMap(component => component.members),
      pinned: block.components.some(component => component.members.some(id => (
        Number.isFinite(byId.get(id)?.directAncestorDepth) || byId.get(id)?.role === 'root'
      ))),
    })));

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
  const selected = chooseCorridorLayout(planar, orderedBlocks, originFamily, lineagePairs, relationships, routeScoring);

  const out = new Map();
  selected.forEach((point, id) => out.set(id, tangentPoint(point.x, point.y, radius)));
  return out;
}

// Small branch expansions retain saved positions. When revealing a parent
// household, reserve its slot as a pair instead of letting two independent
// collision searches split or flip it.
export function revealedParentSlots(childId, missingIds, relationships, proposed, current, occupied, fullRelationships = relationships) {
  if (!childId) return new Map();
  const child = current(childId);
  if (!child) return new Map();
  const links = relationships.filter(link => link.type === 'parent' && link.to === childId);
  const parents = [...new Set(links.map(link => link.from))];
  if (parents.length !== 2 || !links[0]?.familyId || links.some(link => link.familyId !== links[0].familyId)
      || !parents.every(id => missingIds.has(id))) return new Map();

  const points = parents.map(proposed);
  if (points.some(p => !p) || Math.abs(points[0].y - points[1].y) > .02
      || points[0].y <= child.y + .02) return new Map();
  if (points[0].x > points[1].x) parents.reverse();
  const y = points[0].y;
  const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
  const halfCouple = FAMILY_VIEW_SPACING.COUPLE_GAP / 2;
  const offsets = [-halfCouple, halfCouple];
  const spouses = new Set();
  for (const { type, from, to } of relationships) {
    if (type !== 'spouse') continue;
    const partner = from === childId ? to : to === childId ? from : null;
    if (partner && Math.abs((current(partner)?.y ?? Infinity) - child.y) < .02) spouses.add(partner);
  }
  let lower = -Infinity, upper = Infinity;
  const spouseId = spouses.size === 1 ? [...spouses][0] : null;
  const spouse = spouseId ? current(spouseId) : null;
  let midpoint;
  if (spouse) {
    midpoint = (child.x + spouse.x) / 2;
    if (child.x < spouse.x) upper = midpoint - halfCouple - gap / 2;
    if (child.x > spouse.x) lower = midpoint + halfCouple + gap / 2;
  }

  const preferred = Math.max(lower, Math.min(upper, child.x));
  const row = occupied.filter(point => point && Math.abs(point.y - y) < gap * .8);
  const nearest = nearestCoupleCenter(row, preferred, lower, upper, offsets);
  let fit = null;
  if (spouse && Math.abs(nearest - preferred) > FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP) {
    const fits = nearbyHouseholdFits(row, relationships, preferred, lower, upper, halfCouple + gap);
    fit = fits[0];
    // If the other spouse has an unopened, documented couple, prefer a
    // placement that leaves room for it too. Test the other side without
    // publishing placeholder cards or reserving permanent empty slots.
    const otherLinks = fullRelationships.filter(link => link.type === 'parent' && link.to === spouseId);
    const otherParents = [...new Set(otherLinks.map(link => link.from))];
    const otherIsCouple = otherParents.length === 2 && otherLinks[0]?.familyId
      && otherLinks.every(link => link.familyId === otherLinks[0].familyId);
    if (fits.length > 1 && otherIsCouple && otherParents.every(id => !current(id))) {
      const otherLower = child.x < spouse.x ? midpoint + halfCouple + gap / 2 : -Infinity;
      const otherUpper = child.x > spouse.x ? midpoint - halfCouple - gap / 2 : Infinity;
      const otherPreferred = Math.max(otherLower, Math.min(otherUpper, spouse.x));
      fit = fits.find(candidate => {
        const moved = new Map(candidate.shifted);
        const nextRow = row.map(point => ({ ...point, ...moved.get(point.id) }));
        nextRow.push(...parents.map((id, i) => ({ id, x: candidate.center + offsets[i], y, locked: true })));
        return Math.abs(nearestCoupleCenter(nextRow, otherPreferred, otherLower, otherUpper, offsets) - otherPreferred)
            <= FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP
          || nearbyHouseholdFits(nextRow, relationships, otherPreferred, otherLower, otherUpper,
            halfCouple + gap).length > 0;
      }) || fit;
    }
    if (!fit && otherIsCouple && otherParents.every(id => row.some(point => point.id === id && point.locked))) {
      // In a tight row, the already-revealed couple can move outward by up
      // to one clearance width, intact. All other saved new slots stay put.
      const adjacent = new Set(otherParents);
      const relaxed = row.map(point => adjacent.has(point.id) ? { ...point, locked: false } : point);
      fit = nearbyHouseholdFits(relaxed, relationships, preferred, lower, upper, halfCouple + gap)
        .find(candidate => candidate.shifted.every(([id, point]) => !adjacent.has(id)
          || Math.abs(point.x - current(id).x) <= FAMILY_VIEW_SPACING.MIN_PERSON_GAP));
    }
  }
  const center = fit?.center ?? nearest;
  if (!Number.isFinite(center)) return new Map();
  return new Map([
    ...(fit?.shifted || []),
    ...parents.map((id, index) => [id, { x: center + offsets[index], y }]),
  ]);
}

function nearestCoupleCenter(row, preferred, lower, upper, offsets) {
  const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
  const candidates = [preferred];
  for (const point of row) for (const offset of offsets) {
    candidates.push(point.x - offset - gap, point.x - offset + gap);
  }
  return candidates.reduce((nearest, x) => x >= lower && x <= upper
    && Math.abs(x - preferred) < Math.abs(nearest - preferred)
    && offsets.every(offset => row.every(point => Math.abs(point.x - (x + offset)) >= gap - 1e-6))
    ? x : nearest, Infinity);
}

function nearbyHouseholdFits(row, relationships, preferred, lower, upper, clearance) {
  const sorted = [...row].sort((a, b) => a.x - b.x);
  const byId = new Map(sorted.map(point => [point.id, point.x]));
  const marriageSpans = relationships.flatMap(({ type, from, to }) => type === 'spouse'
    && byId.has(from) && byId.has(to) ? [[byId.get(from), byId.get(to)].sort((a, b) => a - b)] : []);
  const groups = [];
  const groupGap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
  for (let i = 0; i < sorted.length; i++) {
    const point = sorted[i], previous = sorted[i - 1];
    if (!previous || (point.x - previous.x >= groupGap - 1e-6
      && !marriageSpans.some(([a, b]) => a <= previous.x && b >= point.x))) groups.push([]);
    groups.at(-1).push(point);
  }

  const fits = [];
  for (let i = 1; i < groups.length; i++) {
    const left = groups[i - 1], right = groups[i];
    const edgeLeft = left.at(-1).x, edgeRight = right[0].x;
    const minCenter = Math.max(lower, edgeLeft);
    const maxCenter = Math.min(upper, edgeRight);
    if (minCenter > maxCenter) continue;
    for (const desired of [(edgeLeft + edgeRight) / 2, edgeLeft + clearance, edgeRight - clearance]) {
      const center = Math.max(minCenter, Math.min(maxCenter, desired));
      if (Math.abs(center - preferred) > FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP) continue;
      const leftShift = Math.max(0, edgeLeft + clearance - center - 1e-7);
      const rightShift = Math.max(0, center + clearance - edgeRight - 1e-7);
      if (leftShift + rightShift > FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP) continue;
      const shifted = [];
      let work = 0;
      function preserveSpareRoom(first, amount, direction) {
        let j = first, remaining = amount;
        for (let count = 0; remaining > 1e-6; count++, j += direction) {
          const group = groups[j];
          if (count >= 6 || group.some(point => point.locked)) return false;
          work += remaining * group.length;
          if (work > 18) return false;
          group.forEach(point => shifted.push([point.id, { x: point.x + direction * remaining, y: point.y }]));
          const neighbor = groups[j + direction];
          if (!neighbor) break;
          const gap = direction < 0 ? group[0].x - neighbor.at(-1).x : neighbor[0].x - group.at(-1).x;
          remaining -= gap - FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
        }
        return true;
      }
      if (!preserveSpareRoom(i - 1, leftShift, -1) || !preserveSpareRoom(i, rightShift, 1)) continue;
      const score = Math.abs(center - preferred) + work / 4;
      fits.push({ center, score, shifted });
    }
  }
  return fits.sort((a, b) => a.score - b.score);
}

// A corridor needs an unambiguous visible parent family on each side. Use the
// current layout window, not camera focus, so clicking around does not reflow it.
function buildLineagePairs(targetId, relationships, spouseAdjacency) {
  const familiesByChild = new Map();
  for (const { type, from, to, familyId } of relationships) {
    if (type !== 'parent' || !familyId) continue;
    if (!familiesByChild.has(to)) familiesByChild.set(to, new Map());
    const families = familiesByChild.get(to);
    if (!families.has(familyId)) families.set(familyId, new Set());
    families.get(familyId).add(from);
  }
  const ancestry = new Set([targetId, ...(spouseAdjacency.get(targetId) || [])]);
  const pairs = [];
  for (const child of ancestry) {
    const families = familiesByChild.get(child);
    for (const family of families?.values() || []) for (const parent of family) ancestry.add(parent);
    if (families?.size !== 1) continue;
    const parents = [...families.values()][0];
    if (parents.size !== 2) continue;
    const [first, second] = parents;
    if (!spouseAdjacency.get(first)?.has(second)) continue;
    const firstOrigins = familiesByChild.get(first);
    const secondOrigins = familiesByChild.get(second);
    if (firstOrigins?.size !== 1 || secondOrigins?.size !== 1) continue;
    const [[firstFamily, firstParents]] = firstOrigins;
    const [[secondFamily, secondParents]] = secondOrigins;
    if (firstFamily === secondFamily || [...firstParents].some(id => secondParents.has(id))) continue;
    pairs.push({ first, second, firstFamily, secondFamily, firstParents, secondParents });
  }
  return pairs;
}

// A change in one family can push unrelated rails into one another. Generate
// at most two narrowly targeted alternatives and one collateral-only fallback;
// test the same routed crossing measure the renderer uses before accepting any.
function chooseCorridorLayout(planar, rows, originFamily, pairs, relationships, routeScoring) {
  if (!routeScoring) return planar;
  const copyPoints = () => new Map([...planar].map(([id, point]) => [id, { ...point }]));
  const copyRows = () => rows.map(row => row.map(block => ({ ...block })));
  const childrenByOrigin = new Map();
  for (const [id, family] of originFamily) {
    if (!childrenByOrigin.has(family)) childrenByOrigin.set(family, []);
    childrenByOrigin.get(family).push(id);
  }
  const violation = (pair, points) => {
    const a = points.get(pair.first), b = points.get(pair.second);
    if (!a || !b || Math.abs(a.y - b.y) > .02) return 0;
    const mid = (a.x + b.x) / 2;
    const direction = a.x < b.x ? -1 : 1;
    const overhang = (parents, family, side) => [...parents, ...(childrenByOrigin.get(family) || [])]
      .reduce((sum, id) => sum + Math.max(0, side * (mid - points.get(id).x)), 0);
    return overhang(pair.firstParents, pair.firstFamily, direction)
      + overhang(pair.secondParents, pair.secondFamily, -direction);
  };
  const wrong = pairs.map(pair => ({ pair, severity: violation(pair, planar) }))
    .filter(({ severity }) => severity > .05);
  const baseline = routeScoring.score(planar);
  let selected = planar;
  let selectedScore = baseline;
  let quality = Number.POSITIVE_INFINITY;
  const choices = wrong.length ? [new Set([wrong[0].pair])] : [];
  if (wrong.length > 1) {
    choices.push(new Set([wrong[0].pair, ...[...wrong].sort((a, b) => b.severity - a.severity)
      .slice(0, 3).map(({ pair }) => pair)]));
  }
  for (const choice of choices) {
    const next = copyPoints();
    fixOriginFamilyCorridors(next, copyRows(), originFamily, pairs.filter(pair => choice.has(pair)));
    // Prioritize the nearest visibly crossed ancestry before considering more
    // distant collateral corrections. Keep the original layout if it cannot
    // be corrected without making the entire view worse.
    const nearest = violation(wrong[0].pair, next);
    if (nearest >= wrong[0].severity - .05) continue;
    const score = routeScoring.score(next);
    if (score <= baseline && (nearest < quality - .05 || (nearest <= quality + .05 && score < selectedScore))) {
      selected = next;
      selectedScore = score;
      quality = nearest;
    }
  }
  if (selected === planar) {
    const collateral = copyPoints();
    const improvements = reduceCollateralCorridorConflicts(collateral, copyRows(), relationships);
    if (improvements && routeScoring.score(collateral) < baseline) selected = collateral;
  }
  routeScoring.select(selected);
  return selected;
}

export function ancestryCorridorPenalties(points, relationships, targetId) {
  const pairs = buildLineagePairs(targetId, relationships, buildSpouseAdjacency(relationships));
  const origins = buildOriginFamilyMap(relationships);
  const children = new Map();
  for (const [id, family] of origins) {
    if (!children.has(family)) children.set(family, []);
    children.get(family).push(id);
  }
  return pairs.map(({ first, second, firstParents, secondParents, firstFamily, secondFamily }) => {
    const a = points.get(first), b = points.get(second);
    if (!a || !b) return 0;
    const pivot = (a.x + b.x) / 2;
    const direction = a.x < b.x ? -1 : 1;
    const excess = (parents, family, side) => [...new Set([...parents, ...(children.get(family) || [])])]
      .reduce((sum, id) => {
        const point = points.get(id);
        return point ? sum + Math.max(0, side * (pivot - point.x) + 1e-4) : sum;
      }, 0);
    return excess(firstParents, firstFamily, direction) + excess(secondParents, secondFamily, -direction);
  });
}

export function preserveAncestorCorridors(points, relationships, targetId, carryAncestry = false, pairIndex = null) {
  const spouses = buildSpouseAdjacency(relationships);
  const pairs = buildLineagePairs(targetId, relationships, spouses);
  if (pairIndex !== null) pairs.splice(0, pairs.length, ...pairs.slice(pairIndex, pairIndex + 1));
  if (!pairs.length) return points;
  const candidate = new Map([...points].map(([id, point]) => [id, { ...point }]));
  const rows = new Map();
  const assigned = new Set();
  for (const [id, point] of candidate) {
    if (assigned.has(id)) continue;
    const row = rowKey(point.y);
    const ids = [id];
    assigned.add(id);
    for (const member of ids) for (const spouse of spouses.get(member) || []) {
      const spousePoint = candidate.get(spouse);
      if (assigned.has(spouse) || !spousePoint || rowKey(spousePoint.y) !== row) continue;
      ids.push(spouse);
      assigned.add(spouse);
    }
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push({ ids });
  }
  const reserved = fixOriginFamilyCorridors(candidate, [...rows.values()], buildOriginFamilyMap(relationships), pairs, true);
  if (carryAncestry) {
    const childrenByParent = new Map();
    for (const {type, from, to} of relationships) if (type === 'parent') {
      if (!childrenByParent.has(from)) childrenByParent.set(from, new Set());
      childrenByParent.get(from).add(to);
    }
    const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
    const bounds = block => {
      const xs = block.ids.map(id => candidate.get(id).x);
      return { left: Math.min(...xs), right: Math.max(...xs) };
    };
    for (const [, blocks] of [...rows].sort(([a],[b]) => Number(a) - Number(b))) {
      blocks.sort((a,b) => bounds(a).left - bounds(b).left);
      for (const [i, block] of blocks.entries()) {
        if (reserved.has(block) || block.ids.includes(targetId)) continue;
        const children = new Set(block.ids.flatMap(id => [...(childrenByParent.get(id) || [])]));
        const dxs = [...children].filter(id => candidate.has(id)).map(id => candidate.get(id).x - points.get(id).x);
        if (!dxs.length || dxs.some(dx => dx > 0) && dxs.some(dx => dx < 0)) continue;
        const desired = average(dxs);
        if (Math.abs(desired) < 1e-7) continue;
        const {left,right} = bounds(block);
        const lo = blocks[i-1] ? Math.min(0, bounds(blocks[i-1]).right + gap - left) : -Infinity;
        const hi = blocks[i+1] ? Math.max(0, bounds(blocks[i+1]).left - gap - right) : Infinity;
        const dx = Math.max(lo, Math.min(hi, desired));
        for (const id of block.ids) candidate.get(id).x += dx;
      }
    }
  }
  return candidate;
}

// Keep the baseline pack and move only households whose origin contradicts
// their side of an existing couple. Space is opened locally, not by recentering
// or rescaling a complete generation each time a branch is revealed.
function fixOriginFamilyCorridors(planar, rows, originFamily, pairs, alignChildCouple = false) {
  const byMember = new Map();
  const rowsByBlock = new Map();
  rows.forEach(row => row.forEach(block => {
    rowsByBlock.set(block, row);
    block.ids.forEach(id => byMember.set(id, block));
  }));
  const extent = block => {
    const xs = block.ids.map(id => planar.get(id).x);
    return { min: Math.min(...xs), max: Math.max(...xs) };
  };
  const locked = new Set();
  function relocate(block, pivot, direction, edge = pivot) {
    const bounds = extent(block);
    const alreadyFits = direction < 0 ? bounds.max < pivot : bounds.min > pivot;
    if (alreadyFits) { locked.add(block); return; }
    if (locked.has(block)) return;
    const row = rowsByBlock.get(block);
    const neighbors = row.filter(other => other !== block)
      .map(other => ({ other, ...extent(other) })).sort((a, b) => a.min - b.min);
    const width = bounds.max - bounds.min;
    const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
    const wanted = direction > 0 ? edge + gap : edge - gap - width;
    const plans = [];
    const consider = start => {
      if (!Number.isFinite(start) || (direction > 0 ? start < pivot : start + width > pivot)) return;
      let edge = direction > 0 ? start + width : start;
      let cost = Math.abs(start - wanted);
      const moves = [];
      const scan = direction > 0 ? neighbors : [...neighbors].reverse();
      for (const other of scan) {
        if (direction > 0 ? other.max <= start - gap + 1e-6 : other.min >= start + width + gap - 1e-6) continue;
        const dx = direction > 0 ? Math.max(0, edge + gap - other.min) : Math.min(0, edge - gap - other.max);
        if (!dx) break;
        if (locked.has(other.other) || other.other.pinned) return;
        edge = direction > 0 ? other.max + dx : other.min + dx;
        moves.push([other.other, dx]);
        cost += Math.abs(dx) * other.other.ids.length / 4;
      }
      plans.push({ start, moves, cost });
    };
    consider(wanted);
    for (const other of neighbors) {
      consider(other.min - width - gap);
      consider(other.max + gap);
    }
    const plan = plans.sort((a, b) => a.cost - b.cost)[0];
    if (!plan) return;
    for (const [moved, dx] of [[block, plan.start - bounds.min], ...plan.moves]) {
      moved.ids.forEach(id => { planar.get(id).x += dx; });
    }
    locked.add(block);
  }

  for (const pair of pairs) {
    const reversed = planar.get(pair.first).x > planar.get(pair.second).x;
    const [left, right] = reversed ? [pair.second, pair.first] : [pair.first, pair.second];
    const [leftFamily, rightFamily] = reversed
      ? [pair.secondFamily, pair.firstFamily] : [pair.firstFamily, pair.secondFamily];
    const [leftParents, rightParents] = reversed
      ? [pair.secondParents, pair.firstParents] : [pair.firstParents, pair.secondParents];
    const couple = byMember.get(left);
    if (!couple || couple !== byMember.get(right)) continue;
    let midpoint = (planar.get(left).x + planar.get(right).x) / 2;
    const row = rowsByBlock.get(couple);
    // When a whole older ancestry corridor is already in the right order,
    // align its younger couple to the boundary instead of pulling the upper
    // household across unrelated lines and losing its established ancestry.
    if (alignChildCouple && !locked.has(couple) && [...leftParents, ...rightParents].every(id => planar.has(id))) {
      const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
      const gutter = gap * .3;
      const lower = Math.max(...[...leftParents].map(id => planar.get(id).x)) + gutter;
      const upper = Math.min(...[...rightParents].map(id => planar.get(id).x)) - gutter;
      const coupleBounds = extent(couple);
      const before = row.filter(block => block !== couple).map(extent).filter(bounds => bounds.max < coupleBounds.min);
      const after = row.filter(block => block !== couple).map(extent).filter(bounds => bounds.min > coupleBounds.max);
      const minShift = Math.max(...before.map(bounds => bounds.max + gap - coupleBounds.min), -gap * 1.5);
      const maxShift = Math.min(...after.map(bounds => bounds.min - gap - coupleBounds.max), gap * 1.5);
      const delta = Math.min(Math.max(midpoint, lower), upper) - midpoint;
      if (lower <= upper && delta >= minShift && delta <= maxShift) {
        for (const id of couple.ids) planar.get(id).x += delta;
        midpoint += delta;
      }
    }
    locked.add(couple);
    for (const [family, direction] of [[leftFamily, -1], [rightFamily, 1]]) {
      const blocks = row.filter(block => block !== couple && block.ids.some(id => originFamily.get(id) === family)
        && !block.ids.some(id => originFamily.get(id) === (family === leftFamily ? rightFamily : leftFamily)));
      // Preserve the existing sibling order as groups are brought outward.
      blocks.sort((a, b) => direction * (extent(a).min - extent(b).min));
      let edge = direction < 0 ? planar.get(left).x : planar.get(right).x;
      for (const block of blocks) {
        relocate(block, midpoint, direction, edge);
        const { min, max } = extent(block);
        if (direction < 0 && max < midpoint) edge = Math.min(edge, min);
        if (direction > 0 && min > midpoint) edge = Math.max(edge, max);
      }
    }
    for (const [parents, direction] of [[leftParents, -1], [rightParents, 1]]) {
      const block = byMember.get([...parents][0]);
      if (!block || ![...parents].every(id => byMember.get(id) === block)) continue;
      relocate(block, midpoint, direction);
    }
  }
  for (const block of locked) block.pinned = true;
  return locked;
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

// Improve collateral routes independently of the direct-ancestry anchors.
// Whole family blocks may trade places or slide within spare existing space;
// no couple, household, pinned plaque, or generation is split.
export function reduceCollateralCorridorConflicts(planar, rows, relationships) {
  const bands = new Map();
  const incident = new Map();
  for (const { type, from, to, familyId } of relationships) {
    const parent = planar.get(from), child = planar.get(to);
    if (type !== 'parent' || !parent || !child || Math.abs(parent.y - child.y) < .02) continue;
    const bandId = rowKey(parent.y) + ':' + rowKey(child.y);
    if (!bands.has(bandId)) bands.set(bandId, new Map());
    const band = bands.get(bandId);
    const key = familyId || 'parent:' + from;
    if (!band.has(key)) band.set(key, { parents: new Set(), children: new Set(), band });
    const group = band.get(key);
    group.parents.add(from);
    group.children.add(to);
    for (const id of [from, to]) {
      if (!incident.has(id)) incident.set(id, new Set());
      incident.get(id).add(group);
    }
  }
  function refresh(group) {
    const bounds = ids => {
      const xs = [...ids].map(id => planar.get(id).x);
      return { min: Math.min(...xs), max: Math.max(...xs), center: average(xs) };
    };
    group.parent = bounds(group.parents);
    group.child = bounds(group.children);
    group.min = Math.min(group.parent.min, group.child.min);
    group.max = Math.max(group.parent.max, group.child.max);
  }
  const intersects = (a, b) => [...a].some(id => b.has(id));
  function penalty(a, b) {
    const overlap = Math.min(a.max, b.max) - Math.max(a.min, b.min);
    if (overlap <= .01 || intersects(a.parents, b.parents) || intersects(a.children, b.children)) return 0;
    const parentOrder = Math.sign(a.parent.center - b.parent.center);
    const childOrder = Math.sign(a.child.center - b.child.center);
    const inversion = parentOrder && childOrder && parentOrder !== childOrder ? 8 : 0;
    // Overlapping branch spans indicate possible rail/descent intersections;
    // shorter overlaps are preferable without outweighing endpoint inversions.
    return inversion + Math.min(6, Math.log1p(overlap));
  }
  for (const band of bands.values()) for (const group of band.values()) refresh(group);

  const groupsFor = blocks => new Set(blocks.flatMap(block => block.ids
    .flatMap(id => [...(incident.get(id) || [])])));
  const extent = block => {
    const xs = block.ids.map(id => planar.get(id).x);
    return { min: Math.min(...xs), max: Math.max(...xs) };
  };
  const score = groups => {
    let total = 0;
    const counted = new Set();
    for (const group of groups) {
      for (const other of group.band.values()) {
        if (group !== other && !counted.has(other)) total += penalty(group, other);
      }
      counted.add(group);
    }
    return total;
  };
  const shift = (block, dx) => block.ids.forEach(id => { planar.get(id).x += dx; });
  function tryMoves(moves) {
    const groups = groupsFor(moves.map(([block]) => block));
    if (!groups.size) return false;
    const before = score(groups);
    if (before <= .01) return false;
    const originals = moves.flatMap(([block]) => block.ids.map(id => [id, planar.get(id).x]));
    for (const [block, dx] of moves) shift(block, dx);
    groups.forEach(refresh);
    if (score(groups) < before - .01) return true;
    originals.forEach(([id, x]) => { planar.get(id).x = x; });
    groups.forEach(refresh);
    return false;
  }

  const orderedRows = rows.map(row => row.filter(block => block.ids.length)
    .sort((a, b) => extent(a).min - extent(b).min));
  let improvements = 0;
  for (let pass = 0; pass < 2; pass++) {
    const before = improvements;
    for (const row of pass ? [...orderedRows].reverse() : orderedRows) {
      const indices = row.map((_, index) => index);
      if (pass) indices.reverse();
      for (const i of indices) {
        const a = row[i], b = row[i + 1];
        if (a.pinned) continue;
        const { min, max } = extent(a);
        if (b && !b.pinned) {
          const next = extent(b);
          if (max <= next.min && tryMoves([[a, next.max - max], [b, min - next.min]])) {
            row[i] = b;
            row[i + 1] = a;
            improvements++;
            continue;
          }
        }
        // Limit shifts to existing row space, leaving the row edges and the
        // ordinary gap between household blocks intact.
        const previous = row[i - 1];
        if (!previous || !b) continue;
        const left = Math.max(0, Math.min(FAMILY_VIEW_SPACING.EXTRA_BLOCK_GAP,
          min - extent(previous).max - FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP));
        const right = Math.max(0, Math.min(FAMILY_VIEW_SPACING.EXTRA_BLOCK_GAP,
          extent(b).min - max - FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP));
        const directions = pass ? [right, -left] : [-left, right];
        if (directions.some(dx => Math.abs(dx) > .05 && tryMoves([[a, dx]]))) improvements++;
      }
    }
    if (improvements === before) break;
  }
  return improvements;
}

// Small lateral expansions use the anchor's existing row and put each new
// couple down together, away from the anchor's marriage/ancestry corridor.
export function revealedSiblingSlots(anchorId, missing, siblingIds, relationships, proposed, current, occupied) {
  const slots = new Map();
  const anchor = anchorId && current(anchorId);
  if (!anchor || !missing.size) return slots;
  const spouses = new Map();
  for (const { type, from, to } of relationships) {
    if (type !== 'spouse') continue;
    if (!spouses.has(from)) spouses.set(from, []);
    if (!spouses.has(to)) spouses.set(to, []);
    spouses.get(from).push(to);
    spouses.get(to).push(from);
  }
  const anchorMate = (spouses.get(anchorId) || []).map(current).find(point => point && Math.abs(point.y - anchor.y) < .02);
  const siblingSet = new Set(siblingIds);
  const groupIds = new Set(siblingIds.filter(id => missing.has(id)));
  for (const siblingId of siblingSet) for (const mate of spouses.get(siblingId) || []) {
    if (missing.has(mate)) groupIds.add(mate);
  }
  const direction = anchorMate ? Math.sign(anchor.x - anchorMate.x) || 1
    : Math.sign((proposed(siblingIds.find(id => groupIds.has(id)))?.x ?? 0) - (proposed(anchorId)?.x ?? 0)) || 1;
  const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
  let edge = anchor.x + direction * gap;
  const visited = new Set();
  for (const id of groupIds) {
    if (visited.has(id)) continue;
    const group = [id];
    visited.add(id);
    for (const member of group) for (const mate of spouses.get(member) || []) {
      if (groupIds.has(mate) && !visited.has(mate)) {
        visited.add(mate);
        group.push(mate);
      }
    }
    group.sort((a, b) => (proposed(a)?.x ?? 0) - (proposed(b)?.x ?? 0) || a.localeCompare(b));
    if (direction < 0) group.reverse();
    const step = Math.max(gap, FAMILY_VIEW_SPACING.COUPLE_GAP);
    const conflicts = start => group.some((_, i) => occupied.some(point =>
      Math.abs(point.y - anchor.y) < .02 && Math.abs(point.x - (start + i * direction * step)) < gap - 1e-6));
    while (conflicts(edge)) edge += direction * gap;
    group.forEach((member, i) => {
      const point = { x: edge + i * direction * step, y: anchor.y };
      slots.set(member, point);
      occupied.push({ id: member, ...point, locked: true });
    });
    edge += direction * (step * (group.length - 1) + gap);
  }
  return slots;
}


// Experimental branch-first layout. Keep the established generation assignment,
// but re-pack visible households as units rather than fitting each new plaque
// into a previously occupied slot. Barycentric sweeps alternate directions.
export function layoutExpandedBranches(positions, people, relationships, radius, targetId, lateralLinks = [], routeScoring = null) {
  if (!positions?.size) return positions;
  const seed = new Map([...positions].map(([id, unit]) => [id, surfaceXY(unit, radius)]).filter(([,p]) => p));
  const points = new Map([...seed].map(([id,p]) => [id,{...p}]));
  const rows = new Map(), neighbors = new Map();
  const byId = new Map(people.map(p=>[p.id,p]));
  for (const [id,p] of points) {
    const key=rowKey(p.y);
    if(!rows.has(key)) rows.set(key,[]);
    rows.get(key).push(id);
    neighbors.set(id,[]);
  }
  const spouses=buildSpouseAdjacency(relationships);
  const origins=buildOriginFamilyMap(relationships);
  const siblingAdj=new Map();
  for(const {from,to} of lateralLinks){
    if(!points.has(from)||!points.has(to))continue;
    for(const [a,b] of [[from,to],[to,from]]){
      if(!siblingAdj.has(a))siblingAdj.set(a,[]);
      siblingAdj.get(a).push(b);neighbors.get(a).push(b);
    }
  }
  const siblingKeys=new Map();
  for(const id of [...siblingAdj.keys()].sort()){
    if(siblingKeys.has(id))continue;
    const stack=[id];siblingKeys.set(id,'siblings:'+id);
    while(stack.length){for(const next of siblingAdj.get(stack.pop())||[]){
      if(!siblingKeys.has(next)){siblingKeys.set(next,'siblings:'+id);stack.push(next);}
    }}
  }
  const edges=[];
  for(const link of relationships){
    if(link.type!=='parent'||!points.has(link.from)||!points.has(link.to)) continue;
    const a=points.get(link.from),b=points.get(link.to);
    if(Math.abs(a.y-b.y)<.02) continue;
    neighbors.get(link.from).push(link.to);
    neighbors.get(link.to).push(link.from);
    edges.push({a:link.from,b:link.to,family:link.familyId});
  }
  const levels=[...rows.entries()].sort((a,b)=>Number(a[0])-Number(b[0])).map(([key,ids])=>{
    const seen=new Set(), units=[];
    for(const start of [...ids].sort((a,b)=>seed.get(a).x-seed.get(b).x||String(a).localeCompare(String(b)))){
      if(seen.has(start)) continue;
      const members=[], stack=[start];seen.add(start);
      while(stack.length){
        const id=stack.pop();members.push(id);
        for(const other of spouses.get(id)||[]){
          if(!seen.has(other)&&points.has(other)&&rowKey(points.get(other).y)===key){
            seen.add(other);stack.push(other);
          }
        }
      }
      members.sort((a,b)=>seed.get(a).x-seed.get(b).x||String(a).localeCompare(String(b)));
      const anchor=[...members].sort((a,b)=>Number(!siblingKeys.has(a))-Number(!siblingKeys.has(b))||lineagePriority(byId.get(a))-lineagePriority(byId.get(b))||Number(!origins.has(a))-Number(!origins.has(b))||String(a).localeCompare(String(b)))[0];
      units.push({members,key:siblingKeys.get(anchor)||origins.get(anchor)||'unit:'+anchor});
    }
    const groups=new Map();
    for(const u of units){
      if(!groups.has(u.key)) groups.set(u.key,[]);
      groups.get(u.key).push(u);
    }
    return {y:Number(key),groups:[...groups.values()]};
  });
  const COUPLE=2.45, SIBLING=3.05, HOUSEHOLD=4.9;
  const center=ids=>average(ids.map(id=>points.get(id).x));
  const preferred=(ids,side)=>{
    const values=[];
    for(const id of ids) for(const other of neighbors.get(id)||[]){
      const p=points.get(other), a=points.get(id);
      if(side===0||Math.sign(p.y-a.y)===side) values.push(p.x);
    }
    if(!values.length) return center(ids);
    values.sort((a,b)=>a-b);
    return values.length%2?values[(values.length-1)/2]:(values[values.length/2-1]+values[values.length/2])/2;
  };
  function packRow(row,side,sort){
    const groups=row.groups.map(group=>{
      const units=group.map(u=>{
        const members=[...u.members];
        if(sort&&members.length===2&&side>0) {
          // Put each spouse toward their own visible parents.
          members.sort((a,b)=>preferred([a],side)-preferred([b],side)||coupleSexOrder(byId.get(a),byId.get(b))||u.members.indexOf(a)-u.members.indexOf(b));
        }
        return {members,width:(members.length-1)*COUPLE,desiredCenter:preferred(members,side)};
      });
      if(sort)units.sort((a,b)=>a.desiredCenter-b.desiredCenter);
      const ids=units.flatMap(u=>u.members);
      return {units,width:units.reduce((sum,u)=>sum+u.width,0)+Math.max(0,units.length-1)*SIBLING,desiredCenter:preferred(ids,side)};
    });
    groups.sort((a,b)=>a.desiredCenter-b.desiredCenter);
    const centers=packCenters(groups,HOUSEHOLD);
    groups.forEach((g,i)=>{
      let x=centers[i]-g.width/2;
      for(const u of g.units){
        for(const id of u.members){points.get(id).x=x;x+=COUPLE;}
        x+=SIBLING-COUPLE;
      }
    });
  }
  // A fast ordering objective: unrelated inter-generation edge inversions
  // dominate, then prefer short spans. Only compare edges between the same
  // two generation rows, so a shared family rail is not counted as a crossing.
  const bands=new Map();
  for(const e of edges){
    const key=rowKey(points.get(e.a).y)+'|'+rowKey(points.get(e.b).y);
    if(!bands.has(key))bands.set(key,[]);
    bands.get(key).push(e);
  }
  function score(){
    let crossings=0,span=0;
    for(const band of bands.values()){
      for(let i=0;i<band.length;i++){
        const e=band[i],a=points.get(e.a).x,b=points.get(e.b).x;
        span+=Math.abs(a-b);
        for(let j=0;j<i;j++){
          const f=band[j];
          if(e.a===f.a||e.b===f.b||(e.family&&e.family===f.family))continue;
          if((a-points.get(f.a).x)*(b-points.get(f.b).x)<-1e-5)crossings++;
        }
      }
    }
    return {crossings,span,orientation:coupleOrientationPenalty(points,people,relationships)};
  }
  let best=null,bestScore=null;
  function save(){
    const s=score();
    if(!bestScore||s.crossings<bestScore.crossings||(s.crossings===bestScore.crossings&&(s.orientation<bestScore.orientation||(s.orientation===bestScore.orientation&&s.span<bestScore.span)))){
      bestScore=s;best=new Map([...points].map(([id,p])=>[id,{...p}]));
    }
  }
  for(const row of levels)packRow(row,0,false);
  save();
  for(let pass=0;pass<6;pass++){
    const side=pass%2?1:-1;
    for(const row of side<0?levels:[...levels].reverse())packRow(row,side,true);
    save();
  }
  const anchor=targetId&&best.has(targetId)?targetId:people.find(p=>p.role==='root'&&best.has(p.id))?.id;
  const shift=anchor?seed.get(anchor).x-best.get(anchor).x:0;
  // More space between generations leaves room for branch controls and rails.
  const anchorY=anchor?seed.get(anchor).y:0;
  let finalPoints = new Map([...best].map(([id,p]) => [id,{x:p.x+shift,y:anchorY+(p.y-anchorY)*1.20}]));
  if (routeScoring && people.length <= 80) {
    finalPoints = improveRoutedHouseholdOrder(finalPoints, relationships, routeScoring.score, anchor);
  }
  const result=new Map();
  for(const [id,{x,y}] of finalPoints){
    // The tangent chart is only injective before the antipode. Fall back for
    // extremely wide views instead of wrapping people through one another.
    if(Math.hypot(x,y)>=radius*Math.PI*.90)return positions;
    result.set(id,tangentPoint(x,y,radius));
  }
  return result;
}

// Once routing and branch order are settled, use empty space to shorten
// unnecessary detours. Only translate an intact parent household in its
// own row: the focal card, sibling order, spacing and row pitch stay put.
export function compactSingleChildConnections(input, groups, relationships, assess, targetId, anchors = [], budget = 24) {
  const pinned = new Set([targetId, ...anchors]);
  const spouses = buildSpouseAdjacency(relationships);
  const rows = new Map();
  for (const [id, point] of input) {
    const key = rowKey(point.y);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(id);
  }
  const attempts = groups.flatMap(group => {
    const parents = new Set(group.parents);
    if (!parents.size || group.children.length !== 1 || [...parents].some(id => pinned.has(id)
      || !input.has(id) || [...(spouses.get(id) || [])].some(mate => !parents.has(mate) && input.has(mate)))) return [];
    const child = input.get(group.children[0]);
    const start = input.get(group.parents[0]);
    const row = rowKey(start.y);
    if (!child || child.y >= start.y - .02
      || group.parents.some(id => rowKey(input.get(id).y) !== row)) return [];
    const startSpan = Math.abs(child.x - average(group.parents.map(id => input.get(id).x)));
    return [{ group, parents, row, startSpan }];
  }).sort((a, b) => b.startSpan - a.startSpan);

  const eps = 1e-6;
  const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
  let best = input;
  let score, corridor, spent = 0;
  for (const { group, parents, row } of attempts) {
    if (spent >= budget) break;
    const xs = group.parents.map(id => best.get(id).x);
    const left = Math.min(...xs), right = Math.max(...xs);
    const prev = rows.get(row).filter(id => !parents.has(id)).map(id => best.get(id).x);
    if (prev.some(x => x >= left - eps && x <= right + eps)) continue;
    const lower = Math.min(0, Math.max(-Infinity, ...prev.filter(x => x < left)) + gap - left);
    const upper = Math.max(0, Math.min(Infinity, ...prev.filter(x => x > right)) - gap - right);
    const shift = clamp(best.get(group.children[0]).x - average(xs), lower, upper);
    // Avoid moving a whole card for a sub-pixel-looking adjustment.
    if (Math.abs(shift) < .10) continue;
    score ||= assess(best);
    corridor ||= ancestryCorridorPenalties(best, relationships, targetId);
    for (const ratio of [1, .5, .25]) {
      if (spent >= budget || Math.abs(shift * ratio) < .10) break;
      const trial = new Map(best);
      for (const id of parents) {
        const point = trial.get(id);
        trial.set(id, { ...point, x: point.x + shift * ratio });
      }
      const nextCorridor = ancestryCorridorPenalties(trial, relationships, targetId);
      if (nextCorridor.some((value, i) => value > corridor[i] + eps)) continue;
      spent++;
      const option = assess(trial);
      if (option.crossings > score.crossings || option.routing > score.routing + eps
        || option.longest > score.longest + eps || option.horizontal >= score.horizontal - eps) continue;
      best = trial;
      score = option;
      corridor = nextCorridor;
      break;
    }
  }
  return best;
}

// A whole branch can have room to move even when its parent row is packed.
// Cut only the displayed links of a single-child household; if another
// relationship still connects the two sides, leave that branch alone.
export function compactDetachedBranches(input, groups, relationships, bridges, targetId, routePlan, maxRadius) {
  const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP, eps = 1e-6;
  const rows = new Map(), neighbor = new Map([...input.keys()].map(id => [id, []]));
  for (const [id, p] of input) {
    const key = rowKey(p.y);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(id);
  }
  for (const ids of rows.values()) ids.sort((a,b) => input.get(a).x - input.get(b).x);
  for (const edge of [...relationships.filter(link => link.type === 'parent' || link.type === 'spouse'), ...bridges]) {
    if (!neighbor.has(edge.from) || !neighbor.has(edge.to)) continue;
    neighbor.get(edge.from).push([edge.to, edge]);
    neighbor.get(edge.to).push([edge.from, edge]);
  }
  const width = r => r.maxX - r.minX;
  const crossings = r => Object.values(r.crossings).flat().length;
  const priority = groups.flatMap(g => {
    if (g.children.length !== 1 || !g.parents.length || g.parents.some(id => !input.has(id))) return [];
    const child = input.get(g.children[0]);
    if (!child || g.parents.some(id => input.get(id).y <= child.y + eps)) return [];
    const span = Math.abs(child.x - average(g.parents.map(id => input.get(id).x)));
    return span > 8 * gap ? [{g, span}] : [];
  }).sort((a,b) => b.span - a.span).slice(0,4);
  if (!priority.length) return input;
  let best = input, before = routePlan(best);
  for (const {g} of priority) {
    const child = g.children[0], parents = new Set(g.parents);
    const moved = new Set([child]), queue = [child];
    for (let i=0; i<queue.length; i++) for (const [other, edge] of neighbor.get(queue[i])) {
      if (moved.has(other) || (edge.type === 'parent' && edge.to === child
        && edge.familyId === g.familyId && parents.has(edge.from))) continue;
      moved.add(other); queue.push(other);
    }
    if (g.parents.some(id => moved.has(id))) continue;
    let min = -Infinity, max = Infinity;
    for (const ids of rows.values()) for (let i=1; i<ids.length; i++) {
      const a=ids[i-1], b=ids[i], aMoves=moved.has(a), bMoves=moved.has(b);
      if (aMoves === bMoves) continue;
      const spare = Math.max(0,best.get(b).x - best.get(a).x - gap);
      if (aMoves) max = Math.min(max,spare);
      else min = Math.max(min,-spare);
    }
    const oldById = new Map(before.routes.map(r => [r.familyId,r]));
    const candidateRoute = oldById.get(g.familyId);
    if (!candidateRoute) continue;
    const dx = clamp(average(g.parents.map(id => best.get(id).x))-best.get(child).x,min,max);
    for (const ratio of [1,.5]) {
      if (Math.abs(dx * ratio) < .25) break;
      // Keep the focal card fixed in world coordinates; camera restoration
      // separately keeps the clicked branch control steady on screen.
      const zero = moved.has(targetId) ? dx * ratio : 0;
      const trial = new Map([...best].map(([id,p]) =>
        [id,{...p,x:p.x+(moved.has(id)?dx*ratio:0)-zero}]));
      if ([...trial.values()].some(p => Math.hypot(p.x,p.y) >= maxRadius)) continue;
      const corridor = ancestryCorridorPenalties(best,relationships,targetId);
      if (ancestryCorridorPenalties(trial,relationships,targetId).some((n,i)=>n>corridor[i]+eps)) continue;
      const next = routePlan(trial), match=next.routes.find(r => r.familyId === g.familyId);
      if (!match || width(match)>=width(candidateRoute)-.25 || next.routing>before.routing+eps
        || next.routes.some(r => {
          const prior=oldById.get(r.familyId);
          return !prior || crossings(r)>crossings(prior) || r.clearanceCost>prior.clearanceCost+eps
            || width(r)>width(prior)+eps;
        })) continue;
      best=trial; before=next; break;
    }
  }
  return best;
}

// Correct an inverted pair of unrelated parent households before drawing
// their rails. Both couples stay intact, and a local slide can use adjacent
// empty space without dragging the younger generation across a spouse.
export function compactCrossedParentHouseholds(input, relationships, reference, routePlan, targetId, anchors) {
  const gap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
  const epsilon = 1e-6;
  const pinned = new Set([targetId, ...anchors]);
  const spouses = buildSpouseAdjacency(relationships);
  const rows = new Map(), unitById = new Map();
  for (const [id, p] of input) {
    const key = rowKey(p.y);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(id);
  }
  const unitsByRow = new Map();
  for (const [row, ids] of rows) {
    const units = [];
    const known = new Set(ids);
    for (const id of ids) {
      if (unitById.has(id)) continue;
      const unit = [id];
      unitById.set(id, unit);
      for (const member of unit) for (const spouse of spouses.get(member) || []) {
        if (!known.has(spouse) || unitById.has(spouse)) continue;
        unit.push(spouse);
        unitById.set(spouse, unit);
      }
      units.push(unit);
    }
    unitsByRow.set(row, units);
  }

  // Preserve every established same-row sibling order, including when
  // the shared parent itself is folded away. Internal spouse offsets never move.
  const children = new Map();
  for (const {type, from, to} of reference) {
    if (type !== 'parent' || !input.has(to)) continue;
    if (!children.has(from)) children.set(from, new Set());
    children.get(from).add(to);
  }
  const siblingOrder = [...children.values()].flatMap(set => {
    const siblings = [...set];
    return siblings.flatMap((a, i) => siblings.slice(i + 1).filter(b =>
      rowKey(input.get(a).y) === rowKey(input.get(b).y)).map(b => [a, b]));
  });
  const bounds = (points, unit) => {
    const xs = unit.map(id => points.get(id).x);
    return {left:Math.min(...xs), right:Math.max(...xs)};
  };
  const left = (points, unit) => bounds(points, unit).left;
  const shift = (points, unit, dx) => {
    for (const id of unit) points.set(id, {...points.get(id), x:points.get(id).x + dx});
  };
  const x = (points, id) => points.get(id).x;
  const baseline = routePlan(input);
  const routeById = new Map(baseline.routes.map(r => [r.familyId, r]));
  const crossings = r => Object.values(r.crossings).flat().length;
  const width = r => r.maxX - r.minX;
  const summary = routes => ({
    crossings: routes.reduce((sum, r) => sum + crossings(r), 0),
    width: routes.reduce((sum, r) => sum + width(r), 0),
    longest: Math.max(0, ...routes.map(width)),
  });
  const old = summary(baseline.routes), corridor = ancestryCorridorPenalties(input, relationships, targetId);
  const getSingles = (points, routes) => routes.flatMap(r => {
    const unit = unitById.get(r.parents[0]);
    if (r.children.length !== 1 || !unit || unit.length > 4
      || !r.parents.every(id => unit.includes(id)) || unit.some(id => pinned.has(id))) return [];
    const topRow = rowKey(points.get(unit[0]).y), child = r.children[0].id;
    if (points.get(child).y >= points.get(unit[0]).y - epsilon) return [];
    return [{r, unit, child, topRow, childRow:rowKey(points.get(child).y)}];
  });
  const inversionsFor = (points, routes, isRelevant) => {
    const singles = getSingles(points, routes), inversions = [];
    for (const a of singles) for (const b of singles) {
      if (a.topRow !== b.topRow || a.childRow !== b.childRow || a.unit === b.unit
        || left(points,a.unit) >= left(points,b.unit) || x(points,a.child) <= x(points,b.child)
        || !isRelevant(a.r,b.r)) continue;
      const units = unitsByRow.get(a.topRow).slice().sort((u,v) => left(points,u) - left(points,v));
      if (units.indexOf(b.unit) - units.indexOf(a.unit) !== 1
        || left(points,b.unit) - bounds(points,a.unit).right < gap - epsilon) continue;
      inversions.push({a,b});
    }
    return inversions.sort((a,b) => width(b.a.r) + width(b.b.r) - width(a.a.r) - width(a.b.r));
  };
  const exchange = (points, a, b) => {
    const trial = new Map(points);
    shift(trial,b.unit,left(points,a.unit) - left(points,b.unit));
    shift(trial,a.unit,bounds(points,b.unit).right - bounds(points,a.unit).right);
    return trial;
  };
  const slide = (points, {unit, topRow}, ideal) => {
    if (Math.abs(ideal) < .1) return points;
    const ordered = unitsByRow.get(topRow).slice().sort((u,v) => left(points,u) - left(points,v));
    const i = ordered.indexOf(unit), dir = Math.sign(ideal);
    const neighbor = ordered[i + dir], next = ordered[i + 2 * dir];
    const outward = u => dir > 0 ? bounds(points,u).right : -bounds(points,u).left;
    const inward = u => dir > 0 ? bounds(points,u).left : -bounds(points,u).right;
    // At most one unpinned adjacent block may slide into spare room.
    const moveNeighbor = neighbor && !neighbor.some(id => pinned.has(id));
    const free = neighbor ? Math.max(0,inward(neighbor) - gap - outward(unit)) : Math.abs(ideal);
    const extra = moveNeighbor ? Math.max(0, Math.min(2 * gap,
      next ? inward(next) - gap - outward(neighbor) : 2 * gap)) : 0;
    const distance = Math.min(Math.abs(ideal), free + extra);
    if (distance < .1) return points;
    const trial = new Map(points);
    shift(trial,unit,dir * distance);
    if (distance > free + epsilon) shift(trial,neighbor,dir * (distance - free));
    return trial;
  };
  const drift = (points, {r,child}) =>
    x(points,child) - average(r.parents.map(id => x(points,id)));
  const respectsOrder = trial => !siblingOrder.some(([u,v]) =>
    (x(input,u) - x(input,v)) * (x(trial,u) - x(trial,v)) < -epsilon)
    && !ancestryCorridorPenalties(trial, relationships, targetId)
      .some((penalty,i) => penalty > corridor[i] + epsilon);
  const inversions = inversionsFor(input,baseline.routes,(a,b) => crossings(a) + crossings(b) > 0);
  let result = input, best = old, bestRouting = baseline.routing, spent = 0;
  const maxGrowth = 1.5 * gap;
  const measure = trial => {
    if (spent >= 24 || !respectsOrder(trial)) return null;
    spent++;
    return routePlan(trial);
  };
  const crossesMore = r => crossings(r) > crossings(routeById.get(r.familyId));
  const grows = r => width(r) - width(routeById.get(r.familyId));
  const accept = (trial, plan) => {
    const {routes,routing} = plan, score = summary(routes);
    if (score.crossings >= old.crossings || score.width >= old.width - .1
      || score.longest > old.longest + epsilon || routing > baseline.routing + epsilon
      || routes.some(r => crossesMore(r) || r.clearanceCost > routeById.get(r.familyId).clearanceCost + epsilon
        || grows(r) > maxGrowth + epsilon)) return false;
    if (score.crossings < best.crossings || (score.crossings === best.crossings
      && score.width < best.width - epsilon && routing <= bestRouting + epsilon)) {
      result = trial; best = score; bestRouting = routing;
    }
    return true;
  };
  for (const {a,b} of inversions.slice(0,6)) {
    const swapped = exchange(input,a,b);
    for (const trial of [
      slide(swapped,b,drift(swapped,b)*1.05), slide(swapped,a,drift(swapped,a)*.75), swapped,
      slide(swapped,a,drift(swapped,a)), slide(swapped,b,drift(swapped,b)),
    ]) {
      const plan = measure(trial);
      if (!plan || accept(trial,plan)) continue;
      if (!plan.routes.some(crossesMore) || summary(plan.routes).crossings > old.crossings) continue;
      // If the exchange transfers a crossing to the row above, resolve
      // that adjacent inversion as part of the same candidate, not as
      // a second visible move. A final bounded slide can balance the length
      // across the next two rails instead of extending just one of them.
      const [upper] = inversionsFor(trial,plan.routes,(u,v) =>
        (crossesMore(u) || crossesMore(v))
        && [u,v].some(r => r.children.some(c => a.unit.includes(c.id) || b.unit.includes(c.id))));
      if (!upper) continue;
      const paired = exchange(trial,upper.a,upper.b), pairedPlan = measure(paired);
      if (!pairedPlan || accept(paired,pairedPlan) || pairedPlan.routes.some(crossesMore)) continue;
      const expanded = getSingles(paired,pairedPlan.routes)
        .filter(r => grows(r.r) > maxGrowth + epsilon).sort((u,v) => grows(v.r) - grows(u.r))[0];
      if (!expanded) continue;
      const original = routeById.get(expanded.r.familyId);
      const before = original.children.find(c => c.id === expanded.child)?.point.x;
      if (before === undefined) continue;
      const balanced = slide(paired,expanded,(x(paired,expanded.child) - before) / 2);
      const balancedPlan = measure(balanced);
      if (balancedPlan) accept(balanced,balancedPlan);
    }
  }
  return result;
}

// Try adjacent whole-household exchanges and spouse orientation reversals
// against the actual routed lines. Shared-parent half-sibling families
// cannot be evaluated accurately by a simple parent-child inversion count.
export function improveRoutedHouseholdOrder(input, relationships, score, anchorId, budget = 48, normalize = points => points) {
  const rows = new Map(), spouses = buildSpouseAdjacency(relationships);
  for (const [id,p] of input) {
    const key=rowKey(p.y);
    if(!rows.has(key))rows.set(key,[]);
    rows.get(key).push(id);
  }
  let best = new Map([...input].map(([id,p])=>[id,{...p}]));
  let bestScore = score(best), attempts=0;
  if(bestScore===0)return best;
  const anchorX=best.get(anchorId)?.x;
  const copy=()=>new Map([...best].map(([id,p])=>[id,{...p}]));
  function consider(candidate) {
    if(attempts>=budget)return false;
    attempts++;
    candidate = normalize(candidate);
    if(anchorX!==undefined){
      const shift=anchorX-candidate.get(anchorId).x;
      for(const p of candidate.values())p.x+=shift;
    }
    const cost=score(candidate);
    if(cost>=bestScore-1e-7)return false;
    best=candidate;bestScore=cost;return true;
  }
  for(let pass=0;pass<3&&attempts<budget&&bestScore>0;pass++){
    let changed=false;
    for(const ids of rows.values()){
      if(attempts>=budget||bestScore===0)break;
      const row=new Set(ids),seen=new Set(),units=[];
      for(const id of [...ids].sort((a,b)=>best.get(a).x-best.get(b).x)){
        if(seen.has(id))continue;
        const stack=[id],members=[];seen.add(id);
        while(stack.length){
          const next=stack.pop();members.push(next);
          for(const mate of spouses.get(next)||[])if(row.has(mate)&&!seen.has(mate)){
            seen.add(mate);stack.push(mate);
          }
        }
        units.push(members.sort((a,b)=>best.get(a).x-best.get(b).x));
      }
      const bounds=u=>[Math.min(...u.map(id=>best.get(id).x)),Math.max(...u.map(id=>best.get(id).x))];
      units.sort((a,b)=>bounds(a)[0]-bounds(b)[0]);
      for(let i=0;i<units.length-1&&attempts<budget&&bestScore>0;i++){
        for(let j=i+1;j<units.length&&attempts<budget&&bestScore>0;j++){
          const a=units[i],b=units[j],[al,ar]=bounds(a),[bl,br]=bounds(b);
          if(ar>=bl)continue;
          // Exchange two complete households, shifting intervening units
          // by the width difference rather than overlapping their plaques.
          const candidate=copy();
          for(const id of b)candidate.get(id).x+=al-bl;
          for(const id of a)candidate.get(id).x+=br-ar;
          const delta=(br-bl)-(ar-al);
          for(let k=i+1;k<j;k++)for(const id of units[k])candidate.get(id).x+=delta;
          if(consider(candidate)){
            changed=true;
            units.sort((a,b)=>bounds(a)[0]-bounds(b)[0]);
            break;
          }
        }
      }
      for(const u of units){
        if(attempts>=budget||bestScore===0)break;
        if(u.length!==2)continue;
        const [a,b]=u,candidate=copy();
        [candidate.get(a).x,candidate.get(b).x]=[candidate.get(b).x,candidate.get(a).x];
        if(consider(candidate))changed=true;
      }
    }
    if(!changed)break;
  }
  return best;
}


// Siblings of a displayed spouse grow outward from that spouse, never
// across their partner. Apply this after *every* packing/reflow, including
// the original layout and small cached-slot changes. A household stays
// intact; incompatible constraints from multiple marriages/pedigree loops
// yield to the explicitly expanded branch and the current focal couple.
export function enforceOutwardSiblingOrder(input, relationships, referenceRelationships = relationships, priorities = []) {
  const known = new Set(input.keys()), rows = new Map();
  for (const [id,p] of input) {
    const key = rowKey(p.y);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(id);
  }
  const spouses = buildSpouseAdjacency(relationships);
  const parents = new Map(), children = new Map();
  for (const {type,from,to} of referenceRelationships) {
    if (type !== 'parent' || !known.has(to)) continue;
    if (!parents.has(to)) parents.set(to,new Set());
    if (!children.has(from)) children.set(from,new Set());
    parents.get(to).add(from); children.get(from).add(to);
  }
  const rank = new Map([...new Set(priorities.filter(id=>known.has(id)))].map((id,i)=>[id,i]));
  const out = new Map(input);
  for (const row of rows.values()) {
    if (row.length < 3) continue;
    const rowSet = new Set(row), units = [], unitFor = new Map();
    const sorted = [...row].sort((a,b)=>input.get(a).x-input.get(b).x);
    for (const id of sorted) {
      if (unitFor.has(id)) continue;
      const members=[id], unit={members};
      unitFor.set(id,unit);
      for(let i=0;i<members.length;i++)for(const mate of spouses.get(members[i])||[]){
        if(rowSet.has(mate)&&!unitFor.has(mate)){members.push(mate);unitFor.set(mate,unit);}
      }
      members.sort((a,b)=>input.get(a).x-input.get(b).x);
      unit.left=input.get(members[0]).x;
      unit.right=input.get(members[members.length-1]).x;
      units.push(unit);
    }
    const edges=new Map(units.map(u=>[u,new Set()]));
    const hasPath=(from,to)=>{
      const seen=new Set([from]),queue=[from];
      for(let i=0;i<queue.length;i++){
        if(queue[i]===to)return true;
        for(const next of edges.get(queue[i]))if(!seen.has(next)){seen.add(next);queue.push(next);}
      }
      return false;
    };
    const owners=[...sorted].sort((a,b)=>(rank.get(a)??Infinity)-(rank.get(b)??Infinity)||sorted.indexOf(a)-sorted.indexOf(b));
    const acceptedOwners=[];
    for(const id of owners){
      const u=unitFor.get(id), x=input.get(id).x;
      const mates=[...(spouses.get(id)||[])].filter(mate=>rowSet.has(mate));
      if(!mates.length)continue;
      const left=mates.some(mate=>input.get(mate).x<x-1e-6);
      const right=mates.some(mate=>input.get(mate).x>x+1e-6);
      // A person between multiple partners has no single outward side.
      if(left===right)continue;
      const siblings=new Set();
      for(const p of parents.get(id)||[])for(const sibling of children.get(p)||[]){
        if(sibling!==id&&rowSet.has(sibling)&&unitFor.get(sibling)!==u)siblings.add(unitFor.get(sibling));
      }
      if(!siblings.size)continue;
      let accepted=false;
      for(const siblingUnit of siblings){
        const from=left?u:siblingUnit,to=left?siblingUnit:u;
        if(hasPath(to,from))continue;
        edges.get(from).add(to);accepted=true;
      }
      if(accepted)acceptedOwners.push(id);
    }
    if(!acceptedOwners.length)continue;
    // Stable topological sort: keep existing household order wherever it
    // satisfies the constraints; never split a couple to satisfy a sibling.
    const indegree=new Map(units.map(u=>[u,0]));
    for(const targets of edges.values())for(const u of targets)indegree.set(u,indegree.get(u)+1);
    const remaining=new Set(units), ordered=[];
    while(remaining.size){
      const next=units.find(u=>remaining.has(u)&&indegree.get(u)===0);
      if(!next)break;
      remaining.delete(next);ordered.push(next);
      for(const u of edges.get(next))indegree.set(u,indegree.get(u)-1);
    }
    if(ordered.length!==units.length||ordered.every((u,i)=>u===units[i]))continue;
    const gaps=units.slice(1).map((u,i)=>Math.max(FAMILY_VIEW_SPACING.MIN_PERSON_GAP,u.left-units[i].right));
    let cursor=units[0].left;
    const nextX=new Map();
    for(const [i,u] of ordered.entries()){
      for(const id of u.members)nextX.set(id,cursor+input.get(id).x-u.left);
      cursor+=u.right-u.left+(gaps[i]||0);
    }
    // Preserve the explicit branch anchor's position on the globe.
    const anchor=owners.find(id=>rank.has(id))||acceptedOwners[0];
    const shift=input.get(anchor).x-nextX.get(anchor);
    for(const [id,x] of nextX)out.set(id,{...input.get(id),x:x+shift});
  }
  return out;
}

function coupleSexOrder(a,b) {
  const x=String(a?.sex||'').toUpperCase(),y=String(b?.sex||'').toUpperCase();
  return x==='M'&&y==='F'?-1:x==='F'&&y==='M'?1:0;
}
export function coupleOrientationPenalty(points,people,relationships) {
  const byId=new Map(people.map(p=>[p.id,p]));
  let penalty=0;
  for(const {type,from,to} of relationships){
    if(type!=='spouse')continue;
    const a=points.get(from),b=points.get(to),order=coupleSexOrder(byId.get(from),byId.get(to));
    if(a&&b&&Math.abs(a.y-b.y)<.02&&order&&(a.x-b.x)*order<0)penalty++;
  }
  return penalty;
}
// Prefer conventional orientation only when actual routed geometry is no worse.
export function preferCoupleOrientation(input,people,relationships,score,normalize=p=>p,budget=48) {
  const byId=new Map(people.map(p=>[p.id,p])),spouses=buildSpouseAdjacency(relationships);
  let best=input,bestScore=score(best),attempts=0;
  for(const {type,from,to} of relationships){
    if(type!=='spouse'||attempts>=budget||spouses.get(from)?.size!==1||spouses.get(to)?.size!==1)continue;
    const a=best.get(from),b=best.get(to),order=coupleSexOrder(byId.get(from),byId.get(to));
    if(!a||!b||!order||Math.abs(a.y-b.y)>.02||(a.x-b.x)*order>=0)continue;
    attempts++;
    const trial=new Map([...best].map(([id,p])=>[id,{...p}]));
    [trial.get(from).x,trial.get(to).x]=[b.x,a.x];
    const candidate=normalize(trial),cost=score(candidate);
    if(cost<=bestScore+1e-7&&coupleOrientationPenalty(candidate,people,relationships)<coupleOrientationPenalty(best,people,relationships)){
      best=candidate;bestScore=cost;
    }
  }
  return best;
}

// Children of two unions that share a parent need two adjacent lanes, not
// alternating cards beneath the same parent. Keep each child's partner unit
// intact, keep full siblings in their existing order, and only repack the
// affected slots. Unrelated couples keep their relative order.
export function separateSharedParentChildRows(input, groups, relationships, anchors = [], assess = null) {
  const byParent = new Map(), spouses = buildSpouseAdjacency(relationships);
  const pinned = new Set(anchors.filter(Boolean));
  const childGroups = groups.filter(g=>g.parents.length===2 && g.children.length && g.parents.every(id=>input.has(id)));
  for (const group of childGroups) for (const parent of group.parents) {
    if (!byParent.has(parent)) byParent.set(parent,[]);
    byParent.get(parent).push(group);
  }
  let best = input, attempts = 0;
  const minGap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
  for (const [parent, siblings] of byParent) {
    if (siblings.length < 2 || siblings.length > 5) continue;
    const p = best.get(parent), owner = new Map();
    let valid = true, childRow;
    const orderedGroups = [...siblings].sort((a,b) =>
      best.get(a.parents.find(id=>id!==parent)).x-best.get(b.parents.find(id=>id!==parent)).x);
    for (const [i, g] of orderedGroups.entries()) {
      if (g.parents.some(id=>rowKey(best.get(id).y)!==rowKey(p.y))) valid=false;
      for (const id of g.children) {
        const child = best.get(id);
        if (!child || child.y>=p.y-.05 || owner.has(id)) { valid=false; continue; }
        const row = rowKey(child.y);
        childRow ??= row;
        if (row !== childRow) valid=false;
        owner.set(id,i);
      }
    }
    if (!valid) continue;
    const row = [...best].filter(([,p])=>rowKey(p.y)===childRow).sort((a,b)=>a[1].x-b[1].x);
    const known = new Set(row.map(([id])=>id)), seen = new Set(), units=[];
    for (const [id] of row) {
      if (seen.has(id)) continue;
      const ids=[id]; seen.add(id);
      for (const member of ids) for (const mate of spouses.get(member)||[]) {
        if (known.has(mate)&&!seen.has(mate)) { seen.add(mate);ids.push(mate); }
      }
      const orders=[...new Set(ids.filter(id=>owner.has(id)).map(id=>owner.get(id)))];
      if (orders.length>1) valid=false;
      units.push({ids,order:orders[0],left:Math.min(...ids.map(id=>best.get(id).x)),right:Math.max(...ids.map(id=>best.get(id).x))});
    }
    if (!valid) continue;
    const sortable=units.filter(u=>u.order!==undefined), arranged=[...sortable].sort((a,b)=>a.order-b.order);
    if (sortable.every((u,i)=>u===arranged[i])||sortable.some(u=>u.ids.some(id=>pinned.has(id)))) continue;
    const start=units.indexOf(sortable[0]), end=units.indexOf(sortable.at(-1));
    const band=units.slice(start,end+1);
    if (band.some(u=>u.ids.some(id=>pinned.has(id)))) continue;
    const gaps=band.slice(1).map((u,i)=>u.left-band[i].right);
    if (gaps.some(g=>g<minGap-1e-5)) continue; // Preserve existing packed-person spacing.
    let x=band[0].left, slot=0;
    const trial = new Map(best);
    for (const [i,current] of band.entries()) {
      const unit=current.order===undefined?current:arranged[slot++];
      for(const id of unit.ids){const p=best.get(id);trial.set(id,{...p,x:p.x+x-unit.left});}
      x+=unit.right-unit.left+(gaps[i]||0);
    }
    if (!assess || (attempts++<5 && assess(best,trial,orderedGroups))) best=trial;
  }
  return best;
}
