import assert from 'node:assert/strict';
import { loadFamily, prefetchFamilyData } from '../src/data.js';
import { resolveTreePersonLink } from '../src/browser-tree-view.js';

const hero = 'I352546292797'; // Existing public-domain historical portrait.
const newId = 'I_LAA_JULIEN_COUTANCINEAU_1630';
const graph = {
  people:[{ id:hero, name:'Historical start' }, { id:newId, name:'Historical parent' }],
  families:[{ id:'F1',husb:newId,wife:null,children:[hero],marriage:{} }],
  relationships:[{ type:'parent',from:newId,to:hero,familyId:'F1',pedigree:null }],
  aliases:[['I99',newId]],
};
const response = {graph, focusId:hero,citations:[]};
const realFetch = globalThis.fetch;
const calls=[];
const setUrl = baseURI => {globalThis.document={baseURI, location:{origin:'https://example.com'}};};
setUrl('https://example.com/tree/index.html');
globalThis.window={LAZY_ACRES_ANCESTRY_CONFIG:{useReviewedHistoricalTree:true}};
globalThis.fetch=async (url,options) => {
  calls.push([String(url),options]);
  return new Response(JSON.stringify(response));
};
try {
  const [family]=await Promise.all([loadFamily(),prefetchFamilyData()]);
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'https://example.com/tree/data/reviewed-historical-tree.json');
  assert.deepEqual(calls[0][1],{cache:'no-cache',credentials:'omit',redirect:'error'});
  assert.equal(family.people.find(p=>p.role==='root').id,hero);
  assert(family.people[0].historicalPortrait?.url);
  const ids=new Set(family.people.map(p=>p.id));
  const aliases=family.aliases.map(([remove,keep])=>({remove,keep}));
  assert.equal(resolveTreePersonLink('I99',family.people,ids,aliases)?.id,newId);
  assert.equal(resolveTreePersonLink('I99',family.people,new Set([hero]),aliases),null);

  globalThis.fetch=async url=>{calls.push([String(url)]);return new Response('',{status:404});};
  await assert.rejects(loadFamily(),/Historical tree failed to load/);
  assert.equal(calls.length,2);
  assert(calls.every(([url])=>!url.includes('.ged')));
  globalThis.fetch=async ()=>new Response(JSON.stringify({...response,approvedFamily:{people:[]}}));
  await assert.rejects(loadFamily(),/Invalid historical tree feed/);
  setUrl('https://other.example/tree/');
  globalThis.fetch=async ()=>assert.fail('cross-site fetch');
  await assert.rejects(loadFamily(),/same-site/);
  setUrl('https://example.com/tree/');
  window.LAZY_ACRES_ANCESTRY_CONFIG.useReviewedHistoricalTree=false;
  let legacyRequested=false;
  globalThis.fetch=async url=>{legacyRequested=String(url).endsWith('.ged');return new Response('',{status:503});};
  await assert.rejects(loadFamily(),/Source GEDCOM failed to load/);
  assert.equal(legacyRequested,true);

} finally {
  globalThis.fetch=realFetch;
  delete globalThis.window;
  delete globalThis.document;
}
console.log('Opt-in data loading preserves historical portraits and approved old links and does not fetch the legacy GEDCOM on failure.');
