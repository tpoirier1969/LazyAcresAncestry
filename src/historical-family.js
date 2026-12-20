// Adapter for the reviewed, already public projection. Never send the master
// GEDCOM or rely on this client module to decide who can be public.
const personId = /^(?!I_LAA_PRIVATE_)[A-Za-z][A-Za-z0-9_]{0,90}$/;
const familyId = /^(?!F_LAA_PRIVATE_)[A-Za-z][A-Za-z0-9_]{0,90}$/;
const pedigrees = new Set([null, 'birth', 'adopted', 'step', 'foster', 'guardian', 'sealing']);
const invalid = () => { throw Error('Invalid reviewed historical tree'); };
const isId = (value, format) => typeof value === 'string' && format.test(value);
const string = v => typeof v === 'string' ? v : '';
const event = v => ({ ...(string(v?.date) ? {date:v.date} : {}), ...(string(v?.place) ? {place:v.place} : {}) });
const pair = (a,b) => [a,b].sort().join('|');

const badgeTextFields = ['royalTitle', 'nobleTitle', 'clergyRole', 'militaryRole'];
const badgeSettlementFields = ['birthPlace', 'settlementPlace', 'evidence'];
const safeBadgeText = value => typeof value === 'string' && value === value.trim() &&
  value.length > 0 && value.length <= 300 && !/[\x00-\x1f\x7f]/.test(value);

// Projected citation context is separately reviewed. This is a shape check,
// not a detector of private information.
export const isHistoricalCitationDetail = (value, pairedUrl = '') => {
  if (typeof value !== 'string' || value !== value.trim() || !value.length ||
      value.length > 800 || /[\x00-\x1f\x7f<>]/.test(value)) return false;
  const urlLike = /(?:https?:|mailto:|www\.)[^\s<>"'·]*/gi;
  return [...value.matchAll(urlLike)].every(([token]) =>
    /^https:\/\//.test(pairedUrl) &&
    (token === pairedUrl || token.replace(/[.,;:)\]]+$/, '') === pairedUrl));
};

function buildBadgeFields(value) {
  const badges = {};
  for (const key of badgeTextFields) {
    if (!(key in value)) continue;
    if (!safeBadgeText(value[key])) invalid();
    badges[key] = value[key];
  }
  if (badges.royalTitle && badges.nobleTitle) invalid();
  if ('atlanticSettlement' in value) {
    const entry = value.atlanticSettlement;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
        Object.keys(entry).length !== badgeSettlementFields.length ||
        !badgeSettlementFields.every(key => safeBadgeText(entry[key]))) invalid();
    badges.atlanticSettlement = Object.fromEntries(badgeSettlementFields.map(key => [key,entry[key]]));
  }
  if (!Object.keys(badges).length) invalid();
  return badges;
}

export function buildHistoricalFamily(graph, focusId, citationEntries = []) {
  if (!Array.isArray(graph?.people) || !Array.isArray(graph.families) ||
      !Array.isArray(graph.relationships) || !Array.isArray(graph.aliases) ||
      !Array.isArray(citationEntries)) invalid();
  const people = new Map(), families = new Map(), citations = new Map();
  const expected = new Set(), expectedSpouses = new Set();
  const primaryParents = new Map();
  for (const p of graph.people) {
    if (!isId(p?.id, personId) || people.has(p.id) || !string(p.name).trim()) invalid();
    people.set(p.id, p);
  }
  if (!people.has(focusId)) invalid();
  const names = new Map();
  if (graph.names !== undefined && !Array.isArray(graph.names)) invalid();
  for (const entry of graph.names ?? []) {
    if (!people.has(entry?.id) || names.has(entry.id) ||
        Object.keys(entry).some(key => !['id', 'alternateNames', 'surnames'].includes(key))) invalid();
    const copy = {};
    for (const field of ['alternateNames', 'surnames']) {
      const values = entry[field];
      if (values === undefined) continue;
      if (!Array.isArray(values) || !values.length || new Set(values).size !== values.length ||
          values.some(value => typeof value !== 'string' || value !== value.trim() ||
            !value || value.length > 300 || /[\x00-\x1f\x7f]/.test(value))) invalid();
      copy[field] = [...values];
    }
    if (!copy.alternateNames && !copy.surnames) invalid();
    names.set(entry.id, copy);
  }
  const badgeMap = new Map();
  if (graph.badges !== undefined && !Array.isArray(graph.badges)) invalid();
  for (const entry of graph.badges ?? []) {
    if (!people.has(entry?.id) || badgeMap.has(entry.id) ||
        Object.keys(entry).some(key => !['id','atlanticSettlement',...badgeTextFields].includes(key))) invalid();
    badgeMap.set(entry.id, buildBadgeFields(entry));
  }
  if (graph.researchIds !== undefined && !Array.isArray(graph.researchIds)) invalid();
  const researchIds = new Set(graph.researchIds ?? []);
  if (researchIds.size !== (graph.researchIds?.length ?? 0) || [...researchIds].some(id => !people.has(id))) invalid();
  for (const f of graph.families) {
    if (!isId(f?.id, familyId) || families.has(f.id) || !Array.isArray(f.children) ||
        new Set(f.children).size !== f.children.length) invalid();
    const parents = [f.husb, f.wife].filter(id => id != null);
    if (!parents.length || new Set(parents).size !== parents.length ||
        parents.some(id => !people.has(id)) ||
        f.children.some(id => !people.has(id) || parents.includes(id))) invalid();
    for (const id of f.children) for (const parent of parents) expected.add(f.id+'|'+parent+'|'+id);
    if (parents.length === 2) expectedSpouses.add(f.id+'|'+pair(...parents));
    families.set(f.id, {
      id:f.id, husb:f.husb ?? null, wife:f.wife ?? null, children:[...f.children],
      marriage:parents.length === 2 ? event(f.marriage) : {}, sourceChildCount:f.children.length,
    });
  }
  const relationships = graph.relationships.map(r => {
    if (!r || !['spouse','parent','alternate-parent'].includes(r.type)) invalid();
    const { type, from, to, familyId:id } = r;
    if (!families.has(id) || !people.has(from) || !people.has(to) || from === to) invalid();
    const spouse = type === 'spouse', key = id+'|'+(spouse ? pair(from,to) : from+'|'+to);
    if (!(spouse ? expectedSpouses.delete(key) : expected.delete(key)) ||
        (!spouse && !pedigrees.has(r.pedigree ?? null))) invalid();
    if (type === 'parent') {
      if (!primaryParents.has(to)) primaryParents.set(to,[]);
      primaryParents.get(to).push(from);
    }
    return {type,from,to,familyId:id,...(r.pedigree === undefined || spouse ? {} : {pedigree:r.pedigree})};
  });
  if (expected.size || expectedSpouses.size) invalid();
  for (const entry of citationEntries) {
    if (!people.has(entry?.id) || citations.has(entry.id) || !Array.isArray(entry.records)) invalid();
    citations.set(entry.id,entry.records.map(r => {
      if (!string(r?.kind).trim() || !string(r.title).trim()) invalid();
      const url = string(r.url);
      if (url) {
        let u;
        try { u = new URL(url); } catch { invalid(); }
        if (u.protocol !== 'https:' || u.username || u.password) invalid();
      }
      if ('reviewedDetail' in r && !isHistoricalCitationDetail(r.reviewedDetail,url)) invalid();
      return {kind:r.kind,title:r.title,url,...(r.reviewedDetail ? {detail:r.reviewedDetail} : {})};
    }));
  }
  const aliasFrom = new Set();
  const aliases = graph.aliases.map(entry => {
    if (!Array.isArray(entry) || entry.length !== 2) invalid();
    const [from,to] = entry;
    if (!isId(from,personId) || aliasFrom.has(from) || people.has(from) || !people.has(to)) invalid();
    aliasFrom.add(from);
    return [from,to];
  });

  const depth = new Map([[focusId,0]]), queue = [focusId];
  for (let i=0;i<queue.length;i++) for (const p of primaryParents.get(queue[i]) || []) {
    if (depth.has(p)) continue;
    depth.set(p,depth.get(queue[i])+1);
    queue.push(p);
  }
  return {
    people:[...people.values()].map(p => ({
      id:p.id,name:p.name,sex:['M','F','U'].includes(p.sex) ? p.sex : 'U',
      birth:event(p.birth),death:event(p.death),
      burials:Array.isArray(p.burials) ? p.burials.map(event) : [],
      living:false,role:p.id===focusId ? 'root' : 'relative',branch:'center',
      generationHint:depth.get(p.id) ?? 0,directAncestorDepth:depth.get(p.id) ?? null,
      photo:null,
      ...badgeMap.get(p.id),
      ...(researchIds.has(p.id) ? {ancestryResearch:{...HISTORICAL_RESEARCH_LABEL}} : {}),
      ...(names.get(p.id)?.surnames ? {recordedSurnames:names.get(p.id).surnames} : {}),
      rawGedcom:{saved_records:citations.get(p.id) || [],
        ...(names.get(p.id)?.alternateNames ? {alternate_names:names.get(p.id).alternateNames} : {})},
    })),
    families:[...families.values()],relationships,aliases,
    metadata:{expectedPeople:people.size,historicalFocusId:focusId},
    source:`Historical family tree · ${people.size} people`,
  };
}

const HISTORICAL_RESEARCH_LABEL = Object.freeze({
      status:'historical-hypothesis',
      label:'Research ancestry — unverified',
      note:'Preserved Coutu–de Roucy/Lombard ancestral tradition. Descent is not established; some recorded links have conflicting chronology and require review. This label concerns the claimed connection to the family, not necessarily the existence of the historical person.',
});

export function markHistoricalResearchAncestry(family) {
  const branchRoot='I350156877220'; // Jeanne de Roucy
  const bridgeChild='I350156877103'; // Jean Baptiste Coutu de la Valtrie
  const focus='I40538616551'; // archival root
  const parents=new Map();
  for(const link of family.relationships){
    if(link.type!=='parent')continue;
    if(!parents.has(link.to))parents.set(link.to,[]);
    parents.get(link.to).push(link.from);
  }
  if(!(parents.get(bridgeChild)||[]).includes(branchRoot))return;
  function ancestry(start,skipBridge=false){
    const seen=new Set([start]),queue=[start];
    for(let i=0;i<queue.length;i++)for(const p of parents.get(queue[i])||[]){
      if(skipBridge&&queue[i]===bridgeChild&&p===branchRoot)continue;
      if(!seen.has(p)){seen.add(p);queue.push(p);}
    }
    return seen;
  }
  const branch=ancestry(branchRoot),alternative=ancestry(focus,true);
  for(const person of family.people){
    if(!branch.has(person.id)||alternative.has(person.id))continue;
    person.ancestryResearch={...HISTORICAL_RESEARCH_LABEL};
  }
}
