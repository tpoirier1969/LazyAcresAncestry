// Private/offline only. The manifest is explicit approval of a historical
// group and is separate from the generated public projection. This never
// writes a raw GEDCOM, master path, protected note, source APID or raw record.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {reconcileGedcom} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph} from '../src/gedcom-family-parser.js';
import {applyPublicGenealogyRelease,gedcomGroups,gedcomBlocks,gedcomHeader,gedcomBlockDigest} from '../src/public-genealogy-release.js';
import {extractGedcomAuthoringViews} from './gedcom-authoring.mjs';

const [masterPath,manifestPath,output] = process.argv.slice(2);
if (!masterPath||!manifestPath||!output) throw Error('Usage: node tools/build-public-genealogy-release.mjs MASTER REVIEW OUTPUT');
const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
const raw=readFileSync(masterPath,'utf8');
extractGedcomAuthoringViews(raw);
const archived=readdirSync('.').filter(x=>x.endsWith('.ged'));
if (archived.length!==1) throw Error('Expected one archived public baseline');
const baseline=reconcileGedcom(readFileSync(archived[0],'utf8'));
const keyed=text=>new Map(gedcomBlocks(text).filter(gedcomHeader).map(b=>[gedcomHeader(b)[1],b]));
const legacy=keyed(baseline), master=keyed(raw), entries=[];
const tag=group=>group.split('\n')[0];
const filterGroup=group=>group.split('\n').filter((line,i)=>!i ||
  /^2 (GIVN|SURN|DATE|PLAC) .+$/.test(line) || /^2 SOUR @S_LAA_[A-Z0-9_]+@$/.test(line)).join('\n');
const sources=new Set();
for (const {id,take=[],drop=[]} of manifest.people.concat(manifest.families)){
 const m=master.get(id), b=legacy.get(id);
 if(!m) throw Error('Manifest subject absent');
 const dgs=gedcomGroups(m).slice(1);
 const kind=gedcomHeader(m)[2];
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
 entries.push({id,kind,before,drop:dropLines,add:[...new Set(add)]});
}
for(const id of sources) {
  if(legacy.has(id))continue;
  const b=master.get(id);
  if(!b||gedcomHeader(b)[2]!=='SOUR')throw Error('Missing selected sources');
  entries.push({id,kind:'SOUR',before:null,drop:[],add:gedcomGroups(b).slice(1).filter(x=>/^1 (TITL|WWW) /.test(x)).map(tag)});
}
const release={schema:1,entries};
const parsed=parseGedcomFamilies(await applyPublicGenealogyRelease(baseline,release));
if(parsed.warnings.length||validateGedcomFamilyGraph(parsed).length)throw Error('Derived release breaks the graph');
writeFileSync(output,JSON.stringify(release,null,2)+'\n');
console.log(entries.length+' reviewed records projected; immutable source unchanged.');
