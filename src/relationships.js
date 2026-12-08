const EMPTY = [];
const graphs = new WeakMap();
const BIRTH_PEDIGREES = new Set(['birth', 'biological', 'natural']);
const PARENT_TYPES = new Set(['parent', 'alternate-parent']);
const ANCESTOR_CACHE_SIZE = 160;

export function describeRelationship(homeId, targetId, people = EMPTY, relationships = EMPTY) {
  if (homeId && homeId === targetId) return 'Home person';
  return describePairRelationship(homeId, targetId, people, relationships);
}

// The second person is always named from the first person's perspective.
// Keep this independent of the displayed path: a shorter marriage route
// does not erase a documented common ancestor.
export function describePairRelationship(firstId, secondId, people = EMPTY, relationships = EMPTY) {
  if (!firstId || !secondId) return 'Relationship unavailable';
  if (firstId === secondId) return 'Same person';
  let graph = graphs.get(relationships);
  if (!graph || graph.people !== people) {
    graph = buildGraph(people, relationships);
    graphs.set(relationships, graph);
  }
  if (!graph.byId.has(firstId) || !graph.byId.has(secondId)) return 'Relationship unavailable';
  return relationshipLabel(graph, firstId, secondId);
}

function add(map, id, value) {
  if (!map.has(id)) map.set(id, []);
  map.get(id).push(value);
}

function components() {
  const links = new Map();
  const root = id => {
    if (!links.has(id)) return id;
    let current = id;
    while (links.has(current)) current = links.get(current);
    if (current !== links.get(id)) links.set(id, current);
    return current;
  };
  return {
    join(a, b) {
      a = root(a); b = root(b);
      if (a !== b) links.set(a, b);
    },
    together: (a, b) => root(a) === root(b),
  };
}

function buildGraph(people, relationships) {
  const byId = new Map(people.map(person => [person.id, person]));
  const ancestry = new Map();
  const otherParents = new Map();
  const spouses = new Map();
  const descent = components();
  const family = components();
  const household = components();
  const all = components();
  for (const link of relationships) {
    const { from, to, type } = link;
    if (from === to || !byId.has(from) || !byId.has(to)) continue;
    if (type !== 'spouse' && !PARENT_TYPES.has(type)) continue;
    all.join(from, to);
    // The data flags the speculative ancestry cluster, not its existing
    // internal relationships. Do not use a bridge into it to assert kinship.
    if (Boolean(byId.get(from).ancestryResearch) !== Boolean(byId.get(to).ancestryResearch)) continue;
    household.join(from, to);
    if (type === 'spouse') {
      family.join(from, to);
      add(spouses, from, to); add(spouses, to, from);
      continue;
    }
    const pedigree = String(link.pedigree || '').trim().toLowerCase();
    const isOrdinaryDescent = BIRTH_PEDIGREES.has(pedigree) || (type === 'parent' && !pedigree);
    add(isOrdinaryDescent ? ancestry : otherParents, to, { from, familyId: link.familyId, pedigree });
    if (isOrdinaryDescent) {
      descent.join(from, to);
      family.join(from, to);
    }
  }
  return { people, byId, ancestry, otherParents, spouses, descent, family, household, all, cache: new Map() };
}

function sideBit(sex) {
  return sex === 'M' ? 1 : sex === 'F' ? 2 : 4;
}

function ancestorIndex(graph, start) {
  const cache = graph.cache;
  let depths = cache.get(start);
  if (depths) {
    cache.delete(start);
    cache.set(start, depths);
    return depths;
  }
  depths = new Map([[start, { depth: 0, sides: 0 }]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    const current = depths.get(id);
    for (const { from } of graph.ancestry.get(id) || EMPTY) {
      const depth = current.depth + 1;
      const sides = current.depth ? current.sides : sideBit(graph.byId.get(from).sex);
      const known = depths.get(from);
      if (!known) {
        depths.set(from, { depth, sides });
        queue.push(from);
      } else if (known.depth === depth) {
        known.sides |= sides;
      }
    }
  }
  if (cache.size >= ANCESTOR_CACHE_SIZE) cache.delete(cache.keys().next().value);
  cache.set(start, depths);
  return depths;
}

function isParent(graph, parent, child) {
  return (graph.ancestry.get(child) || EMPTY).some(link => link.from === parent);
}

function parentSet(links) {
  return new Set(links.map(link => link.from));
}

function siblingKind(graph, a, b) {
  const first = graph.ancestry.get(a) || EMPTY;
  const second = graph.ancestry.get(b) || EMPTY;
  const firstParents = parentSet(first);
  const secondParents = parentSet(second);
  const shared = [...firstParents].filter(id => secondParents.has(id));
  if (!shared.length) return null;
  if (shared.length !== 1) return 'sibling';

  // Require an unambiguous, separately recorded co-parent for each child.
  // Missing parents or different alternate family records prove nothing.
  const units = links => {
    const sharedRows = links.filter(link => link.from === shared[0]);
    const unitIds = new Set(sharedRows.map(link => link.familyId || null));
    if (unitIds.size !== 1) return EMPTY;
    return [...parentSet(links.filter(link =>
      link.from !== shared[0] && (link.familyId || null) === (sharedRows[0].familyId || null)))];
  };
  const otherFirst = units(first);
  const otherSecond = units(second);
  return otherFirst.length === 1 && otherSecond.length === 1 && otherFirst[0] !== otherSecond[0]
    && firstParents.size === 2 && secondParents.size === 2 ? 'half' : 'sibling';
}

function ordinaryKinship(graph, a, b) {
  if (a === b || !graph.descent.together(a, b)) return null;
  const first = ancestorIndex(graph, a);
  const second = ancestorIndex(graph, b);
  const direct = first.get(b);
  if (direct) return { a: direct.depth, b: 0, sides: direct.sides };
  if (second.has(a)) return { a: 0, b: second.get(a).depth, sides: 0 };

  let closest = null;
  for (const [id, fromFirst] of first) {
    const fromSecond = second.get(id);
    if (!fromSecond) continue;
    const a = fromFirst.depth, b = fromSecond.depth;
    const distance = a + b, maximum = Math.max(a, b);
    if (!closest || distance < closest.distance || (distance === closest.distance && maximum < closest.maximum)) {
      closest = { a, b, sides: fromFirst.sides, distance, maximum };
    } else if (distance === closest.distance && maximum === closest.maximum) {
      closest.sides |= fromFirst.sides;
      // A collapsed pedigree can make someone both an aunt and a niece.
      // That does not affect cousin labels, which are symmetric.
      if ((a === 1 || b === 1) && a !== closest.a) closest.multiple = true;
    }
  }
  if (closest?.a === 1 && closest.b === 1) closest.half = siblingKind(graph, a, b) === 'half';
  return closest;
}

function relationshipLabel(graph, first, second) {
  const sex = graph.byId.get(second).sex;
  const mates = graph.spouses.get(first) || EMPTY;
  const theirMates = graph.spouses.get(second) || EMPTY;
  if (mates.includes(second)) return sexed(sex, 'Husband', 'Wife', 'Spouse');
  const kin = ordinaryKinship(graph, first, second);
  if (kin && kin.a + kin.b === 1) return formatKinship(kin, sex);

  const otherDirect = (parent, child) => (graph.otherParents.get(child) || EMPTY).filter(link => link.from === parent);
  const parentLabel = sexed(sex, 'Father', 'Mother', 'Parent');
  const childLabel = sexed(sex, 'Son', 'Daughter', 'Child');
  const parentLink = otherDirect(second, first);
  const childLink = otherDirect(first, second);
  if (parentLink.length) return householdLabel(parentLabel, parentLink);
  if (childLink.length) return householdLabel(childLabel, childLink);
  if (kin) return formatKinship(kin, sex);

  const firstAdoptive = (graph.otherParents.get(first) || EMPTY).filter(link => link.pedigree === 'adopted');
  const secondAdoptive = (graph.otherParents.get(second) || EMPTY).filter(link => link.pedigree === 'adopted');
  if (firstAdoptive.some(({ from }) => isParent(graph, from, second) || secondAdoptive.some(link => link.from === from))
    || secondAdoptive.some(({ from }) => isParent(graph, from, first))) return 'Sibling through adoption';

  const firstParents = graph.ancestry.get(first) || EMPTY;
  const secondParents = graph.ancestry.get(second) || EMPTY;
  const spouseOf = (a, b) => (graph.spouses.get(a) || EMPTY).includes(b);
  if (firstParents.some(({ from }) => spouseOf(from, second))) {
    return sexed(sex, 'Stepfather', 'Stepmother', 'Stepparent');
  }
  if (secondParents.some(({ from }) => spouseOf(from, first))) {
    return sexed(sex, 'Stepson', 'Stepdaughter', 'Stepchild');
  }
  if (firstParents.some(({ from: p }) => secondParents.some(({ from: q }) => spouseOf(p, q)))) {
    return sexed(sex, 'Stepbrother', 'Stepsister', 'Stepsibling');
  }

  if (graph.family.together(first, second)) {
    if (mates.some(mate => isParent(graph, second, mate))) return parentLabel + '-in-law';
    if (theirMates.some(mate => isParent(graph, first, mate))) return childLabel + '-in-law';
    if (mates.some(mate => siblingKind(graph, mate, second))
        || theirMates.some(mate => siblingKind(graph, first, mate))) {
      return sexed(sex, 'Brother-in-law', 'Sister-in-law', 'Sibling-in-law');
    }
    const options = [];
    for (const mate of theirMates) {
      const relative = ordinaryKinship(graph, first, mate);
      if (!relative) continue;
      const name = formatKinship(relative, graph.byId.get(mate).sex, false).toLowerCase();
      const byMarriage = relative.b === 1 && relative.a > 1 && !relative.multiple
        ? formatKinship(relative, sex, false) + ' by marriage'
        : "Spouse of your " + name;
      options.push({ distance: relative.a + relative.b, label: byMarriage });
    }
    for (const mate of mates) {
      const relative = ordinaryKinship(graph, mate, second);
      if (!relative) continue;
      const name = formatKinship(relative, sex, false).toLowerCase();
      options.push({ distance: relative.a + relative.b, label: "Your spouse's " + name });
    }
    // A shared sibling can be the documented bridge between both spouses.
    for (const mate of mates) for (const theirMate of theirMates) {
      if (siblingKind(graph, mate, theirMate)) {
        options.push({ distance: 3, label: "Spouse of your spouse's sibling" });
      }
    }
    options.sort((a, b) => a.distance - b.distance);
    if (options.length && options
      .filter(({ distance }) => distance === options[0].distance).every(({ label }) => label === options[0].label)) {
      return options[0].label;
    }
    if (!graph.descent.together(first, second)) return 'Connected through recorded marriage';
    return 'Connected through recorded family links';
  }
  if (graph.household.together(first, second)) return 'Connected through adoption or another recorded household';
  if (graph.all.together(first, second)) return 'Possible family connection (research ancestry is unverified)';
  return 'No documented connection';
}

function householdLabel(base, links) {
  const pedigrees = new Set(links.map(link => link.pedigree));
  const sexedBase = base.toLowerCase();
  if (pedigrees.size === 1) {
    if (pedigrees.has('adopted')) return /^(father|mother|parent)$/.test(sexedBase)
      ? 'Adoptive ' + sexedBase : 'Adopted ' + sexedBase;
    if (pedigrees.has('foster')) return 'Foster ' + sexedBase;
    if (pedigrees.has('step')) return 'Step' + sexedBase;
    if (pedigrees.has('guardian') && /^(father|mother|parent)$/.test(sexedBase)) return 'Recorded guardian';
  }
  return 'Recorded alternate household connection';
}

function formatKinship({ a, b, sides, half, multiple }, sex, withSide = true) {
  if (multiple) return 'Related through more than one family line';
  const side = withSide && (sides === 1 ? 'Paternal' : sides === 2 ? 'Maternal' : '');
  const prefix = label => side ? side + ' ' + label : label;
  if (b === 0) {
    if (a === 1) return sexed(sex, 'Father', 'Mother', 'Parent');
    return prefix(greatLabel(a - 2, sexed(sex, 'Grandfather', 'Grandmother', 'Grandparent')));
  }
  if (a === 0) {
    if (b === 1) return sexed(sex, 'Son', 'Daughter', 'Child');
    return greatLabel(b - 2, sexed(sex, 'Grandson', 'Granddaughter', 'Grandchild'));
  }
  if (a === 1 && b === 1) {
    const label = sexed(sex, 'Brother', 'Sister', 'Sibling');
    return half ? 'Half-' + label.toLowerCase() : label;
  }
  if (b === 1) return prefix(greatLabel(a - 2, sexed(sex, 'Uncle', 'Aunt', 'Aunt/Uncle')));
  if (a === 1) return greatLabel(b - 2, sexed(sex, 'Nephew', 'Niece', 'Niece/Nephew'));
  const degree = Math.min(a, b) - 1;
  const removed = Math.abs(a - b);
  return wordOrdinal(degree) + ' cousin' + (removed ? ' ' + removedPhrase(removed) : '');
}

function sexed(sex, male, female, neutral) {
  if (sex === 'M') return male;
  if (sex === 'F') return female;
  return neutral;
}
function greatLabel(count, label) {
  if (count <= 0) return label;
  return (count === 1 ? '' : ordinal(count) + ' ') + 'Great-' + label;
}
function ordinal(value) {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return value + 'th';
  return value + (value % 10 === 1 ? 'st' : value % 10 === 2 ? 'nd' : value % 10 === 3 ? 'rd' : 'th');
}
function wordOrdinal(value) {
  const names = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
  return names[value] || ordinal(value);
}
function removedPhrase(value) {
  if (value === 1) return 'once removed';
  if (value === 2) return 'twice removed';
  return value + ' times removed';
}
