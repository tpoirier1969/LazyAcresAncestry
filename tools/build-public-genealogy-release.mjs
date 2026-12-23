// Private/offline only. The manifest is explicit approval of a historical
// group and is separate from the generated public projection. This never
// writes a raw GEDCOM, master path, protected note, source APID or raw record.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,savedRecordsForIndividual,validateGedcomFamilyGraph} from '../src/gedcom-family-parser.js';
import {applyPublicGenealogyRelease,gedcomGroups,gedcomBlocks,gedcomHeader,gedcomBlockDigest} from '../src/public-genealogy-release.js';
import {extractGedcomAuthoringViews} from './gedcom-authoring.mjs';

const [masterPath,manifestPath,output] = process.argv.slice(2);
if (!masterPath||!manifestPath||!output) throw Error('Usage: node tools/build-public-genealogy-release.mjs MASTER REVIEW OUTPUT');
const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
const raw=readFileSync(masterPath,'utf8');
const authored=extractGedcomAuthoringViews(raw);
const archived=readdirSync('.').filter(x=>x.endsWith('.ged'));
if (archived.length!==1) throw Error('Expected one archived public baseline');
const baseline=reconcileGedcom(readFileSync(archived[0],'utf8'));
const keyed=text=>new Map(gedcomBlocks(text).filter(gedcomHeader).map(b=>[gedcomHeader(b)[1],b]));
const legacy=keyed(baseline), master=keyed(raw), entries=[];
const tag=group=>group.split('\n')[0];
const filterGroup=group=>group.split('\n').filter((line,i)=>!i ||
  /^2 (GIVN|SURN|DATE|PLAC) .+$/.test(line) || /^2 SOUR @S_LAA_[A-Z0-9_]+@$/.test(line)).join('\n');
const sources=new Set();
for (const {id,take=[],drop=[],dropGroupDigests=[]} of manifest.people.concat(manifest.families)){
 const m=master.get(id), b=legacy.get(id);
 if(!m) throw Error('Manifest subject absent');
 const kind=gedcomHeader(m)[2];
 // Authoring validation removes protected records and reciprocal pointers as
 // whole groups. Only the unmarked view is eligible for public additions.
 const record=(kind==='INDI'?authored.unmarked.individuals:authored.unmarked.families).get(id);
 if(!record) throw Error('Manifest subject absent from unmarked graph');
 const dgs=gedcomGroups(record.rawLines.join('\n')).slice(1);
 const allowed=kind==='INDI'?/^(NAME|SEX|BIRT|DEAT|BAPM|CHR|BURI|FAMC|FAMS|SOUR)$/:/^(HUSB|WIFE|CHIL|MARR|SOUR)$/;
 const add=[];
 for(const group of dgs){
   const first=tag(group), type=first.split(' ')[1];
   if(!allowed.test(type)||b&&!take.some(x=>first==='1 '+x||first.startsWith('1 '+x+' ')))continue;
   if(type==='SOUR'&&!/^1 SOUR @S_LAA_[A-Z0-9_]+@$/.test(first))continue;
   const filtered=filterGroup(group);
   for(const pointer of filtered.matchAll(/^[12] SOUR @(S_LAA_[A-Z0-9_]+)@$/gm))sources.add(pointer[1]);
   add.push(filtered);
 }
 let before=null, dropLines=[];
 if(b){
   before=await gedcomBlockDigest(b);
   dropLines=[...new Set(gedcomGroups(b).slice(1).map(tag).filter(first=>drop.some(x=>first==='1 '+x||first.startsWith('1 '+x+' '))))];
 }
 if (dropGroupDigests.length) {
   if (!b || kind!=='INDI' || new Set(dropGroupDigests).size!==dropGroupDigests.length) throw Error('Invalid exact exclusion');
   const beforeHashes=new Map(await Promise.all(gedcomGroups(b).slice(1).map(async g=>[await gedcomBlockDigest(g),g])));
   const afterHashes=new Set(await Promise.all(gedcomGroups(m).slice(1).map(gedcomBlockDigest)));
   for(const h of dropGroupDigests){
     const group=beforeHashes.get(h);
     if(!group || !/^1 (?:NAME|RESI|EVEN|SOUR)(?: |$)/.test(group.split('\n')[0]) || afterHashes.has(h)) throw Error('Exact exclusion not proven by canonical master');
   }
 }
 entries.push({id,kind,before,drop:dropLines,add:[...new Set(add)],...(dropGroupDigests.length?{dropGroupDigests}:{})});
}
// Project named public source references from the canonical historical record,
// including references attached to events not displayed by the website.
const publicSourceUpdates=new Map();
for(const {id,sourceId,url} of manifest.publicSourceLinks??[]){
  const person=master.get(id), source=master.get(sourceId);
  if(!/^S_LAA_[A-Z0-9_]+$/.test(sourceId)||!authored.unmarked.individuals.has(id)||
    !person?.split('\n').some(line=>line.trim().match(/^\d+ SOUR /)&&line.endsWith(' SOUR @'+sourceId+'@'))||
    !source||gedcomHeader(source)?.[2]!=='SOUR'||
    !gedcomGroups(source).some(g=>['1 WWW '+url,'1 PUBL '+url].includes(tag(g)))) throw Error('Unverified public source reference');
  const parsedUrl=new URL(url);
  if(parsedUrl.protocol!=='https:'||parsedUrl.username||parsedUrl.password) throw Error('Invalid public source URL');
  let entry=entries.find(e=>e.id===id&&e.kind==='INDI');
  if(!entry){
    const existing=legacy.get(id);
    if(!existing)throw Error('Public source subject not in release');
    entries.push(entry={id,kind:'INDI',before:await gedcomBlockDigest(existing),drop:[],add:[]});
  }
  const pointer='1 SOUR @'+sourceId+'@';
  if(!entry.add.includes(pointer)&&!gedcomGroups(legacy.get(id)??'').some(g=>tag(g)===pointer))entry.add.push(pointer);
  const previous=publicSourceUpdates.get(sourceId);
  if(previous&&previous!==url)throw Error('Conflicting source URLs');
  sources.add(sourceId);
  publicSourceUpdates.set(sourceId,url);
}
for(const id of sources) {
  if(legacy.has(id)){
    const url=publicSourceUpdates.get(id);
    if(!url)continue;
    const old=legacy.get(id), urls=gedcomGroups(old).filter(g=>/^1 WWW /.test(g)).map(tag);
    if(urls.length){
      if(urls.length!==1||urls[0]!=='1 WWW '+url)throw Error('Existing public source URL would be replaced');
      continue;
    }
    entries.push({id,kind:'SOUR',before:await gedcomBlockDigest(old),drop:[],add:['1 WWW '+url]});
    continue;
  }
  const b=master.get(id);
  if(!b||gedcomHeader(b)[2]!=='SOUR')throw Error('Missing selected sources');
  const add=gedcomGroups(b).slice(1).filter(x=>/^1 (TITL|WWW) /.test(x)).map(tag);
  const reviewedUrl=publicSourceUpdates.get(id);
  if(reviewedUrl&&!add.includes('1 WWW '+reviewedUrl)){
    if(add.some(x=>x.startsWith('1 WWW ')))throw Error('Conflicting canonical source URL');
    add.push('1 WWW '+reviewedUrl);
  }
  entries.push({id,kind:'SOUR',before:null,drop:[],add});
}
const aliases=[];
// Photo claims are individually approved, canonical source tags for deceased
// historical people. No blanket transfer of source photo subjects.
const reviewedPhotos=new Set();
for (const {id,sourceId} of manifest.publicPhotoSubjects??[]) {
  const p=authored.unmarked.individuals.get(id), source=master.get(sourceId);
  const wanted='1 _PHOTO @'+id+'@', pair=id+'|'+sourceId;
  if(!p?.death?.date||reviewedPhotos.has(pair)||!/^I[A-Za-z0-9_]{0,90}$/.test(id)||
      !manifest.publicSourceLinks?.some(r=>r.id===id&&r.sourceId===sourceId)||
      !source||!gedcomGroups(source).some(g=>tag(g)===wanted)) throw Error('Unverified public photo subject');
  reviewedPhotos.add(pair);
  let entry=entries.find(e=>e.id===sourceId&&e.kind==='SOUR');
  if(!entry){
    const old=legacy.get(sourceId);if(!old)throw Error('Missing reviewed photo source');
    if(gedcomGroups(old).some(g=>tag(g)===wanted))continue;
    entries.push(entry={id:sourceId,kind:'SOUR',before:await gedcomBlockDigest(old),drop:[],add:[]});
  }
  if(!entry.add.includes(wanted)&&!gedcomGroups(legacy.get(sourceId)??'').some(g=>tag(g)===wanted))entry.add.push(wanted);
}
const retirements=manifest.retire??[];
if(!Array.isArray(retirements))throw Error('Invalid retirement manifest');
for(const id of retirements){
  const block=legacy.get(id), kind=block&&gedcomHeader(block)[2];
  if(master.has(id)||!['INDI','FAM'].includes(kind)) throw Error('Cannot retire record still in master or absent from baseline');
  if(authored.aliases.has(id)) aliases.push([id,authored.aliases.get(id)]);
  entries.push({id,kind,before:await gedcomBlockDigest(block),drop:[],add:[],retire:true});
}
// When explicitly reviewed, retain public variants from a confirmed alias.
for(const id of manifest.retainAliasNames??[]){
  const keep=aliases.find(([from])=>from===id)?.[1];
  const target=entries.find(e=>e.kind==='INDI'&&!e.retire&&e.id===keep);
  if(!target)throw Error('Alias name requires an explicitly projected keeper');
  const names=gedcomGroups(legacy.get(id)).slice(1).filter(g=>/^1 NAME /.test(g));
  const kept=new Set(gedcomGroups(legacy.get(keep)??master.get(keep)).slice(1).filter(g=>/^1 NAME /.test(g)).map(tag));
  target.add=[...new Set([...target.add,...names.filter(g=>!kept.has(tag(g))).map(g=>g.split('\n').filter((line,i)=>!i||/^2 (GIVN|SURN) .+$/.test(line)).join('\n'))])];
}
// Transfer an explicitly reviewed, previously public citation URL to the
// keeper of a confirmed alias, without copying claims or private note text.
const aliasRecords=manifest.retainAliasRecords??[];
if(aliasRecords.length){
  const parsedLegacy=parseGedcomFamilies(baseline), selected=new Set();
  for(const {id,url} of aliasRecords){
    const keep=aliases.find(([from])=>from===id)?.[1];
    const target=entries.find(e=>e.kind==='INDI'&&!e.retire&&e.id===keep);
    if(!target||selected.has(id))throw Error('Invalid reviewed alias citation');
    const result=savedRecordsForIndividual(parsedLegacy.individuals.get(id),parsedLegacy.sources)
      .find(r=>r.kind==='source'&&r.url===url);
    if(!result)throw Error('Reviewed citation not in public baseline');
    const locator=new URL(url);
    if(locator.protocol!=='https:'||locator.username||locator.password)throw Error('Unsupported legacy locator');
    const sourceId='S_LAA_PRIOR_PUBLIC_CITATION_'+id;
    if(legacy.has(sourceId)||master.has(sourceId)||entries.some(e=>e.id===sourceId))throw Error('Duplicate release citation');
    selected.add(id);
    entries.push({id:sourceId,kind:'SOUR',before:null,drop:[],add:['1 TITL '+result.title,'1 WWW '+url]});
    target.add.push('1 SOUR @'+sourceId+'@');
  }
}
const aliasHistoricalYears=(manifest.historicalAliasEvidence??[]).map(({from,to,year,sourceId})=>{
  if(!aliases.some(([a,b])=>a===from&&b===to)||
      !manifest.publicSourceLinks?.some(r=>r.id===to&&r.sourceId===sourceId))throw Error('Historical alias requires a reviewed public citation');
  return [from,to,year];
});
const aliasMedia=(manifest.aliasMedia??[]).map(({from,to,objectId})=>{
  if(!aliases.some(([a,b])=>a===from&&b===to)||
     !master.get(to)||!authored.unmarked.individuals.has(to)||
     !gedcomGroups(master.get(to)).some(g=>tag(g)==='1 OBJE @'+objectId+'@'))throw Error('Unverified canonical alias media');
  return [from,to,objectId];
});
const release={schema:retirements.length?2:1,entries,...(aliasMedia.length?{aliasMedia}:{}),...(aliases.length?{aliases}:{}),...(aliasHistoricalYears.length?{aliasHistoricalYears}:{})};
if(/(?:[IFN]_LAA_PRIVATE_|_LAA_PRIVATE|_LAA_PROVENANCE|_LAA_RESEARCH_SOURCE)/.test(JSON.stringify(release))) throw Error('Protected namespace or marker in public release');
const parsed=parseGedcomFamilies(await applyPublicGenealogyRelease(baseline,release));
if(parsed.warnings.length||validateGedcomFamilyGraph(parsed).length)throw Error('Derived release breaks the graph');
writeFileSync(output,JSON.stringify(release,null,2)+'\n');
console.log(entries.length+' reviewed records projected; immutable source unchanged.');
