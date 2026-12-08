import { reconcileGedcom } from './gedcom-reconciliation.js';
import { APP_VERSION } from './version.js';
import { settleAcrossAtlantic } from './europe-americas.js';
import { SAMPLE_PORTRAITS } from './sample-portraits.js';
import { attachHistoricalDistinctions, withIndigenousDescent } from './historical-distinction.js';
import { parseGedcomFamilies, savedRecordsForIndividual, validateGedcomFamilyGraph } from './gedcom-family-parser.js';
import { buildProofFamily } from './proof-family.js';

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

export async function prefetchFamilyData() {
  await familySource(true);
}

export async function loadFamily() {
  const text = await familySource();
  const parsed = parseGedcomFamilies(reconcileGedcom(text));
  const graphErrors = validateGedcomFamilyGraph(parsed);
  if (graphErrors.length) throw new Error(`Source GEDCOM family graph has ${graphErrors.length} structural errors`);

  // Reviewed corrections can legitimately change the archived proof counts. The
  // effective graph must still pass structural validation before it is loaded.
  const family = includeCompleteGedcom(buildProofFamily(parsed, { enforceReferenceCounts: false }), parsed);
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
    person.ancestryResearch={
      status:'historical-hypothesis',
      label:'Research ancestry — unverified',
      note:'Preserved Coutu–de Roucy/Lombard ancestral tradition. Descent is not established; some recorded links have conflicting chronology and require review. This label concerns the claimed connection to the family, not necessarily the existence of the historical person.',
    };
  }
}
