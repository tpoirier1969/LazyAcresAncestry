import assert from 'node:assert/strict';
import {familyDisplayIndex,familyPartnerOptions,hasMultipleFamilyOptions,projectFamilyDisplay} from '../src/family-display.js';
import {lineageWindowIds,visibleIdsForExpandedFamilies,siblingBranchView,drawableComponentIds} from '../src/tree-view.js';

const people = ['self','a','b','childless','one','two','solo','grand','other','ancestor'].map(id=>({id,name:id}));
const spouse=(familyId,from,to)=>({type:'spouse',familyId,from,to});
const parent=(familyId,from,to)=>({type:'parent',familyId,from,to});
const links=[
  spouse('F1','self','a'),parent('F1','self','one'),parent('F1','a','one'),
  spouse('F2','self','b'),parent('F2','self','two'),parent('F2','b','two'),
  spouse('F3','self','childless'),parent('F4','self','solo'),
  spouse('F5','one','other'),parent('F5','one','grand'),parent('F5','other','grand'),
  parent('F6','ancestor','self'),
];
const original=JSON.stringify(links);
const idx=familyDisplayIndex(people,links);
assert.deepEqual([...familyPartnerOptions(idx,'self')],[['a',['F1']],['b',['F2']],['childless',['F3']]]);
// Multiple distinct partners always have a reversible picker, even if
// all partners and children are already displayed.
const complete=new Set(['self','a','b','childless','one','two','solo']);
assert.equal(hasMultipleFamilyOptions(idx,'self',complete),true,'fully displayed multi-partner household remains adjustable');
assert.equal(hasMultipleFamilyOptions(idx,'self',new Set([...complete].filter(id=>id!=='childless'))),true,'hidden childless spouse');
assert.equal(hasMultipleFamilyOptions(idx,'self',new Set([...complete].filter(id=>id!=='solo'))),true,'hidden child with unknown other parent');
assert.equal(hasMultipleFamilyOptions(idx,'self',new Set([...complete].filter(id=>id!=='two'))),true,'hidden child with visible parents');
assert.equal(hasMultipleFamilyOptions(idx,'a',new Set(['a','self'])),false,'only one partner, even with hidden children');
assert.equal(hasMultipleFamilyOptions(idx,'one',new Set(['one'])),false,'one hidden partner does not need a picker');
assert.equal(hasMultipleFamilyOptions(idx,'ancestor',new Set(['ancestor'])),false,'single parent uses ordinary branch arrow');
assert.equal(hasMultipleFamilyOptions(idx,'grand',new Set(['grand'])),false,'no household');
assert.equal(hasMultipleFamilyOptions(idx,'self',new Set(['a','b'])),false,'off-tree person');
const repeated=familyDisplayIndex(people,[spouse('R1','self','a'),spouse('R2','self','a'),parent('R2','self','one')]);
assert.equal(hasMultipleFamilyOptions(repeated,'self',new Set(['self'])),false,'two family IDs with the same spouse are not two spouses');
const choice=(familyIds,allChildren=false)=>({familyIds:new Set(familyIds),allChildren});
const display=(choices,root='self')=>{
  const p=projectFamilyDisplay(idx,links,choices,[root]);
  const base=lineageWindowIds(root,people,links);
  const cand=visibleIdsForExpandedFamilies(base,p.expanded,people,p.links);
  const visible=siblingBranchView(cand,cand,new Map(),new Set(),people,p.links,root,{expandedFamilyIds:p.expanded}).visible;
  return {...p,visible:drawableComponentIds(visible,p.links,[],root)};
};
const onlyA=display(new Map([['self',choice(['F1'])]]));
assert(onlyA.visible.has('a')&&onlyA.visible.has('one'));
assert(!onlyA.visible.has('b')&&!onlyA.visible.has('two')&&!onlyA.visible.has('solo'));
const all=display(new Map([['self',choice([],true)]]));
assert(['one','two','solo','ancestor'].every(id=>all.visible.has(id)));
assert(['a','b','childless'].every(id=>!all.visible.has(id)));
assert(all.links.includes(links[1])&&!all.links.includes(links[2]));
const multi=display(new Map([['self',choice(['F1','F2','F3'])]]));
assert(['a','b','childless','one','two'].every(id=>multi.visible.has(id)));
assert(hasMultipleFamilyOptions(idx,'self',multi.visible),'can reopen picker after revealing all partners');
const foldedAgain=display(new Map([['self',choice(['F1','F2','F3'])],['self',choice(['F1'])]]));
assert(foldedAgain.visible.has('a')&&!foldedAgain.visible.has('b')&&!foldedAgain.visible.has('two'));
assert(hasMultipleFamilyOptions(idx,'self',foldedAgain.visible),'can reveal the folded spouse again');
const nested=new Map([['self',choice([])],['one',choice(['F5'])]]);
assert(!display(nested).visible.has('grand'));
nested.set('self',choice(['F1']));
assert(display(nested).visible.has('grand'));
assert.equal(JSON.stringify(links),original);
const asAncestor=display(new Map([['self',choice([])]]),'one');
assert(asAncestor.visible.has('one')&&asAncestor.visible.has('self')&&asAncestor.visible.has('ancestor'));
assert(asAncestor.links.includes(links[1]));
console.log('Family household choices, dormant branches, and independent ancestry passed');
