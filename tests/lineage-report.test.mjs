import assert from 'node:assert/strict';
import { buildLineageReport, lineageReportText, lineageGenerationLabel } from '../src/lineage-report.js';
const p=(id,name=id,extras={})=>({id,name,...extras});
const link=(from,to,type='parent',pedigree,familyId)=>({from,to,type,pedigree,familyId});
const graph={people:[p('s','Selected Person'),p('a','Parent A'),p('b','Parent B'),p('g','Shared Grandparent'),p('k','Child'),p('j','Grandchild'),p('w','Spouse'),p('other','Unrelated Spouse Parent'),p('ad','Adoptive parent'),p('f','Foster child'),p('r','Tentative Ancestor',{ancestryResearch:{}}),p('partner','Child’s spouse'),p('x','François',{birth:{date:'ABT 1700',place:'Québec'}})],relationships:[
link('a','s'),link('b','s'),link('g','a'),link('g','b'),link('s','k','parent','birth','family'),link('k','j','alternate-parent','biological'),link('s','w','spouse',undefined,'family'),link('w','k','parent',undefined,'family'),link('other','w'),link('ad','s','alternate-parent','adopted'),link('s','f','parent','foster'),link('r','a'),link('g','g'),link('s','k'),link('k','partner','spouse'),link('x','g'),link('x','HIDDEN_PRIVATE'),link('HIDDEN_PRIVATE','s')],families:[{id:'family',marriage:{date:'12 FEB 1920',place:'Detroit'}}]};
const report=buildLineageReport(graph,'s');
assert.deepEqual(report.ancestors.map(g=>g.people.map(p=>p.id)),[['a','b'],['g'],['x']]);
assert.deepEqual(report.descendants.map(g=>g.people.map(p=>p.id)),[['k'],['j']]);
assert.match(lineageReportText(report),/François\n  Born: ABT 1700 · Québec/);
assert.match(lineageReportText(report),/Spouse: Spouse · Married 12 FEB 1920 · Detroit/);
assert.match(lineageReportText(report),/Adoptive parent \(adopted\)/);
assert.match(lineageReportText(report),/Foster child \(foster\)/);
assert.match(lineageReportText(report),/Tentative Ancestor \(unverified ancestry link\)/);
assert.doesNotMatch(lineageReportText(report),/Unrelated Spouse Parent|HIDDEN_PRIVATE/);
assert.doesNotMatch(lineageReportText(report,'ancestors'),/^DESCENDANTS$/m);
assert.doesNotMatch(lineageReportText(report,'descendants'),/^ANCESTORS$/m);
assert.equal(lineageGenerationLabel('ancestors',4,1),'Generation 4 · 2× great-grandparents (1)');
assert.throws(()=>buildLineageReport(graph,'HIDDEN_PRIVATE'),/not available/);
// A corrupt cycle must terminate, never list the selected person as its own ancestor.
const cycle=buildLineageReport({...graph,relationships:[...graph.relationships,link('s','x')]},'s');
assert(!cycle.ancestors.flatMap(g=>g.people).some(p=>p.id==='s'));
assert(!cycle.descendants.flatMap(g=>g.people).some(p=>p.id==='s'));
assert.deepEqual(buildLineageReport({people:[p('a')],relationships:[]},'a').ancestors,[]);
console.log('Lineage traversal, deduplication, privacy boundary, alternate pedigree, and Unicode text passed.');
