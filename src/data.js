import { applyPublicGenealogyRelease, publicGenealogyReleasePath, reviewedAliasYears } from './public-genealogy-release.js';
import { approvedMerges, reconcileGedcom } from './gedcom-reconciliation.js';
import { APP_VERSION } from './version.js';
import { settleAcrossAtlantic } from './europe-americas.js';
import { SAMPLE_PORTRAITS } from './sample-portraits.js';
import { attachHistoricalDistinctions, withIndigenousDescent } from './historical-distinction.js';
import { parseGedcomFamilies, savedRecordsForIndividual, validateGedcomFamilyGraph } from './gedcom-family-parser.js';
import { buildProofFamily } from './proof-family.js';
import { buildHistoricalFamily, markHistoricalResearchAncestry } from './historical-family.js';

const GEDCOM_PATH = 'Poirier - Hillman - Kauppila - Eilola - Bucco - Sortonen - Perreault - Stella families..ged';

// Short-lived, same-origin cache shared by the photo archive and new tree tabs.
const FAMILY_CACHE = 'lazy-acres-ancestry-gedcom';
const FAMILY_CACHE_TTL = 5 * 60 * 1000;
let sourcePromise = null;

async function readFamilySource(lowPriority) {
  const url = new URL(GEDCOM_PATH, document.baseURI).href;
  let cache = null;
  try {
    if ('caches' in globalThis) {
      cache = await caches.open(FAMILY_CACHE);
      const cached = await cache.match(url);
      const age = Date.now() - Number(cached?.headers.get('X-Cached-At'));
      if (cached && cached.headers.get('X-App-Version') === APP_VERSION &&
          age >= 0 && age < FAMILY_CACHE_TTL) {
        return await cached.text();
      }
    }
  } catch {
    // Browser storage restrictions must not prevent the family tree loading.
  }
  const response = await fetch(url, {
    cache: 'no-cache',
    ...(lowPriority ? { priority: 'low' } : {}),
  });
  if (!response.ok) throw new Error(`Source GEDCOM failed to load (${response.status})`);
  const text = await response.text();
  if (cache) {
    try {
      await cache.put(url, new Response(text, { headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Cached-At': String(Date.now()),
        'X-App-Version': APP_VERSION,
      }}));
    } catch {
      // Network data remains usable if caching is unavailable or quota is full.
    }
  }
  return text;
}

function familySource(lowPriority = false) {
  if (!sourcePromise) {
    sourcePromise = readFamilySource(lowPriority).finally(() => { sourcePromise = null; });
  }
  return sourcePromise;
}

const REVIEWED_HISTORICAL_FEED = 'data/reviewed-historical-tree.json';
let historicalPromise = null;

async function readReviewedHistoricalFamily() {
  // Deliberately a fixed same-site path. This endpoint is a public projection,
  // not the authoring master or the separately protected overlay.
  const url = new URL(REVIEWED_HISTORICAL_FEED, document.baseURI);
  if (url.origin !== document.location.origin) throw new Error('Historical tree feed must be same-site');
  const response = await fetch(url, { cache:'no-cache', credentials:'omit', redirect:'error' });
  if (!response.ok) throw new Error(`Historical tree failed to load (${response.status})`);
  const payload = await response.json();
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).some(key => !['graph','focusId','citations'].includes(key))) {
    throw new Error('Invalid historical tree feed');
  }
  const result = buildHistoricalFamily(payload.graph,payload.focusId,payload.citations);
  attachPortraits(result);
  for (const person of result.people) attachHistoricalDistinctions(person);
  return withIndigenousDescent(result);
}

function reviewedHistoricalFamily() {
  if (!historicalPromise) historicalPromise = readReviewedHistoricalFamily().finally(() => { historicalPromise = null; });
  return historicalPromise;
}

function useReviewedHistoricalTree() {
  return globalThis.window?.LAZY_ACRES_ANCESTRY_CONFIG?.useReviewedHistoricalTree === true;
}

export async function prefetchFamilyData() {
  await (useReviewedHistoricalTree() ? reviewedHistoricalFamily() : familySource(true));
}

const historicalFields = 'person_id,old_birth,old_death,death_date,death_place,burial_date,burial_place,source_url';
const historicalDate = /^(?:[1-9]|[12][0-9]|3[01]) (?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) 1[0-8]\d{2}$/;
const historicalPlace = /^\p{L}[\p{L} .,'-]{1,130}$/u;
const archiveCitation = /^https:\/\/recherche\.archives\.haute-marne\.fr\/viewer\/series\/E\/[A-Za-z0-9_/-]+\/\?img=[A-Za-z0-9_-]+\.jpg$/;

async function readReleasedHistoricalEvents(config) {
  const {supabaseUrl, supabasePublishableKey, tablePrefix = 'lazy_acres_ancestry_'} = config || {};
  if (!supabaseUrl || !supabasePublishableKey) return [];
  const rows = [];
  const signal = AbortSignal.timeout(2500);
  const url = new URL('/rest/v1/' + tablePrefix + 'public_historical_events', supabaseUrl);
  for (let offset = 0; offset < 10000; offset += 250) {
    url.search = new URLSearchParams({select: historicalFields, order:'person_id.asc', limit:'250', offset:String(offset)});
    const response = await fetch(url, {cache:'no-store', credentials:'omit', signal, headers:{apikey:supabasePublishableKey}});
    if (!response.ok) throw Error('Historical genealogy data unavailable');
    const page = await response.json();
    if (!Array.isArray(page) || page.length > 250) throw Error('Invalid historical genealogy page');
    rows.push(...page);
    if (page.length < 250) return rows;
  }
  throw Error('Historical genealogy data exceeded batch limit');
}

export function applyReleasedHistoricalEvents(parsed, rows) {
  const unique = new Set();
  const duplicate = new Set();
  for (const row of rows) {
    if (unique.has(row?.person_id)) duplicate.add(row?.person_id);
    unique.add(row?.person_id);
  }
  const same = (a,b) => typeof a === 'string' && typeof b === 'string' && a.trim().toUpperCase() === b.trim().toUpperCase();
  for (const r of rows) {
    if (!r || !/^I[0-9]{1,20}$/.test(r.person_id) || duplicate.has(r.person_id) ||
        !/^1[0-8]\d{2}$/.test(r.old_birth) || !/^[A-Za-z0-9 .-]{0,40}1[0-8]\d{2}$/.test(r.old_death) ||
        !historicalDate.test(r.death_date) || r.burial_date !== r.death_date ||
        !historicalPlace.test(r.death_place) || !historicalPlace.test(r.burial_place) ||
        !archiveCitation.test(r.source_url)) continue;
    const person = parsed.individuals.get(r.person_id);
    // No unknown or protected identities, and do not overwrite a changed baseline.
    if (!person || !same(person.birth?.date, r.old_birth) || !same(person.death?.date, r.old_death)) continue;
    const sourceId = 'S_LAA_DB_VITAL_' + r.person_id;
    if (parsed.sources.has(sourceId)) continue;
    person.birth = {...person.birth};
    delete person.birth.date;
    person.death = {...person.death, date:r.death_date, place:r.death_place};
    if (!person.burials.some(event => same(event.date,r.burial_date) && same(event.place,r.burial_place))) {
      person.burials.push({date:r.burial_date, place:r.burial_place});
    }
    parsed.sources.set(sourceId, {id:sourceId, title:'Haute-Marne parish burial register', url:r.source_url});
    person.citations.push({sourceId, context:'DEAT / BURI', urls:[r.source_url]});
  }
  return parsed;
}

async function readPublicGenealogyRelease(config) {
  if (config?.usePublicGenealogyRelease !== true) return null;
  const url = new URL(publicGenealogyReleasePath,document.baseURI);
  if (url.origin!==document.location.origin) throw Error('Public genealogy release must be same-site');
  const response = await fetch(url,{cache:'no-cache',credentials:'omit',redirect:'error'});
  if (!response.ok) throw Error('Public genealogy release could not be loaded');
  return response.json();
}

export async function loadFamily() {
  // An opted-in failure must not substitute the older public GEDCOM.
  if (useReviewedHistoricalTree()) return reviewedHistoricalFamily();
  const config = globalThis.window?.LAZY_ACRES_ANCESTRY_CONFIG;
  const [text, historicalRows, publicRelease] = await Promise.all([
    familySource(),
    readReleasedHistoricalEvents(globalThis.window?.LAZY_ACRES_ANCESTRY_CONFIG).catch(error => {
      console.warn('Historical event updates could not be loaded', error);
      return [];
    }),
    readPublicGenealogyRelease(config).catch(error => {
      console.warn('Public genealogy release unavailable; using last working tree', error);
      return null;
    }),
  ]);
  const baseline = reconcileGedcom(text);
  let parsed = null, stagedRelease = null;
  if (publicRelease) {
    try {
      const staged = parseGedcomFamilies(await applyPublicGenealogyRelease(baseline,publicRelease));
      if (staged.warnings.length || validateGedcomFamilyGraph(staged).length) throw Error('Invalid released graph');
      parsed = stagedRelease = staged;
    } catch(error) { console.warn('Public genealogy release not applied; using last working tree',error); }
  }
  parsed = applyReleasedHistoricalEvents(parsed || parseGedcomFamilies(baseline), historicalRows);
  const graphErrors = validateGedcomFamilyGraph(parsed);
  if (graphErrors.length) throw new Error(`Source GEDCOM family graph has ${graphErrors.length} structural errors`);

  // Reviewed corrections can legitimately change the archived proof counts. The
  // effective graph must still pass structural validation before it is loaded.
  const family = includeCompleteGedcom(buildProofFamily(parsed, { enforceReferenceCounts: false }), parsed);
  if (publicRelease?.aliases?.length && parsed===stagedRelease) {
    const aliases = new Map(approvedMerges.map(({remove,keep})=>[remove,keep]));
    for (const [from,to] of publicRelease.aliases) aliases.set(from,to);
    family.aliases=[...aliases];
    family.reviewedPublicAliasIds=publicRelease.aliases.map(([from])=>from);
    family.publicAliasHistoricalYears=[...reviewedAliasYears(publicRelease)];
  }
  if (!family.people.length || family.metadata?.expectedPeople !== family.people.length) {
    throw new Error(`GEDCOM produced an invalid population (${family.people.length} people)`);
  }
  // User-confirmed display correction; preserve archival GEDCOM name and stable identity.
  const frankJr = family.people.find(person => person.id === 'I40538616079');
  if (frankJr && parsed.relationships.some(link => link.from === 'I40538616080' && link.to === frankJr.id && link.type !== 'spouse')) {
    frankJr.name = 'Frank Maki Jr.';
  }
  markHistoricalResearchAncestry(family);
  attachPortraits(family);
  for (const person of family.people) {
    const individual = parsed.individuals.get(person.id);
    person.recordedSurnames = individual?.surnames || [];
    const burials = individual?.burials?.filter(event => event.date || event.place);
    if (!person.living && burials?.length) person.burials = burials;
    attachHistoricalDistinctions(person, individual);
    if (!person.living) {
      const settlement = settleAcrossAtlantic(individual);
      if (settlement) person.atlanticSettlement = settlement;
    }
  }
  return withIndigenousDescent(family);
}

function attachPortraits(family) {
  family.people.forEach(person => {
    person.photo = SAMPLE_PORTRAITS[person.id] || null;
  });
  return family;
}

function relationshipKey(link) {
  return `${link.type}|${link.familyId || ''}|${link.from}|${link.to}`;
}

function includeCompleteGedcom(proof, parsed) {
  const existing = new Set(proof.people.map(person => person.id));
  for (const [id, individual] of parsed.individuals) {
    if (existing.has(id)) continue;
    proof.people.push({
      id,
      name: individual.name || id,
      gedcomName: individual.name || id,
      sex: individual.sex || 'U',
      birth: { ...individual.birth },
      death: { ...individual.death },
      living: !individual.death?.date,
      role: 'relative',
      branch: 'center',
      cluster: individual.famc?.[0]?.familyId || null,
      generationHint: 0,
      directAncestorDepth: null,
      proofExpansionKind: null,
      note: null,
      rawGedcom: {
        gedcom_name: individual.name || '',
        alternate_names: individual.alternateNames || [],
        saved_records: savedRecordsForIndividual(individual, parsed.sources),
      },
    });
  }
  // Preserve every original GEDCOM relationship and marriage family.
  const annotatedLinks = new Map(proof.relationships.map(link => [relationshipKey(link), link]));
  proof.relationships = parsed.relationships.map(link => ({
    ...link,
    ...(annotatedLinks.get(relationshipKey(link))?.pedigree === 'adopted' ? { pedigree: 'adopted' } : {}),
  }));
  proof.families = [...parsed.families.values()].map(family => ({
    id: family.id,
    husb: family.husb || null,
    wife: family.wife || null,
    children: [...family.children],
    marriage: { ...family.marriage },
    sourceChildCount: family.children.length,
  }));
  proof.metadata = {
    ...proof.metadata,
    expectedPeople: proof.people.length,
    fullGedcomPeople: parsed.individuals.size,
    scope: 'Complete GEDCOM population; the original proof population remains annotated.',
  };
  proof.source = `Complete GEDCOM · ${proof.people.length} people`;
  return proof;
}

// Display-only research annotations. Never change archival kinship records.
export { markHistoricalResearchAncestry };
