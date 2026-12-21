import {
  apparentSphereRadius,
  isVisible,
  projectedSphereVerticalBounds,
  projectSpherePoint,
  projectedTangentFrame,
  requiredSphereRadius,
  rotatePoint,
  tangentPoint,
  yawPitchToFront,
} from './geometry.js';
import { cameraBehavior, TREE_CAMERA_GAP } from './camera-behavior.js';
import { plaqueTexture, plaqueArtworkGeometry, plaqueTexturePadding, phoneNameplateBounds, PHONE_NAMEPLATE_SCALE } from './plaque.js';
import { rigidPlaquePlacement, extendPlaqueFrame, withinPlaqueHit } from './plaque-projection.js';
import { layoutSample } from './layout.js';
import { ATLAS_TEXTURE_URL } from './atlas-map.js';
import { GlobeWebGLRenderer } from './globe-webgl.js';
import { solveFocusedZoomAnchor, surfaceUnderPointer } from './zoom-anchor.js';
import { compactDateLabel, extractSavedRecords } from './gedcom.js';
import { describeRelationship } from './relationships.js';
import { birthEdgeKey } from './tree-view.js';

const POPULATION = 9099;
const PLAQUE = { width: 1.20, height: 1.08 };
const OVERVIEW_MARKER_HIT_RADIUS = 12;
const RADIUS = Math.max(225, requiredSphereRadius({
  count: POPULATION,
  plaqueWidth: 1,
  plaqueHeight: 0.75,
  spacingFactor: 1.8,
}));
const DEFAULT_GAP = 7.2;
const MIN_GAP = TREE_CAMERA_GAP.min;
const OVERVIEW_GAP = 155;
const ABSOLUTE_MAX_GAP = TREE_CAMERA_GAP.max;
const RELATIONSHIP_PLAN_DEFER_THRESHOLD = 700;
const PHONE_NAMEPLATE_QUERY = '(max-width: 600px), (max-width: 860px) and (pointer: coarse)';

// Choose a single display band for the camera. Projected width varies with
// globe position, so choosing independently could split a couple between
// an ornate frame and a compact name at exactly the same zoom.
export function treePlaqueTier(frontWidth, gap, phone = false) {
  if (frontWidth < 18) return 'dot';
  return gap > DEFAULT_GAP * 1.13 && frontWidth < (phone ? 96 : 116) ? 'name' : 'portrait';
}

function tierForCamera(camera, gap, phone) {
  const width = camera.focal * PLAQUE.width / Math.max(camera.near, camera.centerZ - RADIUS);
  return treePlaqueTier(width,gap,phone);
}

export function plaqueDisplay(frame, tier) {
  const width = Math.hypot(frame.xAxis.x, frame.xAxis.y) * 2;
  const height = Math.hypot(frame.yAxis.x, frame.yAxis.y) * 2;
  const mode = width < 8 || height < 5 ? 'dot' : tier;
  return {mode,width,height};
}

// In the compact band the portrait remains on the same tangent plane.
const COMPACT_TEXTURE_SIZE = 260;
function compactPortraitGeometry(frame) {
  const artwork = plaqueArtworkGeometry(COMPACT_TEXTURE_SIZE);
  const placement = rigidPlaquePlacement(extendPlaqueFrame(frame, artwork.baseHeight, artwork.topPadding),
    COMPACT_TEXTURE_SIZE, artwork.height);
  if (!placement) return null;
  const {a,b,c,d,e,f} = placement;
  const {portrait:{cy,rx,ry},height,barTop} = artwork;
  const at = v => ({x:e+c*(v-height/2),y:f+d*(v-height/2)});
  const center = at(cy);
  return {placement,artwork,anchor:at(barTop),bounds:{...center,
    width:Math.hypot(a*rx,c*ry)*2.35,height:Math.hypot(b*rx,d*ry)*2.35}};
}

export function compactPlaqueLayout(ctx, name, maxWidth = 112, phone = false, fontSize = phone ? 12 : 11) {
  const font = `bold ${fontSize}px Georgia, serif`;
  const requested = name?.trim() || '?';
  ctx.save();
  ctx.font = font;
  const lines = [];
  let line = '';
  for (const word of requested.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth - 12) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  const width = Math.ceil(Math.max(25, ...lines.map(text => ctx.measureText(text).width + 12)));
  ctx.restore();
  const lineHeight = fontSize + 2;
  return {font, lines, lineHeight, width, height: lines.length * lineHeight + 6};
}

// Compact names share the available space between neighboring portraits.
const COMPACT_LABEL_GAP = 2;
function compactBoxesTouch(a,b) {
  return Math.abs(a.x-b.x) < (a.width+b.width)/2+COMPACT_LABEL_GAP
    && Math.abs(a.y-b.y) < (a.height+b.height)/2+COMPACT_LABEL_GAP;
}

function findCompactLabel(name, anchor, portrait, portraits, occupied, measure, phone) {
  const baseFont = phone ? 12 : 11;
  // Allocate both neighbors room before placing either name at its full size.
  // Compress only an unusually long unbroken word rather than straddling
  // the adjacent person's column. Do not move a caption into another row.
  const widthLimit = Math.max(27,Math.floor(portraits.reduce((cap, other) => (
    Math.abs(other.y-portrait.y) <= Math.max(portrait.height,other.height)*.64
      ? Math.min(cap,Math.abs(other.x-portrait.x)-3) : cap),112)));
  const availableHeight = Math.max(16,portraits.reduce((cap,other) => {
    const top=other.y-other.height/2;
    return top >= anchor.y-2 && Math.abs(other.x-anchor.x) < (widthLimit+other.width)/2+2
      ? Math.min(cap,top-anchor.y-3) : cap;
  },75));
  const box = (layout, dx=0, dy=0) => ({x:anchor.x+dx,y:anchor.y+dy+layout.height/2,
    width:layout.width,height:layout.height});
  const fit = (text,font) => {
    const measured=measure(text,widthLimit,font);
    return {...measured,width:Math.min(widthLimit,measured.width)};
  };
  const shift = Math.min(9,portrait.width*.20);
  for (const font of [baseFont,baseFont-1,9]) {
    const layout=fit(name,font);
    if (layout.height>availableHeight || (font!==9 && measure(name,widthLimit,font).width>widthLimit*1.18)) continue;
    for (const [dx,dy] of [[0,0],[-shift,0],[shift,0],[0,5],[-shift,5],[shift,5]]) {
      if (layout.height+dy>availableHeight) continue;
      const bounds=box(layout,dx,dy);
      if (!occupied.some(other=>compactBoxesTouch(bounds,other))) return {layout,bounds};
    }
  }
  // At the very tight end of the compact band, prefer an attached short
  // caption to an absent name or long callout. Hover and click still open
  // the full recorded name; never abbreviate a roomier, full-width plaque.
  const words=(name?.trim() || '?').split(/\s+/),first=words[0],last=words.at(-1);
  for (const text of [words.length>1 ? first[0]+'. '+last : first,last,last[0]+'…']) {
    const layout=fit(text,9);
    const bounds=box(layout);
    if (layout.height<=availableHeight && !occupied.some(other=>compactBoxesTouch(bounds,other))) return {layout,bounds};
  }
  const layout=fit(last[0]+'…',9);
  return {layout,bounds:box(layout)};
}

export const HOVER_DELAY_MS = 1250;
export const RELATIONSHIP_LINE_WIDTH = 3.35;
export const RELATIONSHIP_OVERVIEW_LINE_WIDTH = 1.55;
export const ANCESTRY_CONTINUATION_LINE_WIDTH = 3.0;
export const ANCESTRY_CONTINUATION_OVERVIEW_WIDTH = 1.35;
export const ANCESTRY_STUB_LENGTH = PLAQUE.height * 1.10;
export const SURFACE_LINE_STATIC_TARGET_PX = 6;
export const SURFACE_LINE_MOVING_TARGET_PX = 14;
export const SURFACE_LINE_STATIC_MAX_STEPS = 240;
export const SURFACE_LINE_MOVING_MAX_STEPS = 96;
export const SURFACE_LINE_CULL_MAX_STEPS = 24;
export const VIEWPORT_CULL_MARGIN_PX = 160;

export const FAMILY_CHILD_STEM_PREFERRED = PLAQUE.height * 1.45;
export const FAMILY_CHILD_STEM_MIN = PLAQUE.height * 1.05;
export const FAMILY_PARALLEL_GAP = PLAQUE.height * 0.48;
export const FAMILY_VERTICAL_CLEARANCE = PLAQUE.width * 0.62;
export const FAMILY_SINGLE_CHILD_SNAP_MAX = PLAQUE.width * 0.52;
export const FAMILY_TRUNK_SHIFT_MAX = PLAQUE.width * 0.62;
const FAMILY_PARENT_CLEARANCE = PLAQUE.height * 0.72;
// Compact captions (up to several wrapped lines) extend well below the
// portrait artwork. Keep the horizontal connector out of that lower band.
const COMPACT_CAPTION_CLEARANCE = PLAQUE.height * 1.54;
const NAMEPLATE_HALF_CLEARANCE = PLAQUE.width * .56;
const SIBLING_DASH_PATTERN = [4, 4];
const FAMILY_ROUTE_OVERLAP_MARGIN = PLAQUE.width * 0.12;
const FAMILY_CROSSING_MARGIN = PLAQUE.width * 0.14;
// Keep the offset below the bottom of the plaque (0.60 heights plus
// clearance) without spending the space reserved for the descent rail.
const FAMILY_OVERPASS_CLEARANCE = PLAQUE.height * 0.74;
const FAMILY_OVERPASS_STEP = PLAQUE.height * 0.35;
const FAMILY_ROUTE_EPSILON = 1e-5;
// Reserve the actual centered ancestor button at the least readable scale.
// A much larger fixed reservation consumed the entire lane in tight rows.
// The screen-space control placer verifies moved buttons against the rendered rail.
const ANCESTOR_ARROW_SAFE_SCALE = 26 / PLAQUE.width;
const ARROW_PLAQUE_ARTWORK = plaqueArtworkGeometry(520);
const ANCESTOR_ARROW_TOP = PLAQUE.height * (0.5 + ARROW_PLAQUE_ARTWORK.topPadding / ARROW_PLAQUE_ARTWORK.baseHeight);
const ANCESTOR_ARROW_RAIL_CLEARANCE = ANCESTOR_ARROW_TOP + 19 / ANCESTOR_ARROW_SAFE_SCALE;
const PLACEMENT_ARROW_RAIL_CLEARANCE = ANCESTOR_ARROW_TOP + 39 / ANCESTOR_ARROW_SAFE_SCALE;
const ANCESTOR_ARROW_X_MARGIN = 7 / ANCESTOR_ARROW_SAFE_SCALE;
const PLACEMENT_ARROW_X_MARGIN = 23 / ANCESTOR_ARROW_SAFE_SCALE;
const FAMILY_CONFLICT_BOUNDS_PADDING = Math.max(
  FAMILY_PARALLEL_GAP,
  FAMILY_VERTICAL_CLEARANCE,
  FAMILY_CROSSING_MARGIN,
);

export const RELATIONSHIP_COLORS = Object.freeze({
  couple: 'rgba(108,48,42,.98)',
  descent: 'rgba(137,58,48,.98)',
  direct: '#127480',
  rail: 'rgba(154,70,55,.97)',
  continuation: 'rgba(158,96,80,.86)',
  halo: 'rgba(247,225,190,.56)',
  shadow: 'rgba(43,28,20,.44)',
});

export function relationshipLineMetrics(gap) {
  const zoomT = cameraBehavior(gap, MIN_GAP, OVERVIEW_GAP).zoomT;
  const thinT = smoothstep(zoomT);
  return {
    primary: lerp(RELATIONSHIP_LINE_WIDTH, RELATIONSHIP_OVERVIEW_LINE_WIDTH, thinT),
    continuation: lerp(
      ANCESTRY_CONTINUATION_LINE_WIDTH,
      ANCESTRY_CONTINUATION_OVERVIEW_WIDTH,
      thinT,
    ),
    haloExtra: lerp(1.35, 0.62, thinT),
  };
}

export function surfaceLineStepCount(surfaceDistance, camera, radius = RADIUS, moving = false) {
  const distance = Math.max(0, Number(surfaceDistance) || 0);
  const focal = Math.max(1, Number(camera?.focal) || 1);
  const near = Math.max(0.001, Number(camera?.near) || 0.1);
  const centerZ = Number(camera?.centerZ) || radius + DEFAULT_GAP;
  const frontGap = Math.max(near, centerZ - radius);
  const projectedLength = distance * focal / frontGap;
  const targetPixels = moving ? SURFACE_LINE_MOVING_TARGET_PX : SURFACE_LINE_STATIC_TARGET_PX;
  const minimumSteps = moving ? 8 : 16;
  const maximumSteps = moving ? SURFACE_LINE_MOVING_MAX_STEPS : SURFACE_LINE_STATIC_MAX_STEPS;
  return Math.max(minimumSteps, Math.min(maximumSteps, Math.ceil(projectedLength / targetPixels)));
}

export function familyLaneBand(lane = 0) {
  const index = Math.max(0, Number(lane) || 0);
  if (index === 0) return 0;
  const magnitude = Math.ceil(index / 2);
  return index % 2 ? magnitude : -magnitude;
}

export function familyStemRange(generationSpan) {
  const span = Math.max(0, Number(generationSpan) || 0);
  const availableBeforeParents = Math.max(0, span - FAMILY_PARENT_CLEARANCE);
  const emergencyMinimum = PLAQUE.height * 0.70;
  const minimum = Math.max(
    emergencyMinimum,
    Math.min(FAMILY_CHILD_STEM_MIN, availableBeforeParents || emergencyMinimum),
  );
  const preferred = Math.max(
    minimum,
    Math.min(FAMILY_CHILD_STEM_PREFERRED, availableBeforeParents || minimum),
  );
  const maximum = Math.max(preferred, availableBeforeParents);
  return { minimum, preferred, maximum };
}

export function shouldSnapSingleChildRoute(route) {
  if (route.children?.length !== 1 || route.parentPoints?.length < 2 || route.parentBarLane) return false;
  const child = route.children[0].point;
  if (!child) return false;
  if (Math.abs(child.x - route.source.x) > FAMILY_SINGLE_CHILD_SNAP_MAX) return false;
  return child.x >= route.parentMinX + NAMEPLATE_HALF_CLEARANCE
    && child.x <= route.parentMaxX - NAMEPLATE_HALF_CLEARANCE;
}

export function familyRouteConflictScore(route, railY, plannedRoutes = [], reserveDistinctTracks = route.reserveDistinctTracks) {
  const candidateRoute = { ...route, railY };
  const candidate = routeSegmentsForConflict(candidateRoute);
  const candidateBounds = routeBoundsFromSegments(candidate);
  let score = 0;
  for (const other of plannedRoutes) {
    const existing = other.conflictSegments || routeSegmentsForConflict(other);
    const existingBounds = other.conflictBounds || routeBoundsFromSegments(existing);
    if (!routeBoundsOverlap(candidateBounds, existingBounds, FAMILY_CONFLICT_BOUNDS_PADDING)) continue;
    for (const a of candidate) {
      for (const b of existing) {
        if (a.kind === 'horizontal' && b.kind === 'horizontal') {
          const overlap = intervalOverlapLength(a.x1, a.x2, b.x1, b.x2);
          const gap = Math.abs(a.y1 - b.y1);
          if (overlap > 0 && gap < FAMILY_PARALLEL_GAP) {
            // A nearly coincident connector is substantially harder to read
            // than a nearby but visibly separate one.
            const similarity = 1 - gap / FAMILY_PARALLEL_GAP;
            score += (300 + overlap * 12) * similarity;
            // Even a short painted overlap can look like a new branch.
            if (reserveDistinctTracks && gap < FAMILY_PARALLEL_GAP * .40) score += 700 + overlap * 55;
          }
          continue;
        }
        if (a.kind === 'vertical' && b.kind === 'vertical') {
          const overlap = intervalOverlapLength(a.y1, a.y2, b.y1, b.y2);
          const xGap = Math.abs(a.x1 - b.x1);
          if (overlap > 0 && xGap < FAMILY_VERTICAL_CLEARANCE) {
            score += 95 * (1 - xGap / FAMILY_VERTICAL_CLEARANCE) + overlap * 8;
          }
          continue;
        }
        const horizontal = a.kind === 'horizontal' ? a : b.kind === 'horizontal' ? b : null;
        const vertical = a.kind === 'vertical' ? a : b.kind === 'vertical' ? b : null;
        if (!horizontal || !vertical) continue;
        if (
          between(vertical.x1, horizontal.x1 - FAMILY_CROSSING_MARGIN, horizontal.x2 + FAMILY_CROSSING_MARGIN)
          && between(horizontal.y1, vertical.y1 - FAMILY_CROSSING_MARGIN, vertical.y2 + FAMILY_CROSSING_MARGIN)
        ) score += reserveDistinctTracks ? 130 : 52;
      }
    }
  }
  return score;
}

export function planFamilyRoutes(familyGroups, pointForId, ancestorArrowIds = [], visiblePersonIds = [], {paint = false} = {}) {
  // Keep the established layout evaluation independent of screen-control
  // placement. These rails are replanned only after the cards are positioned.
  const arrowHeight = paint ? ANCESTOR_ARROW_RAIL_CLEARANCE : PLACEMENT_ARROW_RAIL_CLEARANCE;
  const arrowMargin = paint ? ANCESTOR_ARROW_X_MARGIN : PLACEMENT_ARROW_X_MARGIN;
  const candidates = [];
  const arrowIds = new Set(ancestorArrowIds);
  const obstacleIds = new Set([...visiblePersonIds, ...ancestorArrowIds,
    ...familyGroups.flatMap(group => [...group.parents, ...group.children])]);
  const arrowPoints = [...obstacleIds]
    .map(id => ({ id, point: pointForId(id), hasArrow: arrowIds.has(id) }))
    .filter(entry => entry.point);

  familyGroups.forEach(group => {
    const parentPoints = group.parents.map(pointForId).filter(Boolean);
    const children = group.children
      .map(id => ({ id, point: pointForId(id) }))
      .filter(entry => entry.point);
    if (!parentPoints.length || !children.length) return;

    const source = averagePoint(parentPoints);
    const childYs = children.map(entry => entry.point.y);
    const averageChildY = average(childYs);
    const direction = source.y >= averageChildY ? 1 : -1;
    const childAnchorY = direction > 0 ? Math.min(...childYs) : Math.max(...childYs);
    const parentMinX = Math.min(...parentPoints.map(point => point.x));
    const parentMaxX = Math.max(...parentPoints.map(point => point.x));
    const minX = Math.min(source.x, ...children.map(entry => entry.point.x));
    const maxX = Math.max(source.x, ...children.map(entry => entry.point.x));
    const generationSpan = Math.abs(source.y - childAnchorY);
    const stemRange = familyStemRange(generationSpan);

    candidates.push({
      ...group,
      source,
      parentPoints,
      parentMinX,
      parentMaxX,
      children,
      direction,
      childAnchorY,
      minX,
      maxX,
      generationSpan,
      stemRange,
      reserveDistinctTracks: paint,
    });
  });

  // A visible plaque between the parents blocks their rail even when that
  // person has no displayed children (and therefore no planned route).
  // Move the couple junction toward its own children, not through the plaque.
  const coupleLanes = [];
  for (const route of [...candidates].sort((a, b) =>
    (a.parentMaxX - a.parentMinX) - (b.parentMaxX - b.parentMinX)
    || String(a.familyId).localeCompare(String(b.familyId)))) {
    if (route.parentPoints.length < 2) continue;
    const occupied = new Set(coupleLanes
      .filter(other => Math.abs(other.source.y - route.source.y) < FAMILY_ROUTE_EPSILON
        && (Math.abs(other.parentMinX - route.parentMinX) > FAMILY_ROUTE_EPSILON || Math.abs(other.parentMaxX - route.parentMaxX) > FAMILY_ROUTE_EPSILON)
        && intervalOverlapLength(other.parentMinX, other.parentMaxX, route.parentMinX, route.parentMaxX) > FAMILY_ROUTE_EPSILON)
      .map(other => other.parentBarLane));
    const parentIds = new Set(route.parents);
    route.parentObstacles = arrowPoints.filter(({id, point, hasArrow}) =>
      !parentIds.has(id) && point.x > route.parentMinX && point.x < route.parentMaxX &&
      route.source.y >= point.y - PLAQUE.height * .60 &&
      route.source.y < point.y + (hasArrow ? arrowHeight : ANCESTOR_ARROW_TOP + .10));
    let lane = route.parentObstacles.length ? 1 : 0;
    while (occupied.has(lane)) lane += 1;
    route.parentBarLane = lane;
    route.parentBarY = route.source.y - route.direction * (
      lane ? Math.min((paint && route.direction > 0 ? COMPACT_CAPTION_CLEARANCE : FAMILY_OVERPASS_CLEARANCE) + (lane - 1) * FAMILY_OVERPASS_STEP, route.generationSpan * (paint ? .68 : .48)) : 0
    );
    if (lane) route.stemRange = familyStemRange(Math.abs(route.parentBarY - route.childAnchorY));
    coupleLanes.push(route);
  }

  // Projection can introduce tiny differences between children in the same row.
  // Group those sub-pixel ties before applying the lane and family tiebreakers.
  const rowOrder = y => Math.round(y * 1e6);
  candidates.sort((a, b) => (
    rowOrder(a.childAnchorY) - rowOrder(b.childAnchorY)
    || (Number(a.lane) || 0) - (Number(b.lane) || 0)
    || a.minX - b.minX
    || a.maxX - b.maxX
    || String(a.familyId).localeCompare(String(b.familyId))
  ));

  // Optimize against all nearby routes, not only the ones placed earlier.
  // In crowded views perform bounded reverse/forward improvement passes.
  const joinedRails = (route, neighbors) => paint && !route.directSingleChild
    ? neighbors.filter(other=>!other.directSingleChild &&
      Math.abs(route.railY-other.railY)<.205 &&
      intervalOverlapLength(route.minX,route.maxX,other.minX,other.maxX)>.02).length : 0;
  const householdCrossings = (route, neighbors) => {
    if (!paint || route.parents.length!==2) return 0;
    const parts = route.conflictSegments || routeSegmentsForConflict(route);
    let n=0;
    const inside = (q,a,b)=>q>Math.min(a,b)+FAMILY_ROUTE_EPSILON && q<Math.max(a,b)-FAMILY_ROUTE_EPSILON;
    for (const other of neighbors) {
      if (other.familyId===route.familyId || other.parents.length!==2
        || route.parents.filter(id=>other.parents.includes(id)).length!==1) continue;
      for (const a of parts) for (const b of other.conflictSegments || routeSegmentsForConflict(other)) {
        if (a.kind===b.kind) continue;
        const h=a.kind==='horizontal'?a:b,v=a.kind==='vertical'?a:b;
        if(inside(v.x1,h.x1,h.x2)&&inside(h.y1,v.y1,v.y2)) n++;
      }
    }
    return n;
  };
  const chooseRoute = (route, neighbors) => {
    const options = [];
    const sourceXs = familySourceCandidates(route,paint);
    if (shouldSnapSingleChildRoute(route)) {
      const direct = {...route,directSingleChild:true,stemLength:route.generationSpan,routeSlot:0,sourceSlot:0,railY:route.children[0].point.y};
      const clearanceCost = foreignArrowClearanceCost(direct, arrowPoints, arrowHeight, arrowMargin);
      const cost = familyRouteConflictScore(direct,direct.railY,neighbors);
      const householdCross = householdCrossings(direct,neighbors);
      if(cost===0 && clearanceCost===0 && householdCross===0)return cacheRouteConflictGeometry({...direct,cost,clearanceCost});
      options.push({...direct,cost,clearanceCost,joins:0,householdCross});
    }
    const ownChildren = new Set(route.children.map(entry => entry.id));
    const foreignArrows = arrowPoints.filter(({id, point}) => (
      !ownChildren.has(id)
      && point.x >= route.minX - FAMILY_TRUNK_SHIFT_MAX - arrowMargin
      && point.x <= route.maxX + FAMILY_TRUNK_SHIFT_MAX + arrowMargin
    ));
    const direction = route.direction;
    const extraSlots = foreignArrows.map(({point}) => (
      (point.y + arrowHeight - route.childAnchorY) * direction
    )).filter(value => value >= route.stemRange.minimum && value <= route.stemRange.maximum);
    const nearbyRailSlots = neighbors.filter(other => (
      other.maxX > route.minX && other.minX < route.maxX
    )).flatMap(other => [other.railY - FAMILY_PARALLEL_GAP, other.railY + FAMILY_PARALLEL_GAP])
      .map(y => (y - route.childAnchorY) * direction)
      .filter(value => value >= route.stemRange.minimum && value <= route.stemRange.maximum);
    // Add candidates just below an unrelated caption instead of only
    // shifting above the child's arrow or using evenly spaced bands.
    const captionSlots = paint ? arrowPoints.filter(({id,point})=>!ownChildren.has(id) &&
      point.x >= route.minX - NAMEPLATE_HALF_CLEARANCE && point.x <= route.maxX + NAMEPLATE_HALF_CLEARANCE)
      .map(({point})=>(point.y-COMPACT_CAPTION_CLEARANCE-.06-route.childAnchorY)*direction)
      .filter(value=>value>=route.stemRange.minimum && value<=route.stemRange.maximum) : [];
    const stems = [...new Set([...familyStemCandidates(route.stemRange, paint), ...extraSlots, ...nearbyRailSlots, ...captionSlots])];
    stems.forEach((stemLength, stemIndex) => {
      const railY = railYForStem(route, stemLength);
      sourceXs.forEach((sourceX, sourceIndex) => {
        const candidateRoute = {
          ...route,
          source: { ...route.source, x: sourceX },
          minX: Math.min(sourceX, ...route.children.map(entry => entry.point.x)),
          maxX: Math.max(sourceX, ...route.children.map(entry => entry.point.x)),
          directSingleChild:false,stemLength,railY,routeSlot:stemIndex,sourceSlot:sourceIndex,
        };
        const collision = familyRouteConflictScore(candidateRoute, railY, neighbors);
        const stemDeviation = Math.abs(stemLength - route.stemRange.preferred);
        const trunkShift = Math.abs(sourceX - route.source.x);
        const arrowPenalty = foreignArrowClearanceCost(candidateRoute, arrowPoints, arrowHeight, arrowMargin);
        const span = candidateRoute.maxX - candidateRoute.minX;
        const proximity = paint && route.children.length === 1 ? span*12 : 0;
        options.push({...candidateRoute,cost:collision+stemDeviation*1.5+trunkShift*8+proximity,clearanceCost:arrowPenalty,joins:joinedRails(candidateRoute,neighbors),householdCross:householdCrossings(candidateRoute,neighbors)});
      });
    });
    options.sort((a,b)=>a.joins-b.joins||a.clearanceCost-b.clearanceCost||a.householdCross-b.householdCross||a.cost-b.cost||a.routeSlot-b.routeSlot||a.sourceSlot-b.sourceSlot);
    return cacheRouteConflictGeometry(options[0]);
  };
  const planned=[];
  for(const route of candidates)planned.push(chooseRoute(route,planned));
  if(planned.length>=2){
    for(let pass=0;pass<2;pass++){
      let changed=false;
      for(let j=0;j<planned.length;j++){
        const i=pass===0?planned.length-1-j:j, old=planned[i], original=candidates[i];
        const nearby=planned.filter((r,k)=>k!==i&&routeBoundsOverlap(old.conflictBounds,r.conflictBounds,
          Math.max(original.generationSpan,FAMILY_TRUNK_SHIFT_MAX)+FAMILY_CONFLICT_BOUNDS_PADDING));
        if(!nearby.length)continue;
        const oldClearance = foreignArrowClearanceCost(old,arrowPoints,arrowHeight,arrowMargin);
        const previous = familyRouteConflictScore(old,old.railY,nearby);
        if(previous<=0 && oldClearance<=0)continue;
        const next=chooseRoute(original,nearby);
        const newClearance = foreignArrowClearanceCost(next,arrowPoints,arrowHeight,arrowMargin);
        const nextScore=familyRouteConflictScore(next,next.railY,nearby);
        const oldJoins = joinedRails(old,nearby), newJoins = joinedRails(next,nearby);
        const oldHousehold = householdCrossings(old,nearby), newHousehold = householdCrossings(next,nearby);
        if(newJoins<oldJoins || (newJoins===oldJoins && (newClearance < oldClearance - 1e-7 ||
          (Math.abs(newClearance-oldClearance)<1e-7 && (newHousehold<oldHousehold ||
            (newHousehold===oldHousehold && nextScore+1e-7<previous)))))){
          planned[i]=next;changed=true;
        }
      }
      if(!changed)break;
    }
  }

  // Two tracks sharing a parent sometimes need to change slots together.
  // A greedy single-track move can transiently add a crossing, so that
  // otherwise-clear combination would never be tried.
  if (paint) {
    const slotOptions = route => {
      if (route.directSingleChild) return [route];
      return [route,...familyStemCandidates(route.stemRange,true).map(stemLength=>
        cacheRouteConflictGeometry({...route,stemLength,railY:railYForStem(route,stemLength)}))]
        .filter((candidate,index,options)=>options.findIndex(q=>Math.abs(q.railY-candidate.railY)<1e-5)===index)
        .map(candidate=>({...candidate,clearanceCost:foreignArrowClearanceCost(candidate,arrowPoints,arrowHeight,arrowMargin)}))
        .filter(candidate=>candidate.clearanceCost<=route.clearanceCost+1e-6);
    };
    let considered=0;
    for(let i=0;i<planned.length && considered<16;i++) for(let j=i+1;j<planned.length && considered<16;j++) {
      const a=planned[i],b=planned[j];
      const start=householdCrossings(a,[b]);
      if(!start)continue;
      considered++;
      const neighbors=planned.filter((r,k)=>k!==i&&k!==j &&
        (routeBoundsOverlap(r.conflictBounds,a.conflictBounds,a.generationSpan)||
          routeBoundsOverlap(r.conflictBounds,b.conflictBounds,b.generationSpan)));
      const joins=(a,b)=>joinedRails(a,[b,...neighbors])+joinedRails(b,neighbors);
      const maxJoins=joins(a,b);
      let top=[a,b], crossings=start, cost=Infinity;
      const leftSlots=slotOptions(a),rightSlots=slotOptions(b);
      for (const left of leftSlots) for (const right of rightSlots) {
        const n=householdCrossings(left,[right]);
        if(n>=start || n>crossings || joins(left,right)>maxJoins)continue;
        const c=familyRouteConflictScore(left,left.railY,neighbors)+familyRouteConflictScore(right,right.railY,neighbors)+
          Math.abs(left.railY-a.railY)+Math.abs(right.railY-b.railY);
        if(n<crossings || c<cost){crossings=n;cost=c;top=[left,right];}
      }
      planned[i]=top[0];planned[j]=top[1];
    }
  }
  markFamilyCrossings(planned,paint);
  return planned;
}


// Do not disturb an already legible set of tracks. Only replan the
// rendered strokes when the established planner made a false junction.
export function planDisplayedFamilyRoutes(families, point, arrows, people, established) {
  const routes = established || planFamilyRoutes(families,point,arrows,people);
  const rails = routes.flatMap(route => route.conflictSegments
    .filter(segment=>segment.kind==='horizontal').map(segment=>({...segment,route})));
  const overlap = rails.some((a,i) => rails.slice(i+1).some(b=>a.route!==b.route &&
    Math.abs(a.y1 - b.y1) < FAMILY_PARALLEL_GAP * .40 &&
    intervalOverlapLength(a.x1,a.x2,b.x1,b.x2) > .02
  ));
  const needsShorterJunction = routes.some(route=>!route.directSingleChild && route.children.length===1 &&
    familySourceCandidates(route,true).some(x=>Math.abs(x-route.children[0].point.x) + .25 <
      Math.abs(route.source.x-route.children[0].point.x)));
  const visible = [...new Set([...people,...families.flatMap(g=>[...g.parents,...g.children])])]
    .map(point).filter(Boolean);
  const nameplateConflict = rails.some(h=>h.key==='rail' && visible.some(p=>
    p.y-h.y1 > 0 && p.y-h.y1 < COMPACT_CAPTION_CLEARANCE &&
    h.x1 <= p.x+NAMEPLATE_HALF_CLEARANCE && h.x2 >= p.x-NAMEPLATE_HALF_CLEARANCE));
  const sharedParentCrossing = routes.some((route,i) => Object.keys(route.crossings || {}).length &&
    route.parents.length===2 && routes.some((other,j)=>i!==j && other.parents.length===2
      && route.parents.filter(id=>other.parents.includes(id)).length===1));
  if (overlap || needsShorterJunction || nameplateConflict || sharedParentCrossing) {
    return planFamilyRoutes(families,point,arrows,people,{paint:true});
  }
  // Drawing gaps must not feed back into household placement or its cached routes.
  const displayed = routes.map(route=>({...route}));
  markFamilyCrossings(displayed,true);
  return displayed;
}

// Unrelated controls and artwork must be clear of every segment, not
// just the main rail. A route may enter its own child's ancestor control.
function foreignArrowClearanceCost(route, arrowPoints, arrowHeight, arrowMargin) {
  const ownParents = new Set(route.parents);
  const ownChildren = new Set(route.children.map(entry => entry.id));
  let cost = 0;
  const segments = familyRouteParts(route);
  for (const {id, point, hasArrow} of arrowPoints) {
    for (const {key, points: [[x1,y1],[x2,y2]]} of segments) {
      // Only the intended endpoint may enter its own plaque. In particular
      // the trunk between two parents may not enter either nameplate.
      if (ownParents.has(id) && (key === 'partners' || key.startsWith('partner:') ||
          (route.parents.length === 1 && key === 'trunk'))) continue;
      if (ownChildren.has(id) && key.startsWith('child:') &&
          route.children[Number(key.split(':')[1])]?.id === id) continue;
      const ownEndpoint = ownParents.has(id) || ownChildren.has(id);
      const margin = ownEndpoint ? NAMEPLATE_HALF_CLEARANCE
        : Math.max(NAMEPLATE_HALF_CLEARANCE, hasArrow ? arrowMargin : 0);
      const ceiling = point.y + (hasArrow && !ownEndpoint ? arrowHeight : ANCESTOR_ARROW_TOP + .10);
      const left = Math.min(x1,x2), right = Math.max(x1,x2);
      const bottom = Math.min(y1,y2), top = Math.max(y1,y2);
      // Vertical routes may legitimately need narrow gaps between cards;
      // reserve the taller compact caption envelope for horizontal rails.
      const floor = point.y - (route.reserveDistinctTracks && key === 'rail' ?
        COMPACT_CAPTION_CLEARANCE : PLAQUE.height * .60);
      if (right < point.x - margin || left > point.x + margin ||
          top < floor || bottom >= ceiling - FAMILY_ROUTE_EPSILON) continue;
      const depth = Math.abs(top - bottom) < FAMILY_ROUTE_EPSILON
        ? ceiling - bottom
        : Math.min(top, ceiling) - Math.max(bottom, floor);
      // Only count the segment inside the actual obstacle. Penalizing a
      // whole stem down to its rail used to reward coincident high rails
      // in dense rows even when the competing stems cleared equally well.
      cost += 280 + Math.max(0, depth) * 180;
    }
  }
  return cost;
}

// Real rendered rail intersections, including different origin families
// with a shared parent, must count when selecting a household placement.
export function renderedRouteLayoutScore(routes) {
  let score = 0;
  for (let i=0; i<routes.length; i++) {
    const route = routes[i];
    score += (route.clearanceCost || 0) * 100;
    score += Object.values(route.crossings || {}).flat().length * 52;
    score += familyRouteConflictScore(route,route.railY,routes.slice(0,i));
  }
  return score;
}

export class GlobeScene {
  constructor(canvas, onSelect) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mapCanvas = document.getElementById('mapCanvas');
    this.hoverCard = document.getElementById('personHover');
    this.globeRenderer = this.mapCanvas
      ? new GlobeWebGLRenderer(this.mapCanvas, ATLAS_TEXTURE_URL, () => this.requestDraw())
      : null;
    this.onSelect = onSelect;
    this.people = [];
    this.relationships = [];
    this.positions = new Map();
    this.hitAreas = [];
    this.relationshipPlan = emptyRelationshipPlan();
    this.relationshipPlanToken = 0;
    this.homeId = null;
    this.focusedId = null;
    this.hoveredId = null;
    this.hoverCandidateId = null;
    this.hoverTimer = null;
    this.hoverPointer = null;
    this.yaw = 0;
    this.pitch = 0;
    this.cameraGap = DEFAULT_GAP;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.targetCameraGap = this.cameraGap;
    this.zoomAnchor = null;
    this.drag = null;
    this.touches = new Map();
    this.pinch = null;
    this.needsDraw = false;
    this.motionFrame = null;
    this.focusFrame = null;
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.phoneNameplate = matchMedia(PHONE_NAMEPLATE_QUERY);
    this.phoneNameplate.addEventListener?.('change', () => this.requestDraw());
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    window.addEventListener('ancestry-photo-loaded', () => this.requestDraw());
    this.bind();
    this.resize();
  }

  setFamily(people, relationships = []) {
    this.clearHover();
    this.people = people;
    this.relationships = relationships;
    this.homeId = people.find(person => person.role === 'root')?.id || people[0]?.id || null;
    this.positions = layoutSample(people, RADIUS, relationships);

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

    const finishPlan = () => {
      if (token !== this.relationshipPlanToken) return;
      const familyRoutes = planDisplayedFamilyRoutes(
        familyGroups,
        id => this.surfaceXY(this.positions.get(id)), [], [...knownIds],
      );
      if (token !== this.relationshipPlanToken) return;
      this.relationshipPlan = { ...basePlan, familyRoutes, ready: true };
      this.requestDraw();
    };

    if (people.length >= RELATIONSHIP_PLAN_DEFER_THRESHOLD) {
      if (typeof globalThis.requestIdleCallback === 'function') {
        globalThis.requestIdleCallback(finishPlan, { timeout: 250 });
      } else {
        setTimeout(finishPlan, 32);
      }
    } else {
      finishPlan();
    }
    this.requestDraw();
  }

  get radius() { return RADIUS; }
  get diameter() { return RADIUS * 2; }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.canvas.dataset.dpr = String(dpr);
    this.globeRenderer?.resize(rect.width, rect.height, dpr);
    this.clearHover();
    this.requestDraw();
  }

  cameraAt(gap) {
    const dpr = Number(this.canvas.dataset.dpr || 1);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    const focal = Math.min(w, h) * 1.04;
    const centerZ = RADIUS + gap;
    const behavior = cameraBehavior(gap, MIN_GAP, OVERVIEW_GAP);
    const probe = {
      cx: w / 2,
      cy: 0,
      focal,
      centerZ,
      near: 0.1,
      dpr,
      ...behavior,
    };
    const bounds = projectedSphereVerticalBounds(probe, RADIUS);
    const cy = bounds ? h / 2 - bounds.centerY : h / 2;
    return { ...probe, cy };
  }

  camera() {
    return this.cameraAt(this.cameraGap);
  }

  bind() {
    this.canvas.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch' && (this.touches.size || this.drag)) return;
      this.clearHover();
      this.canvas.setPointerCapture(event.pointerId);
      if (event.pointerType === 'touch') {
        this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (this.touches.size >= 2) {
          if (!this.pinch) this.beginPinch();
          return;
        }
      }
      this.cancelFocus();
      this.stopMotion();
      this.beginDrag(event.pointerId, event.clientX, event.clientY);
    });

    this.canvas.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') {
        if (!this.touches.has(event.pointerId)) return;
        this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (this.pinch) {
          if (this.pinch.ids.includes(event.pointerId)) this.updatePinch();
          return;
        }
      } else if (this.touches.size) {
        return;
      }
      if (!this.drag) {
        this.updateHover(event);
        return;
      }
      if (event.pointerId != null && event.pointerId !== this.drag.pointerId) return;
      const dx = event.clientX - this.drag.x;
      const dy = event.clientY - this.drag.y;
      if (Math.hypot(dx, dy) > 3) this.drag.moved = true;
      const sensitivity = cameraBehavior(this.cameraGap, MIN_GAP, OVERVIEW_GAP).dragSensitivity;
      this.targetYaw = this.drag.yaw - dx * sensitivity;
      this.targetPitch = clamp(this.drag.pitch - dy * sensitivity, -1.08, 1.08);
      if (this.reduceMotion) {
        this.yaw = this.targetYaw;
        this.pitch = this.targetPitch;
        this.requestDraw();
      } else {
        this.requestMotion();
      }
    });

    this.canvas.addEventListener('pointerup', event => this.endPointer(event, false));
    this.canvas.addEventListener('pointercancel', event => this.endPointer(event, true));
    this.canvas.addEventListener('lostpointercapture', event => this.endPointer(event, true));
    this.canvas.addEventListener('pointerleave', () => this.clearHover());

    this.canvas.addEventListener('wheel', event => {
      event.preventDefault();
      const direction = Math.sign(event.deltaY);
      if (!direction || this.touches.size) return;
      this.clearHover();
      // Cancel an in-flight focus animation before applying a wheel gesture.
      // Otherwise its next frame overwrites the zoom camera and causes jumps.
      if(this.focusFrame){this.cancelFocus();this.stopMotion();}
      const camera=this.camera(),rect=this.canvas.getBoundingClientRect();
      const pointer=Number.isFinite(event.clientX)&&Number.isFinite(event.clientY);
      const focused=!pointer?this.focusedScreenPoint(camera):null;
      const x=pointer?event.clientX-rect.left:(focused?.x??rect.width/2);
      const y=pointer?event.clientY-rect.top:(focused?.y??rect.height/2);
      const local=focused?this.positions.get(this.focusedId):surfaceUnderPointer(x,y,camera,RADIUS,this.yaw,this.pitch);
      const center=local?null:surfaceUnderPointer(rect.width/2,rect.height/2,camera,RADIUS,this.yaw,this.pitch);
      const previous = {gap:this.cameraGap,yaw:this.yaw,pitch:this.pitch};
      this.wheelZoomGuard = direction < 0 ? {previous,frame:{x,y}} : null;
      this.zoomAnchor=local?{local,x,y}:center?{local:center,x:rect.width/2,y:rect.height/2}:null;
      this.targetYaw=this.yaw;this.targetPitch=this.pitch;
      this.targetCameraGap = clamp(
        this.targetCameraGap * Math.exp(direction * 0.13),
        MIN_GAP,
        ABSOLUTE_MAX_GAP,
      );
      if (this.reduceMotion) {
        this.cameraGap = this.targetCameraGap;
        this.applyZoomAnchor();
        this.finishWheelZoom();
        this.zoomAnchor = null;
        this.requestDraw();
      } else {
        this.requestMotion();
      }
    }, { passive: false });
  }

  beginDrag(pointerId, x, y, moved = false) {
    this.drag = { pointerId, x, y, yaw: this.yaw, pitch: this.pitch, moved };
  }

  pinchFrame(ids) {
    const [first, second] = ids.map(id => this.touches.get(id));
    if (!first || !second) return null;
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (first.x + second.x) / 2 - rect.left,
      y: (first.y + second.y) / 2 - rect.top,
      distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
    };
  }

  beginPinch() {
    const ids = [...this.touches.keys()].slice(0, 2);
    const frame = this.pinchFrame(ids);
    if (!frame) return;
    this.cancelFocus();
    this.stopMotion();
    // A two-finger gesture should never also select a plaque on release.
    this.drag = null;
    this.pinch = {
      ids,
      distance: frame.distance,
      local: surfaceUnderPointer(frame.x, frame.y, this.camera(), RADIUS, this.yaw, this.pitch),
    };
    this.requestDraw();
  }

  updatePinch() {
    const frame = this.pinchFrame(this.pinch.ids);
    if (!frame) return;
    const gap = clamp(this.cameraGap * this.pinch.distance / frame.distance, MIN_GAP, ABSOLUTE_MAX_GAP);
    const previous = gap < this.cameraGap
      ? { gap: this.cameraGap, yaw: this.yaw, pitch: this.pitch }
      : null;
    // Use the previous separation so a change of direction responds
    // immediately, even after reaching either zoom limit.
    this.pinch.distance = frame.distance;
    this.cameraGap = this.targetCameraGap = gap;
    if (this.pinch.local) {
      this.zoomAnchor = { local: this.pinch.local, x: frame.x, y: frame.y };
      this.applyZoomAnchor();
      this.zoomAnchor = null;
    }
    if (previous) this.keepTreeInZoomView(previous, frame);
    this.requestDraw();
  }

  finishWheelZoom() {
    const guard = this.wheelZoomGuard;
    this.wheelZoomGuard = null;
    if (guard) this.keepTreeInZoomView(guard.previous, guard.frame);
  }

  keepTreeInZoomView(previous, frame) {
    const camera = this.camera();
    const onScreen = (local, view, yaw, pitch) => {
      if (!local) return null;
      const unit = rotatePoint(local, yaw, pitch);
      const projected = projectSpherePoint(unit, view, RADIUS);
      return isVisible(unit, projected) && this.projectedInViewport(projected, view, 0)
        ? projected : null;
    };
    if (this.people.some(person =>
      onScreen(this.positions.get(person.id), camera, this.yaw, this.pitch)
    )) return;

    // An empty-map zoom can magnify the background until the whole branch
    // slides out. Only rescue a branch that was on-screen before this step.
    const previousCamera = this.cameraAt(previous.gap);
    let nearest = null;
    let distance = Infinity;
    for (const person of this.people) {
      const local = this.positions.get(person.id);
      const point = onScreen(local, previousCamera, previous.yaw, previous.pitch);
      if (!point) continue;
      const d = Math.hypot(point.x - frame.x, point.y - frame.y);
      if (d < distance) {
        distance = d;
        nearest = local;
      }
    }
    if (!nearest) return;
    this.zoomAnchor = { local: nearest, x: frame.x, y: frame.y };
    if (!this.applyZoomAnchor(camera) || !onScreen(nearest,camera,this.yaw,this.pitch)) {
      // An off-center gesture can request a point outside the visible globe.
      // Keep the nearest previously visible person in view at the new scale.
      const front = yawPitchToFront(nearest);
      this.yaw = this.targetYaw = front.yaw;
      this.pitch = this.targetPitch = front.pitch;
    }
    if (this.pinch) this.pinch.local = nearest;
    this.zoomAnchor = null;
  }

  endPointer(event, canceled) {
    if (event.pointerType === 'touch' || this.touches.has(event.pointerId)) {
      if (!this.touches.delete(event.pointerId)) return;
      if (this.pinch) {
        if (!this.pinch.ids.includes(event.pointerId)) return;
        this.pinch = null;
        if (this.touches.size >= 2) this.beginPinch();
        else if (this.touches.size) {
          const [[id, point]] = this.touches;
          this.beginDrag(id, point.x, point.y, true);
        }
        this.requestDraw();
        return;
      }
    }
    if (!this.drag || (event.pointerId != null && event.pointerId !== this.drag.pointerId)) return;
    const moved = this.drag.moved;
    this.drag = null;
    if (canceled) this.clearHover();
    else if (!moved) this.pick(event.offsetX, event.offsetY);
  }

  applyZoomAnchor(camera = this.camera()) {
    if (!this.zoomAnchor) return false;
    const local = this.zoomAnchor.local;
    if (!local) return false;
    const solved = solveFocusedZoomAnchor({
      local,
      yaw: this.yaw,
      pitch: this.pitch,
      camera,
      radius: RADIUS,
      target: this.zoomAnchor,
    });
    if (!solved.solved) return false;
    this.yaw = solved.yaw;
    this.pitch = solved.pitch;
    this.targetYaw = solved.yaw;
    this.targetPitch = solved.pitch;
    return true;
  }

  requestMotion() {
    if (this.motionFrame) return;
    const tick = () => {
      const yawDelta = shortestAngle(this.yaw, this.targetYaw);
      const pitchDelta = this.targetPitch - this.pitch;
      const gapDelta = this.targetCameraGap - this.cameraGap;
      const behavior = cameraBehavior(this.cameraGap, MIN_GAP, OVERVIEW_GAP);
      this.yaw += yawDelta * behavior.motionEase;
      this.pitch += pitchDelta * behavior.motionEase;
      this.cameraGap += gapDelta * 0.14;
      if (this.zoomAnchor) this.applyZoomAnchor();
      const settled = Math.abs(yawDelta) < 0.00028
        && Math.abs(pitchDelta) < 0.00028
        && Math.abs(gapDelta) < 0.007;
      if (settled) {
        this.yaw = this.targetYaw;
        this.pitch = this.targetPitch;
        this.cameraGap = this.targetCameraGap;
        if (this.zoomAnchor) this.applyZoomAnchor(this.cameraAt(this.cameraGap));
        this.finishWheelZoom();
        this.zoomAnchor = null;
        this.motionFrame = null;
        this.requestDraw();
        return;
      }
      this.requestDraw();
      this.motionFrame = requestAnimationFrame(tick);
    };
    this.motionFrame = requestAnimationFrame(tick);
  }

  stopMotion() {
    if (this.motionFrame) cancelAnimationFrame(this.motionFrame);
    this.motionFrame = null;
    this.wheelZoomGuard = null;
    this.zoomAnchor = null;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.targetCameraGap = this.cameraGap;
  }

  cancelFocus() {
    if (this.focusFrame) cancelAnimationFrame(this.focusFrame);
    this.focusFrame = null;
  }

  focus(id, { resetZoom = false, zoomToPerson = false, fitGap = null, targetPoint = null } = {}) {
    const local = this.positions.get(id);
    if (!local) return;
    this.clearHover();
    this.stopMotion();
    this.cancelFocus();
    this.focusedId = id;
    // Search navigation should bring a plaque into readable view even when
    // the globe was previously zoomed far out.
    const targetGap = Number.isFinite(fitGap) ? clamp(fitGap, MIN_GAP, OVERVIEW_GAP) : resetZoom || zoomToPerson ? DEFAULT_GAP : this.cameraGap;
    const targetCamera = this.cameraAt(targetGap);
    const dpr = targetCamera.dpr || 1;
    const viewportWidth = this.canvas.width / dpr;
    const viewportHeight = this.canvas.height / dpr;
    const desiredPoint = {
      x: clamp(Number(targetPoint?.x) || targetCamera.cx, 0, viewportWidth),
      y: clamp(Number(targetPoint?.y) || viewportHeight / 2, 0, viewportHeight),
    };
    const front = yawPitchToFront(local);
    const centered = solveFocusedZoomAnchor({
      local,
      yaw: front.yaw,
      pitch: front.pitch,
      camera: targetCamera,
      radius: RADIUS,
      target: desiredPoint,
      iterations: 10,
    });
    const target = centered.solved ? centered : front;
    this.animateCameraTo(target,targetGap);
  }

  // Frame the already displayed topology without opening a branch or changing selection.
  fitOpenFamily(bounds) {
    return this.fitVisibleLine(this.focusedId, bounds, { readableOnly: true });
  }

  fitVisibleLine(focusedId, bounds, { readableOnly = false } = {}) {
    const knownPeople = new Map((this.people || []).map(person => [person.id, person]));
    const units = [...this.positions].map(([id,unit]) => ({unit,person:knownPeople.get(id)}));
    const {left,right,top,bottom} = bounds || {};
    if (!units.length || ![left,right,top,bottom].every(Number.isFinite) ||
        right <= left || bottom <= top) return false;
    const xy = units.map(({unit})=>this.surfaceXY(unit));
    const midway = key => (Math.min(...xy.map(p=>p[key]))+Math.max(...xy.map(p=>p[key])))/2;
    const center = tangentPoint(midway('x'),midway('y'),RADIUS);
    const front = yawPitchToFront(center);
    const desired = {x:(left+right)/2,y:(top+bottom)/2};
    const artwork = plaqueArtworkGeometry(520);
    const phonePlate = this.phoneNameplate?.matches ? phoneNameplateBounds(artwork,520) : null;
    const projectionAt = (gap,target) => {
      const camera = this.cameraAt(gap);
      const tier = tierForCamera(camera,gap,Boolean(phonePlate));
      const centered = solveFocusedZoomAnchor({local:center,...front,camera,radius:RADIUS,target,iterations:12});
      const pose = centered.solved ? centered : front;
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
      let readable = true;
      for(const {unit:local,person} of units) {
        const unit = rotatePoint(local,pose.yaw,pose.pitch);
        const projected = projectSpherePoint(unit,camera,RADIUS);
        const frame = projected && projectedTangentFrame(unit,camera,RADIUS,PLAQUE.width,PLAQUE.height);
        if (!frame || (readableOnly && !isVisible(unit,projected))) return null;
        // Match the renderer: tiny cards become overview markers; larger
        // cards must fit as full projected artwork, not just as center points.
        const {mode} = plaqueDisplay(frame,tier);
        if (mode === 'dot') readable = false;
        const label = mode === 'name' ? this.compactLayout(person?.name,112,Boolean(phonePlate)) : null;
        const expanded = mode === 'portrait' ? extendPlaqueFrame(frame,artwork.baseHeight,artwork.topPadding) : null;
        const compact = mode === 'name' ? compactPortraitGeometry(frame) : null;
        const x = expanded?.center.x ?? compact?.anchor.x ?? projected.x;
        const y = expanded?.center.y ?? (compact ? compact.anchor.y + label.height/2 : projected.y);
        const rx = expanded ? Math.abs(expanded.xAxis.x)+Math.abs(expanded.yAxis.x)+4 : label ? label.width/2+4 : 8;
        const ry = expanded ? Math.abs(expanded.xAxis.y)+Math.abs(expanded.yAxis.y)*1.12+4 : label ? label.height/2+4 : 8;
        x0=Math.min(x0,x-rx);x1=Math.max(x1,x+rx);y0=Math.min(y0,y-ry);y1=Math.max(y1,y+ry);
        if (compact) {
          const b = compact.bounds;
          x0=Math.min(x0,b.x-b.width/2-4);x1=Math.max(x1,b.x+b.width/2+4);
          y0=Math.min(y0,b.y-b.height/2-4);y1=Math.max(y1,b.y+b.height/2+4);
        }
        if (expanded && phonePlate) {
          const p = rigidPlaquePlacement(expanded,520,artwork.height);
          if (p) for (const u of [phonePlate.left,phonePlate.right]) for (const v of [phonePlate.top,phonePlate.bottom]) {
            const px=p.e+p.a*u+p.c*v, py=p.f+p.b*u+p.d*v;
            x0=Math.min(x0,px-4);x1=Math.max(x1,px+4);y0=Math.min(y0,py-4);y1=Math.max(y1,py+4);
          }
        }
      }
      return {pose,x0,x1,y0,y1,readable};
    };
    const at = gap => {
      const projected = projectionAt(gap,desired);
      if (!projected) return null;
      const corrected = { x:desired.x*2-(projected.x0+projected.x1)/2,
        y:desired.y*2-(projected.y0+projected.y1)/2 };
      return projectionAt(gap,corrected) || projected;
    };
    const fits = p => p && p.x0>=left && p.x1<=right && p.y0>=top && p.y1<=bottom;
    let lo=DEFAULT_GAP,hi=ABSOLUTE_MAX_GAP,best=at(hi);
    if (!fits(best)) return false;
    for(let i=0;i<17;i++){
      const gap=(lo+hi)/2,candidate=at(gap);
      if(fits(candidate)){hi=gap;best=candidate;}else lo=gap;
    }
    if (readableOnly && !best.readable) return false;
    this.clearHover();
    this.stopMotion();
    this.cancelFocus();
    this.focusedId=focusedId;
    this.animateCameraTo(best.pose,hi);
    return true;
  }

  animateCameraTo(target,targetGap) {
    const behavior = cameraBehavior(this.cameraGap, MIN_GAP, OVERVIEW_GAP);
    const from = { yaw: this.yaw, pitch: this.pitch, gap: this.cameraGap };
    if (this.reduceMotion) {
      this.yaw = this.targetYaw = target.yaw;
      this.pitch = this.targetPitch = target.pitch;
      this.cameraGap = this.targetCameraGap = targetGap;
      this.requestDraw();
      return;
    }
    const start = performance.now();
    const tick = now => {
      const t = Math.min(1, (now - start) / behavior.focusDuration);
      const eased = t * t * (3 - 2 * t);
      this.yaw = from.yaw + shortestAngle(from.yaw, target.yaw) * eased;
      this.pitch = from.pitch + (target.pitch - from.pitch) * eased;
      this.cameraGap = from.gap + (targetGap - from.gap) * eased;
      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
      this.targetCameraGap = this.cameraGap;
      this.requestDraw();
      if (t < 1) {
        this.focusFrame = requestAnimationFrame(tick);
      } else {
        this.yaw = this.targetYaw = target.yaw;
        this.pitch = this.targetPitch = target.pitch;
        this.cameraGap = this.targetCameraGap = targetGap;
        this.focusFrame = null;
        this.requestDraw();
      }
    };
    this.focusFrame = requestAnimationFrame(tick);
  }

  focusedScreenPoint(camera = this.camera()) {
    const local = this.positions.get(this.focusedId);
    if (!local) return null;
    const unit = rotatePoint(local, this.yaw, this.pitch);
    return projectSpherePoint(unit, camera, RADIUS);
  }

  requestDraw() {
    if (this.needsDraw) return;
    this.needsDraw = true;
    requestAnimationFrame(() => this.draw());
  }

  draw() {
    this.needsDraw = false;
    const camera = this.camera();
    const ctx = this.ctx;
    const dpr = camera.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    ctx.clearRect(0, 0, w, h);
    const globeDrawn = this.globeRenderer?.render(camera, this.yaw, this.pitch, RADIUS, ctx);
    if (!globeDrawn) {
      drawSphereBase(ctx, camera, RADIUS);
      drawSphereShade(ctx, camera, RADIUS);
    }
    this.drawRelationships(camera);
    this.drawPeople(camera);
  }

  drawRelationships(camera) {
    this.projectedFamilyRails = [];
    const {
      spousePairs,
      ancestryStubs,
      familyRoutes,
      familyPairKeys,
    } = this.relationshipPlan;
    // Hidden ancestors are represented by an inline expansion control,
    // never by an unconnected line extending away from a person.
    spousePairs
      .filter(([a, b]) => !familyPairKeys.has(pairKey(a, b)))
      .forEach(([a, b]) => this.drawCoupleBar(a, b, camera));
    familyRoutes.forEach(route => this.drawFamilyRoute(route, camera));
  }

  drawCoupleBar(aId, bId, camera) {
    const a = this.surfaceXY(this.positions.get(aId));
    const b = this.surfaceXY(this.positions.get(bId));
    if (!a || !b) return;
    const metrics = relationshipLineMetrics(camera.centerZ - RADIUS);
    const y = (a.y + b.y) / 2;
    const line = [[a.x, y], [b.x, y]];
    if (this.relationshipPath?.highlightedCouples?.has(pairKey(aId, bId))) {
      // Draw a luminous halo UNDER the original routed family connector.
      const moving = Boolean(this.drag || this.motionFrame || this.focusFrame);
      const sampled = this.sampleSurfacePolyline(line, camera, moving);
      this.strokeSampledSurfacePolyline(sampled, 'rgba(255,219,37,.23)', metrics.primary + 15, moving);
      this.strokeSampledSurfacePolyline(sampled, 'rgba(255,239,114,.82)', metrics.primary + 5, moving);
    }
    this.drawSurfacePolyline(line, camera, RELATIONSHIP_COLORS.couple, metrics.primary, metrics.haloExtra, { track: true });
  }

  drawFamilyRoute(route, camera) {
    const metrics = relationshipLineMetrics(camera.centerZ - RADIUS);
    const moving = Boolean(this.drag || this.motionFrame || this.focusFrame);
    const solidRail = route.children.length > 1 ? closestChildRailSpan(route) : null;
    const direct = (!this.relationshipPath || this.relationshipPath.kind === 'surname-line')
      ? directFamilyRouteStyle(route, this.shownDirectEdges) : null;
    const sampledParts = familyRouteParts(route).flatMap(part => {
      const crossings = route.crossings?.[part.key] || [];
      const width = metrics.primary;
      return this.splitUnjoinedCrossings(part.points, crossings, camera, width)
        .flatMap(points => part.key === 'rail' && solidRail
          ? styledFamilyRail(points, solidRail) : [{points, dotted: false}])
        .flatMap(({points,dotted}) => styleDirectFamilyPart(part.key, points, direct)
          .map(piece => ({
            sampled: this.sampleSurfacePolyline(piece.points, camera, moving),
            color: RELATIONSHIP_COLORS[piece.direct ? 'direct' : part.color],
            key: part.key,
            dotted,
            width: piece.direct ? width + .5 : width,
          })))
        .filter(part => part.sampled.length);
    });
    const soleChildId = route.children.length === 1 ? route.children[0].id : null;
    for (const {sampled, key, width} of sampledParts) {
      this.registerProjectedRail(sampled,width+metrics.haloExtra,
        key.startsWith('child:') ? soleChildId : null);
    }
    const emphasized = this.relationshipPath && this.relationshipPath.kind !== 'surname-line' && route.children.some(child =>
      route.parents.some(parentId =>
        this.relationshipPath.highlightedParentChild.has(parentId + '>' + child.id)));
    if (emphasized) {
      // Reuse precisely the normal family's surface-routed geometry, so
      // the glow never cuts diagonally through a person or another generation.
      sampledParts.forEach(part => {
        this.strokeSampledSurfacePolyline(part.sampled, 'rgba(255,220,30,.26)', part.width + 15, moving);
        this.strokeSampledSurfacePolyline(part.sampled, 'rgba(255,239,112,.88)', part.width + 5, moving);
      });
    }
    sampledParts.forEach(part => this.strokeSampledSurfacePolyline(
      part.sampled,
      RELATIONSHIP_COLORS.halo,
      part.width + metrics.haloExtra,
      moving,
      { dotted: part.dotted },
    ));
    sampledParts.forEach(part => this.strokeSampledSurfacePolyline(
      part.sampled,
      part.color,
      part.width,
      moving,
      { shadow: true, dotted: part.dotted },
    ));
  }

  splitUnjoinedCrossings(points, crossings, camera, width) {
    if (!crossings.length) return [points];
    const [[from,y],[to]] = points;
    const left = Math.min(from,to), right = Math.max(from,to);
    const project = x => projectSpherePoint(
      rotatePoint(tangentPoint(x, y, RADIUS), this.yaw, this.pitch),
      camera, RADIUS + 0.012,
    );
    const result = [];
    let start = left;
    for (const x of crossings) {
      const a = project(x), b = project(x + .05);
      const scale = a && b ? Math.hypot(a.x-b.x,a.y-b.y) / .05 : 0;
      if (scale < .01) continue;
      // Keep breaks readable at both phone and desktop zoom levels while
      // preserving short segment ends and true parent/child junctions.
      const halfGap = Math.min((width + 2.8) / scale, .72, (x-left)*.45, (right-x)*.45);
      if (x - halfGap > start) result.push([[start,y],[x-halfGap,y]]);
      start = Math.max(start, x + halfGap);
    }
    if (start < right) result.push([[start,y],[right,y]]);
    return result;
  }

  drawAncestryStub(id, camera) {
    const point = this.surfaceXY(this.positions.get(id));
    if (!point) return;
    const metrics = relationshipLineMetrics(camera.centerZ - RADIUS);
    this.drawSurfacePolyline(
      [[point.x, point.y], [point.x, point.y + ANCESTRY_STUB_LENGTH]],
      camera,
      RELATIONSHIP_COLORS.continuation,
      metrics.continuation,
      metrics.haloExtra,
    );
  }

  projectedInViewport(projected, camera, margin = VIEWPORT_CULL_MARGIN_PX) {
    if (!projected) return false;
    const dpr = camera.dpr || 1;
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;
    return projected.x >= -margin
      && projected.x <= width + margin
      && projected.y >= -margin
      && projected.y <= height + margin;
  }

  surfacePolylineMayBeVisible(xyPoints, camera) {
    for (let segment = 0; segment < xyPoints.length - 1; segment += 1) {
      const a = xyPoints[segment];
      const b = xyPoints[segment + 1];
      const surfaceDistance = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const coarseSteps = Math.max(4, Math.min(
        SURFACE_LINE_CULL_MAX_STEPS,
        Math.ceil(surfaceDistance / 6),
      ));
      for (let i = 0; i <= coarseSteps; i += 1) {
        const t = i / coarseSteps;
        const local = tangentPoint(
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          RADIUS,
        );
        const unit = rotatePoint(local, this.yaw, this.pitch);
        const projected = projectSpherePoint(unit, camera, RADIUS + 0.012);
        if (isVisible(unit, projected) && this.projectedInViewport(projected, camera)) return true;
      }
    }
    return false;
  }

  sampleSurfacePolyline(xyPoints, camera, moving = Boolean(this.drag || this.motionFrame || this.focusFrame)) {
    if (!this.surfacePolylineMayBeVisible(xyPoints, camera)) return [];
    const sampled = [];
    for (let segment = 0; segment < xyPoints.length - 1; segment += 1) {
      const a = xyPoints[segment];
      const b = xyPoints[segment + 1];
      const surfaceDistance = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = surfaceLineStepCount(surfaceDistance, camera, RADIUS, moving);
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const local = tangentPoint(
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          RADIUS,
        );
        const unit = rotatePoint(local, this.yaw, this.pitch);
        const q = projectSpherePoint(unit, camera, RADIUS + 0.012);
        sampled.push(
          isVisible(unit, q) && this.projectedInViewport(q, camera)
            ? q
            : null,
        );
      }
    }
    return sampled;
  }

  strokeSampledSurfacePolyline(sampled, stroke, width, moving, { shadow = false, dotted = false } = {}) {
    if (!sampled.length) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    if (dotted) ctx.setLineDash(SIBLING_DASH_PATTERN);
    if (shadow && !moving) {
      ctx.shadowColor = RELATIONSHIP_COLORS.shadow;
      ctx.shadowBlur = 2.2;
      ctx.shadowOffsetX = 0.5;
      ctx.shadowOffsetY = 0.9;
    }
    strokeSegments(ctx, sampled);
    ctx.restore();
  }

  registerProjectedRail(sampled, width, soleChildId = null) {
    if (!this.projectedFamilyRails) return;
    for (let i=1;i<sampled.length;i++) {
      const a=sampled[i-1], b=sampled[i];
      if (a && b) this.projectedFamilyRails.push({a,b,soleChildId,halfWidth:width/2});
    }
  }

  drawSurfacePolyline(
    xyPoints,
    camera,
    stroke = null,
    width = RELATIONSHIP_LINE_WIDTH,
    haloExtra = 1.35,
    { track = false, dotted = false, soleChildId = null } = {},
  ) {
    const moving = Boolean(this.drag || this.motionFrame || this.focusFrame);
    const sampled = this.sampleSurfacePolyline(xyPoints, camera, moving);
    if (!sampled.length) return;
    if (track) this.registerProjectedRail(sampled,width+haloExtra,soleChildId);
    this.strokeSampledSurfacePolyline(
      sampled,
      RELATIONSHIP_COLORS.halo,
      width + haloExtra,
      moving,
      { dotted },
    );
    this.strokeSampledSurfacePolyline(
      sampled,
      stroke || RELATIONSHIP_COLORS.descent,
      width,
      moving,
      { shadow: true, dotted },
    );
  }

  surfaceXY(unit) {
    if (!unit) return null;
    const theta = Math.acos(clamp(-unit.z, -1, 1));
    const s = Math.sin(theta);
    if (Math.abs(s) < 1e-7) return { x: 0, y: 0 };
    const d = RADIUS * theta;
    return { x: d * unit.x / s, y: d * unit.y / s };
  }

  drawPeople(camera) {
    const ordered = [];
    this.people.forEach(person => {
      const local = this.positions.get(person.id);
      if (!local) return;
      const unit = rotatePoint(local, this.yaw, this.pitch);
      const projected = projectSpherePoint(unit, camera, RADIUS);
      if (
        isVisible(unit, projected)
        && this.projectedInViewport(projected, camera)
      ) ordered.push({ person, unit, projected });
    });
    ordered.sort((a, b) => b.projected.z - a.projected.z);
    this.hitAreas = [];
    const phone = Boolean(this.phoneNameplate?.matches);
    const tier = tierForCamera(camera,this.cameraGap,phone);
    const occupied = [];
    const candidates = [];
    for (const entry of ordered) {
      const {person,unit,projected:{x,y}} = entry;
      const frame = projectedTangentFrame(unit,camera,RADIUS,PLAQUE.width,PLAQUE.height);
      if (!frame) continue;
      entry.frame = frame;
      entry.presentation = plaqueDisplay(frame,tier);
      const {mode,width,height} = entry.presentation;
      const bounds = {id:person.id,x,y,width:mode === 'portrait' ? width * (phone ? PHONE_NAMEPLATE_SCALE : 1) : 10,
        height:mode === 'portrait' ? height * 1.24 : 10};
      if (mode === 'name') {
        entry.compactPortrait = compactPortraitGeometry(frame);
        if (entry.compactPortrait) {
          occupied.push({...entry.compactPortrait.bounds,id:person.id});
          candidates.push(entry);
          continue;
        }
      }
      occupied.push(bounds);
    }
    candidates.sort((a,b) => Number(b.person.id === this.focusedId) - Number(a.person.id === this.focusedId)
      || a.projected.z - b.projected.z);
    const labels = new Map();
    const portraits = [...occupied];
    for (const {person,compactPortrait:{anchor,bounds:portrait}} of candidates) {
      const label = findCompactLabel(person.name,anchor,portrait,portraits.filter(o=>o.id!==person.id),
        occupied.filter(o=>o.id!==person.id),(name,cap,font)=>this.compactLayout(name,cap,phone,font),phone);
      occupied.push({...label.bounds,id:person.id});
      labels.set(person.id,label);
    }
    ordered.forEach(entry => this.drawPlaque(entry, camera, labels.get(entry.person.id)));
  }

  drawPlaque({ person, unit, projected, frame: measured, presentation, compactPortrait }, camera, compact) {
    const frame = measured ?? projectedTangentFrame(unit, camera, RADIUS, PLAQUE.width, PLAQUE.height);
    if (!frame) return;
    const {mode,width:apparentWidth,height:apparentHeight} = presentation ?? plaqueDisplay(frame,tierForCamera(camera,this.cameraGap,Boolean(this.phoneNameplate?.matches)));
    const lineage = this.lineageHighlight;
    const inSurnameLine = this.relationshipPath?.kind === 'surname-line';
    const onRelationshipPath = !inSurnameLine && Boolean(this.relationshipPath?.visibleIds?.has(person.id));
    const highlighted = onRelationshipPath || (inSurnameLine && person.id === this.focusedId) || (lineage && (person.id === lineage.selected
      || lineage.ancestors.has(person.id) || lineage.descendants.has(person.id)));
    const selected = onRelationshipPath
      ? person.id === this.relationshipPath.firstId || person.id === this.relationshipPath.secondId
      : person.id === (inSurnameLine ? this.focusedId : lineage?.selected);
    // Keep the person at the same globe position when their plaque is too
    // small to read. Use the same representation during and after a gesture.
    if (mode === 'name') {
      const geometry = compactPortrait ?? compactPortraitGeometry(frame);
      if (geometry) {
        const phone=Boolean(this.phoneNameplate?.matches);
        const label = compact ?? findCompactLabel(person.name,geometry.anchor,geometry.bounds,[],[],
          (name,cap,font)=>this.compactLayout(name,cap,phone,font),phone);
        this.drawCompactPortrait(person, projected.z, geometry, label, selected, highlighted);
        return;
      }
    }
    if (mode !== 'portrait') {
      const radius = clamp(Math.min(apparentWidth, apparentHeight) * .32, 3.5, 5.5);
      this.drawOverviewMarker(person.id, projected, radius,
        selected || person.id === this.focusedId, highlighted, Boolean(person.ancestryResearch), person);
      return;
    }
    const textureSize = apparentWidth < 30 ? 260 : 520;
    const phone = Boolean(this.phoneNameplate?.matches);
    const tex = plaqueTexture(person, textureSize, phone);
    const artwork = plaqueArtworkGeometry(textureSize);
    const padding = plaqueTexturePadding(person, textureSize, phone);
    const nameplate = phone ? phoneNameplateBounds(artwork,textureSize) : null;
    const expandedFrame = extendPlaqueFrame(frame, artwork.baseHeight, artwork.topPadding);
    const placement = rigidPlaquePlacement(expandedFrame, textureSize, artwork.height);
    if (!placement) return;
    const ctx = this.ctx;
    ctx.save();
    // Detailed plaques hide relationship lines behind their portrait and name.
    // Smaller people switch to overview dots; neither representation fades.
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.transform(
      placement.a,
      placement.b,
      placement.c,
      placement.d,
      placement.e,
      placement.f,
    );
    if (highlighted) {
      // Follow the enlarged oval and unchanged nameplate, in artwork pixels.
      const w = textureSize;
      const h = artwork.height;
      const {cx,cy,rx,ry} = artwork.portrait;
      const py = cy - h/2;
      const barY = artwork.barTop - h/2;
      const grow = phone ? PHONE_NAMEPLATE_SCALE : 1;
      const barBottom = phone ? barY+artwork.baseHeight*.34*grow : artwork.topPadding+artwork.baseHeight*.965-h/2;
      const barHalf = w * .505 * grow, barShoulder = w * .465 * grow;
      const gold = ctx.createLinearGradient(0, py, 0, barBottom);
      gold.addColorStop(0, onRelationshipPath ? '#fff9b4' : selected ? '#f5d17a' : '#dfb960');
      gold.addColorStop(.55, onRelationshipPath ? '#ffe94d' : selected ? '#d8a646' : '#c49b4e');
      gold.addColorStop(1, onRelationshipPath ? '#d5a928' : selected ? '#aa792d' : '#9b773a');
      ctx.beginPath();
      ctx.ellipse(cx-w/2, py, rx*1.16, ry*1.13, 0, 0, Math.PI*2);
      ctx.moveTo(-barShoulder, barY);
      ctx.lineTo(barShoulder, barY);
      ctx.quadraticCurveTo(barHalf, barY, barHalf, barY+w*.04);
      ctx.lineTo(barHalf, barBottom-w*.04);
      ctx.quadraticCurveTo(barHalf, barBottom, barShoulder, barBottom);
      ctx.lineTo(-barShoulder, barBottom);
      ctx.quadraticCurveTo(-barHalf, barBottom, -barHalf, barBottom-w*.04);
      ctx.lineTo(-barHalf, barY+w*.04);
      ctx.quadraticCurveTo(-barHalf, barY, -barShoulder, barY);
      ctx.closePath();
      ctx.fillStyle = gold;
      ctx.shadowColor = onRelationshipPath ? 'rgba(255,230,39,.95)'
        : selected ? 'rgba(227,178,71,.4)' : 'rgba(191,145,58,.22)';
      ctx.shadowBlur = onRelationshipPath ? (selected ? 34 : 27) : (selected ? 18 : 10);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = onRelationshipPath ? (selected ? 5 : 3.5) : (selected ? 3 : 2);
      ctx.strokeStyle = onRelationshipPath ? '#fff4a3' : selected ? '#ffe3a2' : '#e5c887';
      ctx.stroke();
    }
    // Optional pendant pixels extend down from the same plaque anchor.
    ctx.drawImage(tex, -textureSize / 2 - padding.left, -artwork.height / 2 - padding.top);
    ctx.restore();
    this.hitAreas.push({
      id: person.id,
      x: placement.center.x,
      y: placement.center.y,
      r: Math.max(13, Math.max(placement.width, placement.height) * 0.56),
      placement, width:textureSize, height:artwork.height, nameplate,
      artHeight:tex.height-padding.top-(padding.bottom && tex.height===padding.top+artwork.height+padding.bottom ? padding.bottom : 0),
      small:apparentWidth<26,
      z: projected.z,
    });
  }

  compactLayout(name, cap, phone, fontSize) {
    this.compactPlaqueCache ??= new Map();
    const key = JSON.stringify([name,cap,phone,fontSize]);
    if (!this.compactPlaqueCache.has(key)) {
      if (this.compactPlaqueCache.size >= 2000) this.compactPlaqueCache.clear();
      this.compactPlaqueCache.set(key,compactPlaqueLayout(this.ctx,name,cap,phone,fontSize));
    }
    return this.compactPlaqueCache.get(key);
  }

  drawCompactPortrait(person, z, {placement,artwork,anchor,bounds}, {layout,bounds:labelBounds}, selected, highlighted) {
    const ctx = this.ctx;
    const size = COMPACT_TEXTURE_SIZE;
    const padding = plaqueTexturePadding(person,size);
    const texture = plaqueTexture(person,size,false,true);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.transform(placement.a,placement.b,placement.c,placement.d,placement.e,placement.f);
    const {cx,cy,rx,ry} = artwork.portrait;
    if (highlighted) {
      ctx.beginPath();
      ctx.ellipse(cx-size/2,cy-artwork.height/2,rx*1.16,ry*1.14,0,0,Math.PI*2);
      ctx.fillStyle = selected ? '#ffe394' : '#dfb960';
      ctx.fill();
    }
    ctx.drawImage(texture,-size/2-padding.left,-artwork.height/2-padding.top);
    ctx.restore();
    const portraitBounds = {...bounds};
    const labelTop = labelBounds.y - labelBounds.height/2;
    if (labelTop - anchor.y > 2) {
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(anchor.x,anchor.y);
      ctx.lineTo(Math.max(labelBounds.x-labelBounds.width/2+3,Math.min(anchor.x,labelBounds.x+labelBounds.width/2-3)),labelTop);
      // Neutral caption leader, not the tree's red family connector.
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#755038';
      ctx.stroke();
      ctx.restore();
    }
    this.drawCompactPlaque(person,labelBounds,layout,selected,highlighted);
    // One hit per person: both the image and its caption select the profile.
    const {x,y,width,height} = labelBounds || portraitBounds;
    this.hitAreas.push({id:person.id,x,y,z,width,height,r:Math.max(10,Math.min(width,height)/2),
      compactPortrait:portraitBounds,compactName:labelBounds,compactLabel:layout?.lines.join(' '),small:width<26});
  }

  drawCompactPlaque(person, {x,y}, layout, selected, highlighted) {
    const {width,height,font,lines,lineHeight} = layout;
    const ctx = this.ctx;
    ctx.save();
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.beginPath();
    ctx.roundRect(x-width/2,y-height/2,width,height,3);
    ctx.fillStyle = person.ancestryResearch ? '#ddd8cc' : selected ? '#f2d283' : '#f3e4bc';
    ctx.fill();
    ctx.lineWidth = highlighted ? 1.6 : 1;
    ctx.strokeStyle = highlighted ? '#a47122' : '#755038';
    ctx.stroke();
    ctx.fillStyle = '#392616';
    lines.forEach((line,i) => ctx.fillText(line,x,y+(i-(lines.length-1)/2)*lineHeight+.5,width-10));
    ctx.restore();
  }

  drawOverviewMarker(id, { x, y, z }, radius, selected, highlighted, research = false, person = null) {
    const ctx = this.ctx;
    const markerRadius = selected ? radius + 1.5 : radius;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, markerRadius, 0, Math.PI * 2);
    ctx.fillStyle = research ? '#777773' : selected ? '#9e431d' : highlighted ? '#9a671d' : '#65402c';
    ctx.fill();
    ctx.strokeStyle = '#f9e5b5';
    ctx.lineWidth = selected ? 1.75 : 1.25;
    ctx.stroke();
    if (person?.photo) {
      // At true overview scale, use the saved portrait as the marker fill.
      // Keep the same position and tap radius as every other overview marker.
      const size = 128, art = plaqueArtworkGeometry(size);
      const {cx,cy,rx,ry} = art.portrait, pad = plaqueTexturePadding(person,size);
      const texture = plaqueTexture(person,size,false,true);
      ctx.save();
      ctx.clip();
      ctx.drawImage(texture,pad.left+cx-rx*.84,pad.top+cy-ry*.84,rx*1.68,ry*1.68,
        x-markerRadius,y-markerRadius,markerRadius*2,markerRadius*2);
      ctx.restore();
    }
    ctx.restore();
    this.hitAreas.push({ id, x, y, z, r: OVERVIEW_MARKER_HIT_RADIUS, markerRadius, photoMarker:Boolean(person?.photo) });
  }

  personAt(x, y) {
    let plaque = null;
    let marker = null;
    let markerDistance = Infinity;
    for (const hit of this.hitAreas) {
      if (!withinPlaqueHit(x, y, hit)) continue;
      if (hit.markerRadius) {
        const distance = Math.hypot(x - hit.x, y - hit.y);
        if (distance < markerDistance || (distance === markerDistance && hit.z < marker.z)) {
          marker = hit;
          markerDistance = distance;
        }
      } else if (!plaque || hit.z < plaque.z) {
        plaque = hit;
      }
    }
    // On a crowded overview, padding keeps dots tappable without letting a
    // nearer-to-camera dot steal a hit from a dot at the actual tap location.
    if (marker && (!plaque || (markerDistance <= marker.markerRadius && marker.z <= plaque.z))) return marker;
    return plaque;
  }

  pick(x, y) {
    const hit = this.personAt(x, y);
    if (!hit) return;
    this.clearHover();
    this.onSelect?.(hit.id);
  }

  updateHover(event) {
    if (!this.hoverCard || event.pointerType === 'touch') {
      this.clearHover();
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const x = Number.isFinite(event.offsetX) ? event.offsetX : (Number(event.clientX) || 0) - (rect.left || 0);
    const y = Number.isFinite(event.offsetY) ? event.offsetY : (Number(event.clientY) || 0) - (rect.top || 0);
    const hit = this.personAt(x, y);
    if (!hit) {
      this.clearHover();
      return;
    }
    const person = this.people.find(candidate => candidate.id === hit.id);
    if (!person) {
      this.clearHover();
      return;
    }
    const clientX = Number.isFinite(event.clientX) ? event.clientX : (rect.left || 0) + x;
    const clientY = Number.isFinite(event.clientY) ? event.clientY : (rect.top || 0) + y;
    this.hoverPointer = { x: clientX, y: clientY };

    if (this.hoveredId === person.id && !this.hoverCard.hidden) {
      this.positionHoverCard(clientX, clientY);
      return;
    }
    if (this.hoverCandidateId === person.id) return;

    this.cancelHoverTimer();
    this.hoverCard.hidden = true;
    this.hoveredId = null;
    this.hoverCandidateId = person.id;
    this.hoverTimer = setTimeout(() => {
      this.hoverTimer = null;
      if (this.hoverCandidateId !== person.id) return;
      this.renderHoverCard(person);
      this.hoveredId = person.id;
      if (this.hoverPointer) this.positionHoverCard(this.hoverPointer.x, this.hoverPointer.y);
    }, HOVER_DELAY_MS);
  }

  renderHoverCard(person) {
    if (!this.hoverCard) return;
    const relationship = describeRelationship(this.homeId, person.id,
      this.fullPeople || this.people, this.fullRelationships || this.relationships);
    const records = extractSavedRecords(person.rawGedcom);
    const connections = connectionCounts(person.id, this.relationships);
    const birth = eventLine(person.birth);
    const death = eventLine(person.death);
    const birthYear = compactDateLabel(person.birth?.date) || '?';
    const deathYear = compactDateLabel(person.death?.date) || '?';
    const profile = person.photo
      ? `<div class="hover-profile"><img src="${escapeHtml(person.photo)}" alt=""></div>`
      : `<div class="hover-profile hover-profile-initial" aria-hidden="true">${escapeHtml((person.name || '?').trim().charAt(0).toUpperCase() || '?')}</div>`;
    const recordMarkup = records.length
      ? `<div class="hover-records"><span>${records.length} saved record${records.length === 1 ? '' : 's'}</span><ul>${records.slice(0, 2).map(record => `<li>${escapeHtml(record.title)}</li>`).join('')}</ul></div>`
      : '';
    this.hoverCard.innerHTML = `
      <div class="hover-person-head">
        ${profile}
        <div>
          <div class="hover-kicker">${escapeHtml(relationship)}</div>
          <strong class="hover-name">${escapeHtml(person.name)}</strong>
          <div class="hover-lifespan">${escapeHtml(birthYear)}–${escapeHtml(deathYear)}</div>
        </div>
      </div>
      ${person.ancestryResearch ? '<div class="hover-kin"><strong>'+escapeHtml(person.ancestryResearch.label)+'</strong><br>'+escapeHtml(person.ancestryResearch.note)+'</div>' : ''}
      <div class="hover-events">
        <div class="hover-event"><span>Born</span><div>${escapeHtml(birth || 'Unknown')}</div></div>
        <div class="hover-event"><span>Died</span><div>${escapeHtml(death || 'No death recorded')}</div></div>
      </div>
      <div class="hover-kin">${connections.parents} parent${connections.parents === 1 ? '' : 's'} · ${connections.spouses} spouse${connections.spouses === 1 ? '' : 's'} · ${connections.children} child${connections.children === 1 ? '' : 'ren'}</div>
      ${recordMarkup}
      <div class="hover-more">Click for full person details</div>`;
    this.hoverCard.hidden = false;
  }

  positionHoverCard(clientX, clientY) {
    if (!this.hoverCard || this.hoverCard.hidden) return;
    const card = this.hoverCard.getBoundingClientRect();
    const canvasRect = this.canvas.getBoundingClientRect();
    const viewportWidth = Number(globalThis.innerWidth) || canvasRect.width || 1200;
    const viewportHeight = Number(globalThis.innerHeight) || canvasRect.height || 800;
    const margin = 10;
    const gap = 16;
    let left = clientX + gap;
    let top = clientY + gap;
    if (left + card.width > viewportWidth - margin) left = clientX - card.width - gap;
    if (top + card.height > viewportHeight - margin) top = clientY - card.height - gap;
    this.hoverCard.style.left = `${Math.max(margin, left)}px`;
    this.hoverCard.style.top = `${Math.max(margin, top)}px`;
  }

  cancelHoverTimer() {
    if (this.hoverTimer !== null) clearTimeout(this.hoverTimer);
    this.hoverTimer = null;
  }

  clearHover() {
    this.cancelHoverTimer();
    this.hoverCandidateId = null;
    this.hoveredId = null;
    this.hoverPointer = null;
    if (this.hoverCard) this.hoverCard.hidden = true;
  }
}

export function buildRelationshipGroups(relationships, knownIds = null, people = []) {
  const isKnown = id => Boolean(id) && (!knownIds || knownIds.has(id));
  const parentLinks = relationships.filter(link => link.type === 'parent' && isKnown(link.from) && isKnown(link.to));
  const spouseLinks = relationships.filter(link => link.type === 'spouse' && isKnown(link.from) && isKnown(link.to));
  const spousePairs = uniquePairs(spouseLinks);

  const parentsByChild = new Map();
  parentLinks.forEach(link => {
    if (!parentsByChild.has(link.to)) parentsByChild.set(link.to, new Set());
    parentsByChild.get(link.to).add(link.from);
  });

  const groupedChildren = new Map();
  parentsByChild.forEach((parents, childId) => {
    const parentIds = [...parents].sort();
    const key = parentIds.join('|');
    if (!groupedChildren.has(key)) groupedChildren.set(key, { parents: parentIds, children: [] });
    groupedChildren.get(key).children.push(childId);
  });

  const familyMap = new Map();
  const ensureFamily = (familyId, recordedFamilyId) => {
    const key = familyId || null;
    if (!key) return null;
    if (!familyMap.has(key)) {
      familyMap.set(key, { familyId: key, recordedFamilyId, parents: new Set(), children: new Set(), lane: 0 });
    }
    return familyMap.get(key);
  };

  const familyParentsByChild = new Map();
  for (const link of parentLinks) {
    if (!link.familyId) continue;
    if (!familyParentsByChild.has(link.familyId)) familyParentsByChild.set(link.familyId, new Map());
    const perChild = familyParentsByChild.get(link.familyId);
    if (!perChild.has(link.to)) perChild.set(link.to, new Set());
    perChild.get(link.to).add(link.from);
  }
  // A spouse link alone is not evidence of parenting a particular child.
  // Group children only when the visible parent edges actually agree.
  for (const [familyId, children] of familyParentsByChild) {
    const byParents = new Map();
    for (const [id, parents] of children) {
      const key = [...parents].sort().join('|');
      if (!byParents.has(key)) byParents.set(key, {parents, children: []});
      byParents.get(key).children.push(id);
    }
    for (const [key, group] of byParents) {
      const family = ensureFamily(byParents.size === 1 ? familyId : `${familyId}:${key}`, familyId);
      family.parents = group.parents;
      family.children = new Set(group.children);
    }
  }

  const familyGroups = [...familyMap.values()]
    .map(group => ({
      familyId: group.familyId,
      recordedFamilyId: group.recordedFamilyId,
      parents: [...group.parents].sort(),
      children: [...group.children].sort(),
      lane: 0,
    }));

  const childrenCoveredByFamily = new Set(familyGroups.flatMap(group => group.children));
  [...groupedChildren.values()].forEach((group, index) => {
    const children = [...new Set(group.children)].filter(id => !childrenCoveredByFamily.has(id)).sort();
    if (!children.length) return;
    familyGroups.push({
      familyId: `fallback:${group.parents.join('|')}:${index}`,
      parents: group.parents,
      children,
      lane: 0,
    });
  });

  familyGroups.sort((a, b) => a.familyId.localeCompare(b.familyId));
  const usedLanesByParent = new Map();
  familyGroups.forEach(group => {
    const used = new Set();
    group.parents.forEach(parentId => {
      for (const lane of usedLanesByParent.get(parentId) || []) used.add(lane);
    });
    let lane = 0;
    while (used.has(lane)) lane += 1;
    group.lane = lane;
    group.parents.forEach(parentId => {
      if (!usedLanesByParent.has(parentId)) usedLanesByParent.set(parentId, new Set());
      usedLanesByParent.get(parentId).add(lane);
    });
  });

  const peopleWithVisibleParents = new Set(parentLinks.map(link => link.to));
  const ancestryStubs = people
    .filter(person => isKnown(person.id) && person.cluster && !peopleWithVisibleParents.has(person.id))
    .map(person => person.id)
    .sort();

  return {
    spousePairs,
    parentSets: [...groupedChildren.values()].map(group => ({
      parents: group.parents,
      children: [...new Set(group.children)].sort(),
    })),
    familyGroups,
    ancestryStubs,
  };
}

function familyStemCandidates(range, paint) {
  const values = [range.preferred];
  for (
    let length = range.preferred + FAMILY_PARALLEL_GAP;
    length <= range.maximum + 1e-9;
    length += FAMILY_PARALLEL_GAP
  ) values.push(Math.min(length, range.maximum));
  for (
    let length = range.preferred - FAMILY_PARALLEL_GAP;
    length >= range.minimum - 1e-9;
    length -= FAMILY_PARALLEL_GAP
  ) values.push(Math.max(length, range.minimum));
  // Fit additional legal tracks between the usual full-width lanes.
  if (paint) for (let length = range.minimum + FAMILY_PARALLEL_GAP / 2;
    length < range.maximum; length += FAMILY_PARALLEL_GAP / 2) values.push(length);
  if (!values.some(value => Math.abs(value - range.maximum) < 1e-9)) values.push(range.maximum);
  if (!values.some(value => Math.abs(value - range.minimum) < 1e-9)) values.push(range.minimum);
  return [...new Set(values.map(value => Math.round(value * 1000000) / 1000000))];
}

function familySourceCandidates(route, paint = false) {
  if (route.parentPoints?.length < 2 || (!paint && route.children?.length <= 1 && !route.parentBarLane)) return [route.source.x];
  const midpoint = route.source.x;
  if (route.parentObstacles?.length) {
    // Join in an open gap between plaques, never directly below a different
    // spouse. The nearest usable gap can lie beyond the usual trunk shift.
    const min = route.parentMinX + NAMEPLATE_HALF_CLEARANCE + .04;
    const max = route.parentMaxX - NAMEPLATE_HALF_CLEARANCE - .04;
    const gaps = [];
    let left = min;
    const sorted = [...route.parentObstacles].sort((a,b) => a.point.x - b.point.x);
    for (const {point} of sorted) {
      const right = Math.min(max, point.x - NAMEPLATE_HALF_CLEARANCE - .04);
      if (right > left) gaps.push([left,right]);
      left = Math.max(left, point.x + NAMEPLATE_HALF_CLEARANCE + .04);
    }
    if (max > left) gaps.push([left,max]);
    const closest = average(route.children.map(({point}) => point.x));
    const values = [...new Set(gaps.flatMap(([a,b]) => [
      clamp(midpoint,a,b), clamp(closest,a,b), (a+b)/2,
    ]))];
    if (values.length) return values.sort((a,b) => Math.abs(a-midpoint)-Math.abs(b-midpoint)||a-b);
  }
  const halfSpan = Math.max(0, (route.parentMaxX - route.parentMinX) / 2);
  const maxShift = Math.min(FAMILY_TRUNK_SHIFT_MAX, Math.max(0, halfSpan - NAMEPLATE_HALF_CLEARANCE - .04));
  if (maxShift < 1e-6) return [midpoint];

  const childMean = average(route.children.map(entry => entry.point.x));
  const clampToBar = value => clamp(
    value,
    Math.max(route.parentMinX, midpoint - maxShift),
    Math.min(route.parentMaxX, midpoint + maxShift),
  );
  const values = [
    midpoint,
    clampToBar(childMean),
    midpoint - maxShift * 0.5,
    midpoint + maxShift * 0.5,
    midpoint - maxShift,
    midpoint + maxShift,
  ].map(clampToBar);
  return [...new Set(values.map(value => Math.round(value * 1000000) / 1000000))]
    .sort((a, b) => Math.abs(a - midpoint) - Math.abs(b - midpoint));
}

function railYForStem(route, stemLength) {
  return route.childAnchorY + route.direction * stemLength;
}

// Parent trunks and the nearest child junction on each side form the solid
// family connection. Only the horizontal extensions farther out are dotted.
function closestChildRailSpan({ source, children }) {
  let left = -Infinity;
  let right = Infinity;
  for (const {point} of children) {
    const offset = point.x - source.x;
    if (Math.abs(offset) < FAMILY_ROUTE_EPSILON) return [source.x, source.x];
    if (offset < 0) left = Math.max(left, point.x);
    else right = Math.min(right, point.x);
  }
  return [Number.isFinite(left) ? left : source.x, Number.isFinite(right) ? right : source.x];
}

function styledFamilyRail([[left,y],[right]], [solidLeft, solidRight]) {
  return [
    [left, Math.min(right, solidLeft), true],
    [Math.max(left, solidLeft), Math.min(right, solidRight), false],
    [Math.max(left, solidRight), right, true],
  ].filter(([a,b]) => b - a > FAMILY_ROUTE_EPSILON)
    .map(([a,b,dotted]) => ({points: [[a,y],[b,y]], dotted}));
}

// Use existing lanes and crossing breaks. Color only the trunk and reach
// used by actual direct children, never a collateral sibling's outer rail.
export function directFamilyRouteStyle(route, shownEdges) {
  if (!shownEdges?.size) return null;
  const childIndexes = new Set();
  let left = route.source.x, right = route.source.x, allParents = false;
  for (const [index, child] of route.children.entries()) {
    const count = route.parents.filter(from => shownEdges.has(birthEdgeKey({
      from, to:child.id, familyId:route.recordedFamilyId,
    }))).length;
    if (!count) continue;
    childIndexes.add(index);
    left = Math.min(left, child.point.x);
    right = Math.max(right, child.point.x);
    allParents ||= count === route.parents.length;
  }
  return childIndexes.size ? {childIndexes,left,right,allParents} : null;
}

export function styleDirectFamilyPart(key, points, style) {
  if (!style) return [{points,direct:false}];
  if (key !== 'rail') return [{points,direct:key === 'trunk' ||
    (key.startsWith('child:') && style.childIndexes.has(Number(key.slice(6)))) ||
    (style.allParents && (key === 'partners' || key.startsWith('partner:')))}];
  const [[left,y],[right]] = points;
  return [[left,Math.min(right,style.left),false],
    [Math.max(left,style.left),Math.min(right,style.right),true],
    [Math.max(left,style.right),right,false]]
    .filter(([a,b]) => b - a > FAMILY_ROUTE_EPSILON)
    .map(([a,b,direct]) => ({points:[[a,y],[b,y]],direct}));
}

export function familyRouteParts(route) {
  const parts = [];
  const parentY = route.parentBarY ?? route.source.y;
  if (route.parentPoints.length >= 2) {
    parts.push({key: 'partners', color: 'couple', points: [[route.parentMinX,parentY], [route.parentMaxX,parentY]]});
    if (route.parentBarLane) for (const [index, point] of route.parentPoints.entries()) {
      parts.push({key: `partner:${index}`, color: 'couple', points: [[point.x,point.y],[point.x,parentY]]});
    }
  }
  if (route.directSingleChild) {
    const child = route.children[0].point;
    parts.push({key: 'child:0', color: 'descent', points: [[child.x,parentY], [child.x,child.y]]});
  } else {
    parts.push(
      {key: 'trunk', color: 'descent', points: [[route.source.x,parentY], [route.source.x,route.railY]]},
      {key: 'rail', color: 'rail', points: [[route.minX,route.railY], [route.maxX,route.railY]]},
    );
    for (const [index, {point}] of route.children.entries()) {
      parts.push({key: `child:${index}`, color: 'descent', points: [[point.x,route.railY], [point.x,point.y]]});
    }
  }
  return parts;
}

function routeSegmentsForConflict(route) {
  return familyRouteParts({
    ...route,
    parentPoints: route.parentPoints || [],
    children: route.children || [],
  }).filter(part => part.key !== 'partners' || route.parentBarLane)
    .sort((a,b) => Number(b.key === 'rail') - Number(a.key === 'rail'))
    .map(({key,points: [[x1,y1],[x2,y2]]}) => ({
      key, kind: key === 'rail' || key === 'partners' ? 'horizontal' : 'vertical', x1, x2,
      y1: !route.directSingleChild && key.startsWith('child:') ? y2 : y1,
      y2: !route.directSingleChild && key.startsWith('child:') ? y1 : y2,
    }));
}

function markFamilyCrossings(routes,paint) {
  const interiors = (value, a, b) => value > Math.min(a,b) + FAMILY_ROUTE_EPSILON && value < Math.max(a,b) - FAMILY_ROUTE_EPSILON;
  const visible = paint ? routes.map(route=>familyRouteParts(route).map(({key,points:[[x1,y1],[x2,y2]]})=>({
    key,x1,y1,x2,y2,kind:Math.abs(y2-y1)<FAMILY_ROUTE_EPSILON?'horizontal':'vertical',
  })).filter(part=>Math.hypot(part.x2-part.x1,part.y2-part.y1)>FAMILY_ROUTE_EPSILON)) : routes.map(route=>route.conflictSegments);
  const bounds = paint ? visible.map(routeBoundsFromSegments) : routes.map(route=>route.conflictBounds);
  for (const [i,route] of routes.entries()) {
    route.crossings = {};
    for (const [j,other] of routes.entries()) {
      if (other === route || !routeBoundsOverlap(bounds[i],bounds[j])) continue;
      for (const h of visible[i]) {
        if (h.kind !== 'horizontal') continue;
        for (const v of visible[j]) {
          if (v.kind !== 'vertical' || !interiors(h.y1,v.y1,v.y2) || !interiors(v.x1,h.x1,h.x2)) continue;
          // Never notch a real junction on this family’s own rail or couple bar.
          if (paint && visible[i].some(stem=>stem.kind==='vertical' && Math.abs(stem.x1-v.x1)<FAMILY_ROUTE_EPSILON
            && between(h.y1,stem.y1,stem.y2))) continue;
          (route.crossings[h.key] ||= []).push(v.x1);
        }
      }
    }
    for (const key of Object.keys(route.crossings)) {
      route.crossings[key] = [...new Set(route.crossings[key])].sort((a,b)=>a-b);
    }
  }
}

function cacheRouteConflictGeometry(route) {
  route.conflictSegments = routeSegmentsForConflict(route);
  route.conflictBounds = routeBoundsFromSegments(route.conflictSegments);
  return route;
}

function routeBoundsFromSegments(segments) {
  if (!segments?.length) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  return {
    minX: Math.min(...segments.map(segment => Math.min(segment.x1, segment.x2))),
    maxX: Math.max(...segments.map(segment => Math.max(segment.x1, segment.x2))),
    minY: Math.min(...segments.map(segment => Math.min(segment.y1, segment.y2))),
    maxY: Math.max(...segments.map(segment => Math.max(segment.y1, segment.y2))),
  };
}

function routeBoundsOverlap(a, b, padding = 0) {
  return a.maxX + padding >= b.minX
    && b.maxX + padding >= a.minX
    && a.maxY + padding >= b.minY
    && b.maxY + padding >= a.minY;
}

function emptyRelationshipPlan() {
  return {
    spousePairs: [],
    familyGroups: [],
    ancestryStubs: [],
    familyPairKeys: new Set(),
    familyRoutes: [],
    ready: false,
  };
}

function intervalOverlapLength(a1, a2, b1, b2) {
  const aMin = Math.min(a1, a2);
  const aMax = Math.max(a1, a2);
  const bMin = Math.min(b1, b2);
  const bMax = Math.max(b1, b2);
  return Math.max(0, Math.min(aMax, bMax) - Math.max(aMin, bMin));
}

function between(value, a, b) {
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  return value >= min && value <= max;
}

function drawSphereBase(ctx, camera, radius) {
  const bounds = projectedSphereVerticalBounds(camera, radius);
  if (!bounds) return;
  const pr = apparentSphereRadius(camera, radius);
  ctx.save();
  ctx.shadowColor = 'rgba(45,29,18,.42)';
  ctx.shadowBlur = 46;
  ctx.fillStyle = '#eadcba';
  ctx.beginPath();
  ctx.arc(camera.cx, bounds.centerY, pr, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSphereShade(ctx, camera, radius) {
  const bounds = projectedSphereVerticalBounds(camera, radius);
  if (!bounds) return;
  const pr = apparentSphereRadius(camera, radius);
  const centerY = bounds.centerY;
  const g = ctx.createRadialGradient(
    camera.cx - pr * 0.10,
    centerY - pr * 0.28,
    pr * 0.10,
    camera.cx,
    centerY,
    pr,
  );
  g.addColorStop(0, 'rgba(255,244,207,.06)');
  g.addColorStop(0.64, 'rgba(116,107,88,.02)');
  g.addColorStop(0.86, 'rgba(116,107,88,.035)');
  g.addColorStop(1, 'rgba(116,107,88,.06)');
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(camera.cx, centerY, pr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(248,234,202,.70)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
}

function uniquePairs(links) {
  const seen = new Set();
  const out = [];
  links.forEach(link => {
    const key = pairKey(link.from, link.to);
    if (seen.has(key)) return;
    seen.add(key);
    out.push([link.from, link.to]);
  });
  return out;
}

function pairKey(a, b) {
  return [a, b].sort().join('|');
}

function averagePoint(points) {
  return {
    x: average(points.map(point => point.x)),
    y: average(points.map(point => point.y)),
  };
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function connectionCounts(personId, relationships) {
  const parents = new Set();
  const spouses = new Set();
  const children = new Set();
  relationships.forEach(link => {
    if (link.type === 'parent') {
      if (link.to === personId) parents.add(link.from);
      if (link.from === personId) children.add(link.to);
    } else if (link.type === 'spouse') {
      if (link.from === personId) spouses.add(link.to);
      if (link.to === personId) spouses.add(link.from);
    }
  });
  return { parents: parents.size, spouses: spouses.size, children: children.size };
}

function eventLine(event = {}) {
  return [event.date, event.place].filter(Boolean).join(' · ');
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function strokeSegments(ctx, points) {
  ctx.beginPath();
  let active = false;
  points.forEach(point => {
    if (!point) {
      active = false;
      return;
    }
    if (!active) {
      ctx.moveTo(point.x, point.y);
      active = true;
    } else {
      ctx.lineTo(point.x, point.y);
    }
  });
  ctx.stroke();
}

function shortestAngle(from, to) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
