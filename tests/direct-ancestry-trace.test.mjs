import assert from 'node:assert/strict';
import { birthEdgeKey, directAncestryTrace } from '../src/tree-view.js';
import { buildRelationshipGroups, directFamilyRouteStyle, styleDirectFamilyPart } from '../src/scene-core.js';

const people = ['home','roy','clara','joseph','marie','sibling','cousin','collateral','adoptive','other','hypothesis']
  .map(id => ({id, ancestryResearch: id === 'hypothesis' ? {} : null}));
const parent = (from,to,familyId,pedigree='birth',type='parent') => ({from,to,familyId,pedigree,type});
const links = [parent('roy','home','F1'), parent('clara','home','F1'),
  parent('joseph','roy','F2'), parent('marie','roy','F2'),
  parent('joseph','sibling','F2'),parent('marie','sibling','F2'),
  parent('sibling','cousin','F3'),parent('collateral','cousin','F3'),
  parent('adoptive','home','F4','adopted'),parent('other','home','F5','birth','alternate-parent'),
  parent('hypothesis','clara','F6')];
const t = directAncestryTrace('home',people,links);
assert.deepEqual([...t.people].sort(), ['clara','home','joseph','marie','roy']);
const shown = new Set(links.slice(0,4).map(birthEdgeKey));
assert.equal(t.ancestorHint('roy',shown),false);
assert.equal(t.ancestorHint('roy',new Set()),true);
assert.equal(t.ancestorHint('cousin',new Set()),true);
assert.equal(t.ancestorHint('cousin',new Set([birthEdgeKey(links[6])])),false);
assert.equal(t.ancestorHint('clara',new Set()),false);
assert.equal(t.ancestorHint('other',new Set()),false);
assert.equal(directAncestryTrace(null,people,links).people.size,0);
assert.equal(t.isDirectEdge(parent('joseph','roy','wrong')),false);
assert.equal(t.isDirectEdge(parent('joseph','roy','F2','adopted')),false);

const groups = buildRelationshipGroups(links);
const f2 = groups.familyGroups.find(g => g.familyId === 'F2');
const route = {...f2, source:{x:0}, children:[
  {id:'sibling',point:{x:-8}}, {id:'roy',point:{x:5}}, {id:'other',point:{x:11}},
]};
const style = directFamilyRouteStyle(route,shown);
assert.equal(style.allParents,true);
assert.equal(styleDirectFamilyPart('child:0',[[0,0],[0,1]],style)[0].direct,false);
assert.equal(styleDirectFamilyPart('child:1',[[0,0],[0,1]],style)[0].direct,true);
assert.deepEqual(styleDirectFamilyPart('rail',[[-8,2],[11,2]],style),[
  {points:[[-8,2],[0,2]],direct:false},
  {points:[[0,2],[5,2]],direct:true},
  {points:[[5,2],[11,2]],direct:false},
]);
assert.deepEqual(styleDirectFamilyPart('rail',[[1,2],[3,2]],style),[
  {points:[[1,2],[3,2]],direct:true},
], 'style respects an already-split crossing segment');
assert.equal(directFamilyRouteStyle({...route,recordedFamilyId:'F9'},shown),null);
const half = directFamilyRouteStyle(route,new Set([birthEdgeKey(links[2])]));
assert.equal(styleDirectFamilyPart('partners',[[0,0],[0,1]],half)[0].direct,false,
  'never highlight the other parent in a mixed connector');
console.log('Direct ancestry stays rooted at Home, excludes uncertain pedigrees, and highlights only genuine ancestry routes.');
