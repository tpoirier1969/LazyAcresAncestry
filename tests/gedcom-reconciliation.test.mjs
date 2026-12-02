import fs from 'node:fs';
import assert from 'node:assert/strict';
import { parseGedcomFamilies } from '../src/gedcom-family-parser.js';
import { loadFamily } from '../src/data.js';

const path = fs.readdirSync(new URL('../', import.meta.url)).find(p => p.endsWith('.ged'));
const source = fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const rawPeople = new Set(), rawFamilies = new Map();
let current = null;
for (const line of source.split(/\r?\n/)) {
  const header = line.match(/^0 @([^@]+)@ (INDI|FAM)\s*$/);
  if (header) {
    current = null;
    if (header[2] === 'INDI') rawPeople.add(header[1]);
    else { current = {parents: [], children: []}; rawFamilies.set(header[1], current); }
  } else if (/^0 /.test(line)) current = null;
  else if (current) {
    const m = line.match(/^1 (HUSB|WIFE|CHIL) @([^@]+)@\s*$/);
    if (m) current[m[1] === 'CHIL' ? 'children' : 'parents'].push(m[2]);
  }
}
globalThis.document = {baseURI: 'https://example.invalid/'};
globalThis.fetch = async () => ({ok:true,text:async()=>source});
const parsed = parseGedcomFamilies(source);
const tree = await loadFamily();
const ids = new Set(tree.people.map(p=>p.id));
const familyIds = new Set(tree.families.map(f=>f.id));
const edges = new Set(tree.relationships.map(r=>[r.type==='spouse'?'spouse':'parent',r.familyId,r.from,r.to].join('|')));
const missingEdges = [];
let expectedParents=0, expectedSpouses=0;
for (const [id,f] of rawFamilies) {
  for (const p of f.parents) for (const c of f.children) {
    expectedParents++;
    if (!edges.has(['parent',id,p,c].join('|'))) missingEdges.push([id,p,c]);
  }
  if(f.parents.length===2) {
    expectedSpouses++;
    if(!edges.has(['spouse',id,...f.parents].join('|')) && !edges.has(['spouse',id,...f.parents.slice().reverse()].join('|'))) missingEdges.push([id,...f.parents]);
  }
}
const reciprocal = [];
for(const [id,p] of parsed.individuals) {
  for(const f of p.famc) if(!rawFamilies.get(f.familyId)?.children.includes(id)) reciprocal.push(['FAMC',id,f.familyId]);
  for(const f of p.fams) if(!rawFamilies.get(f)?.parents.includes(id)) reciprocal.push(['FAMS',id,f]);
}
const missingPeople=[...rawPeople].filter(id=>!ids.has(id));
const missingFamilies=[...rawFamilies.keys()].filter(id=>!familyIds.has(id));
const extraPeople=[...ids].filter(id=>!rawPeople.has(id));
const report={rawPeople:rawPeople.size,treePeople:tree.people.length,uniqueTreePeople:ids.size,rawFamilies:rawFamilies.size,treeFamilies:tree.families.length,expectedParents,expectedSpouses,treeRelationships:tree.relationships.length,missingPeople,extraPeople,missingFamilies,missingEdges,reciprocalCount:reciprocal.length,reciprocalSample:reciprocal.slice(0,30),parserWarningCount:parsed.warnings.length};
console.log('GEDCOM_RECONCILIATION '+JSON.stringify(report));
assert.equal(missingPeople.length+extraPeople.length+missingFamilies.length+missingEdges.length,0);
assert.equal(ids.size,tree.people.length);
