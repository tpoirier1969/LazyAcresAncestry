import fs from 'node:fs';
import {parseGedcomFamilies} from '../src/gedcom-family-parser.js';
import {photoNames} from './photo-name-inventory.mjs';
const file=fs.readdirSync(new URL('../',import.meta.url)).find(x=>x.endsWith('.ged'));
const {individuals}=parseGedcomFamilies(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'));
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const tree=[...individuals.values()].flatMap(p=>[...new Set([p.name,...p.alternateNames])].filter(Boolean).map(name=>({name,id:p.id,birth:p.birth.date||'',death:p.death.date||'',n:norm(name)})));
const photos=photoNames.map(p=>({...p,n:norm(p.name)}));
function distance(a,b){let r=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(q[j-1]+1,r[j]+1,r[j-1]+(a[i-1]!==b[j-1]));r=q;}return r[b.length];}
function reason(a,b){if(!a.n||!b.n||a.n.split(' ').length<2||b.n.split(' ').length<2)return '';if(a.n===b.n)return a.name===b.name?'exact name':'normalized spelling';const x=a.n.split(' '),y=b.n.split(' ');if(Math.abs(a.n.length-b.n.length)>2)return '';if(x[0]!==y[0]&&x.at(-1)!==y.at(-1)&&a.n[0]!==b.n[0])return '';const d=distance(a.n,b.n);return d<=1?'one-character variation':d===2&&Math.min(a.n.length,b.n.length)>=12&&(x[0]===y[0]||x.at(-1)===y.at(-1))?'two-character variation':'';}
const seen=new Set(),counts={};function compare(kind,a,b,same){for(let i=0;i<a.length;i++)for(let j=same?i+1:0;j<b.length;j++){const x=a[i],y=b[j];if(x.id&&x.id===y.id)continue;const why=reason(x,y);if(!why||kind==='photo-tree'&&why==='exact name')continue;const key=JSON.stringify([kind,x.id||x.name,y.id||y.name,x.name,y.name]);if(seen.has(key))continue;seen.add(key);counts[kind]=(counts[kind]||0)+1;console.log('NAME_CANDIDATE '+JSON.stringify({kind,a:x.name,b:y.name,idA:x.id||'',idB:y.id||'',birthA:x.birth||'',birthB:y.birth||'',deathA:x.death||'',deathB:y.death||'',photosA:x.photos||0,photosB:y.photos||0,why}));}}
compare('photo-photo',photos,photos,true);compare('photo-tree',photos,tree,false);compare('tree-tree',tree,tree,true);console.log('NAME_TOTALS '+JSON.stringify(counts));
