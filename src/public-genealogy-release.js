// The public release contains a reviewed, derived subset of the canonical GEDCOM.
// It is not an editable tree. Unknown schema, a stale baseline, or an invalid
// resulting graph must leave the last working website view intact.
export const publicGenealogyReleasePath = 'data/public-genealogy-release.json';
const idPattern = /^[IFS][A-Za-z0-9_]{0,90}$/;
const head = /^0 @([IFS][A-Za-z0-9_]{0,90})@ (INDI|FAM|SOUR)$/;
const privateMarker = /(?:[IFN]_LAA_PRIVATE_|_LAA_(?:PRIVATE|PROVENANCE|RESEARCH_SOURCE))/;
const fail = () => { throw Error('Invalid or stale public genealogy release'); };
export const gedcomBlocks = text => text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd().split(/\n(?=0 )/);
export const gedcomGroups = block => block.split(/\n(?=1 )/);
export const gedcomHeader = block => head.exec(block.split('\n')[0]);
export async function gedcomBlockDigest(block) {
  const result = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(block));
  return Array.from(new Uint8Array(result)).map(x=>x.toString(16).padStart(2,'0')).join('');
}
function validGroup(group) {
  if (typeof group !== 'string' || !group.length || group.length>2000 || privateMarker.test(group)) return false;
  const [first,...rest] = group.split('\n');
  const entry = /^1 (NAME|SEX|BIRT|DEAT|BAPM|CHR|BURI|FAMC|FAMS|HUSB|WIFE|CHIL|MARR|SOUR|TITL|WWW)(?: (.*))?$/.exec(first);
  if (!entry || /[<>\x00-\x1f\x7f]/.test(first)) return false;
  const [,kind,value] = entry;
  if (kind === 'WWW') {
    try { const url = new URL(value); if (url.protocol !== 'https:' || url.username || url.password) return false; }
    catch { return false; }
  }
  if (/^(FAMC|FAMS|HUSB|WIFE|CHIL|SOUR)$/.test(kind) && !/^@[IFS][A-Za-z0-9_]{0,90}@$/.test(value??'')) return false;
  // Import only structured event/name data and explicit source pointers.
  return rest.every(line=>!/[<>\x00-\x1f\x7f]/.test(line) &&
    (/^2 (GIVN|SURN|DATE|PLAC) .+$/.test(line)||/^2 SOUR @S[A-Za-z0-9_]{0,90}@$/.test(line)));
}
// A review may prove an undated person's historical period from a dated
// archival relationship without manufacturing a birth or death date.
export function reviewedAliasYears(release) {
  const points = release.aliasHistoricalYears ?? [];
  if (!Array.isArray(points) || points.length > (release.aliases?.length ?? 0)) fail();
  const pairs = new Map(release.aliases ?? []), result = new Map();
  for (const point of points) {
    if (!Array.isArray(point) || point.length !== 3) fail();
    const [from, to, year] = point;
    if (!pairs.has(from) || pairs.get(from) !== to || result.has(from) ||
        !Number.isInteger(year) || year < 1000 || year > new Date().getUTCFullYear() - 140) fail();
    result.set(from, year);
  }
  return result;
}
export async function applyPublicGenealogyRelease(text, release) {
  if (![1,2].includes(release?.schema) || !Array.isArray(release.entries) || !release.entries.length || release.entries.length>512) fail();
  const blocks=gedcomBlocks(text);
  const index=new Map(blocks.map((block,i)=>[gedcomHeader(block)?.[1],i]));
  const ids=new Set(), appended=[], retired=new Set();
  for (const e of release.entries) {
    if (!e || typeof e.id!=='string' || !idPattern.test(e.id) || privateMarker.test(e.id) || ids.has(e.id) ||
        (e.retire!==undefined && (release.schema!==2 || e.retire!==true)) ||
        !Array.isArray(e.add) || !e.add.every(validGroup) || new Set(e.add).size!==e.add.length ||
        !Array.isArray(e.drop) || new Set(e.drop).size!==e.drop.length ||
        !e.drop.every(x=>typeof x==='string' && /^1 (?:[A-Z_]+)(?: [^\r\n]+)?$/.test(x))) fail();
    ids.add(e.id);
    const i=index.get(e.id);
    if (e.retire===true) {
      if (i===undefined || e.add.length || e.drop.length || !['INDI','FAM'].includes(e.kind) ||
          gedcomHeader(blocks[i])[2]!==e.kind || e.before!==await gedcomBlockDigest(blocks[i])) fail();
      retired.add(e.id);
      blocks[i]='';
    } else if (i===undefined) {
      if (e.before!==null || e.drop.length || !['INDI','FAM','SOUR'].includes(e.kind) ||
          e.kind!==({I:'INDI',F:'FAM',S:'SOUR'}[e.id[0]]) || !e.add.length) fail();
      appended.push([`0 @${e.id}@ ${e.kind}`,...e.add].join('\n'));
    } else {
      if (gedcomHeader(blocks[i])[2]!==e.kind || e.before!==await gedcomBlockDigest(blocks[i])) fail();
      const [header,...groups]=gedcomGroups(blocks[i]);
      const drop=new Set(e.drop);
      if ([...drop].some(line=>!groups.some(g=>g.split('\n')[0]===line))) fail();
      blocks[i]=[header,...groups.filter(g=>!drop.has(g.split('\n')[0])),...e.add].join('\n');
    }
  }
  const targets=new Set(appended.map(b=>gedcomHeader(b)[1]));
  const aliases=release.aliases ?? [];
  if (!Array.isArray(aliases) || aliases.length>retired.size || release.schema===1 && release.aliases!==undefined) fail();
  const from=new Set();
  for (const entry of aliases) {
    if (!Array.isArray(entry)||entry.length!==2) fail();
    const [oldId, newId]=entry;
    if (typeof oldId!=='string'||typeof newId!=='string'||oldId[0]!=='I'||newId[0]!=='I'||
        !idPattern.test(oldId)||!idPattern.test(newId)||privateMarker.test(newId)||
        !retired.has(oldId)||from.has(oldId)||retired.has(newId)||
        !(index.has(newId)||targets.has(newId))) fail();
    from.add(oldId);
  }
  reviewedAliasYears(release);
  if (blocks.at(-1)!=='0 TRLR') fail();
  blocks.splice(blocks.length-1,0,...appended);
  return blocks.filter(Boolean).join('\n')+'\n';
}
