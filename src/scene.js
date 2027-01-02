import { familyDisplayIndex, familyPartnerOptions, hasMultipleFamilyOptions, projectFamilyDisplay, visibleHouseholdParentLinks } from './family-display.js';
export * from './scene-core.js';

import { layoutSample, LAYOUT_GAPS } from './layout.js';
import { incrementalFamilyLayout } from './incremental-layout.js';
import { planFoldedSiblingRails } from './sibling-rail-routing.js';
import { spreadFamilyLayout, layoutExpandedBranches, revealedParentSlots, FAMILY_VIEW_SPACING, revealedSiblingSlots, enforceOutwardSiblingOrder, improveRoutedHouseholdOrder, preferCoupleOrientation, preserveAncestorCorridors, ancestryCorridorPenalties, compactSingleChildConnections, compactDetachedBranches, compactCrossedParentHouseholds, separateSharedParentChildRows } from './layout-spacing.js';
import { projectSpherePoint, rotatePoint, tangentPoint, yawPitchToFront } from './geometry.js';
import { solveFocusedZoomAnchor } from './zoom-anchor.js';
import {
  DEFAULT_VISIBLE_PEOPLE,
  birthEdgeKey, directAncestryTrace,
  branchControlFamilies,
  branchControlRadius,
  branchControlHit,
  branchControlClearance,
  descendantFamilyIds,
  lineageWindowIds,
  parentBranchControls,
  displayedOriginFilter,
  idsAfterAncestorFolds,
  siblingBranchView,
  siblingControlsForVisible,
  collapseSiblingChoices,
  connectedBranchView,
  drawableComponentIds,
  visibleIdsForExpandedFamilies,
} from './tree-view.js';
import {
  GlobeScene as CoreGlobeScene,
  buildRelationshipGroups,
  planFamilyRoutes,
  planDisplayedFamilyRoutes,
  renderedRouteLayoutScore,
  familyRouteParts,
  RELATIONSHIP_COLORS,
  relationshipLineMetrics,
} from './scene-core.js';

const ROUTE_WORKER_THRESHOLD = 450;
const DENSITY_WARNING_COUNT = 110;
const DENSITY_SEVERE_COUNT = 180;

function setDirectAncestryCue(button, label, leads) {
  if (leads) button.dataset.directAncestry = 'true';
  else delete button.dataset.directAncestry;
  const title = leads ? label + ' (leads to direct ancestry)' : label;
  if (button.title !== title) {
    button.title = title;
    button.setAttribute('aria-label', title);
  }
}

// Test actual rendered strokes, not an enlarged rectangle around another
// person. A line that serves only this person may still meet their own arrow.
export function clearsFamilyRails(point, radius, rails = [], personId) {
  return !rails.some(({a,b,halfWidth,soleChildId}) => {
    if (personId && soleChildId === personId) return false;
    const clearance = radius + halfWidth + 1;
    if (point.x < Math.min(a.x,b.x)-clearance || point.x > Math.max(a.x,b.x)+clearance ||
        point.y < Math.min(a.y,b.y)-clearance || point.y > Math.max(a.y,b.y)+clearance) return false;
    const dx=b.x-a.x, dy=b.y-a.y;
    const t=Math.max(0, Math.min(1, ((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy || 1)));
    return (point.x-a.x-t*dx)**2+(point.y-a.y-t*dy)**2 < clearance**2;
  });
}

// Small folds keep existing slots; a full layout is worth the movement when
// a substantial number of plaques have changed since the last compact layout.
function needsBranchReflow(packedIds, visibleIds, pointForId) {
  if (!packedIds?.size) return true;
  let changes = 0;
  const removed = new Set();
  for (const id of packedIds) if (!visibleIds.has(id)) { changes++; removed.add(id); }
  for (const id of visibleIds) if (!packedIds.has(id)) changes++;
  if (changes >= 10 || (changes >= 4 && changes * 4 >= packedIds.size && packedIds.size >= 20)) return true;
  if (!removed.size || packedIds.size < 20) return false;
  // A small but unusually wide interior hole is enough to justify repacking.
  const rows = new Map();
  for (const id of packedIds) {
    const point = pointForId(id);
    if (!point) continue;
    const row = Math.round(point.y * 100);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push({ x: point.x, removed: removed.has(id) });
  }
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    let previous = null, hole = false;
    for (const cell of row) {
      if (cell.removed) { hole = true; continue; }
      if (hole && previous && cell.x - previous.x > FAMILY_VIEW_SPACING.FAMILY_BLOCK_GAP * 2.5) return true;
      previous = cell;
      hole = false;
    }
  }
  return false;
}

export class GlobeScene extends CoreGlobeScene {
  constructor(...args) {
    super(...args);
    this.routeWorker = null;
    this.fullPeople = [];
    this.fullRelationships = [];
    this.visibleIds = new Set();
    this.baseVisibleIds = new Set();
    this.expandedFamilyIds = new Set();
    this.familyChoices = new Map();
    this.familyButtons = new Map();
    this.revealedParentIds = new Set();
    this.openedAncestorIds = new Set();
    this.closedAncestorIds = new Set();
    this.siblingChoices = new Map();
    this.activeFamilySide = null;
    this.visitedFamilySides = new Set();
    this.lastAncestorToggleId = null;
    this.siblingButtons = new Map();
    this.siblingBranchFamilies = [];
    this.lateralLayoutLinks = [];
    this.siblingBridgeLinks = [];
    this.branchFamilies = [];
    this.parentBranchFamilies = [];
    this.branchControlAreas = [];
    this.ancestorButtons = new Map();
    this.branchLayout = new Map();
    this.packedBranchIds = new Set();
    this.viewTargetId = null;
    this.lastDensityCount = null;
    this.lineageHighlight = null;
    this.relationshipView = null;
    this.installTreeViewControls();
  }

  setFamily(people, relationships = [], initialPersonId = null, savedView = null) {
    this.fullPeople = people;
    this.fullRelationships = relationships;
    this.households = familyDisplayIndex(people, relationships);
    this.familyNames = new Map(people.map(p=>[p.id,p.name]));
    this.familyChoices = new Map();
    this.homeId = people.find(person => person.role === 'root')?.id || people[0]?.id || null;
    this.directTrace = directAncestryTrace(people.find(person => person.role === 'root')?.id, people, relationships);
    this.viewTargetId = initialPersonId && people.some(person => person.id === initialPersonId) ? initialPersonId : this.homeId;
    this.expandedFamilyIds.clear();
    this.revealedParentIds.clear();
    this.openedAncestorIds.clear();
    this.closedAncestorIds.clear();
    this.siblingChoices?.clear();
    this.resetFamilySide();
    this.branchLayout = new Map();
    this.packedBranchIds = new Set();
    this.baseVisibleIds = lineageWindowIds(
      this.viewTargetId,
      this.fullPeople,
      this.fullRelationships,
      DEFAULT_VISIBLE_PEOPLE,
    );
    if (savedView) {
      this.expandedFamilyIds = new Set(savedView.expandedFamilyIds);
      for (const [personId, familyIds, allChildren] of savedView.familyChoices || []) {
        const allowed = this.households.byParent.get(personId);
        if (allowed) this.familyChoices.set(personId,{familyIds:new Set(familyIds.filter(id=>allowed.some(f=>f.id===id))),allChildren});
      }
      this.revealedParentIds = new Set(savedView.revealedParentIds);
      this.openedAncestorIds = new Set(savedView.openedAncestorIds);
      this.closedAncestorIds = new Set(savedView.closedAncestorIds);
      this.siblingChoices = new Map(savedView.siblingChoices);
      this.activeFamilySide = savedView.activeFamilySide;
      this.visitedFamilySides = new Set(savedView.visitedFamilySides);
      this.focusedId = savedView.focusedId;
    }
    this.applyWindowView({ keepFocused: Boolean(savedView) });
    if (savedView?.camera && savedView.focusedId === this.focusedId) {
      this.yaw = this.targetYaw = savedView.camera.yaw;
      this.pitch = this.targetPitch = savedView.camera.pitch;
      this.cameraGap = this.targetCameraGap = savedView.camera.gap;
      this.setLineageHighlight(this.focusedId);
    } else if (savedView && this.focusedId) {
      // An altered tree may no longer show the saved focus. Start at the
      // visible fallback instead of restoring a camera aimed at empty space.
      this.focus(this.focusedId, { resetZoom: true });
    }
  }

  draw() {
    super.draw();
    this.onTreeViewDraw?.();
  }

  captureBrowserView() {
    if (!this.viewTargetId || this.relationshipView) return null;
    return {
      viewTargetId: this.viewTargetId,
      focusedId: this.focusedId,
      expandedFamilyIds: [...this.expandedFamilyIds],
      familyChoices: [...this.familyChoices].map(([id,c]) => [id,[...c.familyIds],c.allChildren]),
      revealedParentIds: [...this.revealedParentIds],
      openedAncestorIds: [...this.openedAncestorIds],
      closedAncestorIds: [...this.closedAncestorIds],
      siblingChoices: [...this.siblingChoices],
      activeFamilySide: this.activeFamilySide,
      visitedFamilySides: [...this.visitedFamilySides],
      camera: { yaw: this.yaw, pitch: this.pitch, gap: this.cameraGap },
    };
  }

  setVisibleFamily(people, relationships = [], restoreLayout = false, ancestorAnchorId = null, siblingAnchorId = null, interactionAnchorId = null) {
    // The rendering boundary enforces one connected component, even if a
    // caller supplies detached households or switches layouts directly.
    const anchor = this.relationshipPath
      ? this.relationshipPath.path[Math.floor(this.relationshipPath.path.length / 2)]
      : this.viewTargetId;
    const connected = drawableComponentIds(people.map(person => person.id), relationships,
      this.siblingBridgeLinks || [], anchor);
    people = people.filter(person => connected.has(person.id));
    relationships = relationships.filter(link => connected.has(link.from) && connected.has(link.to));
    this.siblingBridgeLinks = (this.siblingBridgeLinks || []).filter(link => connected.has(link.from) && connected.has(link.to));
    this.lateralLayoutLinks = this.siblingBridgeLinks;
    this.clearHover();
    this.routeWorker?.terminate();
    this.routeWorker = null;

    const previousVisibleIds = this.visibleIds;
    const previousPositions = this.positions;
    const placed = new Map();
    const cachedPoint = id => {
      if (!placed.has(id)) placed.set(id, this.surfaceXY(this.branchLayout.get(id)));
      return placed.get(id);
    };
    // A reopened edge can join two cards previously laid out in separate
    // components. Do not reuse those slots if they imply the wrong generation.
    const edgeKey = ({type, from, to}) => `${type}|${from}|${to}`;
    const previousEdges = new Set((this.relationships || []).map(edgeKey));
    const reconnectsMisplacedCards = !restoreLayout && relationships.some(link => {
      if (link.type !== 'parent' && link.type !== 'spouse') return false;
      if (previousEdges.has(edgeKey(link))) return false;
      const a = cachedPoint(link.from), b = cachedPoint(link.to);
      return a && b && (link.type === 'parent' ? a.y <= b.y + .05 : Math.abs(a.y - b.y) > .05);
    });
    this.people = people;
    this.relationships = relationships;
    this.shownParentEdges = new Set();
    this.shownDirectEdges = new Set();
    for (const link of relationships) if (link.type === 'parent') {
      const key = birthEdgeKey(link);
      this.shownParentEdges.add(key);
      if (this.directTrace?.isDirectEdge(link)) this.shownDirectEdges.add(key);
    }
    this.visibleIds = new Set(people.map(person => person.id));
    if (!this.homeId) this.homeId = people.find(person => person.role === 'root')?.id || people[0]?.id || null;
    const missing = people.filter(({id}) => !this.branchLayout.has(id)).map(({id}) => id);
    const addsParentHousehold = ancestorAnchorId && missing.length > 0 && missing.length <= 2
      && previousVisibleIds?.size + missing.length === this.visibleIds.size
      && [...previousVisibleIds].every(id => this.visibleIds.has(id))
      && missing.every(id => relationships.some(link => link.type === 'parent'
        && link.from === id && link.to === ancestorAnchorId));
    const smallSiblingChange = siblingAnchorId && previousVisibleIds
      && [...previousVisibleIds].filter(id => !this.visibleIds.has(id)).length
        + people.filter(person => !previousVisibleIds.has(person.id)).length <= 5;
    const experimental = !this.relationshipPath;
    const visibleChanged = !previousVisibleIds || previousVisibleIds.size !== this.visibleIds.size || [...this.visibleIds].some(id=>!previousVisibleIds.has(id));
    const topologyChanged = relationships.some(link=>!previousEdges.has(edgeKey(link))) || previousEdges.size !== new Set(relationships.map(edgeKey)).size;
    const reflow = this.branchLayout.size === 0 || reconnectsMisplacedCards || (experimental && !restoreLayout && (visibleChanged || topologyChanged)) || (!restoreLayout && !addsParentHousehold && !smallSiblingChange && needsBranchReflow(
      this.packedBranchIds, this.visibleIds, id => this.surfaceXY(this.branchLayout.get(id)),
    ));
    const ancestorArrowIds = this.parentBranchFamilies.map(control => control.personId);
    let selectedRoutes = null;
    let compactFallback = null;
    const incremental = Boolean(interactionAnchorId && !this.relationshipPath &&
      !restoreLayout && previousPositions?.has(interactionAnchorId));
    if (incremental) {
      const old = new Map([...previousPositions].map(([id,p])=>[id,this.surfaceXY(p)]));
      const cache = new Map([...this.branchLayout].map(([id,p])=>[id,this.surfaceXY(p)]));
      // Only a seed for newly revealed relatives; never replace existing coordinates.
      const seed = people.some(p=>!old.has(p.id))
        ? layoutSample(people,this.radius,relationships,this.lateralLayoutLinks,this.fullRelationships)
        : new Map(people.map(p=>[p.id,previousPositions.get(p.id)]));
      const proposed = new Map([...seed].map(([id,p])=>[id,this.surfaceXY(p)]));
      const oldPitches = relationships.filter(l=>l.type==='parent'&&old.has(l.from)&&old.has(l.to))
        .map(l=>old.get(l.from).y-old.get(l.to).y).filter(y=>y>3&&y<5).sort((a,b)=>a-b);
      const pitch = oldPitches[Math.floor(oldPitches.length/2)] ?? LAYOUT_GAPS.GENERATION_GAP*1.20;
      const placed = incrementalFamilyLayout(old,cache,proposed,relationships,this.siblingBridgeLinks,
        interactionAnchorId,siblingAnchorId,FAMILY_VIEW_SPACING.MIN_PERSON_GAP,pitch);
      for(const [id,point] of placed){
        const prior=old.get(id);
        if(prior&&Math.abs(prior.x-point.x)<1e-8&&Math.abs(prior.y-point.y)<1e-8){
          this.branchLayout.set(id,previousPositions.get(id));
        }else this.branchLayout.set(id,tangentPoint(point.x,point.y,this.radius));
      }
      this.packedBranchIds = new Set(this.visibleIds);
    } else if (reflow || missing.length) {
      const base = layoutSample(people, this.radius, relationships, this.lateralLayoutLinks, this.fullRelationships);
      // Keep alternate route planning bounded and off the worker-size path.
      let scoring;
      if (reflow && !this.relationshipPath && people.length <= 350) {
        const { familyGroups } = buildRelationshipGroups(relationships, this.visibleIds, people);
        const plans = new WeakMap();
        scoring = {
          score: points => {
            // Compare the same surface coordinates the renderer and route worker use.
            // Near ties can choose different crossings after sphere projection.
            const routes = planFamilyRoutes(familyGroups, id => {
              const p = points.get(id);
              return p ? this.surfaceXY(tangentPoint(p.x, p.y, this.radius)) : null;
            }, ancestorArrowIds, [...this.visibleIds]);
            plans.set(points, routes);
            return renderedRouteLayoutScore(routes);
          },
          select(points) { selectedRoutes = plans.get(points); },
        };
      }
      let proposed = spreadFamilyLayout(base, people, relationships, this.radius,
        this.fullRelationships, this.viewTargetId, scoring);
      if (experimental && reflow) {
        if (people.length <= 80) {
          compactFallback = spreadFamilyLayout(base, people, relationships, this.radius, this.fullRelationships, this.viewTargetId);
        }
        const candidate = layoutExpandedBranches(proposed, people, relationships, this.radius, this.viewTargetId, this.siblingBridgeLinks, scoring);
        if (people.length <= 350 && candidate !== proposed) {
          const { familyGroups } = buildRelationshipGroups(relationships, this.visibleIds, people);
          const routesFor = positions => planFamilyRoutes(familyGroups, id=>this.surfaceXY(positions.get(id)), ancestorArrowIds, [...this.visibleIds]);
          const crossings = renderedRouteLayoutScore;
          const originalRoutes = selectedRoutes || routesFor(proposed);
          const candidateRoutes = routesFor(candidate);
          // Prefer the more spacious household layout only when it does not
          // introduce more actual unrelated crossings than the established one.
          if (crossings(candidateRoutes) <= crossings(originalRoutes)) {
            proposed = candidate; selectedRoutes = candidateRoutes;
          } else selectedRoutes = originalRoutes;
        } else if (candidate !== proposed) {
          proposed = candidate; selectedRoutes = null;
        }
      }
      if (reflow) {
        this.branchLayout = proposed;
        this.packedBranchIds = new Set(this.visibleIds);
      } else {
        // Tiny changes reuse saved slots. Choose a fresh slot only for newly
        // visible plaques, fitting a newly revealed parent couple together.
        const occupied = [...this.branchLayout].map(([id, point]) => ({
          id, ...this.surfaceXY(point), locked: !this.packedBranchIds.has(id),
        }));
        const minGap = FAMILY_VIEW_SPACING.MIN_PERSON_GAP;
        const parentSlots = revealedParentSlots(ancestorAnchorId, new Set(missing), relationships,
          id => this.surfaceXY(proposed.get(id)), id => this.surfaceXY(this.branchLayout.get(id)), occupied, this.fullRelationships);
        for (const [id, point] of parentSlots) {
          this.branchLayout.set(id, tangentPoint(point.x, point.y, this.radius));
          const slot = occupied.find(existing => existing.id === id);
          if (slot) Object.assign(slot, point);
          else occupied.push({ id, ...point });
        }
        const siblingSlots = revealedSiblingSlots(siblingAnchorId, new Set(missing),
          this.lateralSiblingIds?.get(siblingAnchorId) || [], relationships,
          id => this.surfaceXY(proposed.get(id)), id => this.surfaceXY(this.branchLayout.get(id)), occupied);
        for (const [id, point] of siblingSlots) this.branchLayout.set(id, tangentPoint(point.x, point.y, this.radius));
        for (const id of missing) {
          if (parentSlots.has(id) || siblingSlots.has(id)) continue;
          const point = this.surfaceXY(proposed.get(id));
          if (!point) continue;
          const offsets = [];
          for (const link of relationships) {
            const neighbor = link.from === id ? link.to : link.to === id ? link.from : null;
            if (!neighbor || !this.visibleIds.has(neighbor)) continue;
            const current = this.surfaceXY(this.branchLayout.get(neighbor));
            const planned = this.surfaceXY(proposed.get(neighbor));
            if (current && planned) offsets.push(current.x - planned.x);
          }
          // Attach new cards near their already-visible relatives, not the
          // unanchored positions from the hypothetical full reflow.
          offsets.sort((a, b) => a - b);
          const x = point.x + (offsets[Math.floor(offsets.length / 2)] ?? 0), y = point.y;
          const conflicts = candidate => occupied.some(p => Math.abs(p.y - y) < minGap * 0.8 && Math.abs(p.x - candidate) < minGap - 1e-6);
          let nextX = x;
          for (let step = 1; conflicts(nextX) && step <= occupied.length + 1; step++) {
            const left = x - step * minGap, right = x + step * minGap;
            nextX = conflicts(left) ? right : left;
          }
          this.branchLayout.set(id, tangentPoint(nextX, y, this.radius));
          occupied.push({x: nextX, y});
        }
      }
    }
    // Packing and cached-slot reuse must both obey outward sibling order.
    // Recalculate relationship routes whenever the final positions change.
    if (!this.relationshipPath && !incremental) {
      const planar = new Map(people.map(({id}) => [id, this.surfaceXY(this.branchLayout.get(id))]).filter(([,point])=>point));
      const explicit = [...(this.siblingChoices || new Map())].filter(([,open])=>open).map(([id])=>id).reverse();
      const priorities = [siblingAnchorId, ...explicit, this.activeFamilySide, this.viewTargetId];
      const normalize = points => preserveAncestorCorridors(
        enforceOutwardSiblingOrder(points, relationships, this.fullRelationships, priorities),
        relationships, this.viewTargetId,
      );
      let ordered = normalize(planar);
      // The outward rule can move a previously optimized family across
      // another corridor. Optimize the FINAL positions, with outward order
      // applied to every trial, so the two layout rules work together.
      if (people.length <= 80 && (reflow || visibleChanged || topologyChanged)) {
        const { familyGroups } = buildRelationshipGroups(relationships, this.visibleIds, people);
        const assess = points => {
          const routes = planFamilyRoutes(familyGroups, id => {
            const point = points.get(id);
            return point ? this.surfaceXY(tangentPoint(point.x, point.y, this.radius)) : null;
          }, ancestorArrowIds, [...this.visibleIds]);
          const crossings = routes.reduce((sum, route) => (
            sum + Object.values(route.crossings).reduce((count, intersections) => count + intersections.length, 0)
          ), 0);
          const spans = routes.map(route => route.maxX - route.minX);
          return {crossings, routing: renderedRouteLayoutScore(routes),
            horizontal: spans.reduce((sum, span) => sum + span, 0), longest: Math.max(0, ...spans)};
        };
        const score = points => {
          const {crossings, routing} = assess(points);
          return crossings * 1000000 + routing;
        };
        ordered = improveRoutedHouseholdOrder(ordered, relationships, score,
          siblingAnchorId || ancestorAnchorId || this.viewTargetId, 64, normalize);
        ordered = preferCoupleOrientation(ordered, people, relationships, score, normalize);
        if (compactFallback) {
          const compact = enforceOutwardSiblingOrder(new Map([...compactFallback].map(([id, point]) => [id, this.surfaceXY(point)])),
            relationships, this.fullRelationships, priorities);
          let selected = assess(ordered);
          let penalties = ancestryCorridorPenalties(ordered, relationships, this.viewTargetId);
          for (const pairIndex of [null, ...penalties.slice(0, 8).map((_, index) => index)]) {
            for (const carryAncestry of [false, true]) {
              const option = preserveAncestorCorridors(compact, relationships, this.viewTargetId, carryAncestry, pairIndex);
              const candidate = assess(option);
              const trial = ancestryCorridorPenalties(option, relationships, this.viewTargetId);
              const firstDifference = trial.findIndex((value,index) => Math.abs(value - penalties[index]) > 1e-6);
              const corridorOrder = firstDifference < 0 ? 0 : trial[firstDifference] - penalties[firstDifference];
              if (candidate.crossings < selected.crossings || (candidate.crossings === selected.crossings
                && (corridorOrder < 0 || (corridorOrder === 0 && candidate.routing < selected.routing)))) {
                ordered = option;
                selected = candidate;
                penalties = trial;
              }
            }
          }
        }
        ordered = compactSingleChildConnections(ordered, familyGroups, relationships, assess, this.viewTargetId,
          [this.focusedId, ancestorAnchorId, siblingAnchorId], 24);
      }
      if (reflow && people.length <= 140) {
        const { familyGroups } = buildRelationshipGroups(relationships, this.visibleIds, people);
        const routePlan = points => {
          const routes = planFamilyRoutes(familyGroups, id => {
            const point = points.get(id);
            return point ? this.surfaceXY(tangentPoint(point.x,point.y,this.radius)) : null;
          }, ancestorArrowIds, [...this.visibleIds]);
          return {routes,routing:renderedRouteLayoutScore(routes)};
        };
        if (people.length > 80) ordered = compactCrossedParentHouseholds(ordered, relationships, this.fullRelationships,
          routePlan, this.viewTargetId, [this.focusedId, ancestorAnchorId, siblingAnchorId, ...explicit]);
        ordered = compactDetachedBranches(ordered, familyGroups, relationships, this.siblingBridgeLinks,
          this.viewTargetId, routePlan, this.radius * Math.PI * .9);
      }
      if (people.length <= 220) {
        const { familyGroups } = buildRelationshipGroups(relationships,this.visibleIds,people);
        const plan = points => planDisplayedFamilyRoutes(familyGroups,id=>points.get(id),ancestorArrowIds,[...this.visibleIds]);
        ordered = separateSharedParentChildRows(ordered,familyGroups,relationships,
          [siblingAnchorId,ancestorAnchorId,this.viewTargetId,this.focusedId],(before,after,households)=>{
            const ids=new Set(households.map(g=>g.familyId));
            const score = routes => routes.reduce((v,r)=>v+Object.values(r.crossings).flat().length,0);
            const old=plan(before), next=plan(after);
            const distinctBefore=old.filter(r=>ids.has(r.familyId));
            const distinctAfter=next.filter(r=>ids.has(r.familyId));
            const between=(v,a,b)=>v>Math.min(a,b)+1e-6 && v<Math.max(a,b)-1e-6;
            const parts = r => familyRouteParts(r).map(({points:[[x1,y1],[x2,y2]]})=>({x1,y1,x2,y2,
              horizontal:Math.abs(y1-y2)<1e-6}));
            const familyIntersections = routes => routes.reduce((n,r,i)=>n+routes.slice(i+1).reduce((sum,q)=>
              sum+parts(r).reduce((s,a)=>s+parts(q).filter(b=>{
                if(a.horizontal===b.horizontal)return false;
                const h=a.horizontal?a:b,v=a.horizontal?b:a;
                return between(v.x1,h.x1,h.x2) && between(h.y1,v.y1,v.y2);
              }).length,0),0),0);
            const oldPair=familyIntersections(distinctBefore),newPair=familyIntersections(distinctAfter);
            const width=routes=>routes.reduce((total,r)=>total+r.maxX-r.minX,0);
            const corridors=ancestryCorridorPenalties(before,relationships,this.viewTargetId);
            if (ancestryCorridorPenalties(after,relationships,this.viewTargetId).some((n,i)=>n>corridors[i]+1e-6)) return false;
            return score(next)<=score(old) && (newPair<oldPair ||
              (newPair===oldPair && width(distinctAfter)<width(distinctBefore)-.2));
          });
      }
      for (const [id, point] of ordered) {
        const previous=planar.get(id);
        if (Math.abs(point.x-previous.x)<1e-7 && Math.abs(point.y-previous.y)<1e-7) continue;
        this.branchLayout.set(id,tangentPoint(point.x,point.y,this.radius));
        selectedRoutes=null;
      }
    }
    this.positions = new Map(people.map(({id}) => [id, this.branchLayout.get(id)]).filter(([, point]) => point));

    const token = ++this.relationshipPlanToken;
    const knownIds = new Set(this.positions.keys());
    const { spousePairs, familyGroups, ancestryStubs } = buildRelationshipGroups(
      this.relationships,
      knownIds,
      this.people,
    );
    const familyPairKeys = new Set(
      familyGroups
        .filter(group => group.parents.length >= 2)
        .map(group => pairKey(group.parents[0], group.parents[1])),
    );
    const basePlan = {
      spousePairs,
      familyGroups,
      ancestryStubs,
      familyPairKeys,
      familyRoutes: [],
      ready: false,
    };
    this.relationshipPlan = basePlan;
    this.requestDraw();

    if (people.length >= ROUTE_WORKER_THRESHOLD && typeof Worker === 'function') {
      const worker = new Worker(new URL('./relationship-worker.js?appv='+encodeURIComponent(globalThis.__lazyAcresRelease||'unversioned'), import.meta.url), { type: 'module' });
      this.routeWorker = worker;
      worker.onmessage = event => {
        const message = event.data || {};
        if (message.token !== this.relationshipPlanToken || token !== this.relationshipPlanToken) return;
        if (message.error) {
          console.error(`Relationship route worker failed: ${message.error}`);
          worker.terminate();
          if (this.routeWorker === worker) this.routeWorker = null;
          return;
        }
        this.relationshipPlan = {
          ...basePlan,
          familyRoutes: Array.isArray(message.routes) ? message.routes : [],
          ready: true,
        };
        worker.terminate();
        if (this.routeWorker === worker) this.routeWorker = null;
        this.requestDraw();
      };
      worker.onerror = error => {
        console.error('Relationship route worker failed', error);
        worker.terminate();
        if (this.routeWorker === worker) this.routeWorker = null;
      };
      worker.postMessage({
        token,
        familyGroups,
        positions: [...this.positions.entries()],
        ancestorArrowIds,
        visiblePersonIds: [...this.visibleIds],
        radius: this.radius,
      });
      return;
    }

    const familyRoutes = planDisplayedFamilyRoutes(
      familyGroups,
      id => this.surfaceXY(this.positions.get(id)),
      ancestorArrowIds,
      [...this.visibleIds],
      selectedRoutes,
    );
    if (token !== this.relationshipPlanToken) return;
    this.relationshipPlan = { ...basePlan, familyRoutes, ready: true };
    this.requestDraw();
  }

  focus(id, options = {}) {
    if (this.fullPeople.length && !this.visibleIds.has(id)) this.setViewTarget(id);
    super.focus(id, options);
    if (!this.relationshipView) this.setLineageHighlight(id);
    this.updateTreeViewControls();
  }

  setViewTarget(id) {
    if (!this.fullPeople.some(person => person.id === id)) return;
    this.viewTargetId = id;
    this.expandedFamilyIds.clear();
    this.revealedParentIds.clear();
    this.openedAncestorIds.clear();
    this.closedAncestorIds.clear();
    this.siblingChoices?.clear();
    this.resetFamilySide();
    this.branchLayout = new Map();
    this.packedBranchIds = new Set();
    this.baseVisibleIds = lineageWindowIds(
      id,
      this.fullPeople,
      this.fullRelationships,
      DEFAULT_VISIBLE_PEOPLE,
    );
    this.applyWindowView();
  }

  showRelationshipPath(result, targetPoint = null, fitBounds = null) {
    if (!this.relationshipView) {
      this.relationshipView = {
        baseVisibleIds: new Set(this.baseVisibleIds),
        expandedFamilyIds: new Set(this.expandedFamilyIds),
        revealedParentIds: new Set(this.revealedParentIds),
        openedAncestorIds: new Set(this.openedAncestorIds),
        closedAncestorIds: new Set(this.closedAncestorIds),
        siblingChoices: new Map(this.siblingChoices),
        activeFamilySide: this.activeFamilySide,
        visitedFamilySides: new Set(this.visitedFamilySides),
        branchLayout: this.branchLayout,
        packedBranchIds: this.packedBranchIds,
        viewTargetId: this.viewTargetId,
        focusedId: this.focusedId,
        lineageHighlight: this.lineageHighlight,
        camera: { yaw: this.yaw, pitch: this.pitch, gap: this.cameraGap },
      };
    }
    this.cancelFocus();
    this.stopMotion();
    this.relationshipPath = result;
    this.lineageHighlight = null;
    // The previously focused person may belong to an unrelated branch.
    // Do not silently carry them into the temporary connection view.
    this.focusedId = null;
    const ids = new Set(result.visibleIds);
    this.baseVisibleIds = ids;
    this.expandedFamilyIds.clear();
    this.revealedParentIds.clear();
    this.openedAncestorIds.clear();
    this.closedAncestorIds.clear();
    this.siblingChoices?.clear();
    this.resetFamilySide();
    this.branchLayout = new Map();
    this.packedBranchIds = new Set();
    this.applyWindowView();
    if (result.kind === 'surname-line') {
      // The surname view opens with all its generations visible. Keep the
      // selected person highlighted; only the camera fits the whole group.
      if (this.fitVisibleLine(result.firstId,fitBounds)) return;
      this.focus(result.path[Math.floor(result.path.length/2)], { targetPoint, fitGap:155 });
      return;
    }
    const middle = result.path[Math.floor(result.path.length / 2)];
    // Frame the middle of the path and pull back for longer connections.
    // The relationship-specific people remain visible independently of zoom.
    this.focus(middle, { targetPoint, fitGap: Math.min(155, Math.max(7.2, result.path.length * 2.8)) });
  }

  exitRelationshipPath() {
    const saved = this.relationshipView;
    if (!saved) return;
    this.cancelFocus();
    this.stopMotion();
    this.relationshipView = null;
    this.relationshipPath = null;
    this.baseVisibleIds = saved.baseVisibleIds;
    this.expandedFamilyIds = saved.expandedFamilyIds;
    this.revealedParentIds = saved.revealedParentIds;
    this.openedAncestorIds = saved.openedAncestorIds;
    this.closedAncestorIds = saved.closedAncestorIds;
    this.siblingChoices = saved.siblingChoices;
    this.activeFamilySide = saved.activeFamilySide;
    this.visitedFamilySides = saved.visitedFamilySides;
    this.branchLayout = saved.branchLayout;
    this.packedBranchIds = saved.packedBranchIds;
    this.viewTargetId = saved.viewTargetId;
    this.focusedId = saved.focusedId;
    this.lineageHighlight = saved.lineageHighlight;
    this.applyWindowView({ restoreLayout: true });
    // Return to exactly the previous camera, not just the previous people.
    this.yaw = this.targetYaw = saved.camera.yaw;
    this.pitch = this.targetPitch = saved.camera.pitch;
    this.cameraGap = this.targetCameraGap = saved.camera.gap;
    this.requestDraw();
  }

  setLineageHighlight(id) {
    const parents = new Map();
    const children = new Map();
    for (const link of this.fullRelationships) {
      if (link.type !== 'parent') continue;
      if (!parents.has(link.to)) parents.set(link.to, new Set());
      if (!children.has(link.from)) children.set(link.from, new Set());
      parents.get(link.to).add(link.from);
      children.get(link.from).add(link.to);
    }
    const trace = adjacency => {
      const seen = new Set();
      const queue = [id];
      while (queue.length) {
        const current = queue.shift();
        for (const next of adjacency.get(current) || []) {
          if (next === id || seen.has(next)) continue;
          seen.add(next);
          queue.push(next);
        }
      }
      return seen;
    };
    this.lineageHighlight = { selected: id, ancestors: trace(parents), descendants: trace(children) };
    this.requestDraw();
  }

  drawRelationships(camera) {
    super.drawRelationships(camera);
    // A worker may still be planning routes, or a legacy family record may
    // contain a parent edge not covered by a grouped route. Draw real edges
    // as a fallback rather than showing cards without their connectors.
    const plan = this.relationshipPlan;
    const bridges = !this.relationshipPath && this.siblingBridgeLinks?.length ? this.siblingBridgeLinks : null;
    const cached = bridges && this.siblingRailGeometry;
    const needsPlan = bridges && (!cached || cached.plan!==plan || cached.positions!==this.positions || cached.bridges!==bridges);
    const familyStrokes = needsPlan ? plan.familyRoutes.flatMap(route=>familyRouteParts(route).map(part=>part.points)) : null;
    this.drawUnroutedRelationships(camera,familyStrokes);
    if (!bridges) return;
    if (needsPlan) {
      const points = new Map([...this.positions].map(([id,pos])=>[id,this.surfaceXY(pos)]).filter(([,p])=>p));
      for (const [from,to] of plan.spousePairs || []) {
        const a=points.get(from), b=points.get(to);
        if (a&&b&&!plan.familyPairKeys.has(pairKey(from,to))) {
          const y=(a.y+b.y)/2;
          familyStrokes.push([[a.x,y],[b.x,y]]);
        }
      }
      this.siblingRailGeometry = {plan,positions:this.positions,bridges,lines:planFoldedSiblingRails(bridges,points,familyStrokes)};
    }
    const metrics = relationshipLineMetrics(camera.centerZ-this.radius);
    for(const line of this.siblingRailGeometry.lines) {
      this.drawSurfacePolyline(line,camera,RELATIONSHIP_COLORS.rail,metrics.primary,metrics.haloExtra,{track:true,dotted:true});
    }
  }

  drawUnroutedRelationships(camera, familyStrokes = null) {
    const plan = this.relationshipPlan;
    const parentEdges = new Set(), routedCouples = new Set();
    for (const route of plan.familyRoutes || []) {
      for (const parent of route.parents) {
        for (const child of route.children) parentEdges.add(parent + '>' + child.id);
      }
      for (let i = 0; i < route.parents.length; i++) {
        for (let j = i + 1; j < route.parents.length; j++) {
          routedCouples.add(pairKey(route.parents[i], route.parents[j]));
        }
      }
    }
    for (const [a, b] of plan.spousePairs || []) {
      const key = pairKey(a, b);
      if (plan.familyPairKeys.has(key) && !routedCouples.has(key)) {
        this.drawCoupleBar(a, b, camera);
        const from=familyStrokes&&this.surfaceXY(this.positions.get(a)),to=familyStrokes&&this.surfaceXY(this.positions.get(b));
        if (from&&to) {
          const y=(from.y+to.y)/2;
          familyStrokes.push([[from.x,y],[to.x,y]]);
        }
      }
    }
    const metrics = relationshipLineMetrics(camera.centerZ - this.radius);
    const drawn = new Set();
    for (const link of this.relationships) {
      if (link.type !== 'parent') continue;
      const key = link.from + '>' + link.to;
      if (parentEdges.has(key) || drawn.has(key)) continue;
      const a = this.surfaceXY(this.positions.get(link.from));
      const b = this.surfaceXY(this.positions.get(link.to));
      if (!a || !b) continue;
      drawn.add(key);
      const y = (a.y + b.y) / 2;
      const points = [[a.x,a.y],[a.x,y],[b.x,y],[b.x,b.y]];
      if (familyStrokes) for(let i=1;i<points.length;i++) familyStrokes.push([points[i-1],points[i]]);
      this.drawSurfacePolyline(points,
        camera, (!this.relationshipPath || this.relationshipPath.kind === 'surname-line') &&
          this.directTrace?.isDirectEdge(link) ? RELATIONSHIP_COLORS.direct : RELATIONSHIP_COLORS.descent,
        metrics.primary, metrics.haloExtra, { track:true, soleChildId:link.to });
    }
  }

  drawPeople(camera) {
    super.drawPeople(camera);
    this.branchControlAreas = [];
    const moving = Boolean(this.drag || this.motionFrame || this.focusFrame);
    // Keep branch arrows visible and their hit areas synchronized with the
    // moving plaques while the globe is dragged, zoomed, or focused.
    if (!this.relationshipPath) this.drawBranchControls();
    else {
      this.syncAncestorButtons(new Map());
      this.syncSiblingButtons(new Map());
      this.syncFamilyButtons(new Map());
    }
    if (moving) return;
    const count = this.hitAreas.length;
    if (count === this.lastDensityCount) return;
    this.lastDensityCount = count;
    this.updateDensityWarning(count);
  }

  drawBranchControls() {
    const hitsById = new Map(this.hitAreas.map(branchControlHit).filter(Boolean).map(hit => [hit.id, hit]));

    const canvasBounds = this.canvas.getBoundingClientRect();
    const overlays = [
      ...(this.branchOverlayRoot?.querySelectorAll(
        '.rail, .tree-hud .source-pill, .tree-hud .scale-pill, .tree-hud button, .tree-hud .density-warning, .interaction-hint',
      ) || []),
      ...(this.branchSearchRoot?.querySelectorAll('label, .search-results') || []),
    ].flatMap(element => {
      const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
      return width && height ? [{left:left-canvasBounds.left, right:right-canvasBounds.left,
        top:top-canvasBounds.top, bottom:bottom-canvasBounds.top}] : [];
    });
    const clearance = branchControlClearance(this.hitAreas, this.canvas.clientWidth, this.canvas.clientHeight, overlays);
    this.syncAncestorButtons(hitsById, clearance);
    this.syncSiblingButtons(hitsById, clearance);
    this.syncFamilyButtons(hitsById, clearance);
  }

  syncFamilyButtons(hitsById, clearance) {
    const layer = this.ancestorButtonLayer;
    if (!layer) return;
    const drawn = new Set();
    for (const [id, hit] of hitsById) {
      if (hit.small || !hit.placement || !this.hasMultipleHouseholds(id)) continue;
      const radius = branchControlRadius(hit);
      const { c, d } = hit.placement;
      const tilt = Math.hypot(c,d);
      if (!tilt) continue;
      const point = [0,8,16,24].flatMap(extra=>[0,-13,13,-24,24,-34,34].map(nudge=>{
        const offset=hit.height/2+(radius+4+extra)/tilt;
        return {x:hit.x+c*offset-d*nudge/tilt,y:hit.y+d*offset+c*nudge/tilt};
      })).find(p=>clearance.fits(p.x,p.y,radius) && clearsFamilyRails(p,radius,this.projectedFamilyRails,id));
      if (!point) continue;
      clearance.reserve(point.x,point.y,radius);
      drawn.add(id);
      let button = this.familyButtons.get(id);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'tree-ancestor-arrow tree-family-button';
        button.dataset.personId = id;
        button.textContent = '⋯';
        button.title = 'Family of '+this.familyNames.get(id);
        button.setAttribute('aria-label',button.title);
        button.setAttribute('aria-expanded','false');
        button.setAttribute('aria-controls','treeFamilyPicker');
        button.addEventListener('click',()=>this.onOpenFamily?.(id,button));
        this.familyButtons.set(id,button);
        layer.appendChild(button);
      }
      const leads = (this.households.byParent.get(id) || []).some(group =>
        [...group.children].some(child => !this.visibleIds.has(child) &&
          this.directTrace?.isDirectEdge({type:'parent',from:id,to:child,familyId:group.id.startsWith('parent:') ? '' : group.id})));
      setDirectAncestryCue(button, 'Family of '+this.familyNames.get(id), leads);
      button.style.setProperty('--tree-arrow-radius',radius+'px');
      button.style.left = point.x+'px';
      button.style.top = point.y+'px';
    }
    for (const [id, button] of this.familyButtons) if (!drawn.has(id)) {
      button.remove();
      this.familyButtons.delete(id);
    }
  }

  syncAncestorButtons(hitsById, clearance) {
    if (!this.ancestorButtonLayer) return;
    const drawable = new Set();
    const layer = this.ancestorButtonLayer;
    for (const control of this.parentBranchFamilies) {
      const hit = hitsById.get(control.personId);
      if (!hit?.placement || hit.small) continue;
      // The plaque's projected top midpoint follows its tilt and any portrait.
      const { c, d } = hit.placement;
      const edge = Math.hypot(c, d);
      if (!edge) continue;
      const radius = branchControlRadius(hit);
      let button = this.ancestorButtons.get(control.personId);
      const offsets = [[0,0],[0,4],[0,8],[-8,3],[8,3],[-14,6],[14,6]];
      // Keep the just-used control where the finger was when it still fits.
      const pinned = this.lastAncestorToggleId === control.personId && button?.treeSlot;
      if (pinned) offsets.unshift(pinned);
      const point = offsets.map(slot => {
        const [side,extra] = slot;
        const shift = hit.height/2+(radius+3+extra)/edge;
        return {slot,x:hit.x-c*shift+d/edge*side,y:hit.y-d*shift-c/edge*side};
      }).find(p=>clearance.fits(p.x,p.y,radius) && clearsFamilyRails(p,radius,this.projectedFamilyRails,control.personId));
      if (!point) continue;
      const {x,y}=point;
      clearance.reserve(x,y,radius);
      drawable.add(control.personId);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'tree-ancestor-arrow';
        button.dataset.personId = control.personId;
        button.addEventListener('click', () => this.toggleAncestorBranch(control.personId));
        this.ancestorButtons.set(control.personId, button);
        layer.appendChild(button);
      }
      button.treeSlot = point.slot;
      const expanded = String(control.expanded);
      if (button.getAttribute('aria-expanded') !== expanded) {
        button.setAttribute('aria-expanded', expanded);
      }
      setDirectAncestryCue(button, `${control.expanded ? 'Collapse' : 'Expand'} ancestors of ${control.name}`,
        !control.expanded && this.directTrace?.ancestorHint(control.personId, this.shownParentEdges));
      button.style.setProperty('--tree-arrow-radius',`${radius}px`);
      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
    }
    for (const [id, button] of this.ancestorButtons) {
      if (drawable.has(id)) continue;
      button.remove();
      this.ancestorButtons.delete(id);
    }
  }

  syncSiblingButtons(hitsById, clearance) {
    const layer = this.ancestorButtonLayer;
    if (!layer) return;
    const drawable = new Set();
    const nearbySpouses = new Map();
    for (const [a, b] of this.relationshipPlan?.spousePairs || []) {
      if (!hitsById.has(a) || !hitsById.has(b)) continue;
      if (!nearbySpouses.has(a)) nearbySpouses.set(a, []);
      if (!nearbySpouses.has(b)) nearbySpouses.set(b, []);
      nearbySpouses.get(a).push(hitsById.get(b));
      nearbySpouses.get(b).push(hitsById.get(a));
    }
    for (const control of this.siblingBranchFamilies) {
      const hit = hitsById.get(control.personId);
      if (!hit?.placement || hit.small) continue;
      const { a, b } = hit.placement;
      const edge = Math.hypot(a, b);
      if (!edge) continue;
      const radius = branchControlRadius(hit);
      const projectedSpouses = nearbySpouses.get(control.personId) || [];
      // Try the level of the portrait first, then nearby lanes if a
      // spouse, a wider phone label or the edge of the screen blocks it.
      const rises = [0,-8,8,-16,16,-24,24];
      const options = [0,5,10,16].flatMap(extra => [1,-1].flatMap(side => rises.map(rise => {
        const horizontal = hit.width/2+(radius+4+extra)/edge;
        const x=hit.x+side*a*horizontal-b/edge*rise, y=hit.y+side*b*horizontal+a/edge*rise;
        const space=Math.min(...projectedSpouses.map(spouse=>Math.hypot(spouse.x-x,spouse.y-y)));
        return {x,y,side,cost:extra+Math.abs(rise),space};
      }))).filter(p=>clearance.fits(p.x,p.y,radius) && clearsFamilyRails(p,radius,this.projectedFamilyRails,control.personId));
      options.sort((first,second)=>first.cost-second.cost || second.space-first.space || second.side-first.side);
      if (!options.length) continue;
      const {x,y,side}=options[0];
      clearance.reserve(x,y,radius);
      drawable.add(control.personId);
      let button = this.siblingButtons.get(control.personId);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'tree-ancestor-arrow tree-sibling-arrow';
        button.dataset.personId = control.personId;
        button.addEventListener('click', () => this.toggleSiblingBranch(control.personId));
        this.siblingButtons.set(control.personId, button);
        layer.appendChild(button);
      }
      const expanded = String(control.expanded);
      const label = control.activateSide ? `Show sibling branch for ${control.name}`
        : `${control.expanded ? 'Hide expanded siblings' : control.shownCount ? 'Show remaining siblings' : 'Show siblings'} and their spouses for ${control.name}`;
      button.setAttribute('aria-expanded', expanded);
      setDirectAncestryCue(button, label, !control.expanded && control.actionableIds?.some(id =>
        !this.visibleIds.has(id) && this.directTrace?.people.has(id)));
      button.dataset.side = side < 0 ? 'left' : 'right';
      button.style.setProperty('--tree-arrow-radius',`${radius}px`);
      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
    }
    for (const [id, button] of this.siblingButtons) {
      if (drawable.has(id)) continue;
      button.remove();
      this.siblingButtons.delete(id);
    }
  }

  // Keep the current couple's parent and sibling choices independent.
  // Switching sides suppresses the inactive side without losing its choices.
  familySideIds() {
    const root = this.viewTargetId;
    if (!root) return new Set();
    const sides = new Set([root]);
    for (const link of this.fullRelationships) {
      if (link.type !== 'spouse') continue;
      if (link.from === root) sides.add(link.to);
      if (link.to === root) sides.add(link.from);
    }
    return sides;
  }

  resetFamilySide() {
    this.lastAncestorToggleId = null;
    this.activeFamilySide = this.viewTargetId;
    this.visitedFamilySides = new Set(this.viewTargetId ? [this.viewTargetId] : []);
  }

  activateFamilySide(personId, parentIds = null) {
    if (!this.familySideIds().has(personId) || this.activeFamilySide === personId) return false;
    this.activeFamilySide = personId;
    if (!this.visitedFamilySides.has(personId)) {
      this.visitedFamilySides.add(personId);
      if (parentIds) {
        this.closedAncestorIds.delete(personId);
        this.openedAncestorIds.add(personId);
        for (const id of parentIds) this.revealedParentIds.add(id);
      } else {
        // Sibling-only requests do not implicitly open the parents.
        this.closedAncestorIds.add(personId);
      }
    }
    return true;
  }

  familySideVisibility() {
    const sides = this.familySideIds();
    const active = sides.has(this.activeFamilySide) ? this.activeFamilySide : this.viewTargetId;
    const folded = new Set(this.closedAncestorIds);
    const choices = new Map(this.siblingChoices);
    for (const id of sides) {
      if (id !== active) folded.add(id);
      // Apply the couple's choices last so other remembered lateral
      // expansions cannot automatically reopen the inactive side.
      choices.delete(id);
      choices.set(id, id === active && this.siblingChoices.get(id) === true);
    }
    return { sides, active, folded, choices };
  }

  toggleSiblingBranch(personId) {
    const control = this.siblingBranchFamilies.find(branch => branch.personId === personId);
    if (!control) return;
    this.siblingChoices ||= new Map();
    const switched = this.activateFamilySide(personId);
    const open = switched || !control.expanded;
    if (!open) {
      collapseSiblingChoices(this.siblingChoices, personId, control.shownIds,
        this.fullPeople, this.fullRelationships);
    } else {
      this.siblingChoices.delete(personId);
      this.siblingChoices.set(personId, true);
    }
    this.applyWindowView({ preserveViewport: true, anchorId: personId, siblingAnchorId: personId });
  }

  toggleAncestorBranch(personId) {
    const control = this.parentBranchFamilies.find(branch => branch.personId === personId);
    if (!control) return;
    this.lastAncestorToggleId = personId;
    if (this.activateFamilySide(personId, control.parentIds)) {
      this.applyWindowView({ preserveViewport: true, anchorId: personId });
      return;
    }
    if (control.expanded) {
      this.closedAncestorIds.add(personId);
      this.openedAncestorIds.delete(personId);
    } else {
      this.closedAncestorIds.delete(personId);
      this.openedAncestorIds.add(personId);
      for (const id of control.parentIds) this.revealedParentIds.add(id);
    }
    this.applyWindowView({ preserveViewport: true, anchorId: personId });
  }

  hasMultipleHouseholds(personId) {
    return !this.relationshipPath && hasMultipleFamilyOptions(this.households, personId, this.visibleIds);
  }

  householdDisplay(personId) {
    if (this.relationshipPath || !this.households?.byParent.has(personId)) return null;
    const options = familyPartnerOptions(this.households,personId);
    const stored = this.familyChoices.get(personId);
    const groups = this.households.byParent.get(personId);
    const spouses = [...options].map(([id, ids]) => ({id, checked:stored
      ? ids.some(fid=>stored.familyIds.has(fid)) : (this.visibleIds.has(id) &&
        ids.every(fid=>[...this.households.families.get(fid).children].every(child=>this.visibleIds.has(child))))}));
    return {spouses,allChildren:stored?.allChildren ?? false,hasChildren:groups.some(g=>g.children.size)};
  }

  setHouseholdDisplay(personId, partnerIds, allChildren) {
    if (this.relationshipPath || !this.visibleIds.has(personId) || !this.households.byParent.has(personId)) return;
    const options = familyPartnerOptions(this.households,personId);
    const familyIds = new Set(partnerIds.flatMap(id=>options.get(id) || []));
    this.familyChoices.set(personId,{familyIds,allChildren:allChildren === true});
    this.applyWindowView({preserveViewport:true,anchorId:personId});
  }

  toggleFamilyBranch(familyId, action, personId = null) {
    if (action === 'expand') {
      this.expandedFamilyIds.add(familyId);
    } else if (action === 'collapse') {
      const below = descendantFamilyIds(familyId, this.fullPeople, this.fullRelationships);
      for (const id of [familyId, ...below]) {
        this.expandedFamilyIds.delete(id);
      }
    }
    const family = this.branchFamilies.find(entry => entry.familyId === familyId);
    // A caller may identify the tapped parent; otherwise retain the current
    // selected descendant (the existing programmatic collapse behavior).
    const anchorId = personId || this.focusedId || family?.visibleParentIds?.[0];
    this.applyWindowView({ preserveViewport: true, keepFocused: true, anchorId,
      anchorIds: [anchorId,...(family?.visibleParentIds || [])].filter(Boolean) });
  }

  installTreeViewControls() {
    const shell = this.canvas?.closest?.('.atlas-shell');
    if (!shell || shell.querySelector('.tree-view-controls')) return;

    const layer = document.createElement('div');
    layer.className = 'tree-ancestor-arrows';
    shell.appendChild(layer);
    this.ancestorButtonLayer = layer;
    this.branchOverlayRoot = shell;
    this.branchSearchRoot = shell.ownerDocument.querySelector('.search-shell');

    const controls = document.createElement('div');
    controls.className = 'tree-view-controls';
    controls.innerHTML = `
      <button type="button" class="tree-reset" hidden>Reset expansions</button>
      <div class="density-warning" hidden role="status" aria-live="polite"></div>`;
    (shell.querySelector('.tree-hud') || shell).appendChild(controls);

    this.resetTreeButton = controls.querySelector('.tree-reset');
    this.densityWarning = controls.querySelector('.density-warning');

    this.resetTreeButton?.addEventListener('click', () => {
      this.expandedFamilyIds.clear();
      this.familyChoices.clear();
      this.revealedParentIds.clear();
      this.openedAncestorIds.clear();
      this.closedAncestorIds.clear();
      this.siblingChoices?.clear();
      this.resetFamilySide();
      this.applyWindowView({ preserveViewport: true });
    });
  }

  // Preserve a surviving person at their existing screen coordinate, even
  // though a new layout assigns them a different location on the sphere.
  captureBranchViewport(visibleIds, preferredIds = []) {
    this.cancelFocus();
    this.stopMotion();
    const camera = this.camera();
    const rect = this.canvas.getBoundingClientRect();
    const project = id => {
      const local = this.positions.get(id);
      if (!local || !visibleIds.has(id)) return null;
      const point = projectSpherePoint(rotatePoint(local, this.yaw, this.pitch), camera, this.radius);
      if (!point || point.x < 0 || point.x > rect.width || point.y < 0 || point.y > rect.height) return null;
      return { id, local, point };
    };
    // Anchor the branch control's person first; if no such person is on
    // screen, use the focus or the nearest surviving card.
    let anchor = preferredIds.map(project).find(Boolean) || project(this.focusedId);
    if (!anchor) {
      let best = Infinity;
      for (const id of this.positions.keys()) {
        const candidate = project(id);
        if (!candidate) continue;
        const distance = Math.hypot(candidate.point.x - rect.width / 2, candidate.point.y - rect.height / 2);
        if (distance < best) { best = distance; anchor = candidate; }
      }
    }
    return { anchor, yaw: this.yaw, pitch: this.pitch, gap: this.cameraGap };
  }

  restoreBranchViewport(saved) {
    if (!saved) return;
    this.cameraGap = this.targetCameraGap = saved.gap;
    const { anchor } = saved;
    let yaw = saved.yaw, pitch = saved.pitch;
    const local = anchor && this.positions.get(anchor.id);
    if (local && local !== anchor.local) {
      // Compensate for layout movement before refining the screen-space
      // anchor. This also handles large moves that would leave the new
      // surface point outside the old camera's visible hemisphere.
      const before = yawPitchToFront(anchor.local);
      const after = yawPitchToFront(local);
      const seedYaw = saved.yaw + after.yaw - before.yaw;
      const seedPitch = Math.max(-1.08, Math.min(1.08, saved.pitch + after.pitch - before.pitch));
      const camera = this.cameraAt(saved.gap);
      const solved = solveFocusedZoomAnchor({local, yaw:seedYaw, pitch:seedPitch, camera, radius:this.radius, target:anchor.point, iterations:16});
      const p = projectSpherePoint(rotatePoint(local, solved.yaw, solved.pitch), camera, this.radius);
      if (p && Math.hypot(p.x-anchor.point.x,p.y-anchor.point.y) < 1) {
        yaw=solved.yaw; pitch=solved.pitch;
      } else {
        // At the pitch limit an exact anchor may be unreachable. Keep the
        // best visible position rather than recentering on another person.
        const seed = projectSpherePoint(rotatePoint(local,seedYaw,seedPitch),camera,this.radius);
        const original = projectSpherePoint(rotatePoint(local,yaw,pitch),camera,this.radius);
        const error = q => q ? Math.hypot(q.x-anchor.point.x,q.y-anchor.point.y) : Infinity;
        const best = [{yaw,pitch,point:original},{yaw:seedYaw,pitch:seedPitch,point:seed},{yaw:solved.yaw,pitch:solved.pitch,point:p}].sort((a,b)=>error(a.point)-error(b.point))[0];
        yaw=best.yaw; pitch=best.pitch;
      }
    }
    this.yaw = this.targetYaw = yaw;
    this.pitch = this.targetPitch = pitch;
    this.zoomAnchor = null;
  }

  applyWindowView({ preserveViewport = false, keepFocused = false, anchorId, anchorIds, restoreLayout = false, siblingAnchorId } = {}) {
    if (!this.fullPeople.length) return;
    const projection = this.relationshipPath ? {links:this.fullRelationships,expanded:this.expandedFamilyIds}
      : projectFamilyDisplay(this.households,this.fullRelationships,this.familyChoices,
          [this.viewTargetId,...this.openedAncestorIds],this.expandedFamilyIds);
    const viewLinks=projection.links, displayExpanded=projection.expanded;
    const candidateIds = visibleIdsForExpandedFamilies(
      new Set([...this.baseVisibleIds, ...this.revealedParentIds]),
      displayExpanded,
      this.fullPeople,
      viewLinks,
    );
    // Descendant controls retain an individually selected descendant.
    if (keepFocused && this.focusedId) candidateIds.add(this.focusedId);
    const side = this.familySideVisibility();
    const effectiveFolds = this.relationshipPath ? this.closedAncestorIds : side.folded;
    const ancestryVisibleIds = this.relationshipPath
      ? new Set(this.relationshipPath.visibleIds)
      : idsAfterAncestorFolds(candidateIds, effectiveFolds, viewLinks, this.viewTargetId);
    const siblings = this.relationshipPath ? { visible: ancestryVisibleIds, controls: [], lateralLinks: [] }
      : siblingBranchView(candidateIds, ancestryVisibleIds, side.choices, effectiveFolds,
          this.fullPeople, viewLinks, this.viewTargetId, {
            openedAncestorIds: this.openedAncestorIds,
            expandedFamilyIds: displayExpanded,
            siblingRelationships: viewLinks===this.fullRelationships ? null : this.fullRelationships,
          });
    let actualIds = siblings.visible;
    const inactiveSides = new Set([...side.sides].filter(id => id !== side.active));
    const hiddenOrigin = displayedOriginFilter(actualIds, effectiveFolds,
      this.relationshipPath ? null : displayExpanded, viewLinks, inactiveSides);
    this.siblingBridgeLinks = [];
    if (!this.relationshipPath) {
      const connected = connectedBranchView(actualIds, viewLinks, effectiveFolds, this.viewTargetId, hiddenOrigin, this.fullRelationships);
      actualIds = connected.visible;
      this.siblingBridgeLinks = connected.lateralLinks;
    }
    const drawAnchor = this.relationshipPath
      ? this.relationshipPath.path[Math.floor(this.relationshipPath.path.length / 2)]
      : this.viewTargetId;
    // Restore only real co-parent links between cards the view already kept.
    // Recompute the fold exception against the complete recorded household.
    const renderLinks = visibleHouseholdParentLinks(this.households, this.fullRelationships, projection, actualIds);
    const hideRenderOrigin = renderLinks === viewLinks ? hiddenOrigin
      : displayedOriginFilter(actualIds, effectiveFolds, displayExpanded, renderLinks, inactiveSides);
    const drawableRelationships = this.relationshipPath?.kind === 'surname-line'
      ? this.relationshipPath.links
      : renderLinks.filter(link => !hideRenderOrigin(link));
    actualIds = drawableComponentIds(actualIds, drawableRelationships, this.siblingBridgeLinks, drawAnchor);
    this.siblingBridgeLinks = this.siblingBridgeLinks.filter(link => actualIds.has(link.from) && actualIds.has(link.to));
    this.siblingBranchFamilies = this.relationshipPath ? []
      : siblingControlsForVisible(siblings.controls, actualIds, siblings.idsByPerson).map(control =>
        side.sides.has(control.personId) && control.personId !== side.active
          ? { ...control, expanded: false, shownIds: [], activateSide: true } : control);
    this.lateralLayoutLinks = this.relationshipPath ? [] : this.siblingBridgeLinks;
    this.lateralSiblingIds = siblings.idsByPerson;
    if (this.focusedId && !actualIds.has(this.focusedId)) {
      this.focusedId = this.relationshipPath ? null : this.viewTargetId;
      this.setLineageHighlight(this.focusedId);
    }
    const savedViewport = preserveViewport ? this.captureBranchViewport(actualIds, anchorIds || (anchorId ? [anchorId] : [])) : null;
    const interactionAnchorId = preserveViewport && !this.relationshipPath
      ? [anchorId,savedViewport?.anchor?.id,this.focusedId,this.viewTargetId].find(id=>actualIds.has(id)&&this.positions?.has(id))
      : null;
    if (anchorId && actualIds.has(anchorId) && this.focusedId !== anchorId) {
      this.focusedId=anchorId;
      this.setLineageHighlight(anchorId);
    }
    const visiblePeople = this.fullPeople.filter(person => actualIds.has(person.id));
    const visibleRelationships = drawableRelationships.filter(
      link => actualIds.has(link.from) && actualIds.has(link.to),
    );
    this.parentBranchFamilies = parentBranchControls(actualIds, this.fullPeople, this.fullRelationships, effectiveFolds);
    this.branchFamilies = branchControlFamilies(
      this.relationshipPath ? new Set([...candidateIds, ...actualIds]) : actualIds,
      this.expandedFamilyIds,
      this.fullPeople,
      this.fullRelationships,
      visibleRelationships,
    );
    if (this.relationshipPath) {
      this.parentBranchFamilies = [];
      this.branchFamilies = [];
    }
    this.setVisibleFamily(visiblePeople, visibleRelationships, restoreLayout, siblingAnchorId ? null : anchorId, siblingAnchorId, interactionAnchorId);
    this.restoreBranchViewport(savedViewport);
    this.lastDensityCount = null;
    this.updateTreeViewControls();
    this.requestDraw();
  }

  updateTreeViewControls() {
    if (!this.resetTreeButton) return;
    this.resetTreeButton.hidden = this.familyChoices.size === 0 && this.expandedFamilyIds.size === 0 && this.revealedParentIds.size === 0 && this.closedAncestorIds.size === 0 && !this.siblingChoices?.size && this.activeFamilySide === this.viewTargetId;
  }

  updateDensityWarning(count) {
    if (!this.densityWarning) return;
    if (count < DENSITY_WARNING_COUNT) {
      this.densityWarning.hidden = true;
      this.densityWarning.textContent = '';
      return;
    }
    this.densityWarning.hidden = false;
    this.densityWarning.classList.toggle('severe', count >= DENSITY_SEVERE_COUNT);
    this.densityWarning.textContent = count >= DENSITY_SEVERE_COUNT
      ? `Very dense view · ${count} people readable here. Open additional family branches selectively.`
      : `Dense view · ${count} people readable here. Branch arrows reveal more only where you need it.`;
  }
}

function pairKey(a, b) {
  return [a, b].sort().join('|');
}
