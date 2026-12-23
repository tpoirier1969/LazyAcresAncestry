// Offline publisher input only. Never put a master GEDCOM or an authorized payload
// under the web root. The unmarked graph is a working input, not a public release.
import { createHash } from 'node:crypto';
import { parseGedcomFamilies, savedRecordsForIndividual, validateGedcomFamilyGraph } from '../src/gedcom-family-parser.js';

import { mergePrivateFamily, normalizePrivateMilitaryRole, normalizeVerifiedPrivateVitals, reviewedAnchorPersonId } from '../src/private-family.js';
import { buildHistoricalFamily, isHistoricalCitationDetail, markHistoricalResearchAncestry } from '../src/historical-family.js';
import { attachHistoricalDistinctions } from '../src/historical-distinction.js';
import { settleAcrossAtlantic } from '../src/europe-americas.js';

const protectedPerson = /^I_LAA_PRIVATE_[A-Z0-9_]+$/;
const protectedFamily = /^F_LAA_PRIVATE_[A-Z0-9_]+$/;
const fail = message => { throw new Error('GEDCOM authoring input: ' + message); };
const marker = '1 _LAA_PRIVATE Y';
const provenance = '1 _LAA_PROVENANCE ';
const verifiedDeceasedTag = '1 _LAA_PRIVATE_VERIFIED_DECEASED ';
const familyProvenance = '1 _LAA_PRIVATE_PROVENANCE ';
const researchSource = '1 _LAA_RESEARCH_SOURCE ';
const familyChildMark = '2 _LAA_PRIVATE Y';
const privateMotherMark = '2 _LAA_PRIVATE_MOTHER Y';
const pedigreeTag = '2 _LAA_PEDIGREE ';
const aliasTag = '1 _LAA_ALIAS ';

function once(lines, prefix) {
  const matches = lines.filter(line => line.startsWith(prefix));
  if (matches.length > 1) fail('a unique value was repeated');
  return matches[0]?.slice(prefix.length);
}

function pedigree(value) {
  if (value === 'unspecified') return null;
  if (!['birth', 'adopted', 'step', 'foster', 'guardian'].includes(value)) fail('invalid protected pedigree');
  return value;
}

export function extractGedcomAuthoringViews(text) {
  const master = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd() + '\n';
  if (!master.startsWith('0 HEAD\n') || !master.endsWith('\n0 TRLR\n')) fail('missing header or trailer');
  const parsed = parseGedcomFamilies(master);
  if (!parsed.individuals.size || parsed.warnings.length || validateGedcomFamilyGraph(parsed).length) fail('invalid complete graph');
  const blocks = master.trimEnd().split(/\n(?=0 )/);
  const partialFamilyIds = new Set(blocks.filter(block => block.split('\n').includes(privateMotherMark))
    .map(block => block.match(/^0 @([^@]+)@ FAM\n/)?.[1]).filter(Boolean));
  const unmarkedBlocks = [];
  const approved = { people: [], families: [], research: [] };
  const aliases = new Map();
  for (const block of blocks) {
    const [head, ...lines] = block.split('\n');
    const matched = head.match(/^0 @([^@]+)@ (INDI|FAM|NOTE)(?: (.+))?$/);
    if (!matched) {
      if (lines.some(line => /_LAA_PRIVATE|_LAA_PROVENANCE|_LAA_RESEARCH_SOURCE/.test(line))) fail('marker on unsupported record type');
      unmarkedBlocks.push(block);
      continue;
    }
    const [, id, kind, note] = matched;
    const isProtected = lines.includes(marker);
    if (kind === 'INDI') {
      if (protectedPerson.test(id) !== isProtected) fail('protected person and namespace disagree');
      if (isProtected) {
        const p = parsed.individuals.get(id);
        if (!p?.name) fail('protected person has no name');
        const source = once(lines, provenance);
        const reviewedDeceased = once(lines, verifiedDeceasedTag);
        let vitals = {};
        if (reviewedDeceased !== undefined) {
          if (reviewedDeceased !== 'Y' || !source?.trim()) fail('private deceased review lacks provenance');
          const groups = lines.join('\n').split(/\n(?=1 )/);
          for (const key of ['BIRT','DEAT']) {
            const events = groups.filter(group=>new RegExp('^1 '+key+'(?: |\n|$)').test(group));
            if (events.length > 1 || events.some(group=>
              ['DATE','PLAC'].some(tag=>group.split('\n').filter(line=>line.startsWith('2 '+tag+' ')).length>1)))
              fail('ambiguous verified private vital events');
          }
          const event = value => ({date:value?.date, ...(value?.place ? {place:value.place} : {})});
          const roles = new Set();
          for (const line of lines) {
            const raw = /^1 MILI (.+)$/.exec(line)?.[1];
            if (!raw) continue;
            try { roles.add(normalizePrivateMilitaryRole(raw)); } catch { /* Never export raw service text. */ }
          }
          try {
            vitals = normalizeVerifiedPrivateVitals({verifiedDeceased:true, death:event(p.death),
              ...(p.birth?.date ? {birth:event(p.birth)} : {}),
              ...(roles.size===1 ? {militaryRole:[...roles][0]} : {})});
          } catch { fail('invalid verified private vital events'); }
        }
        approved.people.push({ id, name: p.name, sex: p.sex, ...vitals, ...(source ? { source } : {}) });
        continue;
      }
      for (const l of lines.filter(l => l.startsWith(aliasTag))) {
        const old = l.slice(aliasTag.length).match(/^@(I[0-9]+)@$/)?.[1];
        if (!old || aliases.has(old) || parsed.individuals.has(old)) fail('invalid retired-person alias');
        aliases.set(old, id);
      }
      // Remove protected family pointer and its subordinate fields as a unit.
      const visible = lines.join('\n').split(/\n(?=1 )/).filter(group =>
        !/^1 FAM[CS] @F_LAA_PRIVATE_[A-Z0-9_]+@(?:\n|$)/.test(group) && !group.startsWith(aliasTag))
        .map(group => {
          const [first, ...details] = group.split('\n');
          const pointer = first.match(/^1 FAM[CS] @([^@]+)@$/)?.[1];
          return partialFamilyIds.has(pointer) ? [first, ...details.filter(l => l === '2 PEDI birth')].join('\n') : group;
        });
      unmarkedBlocks.push([head, ...visible].join('\n'));
      continue;
    }
    if (kind === 'NOTE' && isProtected) {
      const source = once(lines, researchSource);
      if (!note || !source) fail('incomplete protected research note');
      approved.research.push({ basis: note, source });
      continue;
    }
    if (kind === 'FAM') {
      if (protectedFamily.test(id) !== isProtected) fail('protected family and namespace disagree');
      const complete = parsed.families.get(id);
      if (!complete) fail('missing family block');
      const groups = lines.join('\n').split(/\n(?=1 )/);
      const children = [];
      const retained = [];
      const source = once(lines, familyProvenance);
      if (partialFamilyIds.has(id)) {
        const wife = complete.wife;
        const husband = parsed.individuals.get(complete.husb);
        const mother = parsed.individuals.get(wife);
        const wives = groups.filter(group=>group.startsWith('1 WIFE '));
        if (isProtected || !source?.trim() || !wife || !protectedPerson.test(wife) ||
            !mother?.rawLines.includes(marker) || mother.sex !== 'F' || !mother.fams.includes(id) ||
            !husband?.death.date || protectedPerson.test(husband.id) || !husband.fams.includes(id) ||
            wives.length !== 1 || wives[0].split('\n').filter(line=>line===privateMotherMark).length !== 1 ||
            lines.filter(line=>line===privateMotherMark).length !== 1 ||
            !complete.children.length || complete.children.some(child => protectedPerson.test(child) ||
              !parsed.individuals.get(child)?.famc.some(f=>f.familyId===id && f.pedigree==='birth')))
          fail('invalid protected mother household');
        approved.families.push({id,wife,addPrivateMother:true,children:complete.children.map(id=>({id,pedigree:'birth',existingChild:true})),source});
        // Keep only the public structure, never marriage details or sources
        // for a household whose other parent is authenticated-only.
        unmarkedBlocks.push([head,'1 HUSB @'+husband.id+'@',...complete.children.map(id=>'1 CHIL @'+id+'@')].join('\n'));
        continue;
      }
      for (const group of groups) {
        const [tag, ...details] = group.split('\n');
        const child = tag.match(/^1 CHIL @([^@]+)@$/)?.[1];
        if (child && (protectedPerson.test(child) || details.includes(familyChildMark))) {
          if (!details.includes(familyChildMark) || !protectedPerson.test(child)) fail('unclassified protected family child');
          const value = pedigree(once(details, pedigreeTag));
          if (!parsed.individuals.get(child)?.famc.some(f => f.familyId === id && f.pedigree === value)) fail('protected child has mismatched reciprocal link');
          children.push({ id: child, pedigree: value });
        } else if (!tag.startsWith(familyProvenance)) retained.push(group);
      }
      if (isProtected || children.length || source) {
        approved.families.push({ id, children, ...(isProtected && complete.husb ? { husb: complete.husb } : {}),
          ...(isProtected && complete.wife ? { wife: complete.wife } : {}), ...(source ? { source } : {}) });
      }
      if (!isProtected) unmarkedBlocks.push([head, ...retained].join('\n'));
      continue;
    }
    unmarkedBlocks.push(block);
  }
  const historicalInput = unmarkedBlocks.join('\n') + '\n';
  if (/I_LAA_PRIVATE_|F_LAA_PRIVATE_|N_LAA_PRIVATE_|_LAA_PRIVATE|_LAA_PROVENANCE|_LAA_RESEARCH_SOURCE/.test(historicalInput)) fail('protected marker escaped partition');
  const unmarked = parseGedcomFamilies(historicalInput);
  if (unmarked.warnings.length || validateGedcomFamilyGraph(unmarked).length) fail('invalid remaining graph');
  return { unmarked, approved, aliases };
}

// Geometry/identity part of a public feed. Review is explicit: an omitted
// or uncertain identity produces no card, relationship endpoint, alias or
// family event that could identify that person. Citations and UI ornaments
// are deliberately not projected here and need their own release checks.
export function projectReviewedHistoricalGraph({ unmarked, aliases }, reviewedIds) {
  if (!reviewedIds || typeof reviewedIds === 'string' || !reviewedIds[Symbol.iterator]) fail('reviewed IDs are required');
  const visible = new Set(reviewedIds);
  if (!visible.size) fail('nothing reviewed for release');
  for (const id of visible) {
    const p = unmarked.individuals.get(id);
    if (!p || protectedPerson.test(id) || p.rawLines.some(line => /^1 RESN\b/i.test(line))) {
      fail('review includes an absent or protected person');
    }
  }
  function event(data) {
    const result = {};
    for (const k of ['date', 'place']) if (typeof data?.[k] === 'string' && data[k]) result[k] = data[k];
    return result;
  }
  const people = [...unmarked.individuals].filter(([id]) => visible.has(id)).map(([id, p]) => ({
    id, name: p.name || id, sex: p.sex || 'U', birth: event(p.birth), death: event(p.death),
    burials: p.burials.map(event).filter(b => b.date || b.place),
  }));
  const relationships = unmarked.relationships.filter(e => visible.has(e.from) && visible.has(e.to))
    .map(({ from, to, type, familyId, pedigree }) =>
      ({ from, to, type, familyId, ...(pedigree === undefined ? {} : { pedigree }) }));
  const familyIds = new Set(relationships.map(e => e.familyId));
  const families = [...unmarked.families].filter(([id]) => familyIds.has(id)).map(([id, f]) => ({
    id, husb: visible.has(f.husb) ? f.husb : null, wife: visible.has(f.wife) ? f.wife : null,
    children: f.children.filter(id => visible.has(id)),
    marriage: visible.has(f.husb) && visible.has(f.wife) ? event(f.marriage) : {},
  }));
  return { people, families, relationships, aliases: [...aliases].filter(([, to]) => visible.has(to)) };
}

// Generate the protected runtime payload against exactly the reviewed public
// graph it will augment. Research notes and provenance stay in the master.
export function projectApprovedFamilyPayload(views, reviewedIds, approvedAnchorIds = []) {
  const base = projectReviewedHistoricalGraph(views, reviewedIds);
  const publicIds = new Set(base.people.map(p => p.id));
  const publicFamilies = new Set(base.families.map(f => f.id));
  if (!Array.isArray(approvedAnchorIds) || new Set(approvedAnchorIds).size !== approvedAnchorIds.length ||
      approvedAnchorIds.some(id => typeof id !== 'string' || !reviewedAnchorPersonId.test(id) || publicIds.has(id))) {
    fail('invalid authenticated-only anchor review');
  }
  const permitted = new Set(approvedAnchorIds);
  const anchors = new Set();
  const people = views.approved.people.map(({ id, name, sex, verifiedDeceased, birth, death, militaryRole }) => ({ id, name, sex,
    ...(verifiedDeceased ? normalizeVerifiedPrivateVitals({verifiedDeceased, ...(birth ? {birth} : {}), death, ...(militaryRole ? {militaryRole} : {})}) : {}) }));
  const families = views.approved.families.map(({ id, children, husb, wife, addPrivateMother }) => {
    if (addPrivateMother) return {id,wife,children,addPrivateMother};
    const entry = { id, children: children.map(({ id, pedigree }) => ({ id, pedigree })),
      ...(husb ? { husb } : {}), ...(wife ? { wife } : {}) };
    const original = views.unmarked.families.get(id);
    if (publicFamilies.has(id)) {
      if (children.length && [original?.husb, original?.wife].some(parent => parent && !publicIds.has(parent))) {
        fail('cannot restore protected children onto an incomplete public family');
      }
      return entry;
    }
    const partners = original || entry;
    const parents = [partners.husb, partners.wife].filter(Boolean);
    const missing = parents.filter(id => !publicIds.has(id) && !protectedPerson.test(id));
    // Legacy mixed families need protected children. A namespaced family
    // already carries explicit private intent. In both cases every absent
    // historical parent must be reviewed before any endpoint is supplied.
    if (missing.length && missing.every(id => permitted.has(id)) &&
        (protectedFamily.test(id) || (original && parents.length === 2 && children.length))) {
      for (const id of missing) {
        const anchor = views.unmarked.individuals.get(id);
        if (!anchor?.name) fail('reviewed anchor is missing');
        if (!anchors.has(id)) people.push({ id, name:anchor.name, sex:anchor.sex, reviewedAnchor:true });
        anchors.add(id);
      }
      return { ...entry, ...(partners.husb ? {husb:partners.husb} : {}),
        ...(partners.wife ? {wife:partners.wife} : {}), reviewedAnchor:true };
    }
    return entry;
  });
  if (anchors.size !== permitted.size) fail('authenticated-only anchor is not used by a reviewed family');
  if (!people.length && !families.length) return { people, families };
  try {
    mergePrivateFamily(base, { people, families }, { allowReviewedAnchors:true, allowExistingChildRelinks:true });
  } catch {
    fail('approved family payload is incompatible with the reviewed public graph');
  }
  return { people, families };
}

// Calculate review keys offline. A change to any rendered field invalidates
// previous approval, including a change to a record's resolved URL or detail.
export function historicalRecordReviewKey(personId, record) {
  const fields = [personId, record.kind, record.title, record.url, record.detail];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

// No citation is released solely because its subject is historical. A private
// review manifest records which exact displayed citations were inspected. Do
// not send unreviewed citation detail, raw GEDCOM fields, or the manifest.
export function projectReviewedHistoricalRecords(views, reviewedIds, approvedKeys = [], approvedDetailKeys = []) {
  const visible = projectReviewedHistoricalGraph(views, reviewedIds).people.map(p => p.id);
  if (!approvedKeys || typeof approvedKeys === 'string' || !approvedKeys[Symbol.iterator]) {
    fail('citation review keys must be an iterable');
  }
  const remaining = new Set();
  for (const key of approvedKeys) {
    if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key) || remaining.has(key)) {
      fail('invalid or duplicate citation review key');
    }
    remaining.add(key);
  }
  if (!Array.isArray(approvedDetailKeys) ||
      new Set(approvedDetailKeys).size !== approvedDetailKeys.length ||
      approvedDetailKeys.some(key => !remaining.has(key))) fail('invalid citation detail approvals');
  const detailKeys = new Set(approvedDetailKeys);
  const entries = [];
  const { individuals, sources } = views.unmarked;
  for (const id of visible) {
    const records = [];
    for (const record of savedRecordsForIndividual(individuals.get(id), sources)) {
      const key = historicalRecordReviewKey(id, record);
      if (!remaining.delete(key)) continue;
      if (record.url) {
        let url;
        try { url = new URL(record.url); } catch { fail('invalid reviewed citation URL'); }
        if (url.protocol !== 'https:' || url.username || url.password) fail('unsafe reviewed citation URL');
      }
      const includeDetail = detailKeys.has(key);
      if (includeDetail && !isHistoricalCitationDetail(record.detail, record.url)) fail('invalid reviewed citation detail');
      records.push({ kind: record.kind, title: record.title, url: record.url,
        ...(includeDetail ? { reviewedDetail: record.detail } : {}) });
    }
    if (records.length) entries.push({ id, records });
  }
  if (remaining.size) fail('reviewed citation changed or its subject is withheld');
  return entries;
}


// Approvals apply to exact display strings, not all NAME tags on a profile.
export function historicalNameReviewKey(personId, field, value) {
  return createHash('sha256').update(JSON.stringify([personId, field, value])).digest('hex');
}

export function projectReviewedHistoricalNames(views, reviewedIds, approvedNameKeys = []) {
  if (!Array.isArray(approvedNameKeys) || new Set(approvedNameKeys).size !== approvedNameKeys.length ||
      approvedNameKeys.some(key => typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key))) fail('invalid name review keys');
  if (!approvedNameKeys.length) return [];
  const remaining = new Set(approvedNameKeys);
  const entries = [];
  for (const {id, name} of projectReviewedHistoricalGraph(views, reviewedIds).people) {
    const p = views.unmarked.individuals.get(id);
    const entry = { id };
    for (const field of ['alternateNames', 'surnames']) {
      const values = [...new Set(p[field])].filter(value => (field !== 'alternateNames' || value !== name) &&
        remaining.delete(historicalNameReviewKey(id, field, value)));
      if (values.length) entry[field] = values;
    }
    if (entry.alternateNames || entry.surnames) entries.push(entry);
  }
  if (remaining.size) fail('reviewed name changed or its subject is withheld');
  return entries;
}

const reviewedBadgeFields = ['royalTitle','nobleTitle','militaryRole','clergyRole','atlanticSettlement'];
export function historicalBadgeCandidates(individual) {
  const result = {id:individual.id};
  attachHistoricalDistinctions(result, individual);
  const settlement = settleAcrossAtlantic(individual);
  if (settlement) result.atlanticSettlement = settlement;
  return Object.fromEntries(reviewedBadgeFields.filter(key => result[key]).map(key => [key,result[key]]));
}

export function historicalBadgeReviewKey(id, kind, value) {
  const fields = kind === 'atlanticSettlement' ? [value.birthPlace,value.settlementPlace,value.evidence] : value;
  return createHash('sha256').update(JSON.stringify([id,kind,fields])).digest('hex');
}

export function projectReviewedHistoricalBadges(views, graph, approvedBadgeKeys = []) {
  if (!Array.isArray(approvedBadgeKeys) || new Set(approvedBadgeKeys).size !== approvedBadgeKeys.length ||
      approvedBadgeKeys.some(key => typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key))) fail('invalid badge review keys');
  if (!approvedBadgeKeys.length) return [];
  const remaining = new Set(approvedBadgeKeys);
  const badges = [];
  for (const {id} of graph.people) {
    const fields = historicalBadgeCandidates(views.unmarked.individuals.get(id));
    const approved = Object.entries(fields).filter(([kind,value]) => remaining.delete(historicalBadgeReviewKey(id,kind,value)));
    if (approved.length) badges.push({id,...Object.fromEntries(approved)});
  }
  if (remaining.size) fail('reviewed badge changed or its subject is withheld');
  return badges;
}

// Prepare both views together for release review. The two outputs are separate
// transport values: ONLY publicFeed is suitable for a public asset. The caller
// must use authenticated storage for approvedFamily and never serialize both
// together into any published artifact.
export function buildReviewedFamilyRelease(views, { reviewedIds, focusId, approvedKeys = [], approvedDetailKeys = [], approvedNameKeys = [], approvedBadgeKeys = [], approvedAnchorIds = [] }) {
  if (!reviewedIds || typeof reviewedIds === 'string' || !reviewedIds[Symbol.iterator]) fail('reviewed IDs are required');
  const ids = [...reviewedIds];
  const graph = projectReviewedHistoricalGraph(views, ids);
  const names = projectReviewedHistoricalNames(views, ids, approvedNameKeys);
  if (names.length) graph.names = names;
  const badges = projectReviewedHistoricalBadges(views, graph, approvedBadgeKeys);
  if (badges.length) graph.badges = badges;
  // Research status is a conservative suppression flag, not a badge approval.
  // Determine it before filtering, with the archival root and bridge intact.
  const researchInput = {
    people: [...views.unmarked.individuals.keys()].map(id => ({id})),
    relationships: views.unmarked.relationships,
  };
  markHistoricalResearchAncestry(researchInput);
  const uncertain = new Set(researchInput.people.filter(p=>p.ancestryResearch).map(p=>p.id));
  const researchIds = graph.people.filter(p=>uncertain.has(p.id)).map(p=>p.id);
  if (researchIds.length) graph.researchIds = researchIds;
  const citations = projectReviewedHistoricalRecords(views, ids, approvedKeys, approvedDetailKeys);
  buildHistoricalFamily(graph, focusId, citations);
  const approvedFamily = projectApprovedFamilyPayload(views, ids, approvedAnchorIds);
  return { publicFeed: { graph, focusId, citations }, approvedFamily };
}
