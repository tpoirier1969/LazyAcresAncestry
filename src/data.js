import { reconcileGedcom } from './gedcom-reconciliation.js';
import { APP_VERSION } from './version.js';
import { SAMPLE_PORTRAITS } from './sample-portraits.js';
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
  attachPortraits(family);
  return family;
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
