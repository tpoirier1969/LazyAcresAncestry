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
export async function applyPublicGenealogyRelease(text, release) {
  if (release?.schema!==1 || !Array.isArray(release.entries) || !release.entries.length || release.entries.length>400) fail();
  const blocks=gedcomBlocks(text);
  const index=new Map(blocks.map((block,i)=>[gedcomHeader(block)?.[1],i]));
  const ids=new Set(), appended=[];
  for (const e of release.entries) {
    if (!e || typeof e.id!=='string' || !idPattern.test(e.id) || ids.has(e.id) ||
        !Array.isArray(e.add) || !e.add.every(validGroup) || new Set(e.add).size!==e.add.length ||
        !Array.isArray(e.drop) || new Set(e.drop).size!==e.drop.length ||
        !e.drop.every(x=>typeof x==='string' && /^1 (?:[A-Z_]+)(?: [^\r\n]+)?$/.test(x))) fail();
    ids.add(e.id);
    const i=index.get(e.id);
    if (i===undefined) {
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
  if (blocks.at(-1)!=='0 TRLR') fail();
  blocks.splice(blocks.length-1,0,...appended);
  return blocks.join('\n')+'\n';
}
