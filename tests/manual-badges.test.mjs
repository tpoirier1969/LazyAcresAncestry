import assert from 'node:assert/strict';
import {applyManualBadges, createManualBadgeStore, hasRecordedBadge, hasTreeBadge, normalizeManualBadges} from '../src/manual-badges.js';

const input = {badges:['military','fake','indigenous','military'],note:' evidence ',inherit_indigenous:true};
const payload = {badges:['military','indigenous'],note:'evidence',inherit_indigenous:true};
assert.deepEqual(normalizeManualBadges(input),payload);
assert.equal(normalizeManualBadges({badges:['royalty'],inherit_indigenous:true}).inherit_indigenous,false);
assert.equal(normalizeManualBadges({badges:['military'],note:'a'.repeat(950)}).note.length,600);
const chain = Array.from({length:8},(_,i)=>({id:'I'+i,name:'Person '+i}));
const family = {
  manualBadgeAccess:true,
  people:[...chain,{id:'IAdopted'},{id:'ISpeculative',ancestryResearch:true},{id:'IDocumented',militaryRole:'Soldier'}],
  relationships:[
    ...chain.slice(1).map((p,i)=>({from:chain[i].id,to:p.id,type:'parent',pedigree:'birth'})),
    {from:'I0',to:'IAdopted',type:'parent',pedigree:'adopted'},
    {from:'I0',to:'ISpeculative',type:'parent',pedigree:'birth'},
  ],
};
const rows = new Map([['I0',payload]]);
assert.equal(applyManualBadges({...family,manualBadgeAccess:false},rows),false);
assert.equal(hasTreeBadge(chain[0],'military'),false);
applyManualBadges(family,rows);
assert.equal(hasTreeBadge(chain[0],'military'),true);
assert.equal(hasRecordedBadge(chain[0],'military'),false);
assert.equal(chain[0].militaryRole,undefined);
assert.equal(chain[0].indigenousIdentity,undefined);
assert.equal(hasTreeBadge(chain[6],'indigenous'),true);
assert.equal(hasTreeBadge(chain[7],'indigenous'),false);
assert.equal(hasTreeBadge(family.people[8],'indigenous'),false);
assert.equal(hasTreeBadge(family.people[9],'indigenous'),false);
applyManualBadges(family,new Map());
assert.equal(hasTreeBadge(chain[0],'military'),false);
assert.equal(hasTreeBadge(chain[6],'indigenous'),false);
assert.equal(hasTreeBadge(family.people[10],'military'),true);

const valid = {token:'signed',valid:()=>true};
const cfg = {supabaseUrl:'https://project.invalid',supabasePublishableKey:'public'};
let last;
let data=[];
const store = createManualBadgeStore(cfg,valid,async(url,options)=>{
  last={url:String(url),options};
  if(options.method==='POST')data=[JSON.parse(options.body)];
  if(options.method==='DELETE'){const before=data;data=[];return Response.json(before);}
  return Response.json(data);
});
await assert.rejects(()=>store.save('garbage',input),/Invalid tree person/);
assert.equal(last,undefined);
await store.load();
assert.equal(store.rows.size,0);
await store.save('I0',input);
assert.equal(last.options.headers.Authorization,'Bearer signed');
assert.equal(last.options.cache,'no-store');
assert.deepEqual(store.rows.get('I0'),payload);
await store.load();
assert.deepEqual(store.rows.get('I0'),payload);
await store.save('I0',{badges:[]});
assert.equal(store.rows.size,0);
assert.equal(last.options.method,'DELETE');
assert.match(last.url,/person_id=eq.I0$/);
const stale = createManualBadgeStore(cfg,{token:null,valid:()=>false},async()=>assert.fail('no auth must not send'));
await assert.rejects(()=>stale.load(),/Sign in/);
const unauthorized=createManualBadgeStore(cfg,valid,async()=>new Response(null,{status:403}));
await assert.rejects(()=>unauthorized.load(),/couldn’t be confirmed/);
await assert.rejects(()=>unauthorized.save('I0',payload),/Load saved badges/);
assert.equal(unauthorized.rows.size,0);
console.log('manual badges remain separate, bounded to approved access, editable with verified server responses and six valid generations');
