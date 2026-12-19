import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  addAuthorizedPrivateFamily, ARCHIVE_SESSION_KEY, mergePrivateFamily, normalizeArchiveSession, watchPrivateFamilySession,
} from '../src/private-family.js';

const fixtureId = 'I_LAA_PRIVATE_FIXTURE';
const base = {
  people: [{ id: 'I1' }, { id: 'I2' }],
  families: [{ id: 'F1', husb: 'I1', wife: 'I2', children: [] }],
  relationships: [{ type: 'spouse', from: 'I1', to: 'I2', familyId: 'F1' }],
};
const fixture = {
  people: [{ id: fixtureId, name: 'Synthetic Private Fixture', birth: 'do-not-collect' }],
  families: [{ id: 'F1', children: [{ id: fixtureId, pedigree: 'birth' }] }],
};
const cfg = { supabaseUrl: 'https://fixture.invalid', supabasePublishableKey: 'publishable-fixture' };

function host(session) {
  let serialized = session ? JSON.stringify(session) : null;
  const handlers = new Map(), docHandlers = new Map();
  const state = { reloads: 0, writes: 0, timer: null };
  return Object.assign(state, {
    localStorage: { getItem: () => serialized, setItem: () => { state.writes++; } },
    sessionStorage: { getItem: () => null, setItem: () => { state.writes++; } },
    document: {
      hidden: false, documentElement: {},
      addEventListener: (k, f) => docHandlers.set(k, f),
    },
    location: { reload: () => { state.reloads++; } },
    addEventListener: (k, f) => handlers.set(k, f),
    change: s => { serialized = s ? JSON.stringify(s) : null; handlers.get('storage')({ key: ARCHIVE_SESSION_KEY }); },
    saveWithoutStorageEvent: s => { serialized = JSON.stringify(s); },
    event: (k, x = {}) => handlers.get(k)(x),
    setTimeout: f => { state.timer = f; return 1; },
  });
}

const auth = { access_token: 'fixture-allowed', expires_at: 100 };
const signedOut = host();
const observeSignedOut = watchPrivateFamilySession(signedOut, () => 5);
assert.deepEqual(normalizeArchiveSession({access_token:'fixture',expires_in:'3600'},()=>5000),
  {access_token:'fixture',expires_in:'3600',expires_at:3605});
assert.equal(normalizeArchiveSession({access_token:'fixture',expires_in:null}),null);
assert.equal(normalizeArchiveSession({access_token:'fixture',expires_at:100,expires_in:50},()=>5000).expires_at,100);
for (const event of ['focus','pageshow']) {
  const tab = host();
  watchPrivateFamilySession(tab, () => 5);
  tab.saveWithoutStorageEvent(auth);
  tab.event(event,{persisted:true});
  assert.equal(tab.reloads,1,'missed storage event detected on '+event);
}
let requests = 0;
const response = async (url, options) => {
  requests++;
  assert.equal(url.origin, 'https://fixture.invalid');
  assert.equal(url.pathname, '/rest/v1/lazy_acres_ancestry_private_family_graph');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.redirect, 'error');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.headers.Authorization, 'Bearer fixture-allowed');
  return { ok: true, json: async () => [{ payload: fixture }] };
};

assert.equal(await addAuthorizedPrivateFamily(base,cfg,observeSignedOut,response),base);
assert.equal(requests,0);
for (const unauth of [{ ok: false }, { ok: true, json: async () => [] }]) {
  const signedIn = host(auth);
  assert.equal(await addAuthorizedPrivateFamily(base,cfg,watchPrivateFamilySession(signedIn, () => 5),async () => unauth),base);
  assert.equal(signedIn.writes,0);
}
const signedIn = host(auth);
let now = 5;
const s = watchPrivateFamilySession(signedIn, () => now);
const overlay = await addAuthorizedPrivateFamily(base,cfg,s,response);
assert.equal(overlay.people.length,3);
assert.equal(overlay.people[2].privateRelative,true);
assert.deepEqual(overlay.people[2].birth,{});
assert.deepEqual(overlay.families[0].children,[fixtureId]);
assert.deepEqual(overlay.relationships.filter(r => r.to === fixtureId).map(r=>r.from), ['I1','I2']);
assert.deepEqual(base.families[0].children,[]);
assert.equal(signedIn.writes,0);
signedIn.change(null);
assert.equal(signedIn.reloads,1);
assert.equal(signedIn.document.documentElement.hidden,true);
assert.equal(s.valid(),false);

const expired = host(auth);
const es = watchPrivateFamilySession(expired, () => now);
assert.equal((await addAuthorizedPrivateFamily(base,cfg,es,response)).people.length,3);
now = 110_000;
expired.timer();
assert.equal(expired.reloads,1);
assert.equal(expired.document.documentElement.hidden,true);
now = 5;
const history = host(auth);
const hs = watchPrivateFamilySession(history, () => now);
assert.equal((await addAuthorizedPrivateFamily(base,cfg,hs,response)).people.length,3);
history.event('pagehide');
assert.equal(history.document.documentElement.hidden,true);
history.event('pageshow', {persisted: true});
assert.equal(history.reloads,1);

const racing = host(auth);
const rs = watchPrivateFamilySession(racing, () => 5);
assert.equal(await addAuthorizedPrivateFamily(base,cfg,rs,async () => {
  racing.change(null); return { ok: true, json: async () => [{ payload: fixture }] };
}),base);

for (const unsafe of [
  { ...fixture, families: [{ id: 'F1', husb: 'I2', children: fixture.families[0].children }] },
  { ...fixture, people: [...fixture.people,{ id: 'I1',name: 'Replacement' }] },
  { ...fixture, families: [{ id: 'F_LAA_PRIVATE_LOOP', husb: fixtureId, children: [{ id:fixtureId,pedigree:'birth' }] }] },
  { ...fixture, families: [{ id: 'F_MISSING_PUBLIC', husb: 'I1', children: fixture.families[0].children }] },
]) assert.throws(() => mergePrivateFamily(base,unsafe), /not applied/);

// A source can establish a parent link without establishing its pedigree kind.
const documented = {
  people: [{ id: fixtureId, name: 'Documented Child Fixture' }],
  families: [{ id: 'F_LAA_PRIVATE_DOCUMENTED', husb: 'I1', children: [{ id: fixtureId, pedigree: null }] }],
};
const documentedResult = mergePrivateFamily(base, documented);
assert.deepEqual(documentedResult.relationships.at(-1), {
  type: 'parent', from: 'I1', to: fixtureId, familyId: 'F_LAA_PRIVATE_DOCUMENTED', pedigree: null,
});
assert.throws(() => mergePrivateFamily(base, {
  ...documented, families: [...documented.families, ...fixture.families],
}), /not applied/, 'a documented primary family cannot duplicate a birth family');
assert.throws(() => mergePrivateFamily(base, {
  ...documented, families: [{ ...documented.families[0], children: [{ id: fixtureId }] }],
}), /not applied/, 'missing pedigree is not mistaken for explicit unknown pedigree');

const sql = fs.readFileSync(new URL('../supabase/migrations/20261204214000_private_family_graph.sql', import.meta.url),'utf8');
assert.match(sql,/enable row level security/i);
assert.match(sql,/revoke all on table .* from public, anon, authenticated/i);
assert.match(sql,/for select to authenticated/i);
assert.match(sql,/e\.user_id = \(select auth\.uid\(\)\)/i);
assert.doesNotMatch(sql,/grant (?:select|insert|update|all)[^;]*\bto anon\b/i);
console.log('PRIVATE_FAMILY_OVERLAY_OK');
const historicalBase = {people:[{id:'I1'}], families:[], relationships:[], metadata:{historicalFocusId:'I1'}};
const anchorFixture = {
  people:[{id:'I2',name:'Authenticated anchor',reviewedAnchor:true},{id:fixtureId,name:'Child'}],
  families:[{id:'F1',husb:'I1',wife:'I2',reviewedAnchor:true,children:[{id:fixtureId,pedigree:'birth'}]}],
};
const anchorConfig={...cfg,useReviewedHistoricalTree:true};
let anchorFetches=0;
const anchorResponse=async()=>{anchorFetches++; return {ok:true,json:async()=>[{payload:anchorFixture}]};};
assert.equal(await addAuthorizedPrivateFamily(historicalBase,anchorConfig,watchPrivateFamilySession(host(),()=>5),anchorResponse), historicalBase);
assert.equal(anchorFetches,0);
assert.equal(await addAuthorizedPrivateFamily(historicalBase,cfg,watchPrivateFamilySession(host(auth),()=>5),anchorResponse),historicalBase);
assert.equal(await addAuthorizedPrivateFamily(historicalBase,anchorConfig,watchPrivateFamilySession(host(auth),()=>5),async()=>({ok:false})),historicalBase);
const anchorResult=await addAuthorizedPrivateFamily(historicalBase,anchorConfig,watchPrivateFamilySession(host(auth),()=>5),anchorResponse);
assert.equal(anchorResult.privateFamilyAccess,true);
assert.equal(anchorResult.people.find(p=>p.id==='I2').privateRelative,true);
assert.deepEqual(historicalBase.families,[]);
