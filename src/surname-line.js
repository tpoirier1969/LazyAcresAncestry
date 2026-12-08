// Follow a recorded surname along primary parent links, never across
// siblings, spouses, alternate households, or a guessed surname switch.
function surnameKeys(names) {
  const key = text => text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  return new Set((names || []).flatMap(name => [
    key(name), ...name.split(/\s+(?:dit|dite)\s+| {2,}|,\s*/iu).map(key),
  ]).filter(Boolean));
}

const coupleKey = (a,b) => [a,b].sort().join('|');
export function findSurnameLine(startId, people = [], relationships = []) {
  const byId = new Map(people.map(person => [person.id, person]));
  const start = byId.get(startId);
  if (!start) return null;
  const initialNames = surnameKeys(start.recordedSurnames);
  if (!initialNames.size) return {path:[startId],stop:'unknown-surname'};
  const parental = new Map(), marriages = new Map();
  for (const link of relationships) {
    if (!byId.has(link.from) || !byId.has(link.to)) continue;
    if (link.type === 'parent' && !byId.get(link.from).ancestryResearch &&
        (!link.pedigree || ['birth','biological','natural'].includes(link.pedigree.toLowerCase()))) {
      if (!parental.has(link.to)) parental.set(link.to,[]);
      parental.get(link.to).push(link);
    } else if (link.type === 'spouse') {
      marriages.set(coupleKey(link.from,link.to)+'|'+(link.familyId || ''),link);
    }
  }
  const path = [startId], visibleIds = new Set(path), links = [], lineIds = new Set(path);
  const highlightedParentChild = new Set(), highlightedCouples = new Set();
  const addParent = link => {
    const edge = link.from+'>'+link.to;
    if (!highlightedParentChild.has(edge)) links.push(link);
    visibleIds.add(link.from);
    highlightedParentChild.add(edge);
  };
  let stop = 'no-recorded-parent';
  while (true) {
    const childId = path.at(-1);
    const names = byId.get(childId).recordedSurnames || [];
    const primary = surnameKeys(names.slice(0,1));
    const aliases = surnameKeys(names);
    const options = parental.get(childId) || [];
    const ranked = options.map(link => {
      const parentNames = byId.get(link.from).recordedSurnames || [];
      const preferred = surnameKeys(parentNames.slice(0,1));
      const all = surnameKeys(parentNames);
      const overlaps = (a,b) => [...a].some(n=>b.has(n));
      // A co-parent's married-name alias must not tie a recorded birth/primary
      // surname. Exact primary names outrank a connection via a recorded alias.
      const score = overlaps(primary,preferred) ? 4 : overlaps(aliases,preferred) ? 3
        : overlaps(primary,all) ? 2 : overlaps(aliases,all) ? 1 : 0;
      return {link,score};
    });
    const best = Math.max(0,...ranked.map(({score})=>score));
    const matches = ranked.filter(({score})=>score > 0 && score === best).map(({link})=>link);
    const choices = new Map(matches.map(link => [link.from+'|'+(link.familyId || ''),link]));
    if (!choices.size) { stop = options.length ? 'surname-gap' : 'no-recorded-parent'; break; }
    if (choices.size > 1) { stop='ambiguous'; break; }
    const parent = choices.values().next().value;
    if (lineIds.has(parent.from)) {stop='cycle';break;}
    addParent(parent);
    path.push(parent.from);
    lineIds.add(parent.from);
    for (const coParent of options) {
      if (coParent.from === parent.from || (coParent.familyId || '') !== (parent.familyId || '')) continue;
      const pair = coupleKey(parent.from,coParent.from);
      const marriage = marriages.get(pair+'|'+(parent.familyId || ''));
      addParent(coParent);
      if (marriage && !links.includes(marriage)) {
        links.push(marriage);
        highlightedCouples.add(pair);
      }
    }
  }
  return {kind:'surname-line',firstId:startId,secondId:path.at(-1),path,visibleIds,links,
    highlightedParentChild,highlightedCouples,stop,label:start.recordedSurnames[0]};
}
