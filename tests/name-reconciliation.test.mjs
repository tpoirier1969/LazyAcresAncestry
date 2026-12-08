import fs from 'node:fs';
import {parseGedcomFamilies} from '../src/gedcom-family-parser.js';
import {photoNames} from './photo-name-inventory.mjs';
const file=fs.readdirSync(new URL('../',import.meta.url)).find(x=>x.endsWith('.ged'));
const {individuals,relationships}=parseGedcomFamilies(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'));
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const tree=[...individuals.values()].flatMap(p=>[...new Set([p.name,...p.alternateNames])].filter(Boolean).map(name=>({name,id:p.id,birth:p.birth.date||'',death:p.death.date||'',n:norm(name)})));
const photos=photoNames.filter(p=>!/(unknown|neighbor|^z_|\bmr\b|\bmrs\b)/i.test(p.name)).map(p=>{const parts=p.name.split(/\s+-\s+/);const name=parts.length>1?parts[1].replace(/\b\d{4}\b.*$/,'')+' '+parts[0]:p.name;return {...p,n:norm(name)};});
function distance(a,b){let r=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(q[j-1]+1,r[j]+1,r[j-1]+(a[i-1]!==b[j-1]));r=q;}return r[b.length];}
function reason(a,b){if(!a.n||!b.n||a.n.split(' ').length<2||b.n.split(' ').length<2)return '';if(a.n===b.n)return a.name===b.name?'exact name':'normalized spelling';const x=a.n.split(' '),y=b.n.split(' ');if(Math.abs(a.n.length-b.n.length)>2)return '';if(x[0]!==y[0]&&x.at(-1)!==y.at(-1)&&a.n[0]!==b.n[0])return '';const d=distance(a.n,b.n);return d<=1?'one-character variation':d===2&&Math.min(a.n.length,b.n.length)>=12&&(x[0]===y[0]||x.at(-1)===y.at(-1))?'two-character variation':'';}
const related=new Set(relationships.map(r=>[r.from,r.to].sort().join('|')));
const year=s=>Number((s||'').match(/\b[12]\d{3}\b/)?.[0])||0;
const alias=s=>({matt:'matti',allan:'alan',john:'johan',filip:'philip',william:'wilhelm'}[s]||s);
function plausible(x,y){const a=individuals.get(x.id),b=individuals.get(y.id);if(a&&b){if(a.sex!=='U'&&b.sex!=='U'&&a.sex!==b.sex)return false;if(related.has([x.id,y.id].sort().join('|'))||a.famc.some(f=>b.famc.some(g=>f.familyId===g.familyId)))return false;}
const xa=x.n.split(' '),ya=y.n.split(' ');const first=alias(xa[0])===alias(ya[0]);if(!first)return false;
const bx=year(x.birth||(!x.id?x.name:'')),by=year(y.birth||(!y.id?y.name:''));if(bx&&by&&Math.abs(bx-by)>2)return false;
const dx=year(x.death)||(!x.id?Number((x.name.match(/\b[12]\d{3}\b/g)||[])[1])||0:0),dy=year(y.death)||(!y.id?Number((y.name.match(/\b[12]\d{3}\b/g)||[])[1])||0:0);if(dx&&dy&&Math.abs(dx-dy)>2)return false;
if(x.id&&y.id&&!(bx&&by&&Math.abs(bx-by)<=2)&&!(dx&&dy&&Math.abs(dx-dy)<=2))return false;
return true;}
// Do not print a new index of family names and dates into public CI logs.
const showCandidates=process.env.CI!=='true'&&process.env.LAA_NAME_AUDIT_DETAILS==='1';
const seen=new Set(),counts={};function compare(kind,a,b,same){for(let i=0;i<a.length;i++)for(let j=same?i+1:0;j<b.length;j++){const x=a[i],y=b[j];if(x.id&&x.id===y.id)continue;if(/\b(unk|unknown)\b/.test(x.n+' '+y.n))continue;if(!plausible(x,y))continue;const why=reason(x,y);if(!why||kind==='photo-tree'&&x.n===y.n)continue;const key=JSON.stringify([kind,x.id||x.name,y.id||y.name,x.name,y.name]);if(seen.has(key))continue;seen.add(key);counts[kind]=(counts[kind]||0)+1;if(showCandidates)console.log('NAME_CANDIDATE '+JSON.stringify({kind,a:x.name,b:y.name,idA:x.id||'',idB:y.id||'',birthA:x.birth||'',birthB:y.birth||'',deathA:x.death||'',deathB:y.death||'',photosA:x.photos||0,photosB:y.photos||0,why}));}}
compare('photo-photo',photos,photos,true);compare('photo-tree',photos,tree,false);compare('tree-tree',tree,tree,true);console.log('NAME_TOTALS '+JSON.stringify(counts));
