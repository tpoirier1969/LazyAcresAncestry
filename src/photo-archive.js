import { canUploadPrivatePhoto, showPrivatePhotoUpload } from './private-photo-upload.js';
import { createPrivatePhotoViewer } from './private-photos.js';
import { ARCHIVE_SESSION_KEY as storageKey, fetchPrivateFamily, normalizeArchiveSession, readArchiveSession } from './private-family.js';
import { archivePreviewDigest } from './preview-region.js';
import { normalizedGedcomId, validCrop } from './profile-photos.js';
const APP_VERSION = new URL(import.meta.url).searchParams.get('appv') || (await import('./version.js?releaseCheck='+Date.now())).APP_VERSION;
import { locationPresentation, archivePath, historicalClues, ageDateSuggestion, lifespanLabel, lifespanDateIntersection, gedcomYear } from './photo-metadata.js';
import { peopleReviewState, identityLabels, identityProposal, proposalGroups, actionLabel, REVIEW_COMPLETE, approvedPhotoFields, proposalFieldStatus, approvedPhotoPeople, mergeCatalogPersonEntries, photoCollections, photoCollection, MISSING_FACET, missingFacetLabels, facetKeys, matchesFacet, personInFamily } from './photo-research.js';
const $=id=>document.getElementById(id);
const config=window.LAZY_ACRES_ANCESTRY_CONFIG;
const base=config.supabaseUrl,key=config.supabasePublishableKey,prefix=config.tablePrefix;
$('version').textContent='v'+APP_VERSION;
let session=null,editor=false,records=[],shown=[],page=0,current=null;
let draftRegion=null,draftRegionDigest=null,markMode=false,activeStage=null,treePromise=null,treePeople=[],treePersonIndex=new Map(),noteRows=[],annotationIndex=new Map(),personQuery=new URLSearchParams(location.search).get('person');
let privateCollectionViewer=null;
function currentPrivatePhotoSession(){
  const token=session?.access_token;
  const valid=()=>Boolean(token&&session?.access_token===token&&session.expires_at>Date.now()/1000&&readArchiveSession()?.access_token===token);
  return {token,valid,activate:valid};
}
async function syncPrivatePhotoActions(){
  const resolver=currentPrivatePhotoSession();
  $('privateCollection').hidden=!editor||!resolver.valid();
  $('addPrivateCollection').hidden=true;
  if(editor&&resolver.valid()&&await canUploadPrivatePhoto(config,resolver)&&resolver.valid()) $('addPrivateCollection').hidden=false;
}
function openPrivatePhotoCollection(){
  const resolver=currentPrivatePhotoSession();
  if(!editor||!resolver.valid())return;
  privateCollectionViewer?.close();
  privateCollectionViewer=createPrivatePhotoViewer(config,resolver);
  void privateCollectionViewer.open();
}
$('privateCollection').onclick=openPrivatePhotoCollection;
$('addPrivateCollection').onclick=async()=>{
  const resolver=currentPrivatePhotoSession();
  if(!editor||!resolver.valid())return;
  const [known,restricted]=await Promise.all([loadTreePeople(),fetchPrivateFamily(config,resolver)]);
  if(!resolver.valid())return;
  const merged=new Map(known.map(p=>[p.id,p]));
  for(const person of restricted?.people||[]) if(!merged.has(person.id))merged.set(person.id,person);
  showPrivatePhotoUpload({config,session:resolver,people:[...merged.values()],initialCollection:selectedCollection,onSaved:openPrivatePhotoCollection});
};
const pageSize=48;
const wantsTree = new URLSearchParams(location.search).get('return') === 'tree';
const pendingTreeSignInKey = 'lazy-acres-tree-sign-in-until';
function pendingTreeSignIn(){
 try{return Number(localStorage.getItem(pendingTreeSignInKey))>Date.now()}catch{return false}
}
function setPendingTreeSignIn(enabled){
 try{if(enabled)localStorage.setItem(pendingTreeSignInKey,String(Date.now()+30*60*1000));
 else localStorage.removeItem(pendingTreeSignInKey)}catch{}
}
function returnToTree(){
 if(!session || readArchiveSession()?.access_token!==session.access_token || session.expires_at<=Date.now()/1000)return false;
 setPendingTreeSignIn(false);
 location.replace('family-tree.html');
 return true;
}
function element(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
async function api(path,{method='GET',body,auth=true,retry=true}={}){if(auth&&session?.refresh_token&&session.expires_at&&session.expires_at<Date.now()/1000+60)await refreshSession();const headers={apikey:key,'Content-Type':'application/json'};if(auth&&session?.access_token)headers.Authorization='Bearer '+session.access_token;const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});const t=await r.text();let data;try{data=JSON.parse(t)}catch{data=t}if(r.status===401&&auth&&retry&&session?.refresh_token&&await refreshSession())return api(path,{method,body,auth,retry:false});if(!r.ok){const e=Error(data?.msg||data?.message||data?.error_description||data?.error||'Request failed: '+r.status);e.status=r.status;throw e;}return data;}
function saveSession(raw){
 const s=normalizeArchiveSession(raw);
 if(!s)throw Error('Sign-in did not return a usable session. Please try again.');
 localStorage.setItem(storageKey,JSON.stringify(s));sessionStorage.removeItem(storageKey);session=s;
}
function clearSession(){resetPreviewCache();privateCollectionViewer?.close();document.querySelector('dialog.private-photo-upload')?.close();$('privateCollection').hidden=true;$('addPrivateCollection').hidden=true;session=null;localStorage.removeItem(storageKey);sessionStorage.removeItem(storageKey);}
let refreshPromise=null;
async function refreshSession(){if(!session?.refresh_token)return false;if(!refreshPromise){refreshPromise=(async()=>{try{const s=await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token},auth:false});saveSession(s);return true;}catch(e){if(e.status===400||e.status===401||e.status===403)clearSession();return false;}})().finally(()=>{refreshPromise=null;});}return refreshPromise;}
async function restore(){
 const hash=new URLSearchParams(location.hash.slice(1));
 const callback=hash.has('access_token');
 if(callback||hash.has('error')){
  history.replaceState(null,'',location.pathname+location.search);
  if(callback){
   try{saveSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token'),expires_in:hash.get('expires_in'),expires_at:hash.get('expires_at')})}
   catch(e){$('authStatus').textContent=e.message;$('login').open=true}
  }else{
   $('authStatus').textContent='That sign-in link could not be used. Request a new link below.';
   $('login').open=true;
  }
 }else{
  try{
   const saved=localStorage.getItem(storageKey)||sessionStorage.getItem(storageKey);
   session=JSON.parse(saved||'null');
   if(Number(session?.expires_at)>0)saveSession(session);
  }catch{clearSession()}
 }
 if(session?.refresh_token&&(!session.expires_at||session.expires_at<Date.now()/1000+120))await refreshSession();
 if(!session?.expires_at||session.expires_at<=Date.now()/1000)session=null;
 return callback&&Boolean(session);
}
async function load(){resetPreviewCache();editor=false;records=[];annotationIndex.clear();page=0;$('status').textContent='Loading photographs…';try{const n=await api('/rest/v1/rpc/'+prefix+'archive_count',{method:'POST',body:{},auth:false});$('count').textContent=Number(n).toLocaleString()+' catalogued photographs';if(session){const me=await api('/rest/v1/'+prefix+'archive_editors?select=user_id');editor=me.length>0;$('authStatus').textContent=editor?'Researcher access enabled.':'Signed in without research privileges.';}void syncPrivatePhotoActions();const fetchPage=offset=>editor?api('/rest/v1/'+prefix+'photos?select=id,title,year_from,year_to,date_status,source_catalog_id,thumbnail_path,audit_source,inscription,published&order=source_catalog_id&limit=200&offset='+offset):api('/rest/v1/rpc/'+prefix+'public_gallery',{method:'POST',body:{p_offset:offset,p_limit:200},auth:false});
const appendPage=batch=>{for(const r of batch){if(!editor)annotationIndex.set(r.id,r.note_index||[]);records.push(r);}};
// Catalog, Lightroom tags and researcher notes are independent reads. Start
// them together, but do not show incomplete person filters or photo counts.
const generation=previewGeneration;
const enrichment=Promise.allSettled([loadLightroomRegions(generation),loadLightroomLinks(generation),...(editor?[loadAnnotationIndex()]:[])]);
for(let offset=0;;offset+=600){const offsets=[offset,offset+200,offset+400].filter(o=>o<Number(n)||o===offset);const batches=await Promise.all(offsets.map(fetchPage));let done=false;for(const batch of batches){appendPage(batch);if(batch.length<200){done=true;break;}}if(done||offset+offsets.length*200>=Number(n))break;} $('signout').hidden=!session;$('login').hidden=Boolean(session);$('status').textContent=editor?'Research records loaded. Available thumbnails are displayed first.':records.length?'Public collection':'No photographs are available.';const results=await enrichment;if(generation!==previewGeneration)return;const failed=results.find(result=>result.status==='rejected');if(failed)throw failed.reason;effectiveFieldCache.clear();buildPeopleIndex();buildKeywordIndex();populateFilters();filter();scheduleTreePrefetch();await loadAccessPanel();}catch(e){$('status').textContent='Unable to load archive: '+e.message;}}
function name(r){return r.title||r.caption||'Historical photograph';}
function dates(r){const a=r.year_from||r.year_to,b=r.year_to||a;return a?(b!==a?a+'–'+b:String(a)):'Date unknown';}
// Reuse the same JPEG between gallery, detail viewer and paging.
const previewCache=new Map(),previewPending=new Map();
const PREVIEW_CACHE_LIMIT=200,PREVIEW_TTL=5*60*1000;
let previewGeneration=0,previewObserver=null;
const observedPreviews=new WeakMap();
function resetPreviewCache(){previewGeneration++;previewCache.clear();previewPending.clear();previewObserver?.disconnect();}
function cachedPreview(r){const entry=previewCache.get(r.id);if(!entry)return null;if(entry.path!==r.thumbnail_path||Date.now()-entry.at>PREVIEW_TTL){previewCache.delete(r.id);return null;}previewCache.delete(r.id);previewCache.set(r.id,entry);return entry.src;}
function requestPreview(r){const hit=cachedPreview(r);if(hit)return Promise.resolve(hit);const k=r.id+'|'+r.thumbnail_path;if(previewPending.has(k))return previewPending.get(k);const generation=previewGeneration;const p=api('/rest/v1/rpc/'+prefix+'get_thumbnail',{method:'POST',body:{p_photo_id:r.id}}).then(data=>{if(generation!==previewGeneration)return null;if(typeof data!=='string'||!data.length)return null;const src='data:image/jpeg;base64,'+data.replace(/\s/g,'');previewCache.set(r.id,{src,path:r.thumbnail_path,at:Date.now()});while(previewCache.size>PREVIEW_CACHE_LIMIT)previewCache.delete(previewCache.keys().next().value);return src;}).finally(()=>{if(previewPending.get(k)===p)previewPending.delete(k);});previewPending.set(k,p);return p;}
function observePreview(img,load){if(!previewObserver)previewObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){previewObserver.unobserve(e.target);const fn=observedPreviews.get(e.target);observedPreviews.delete(e.target);if(e.target.isConnected)fn?.();}},{rootMargin:'250px'});observedPreviews.set(img,load);previewObserver.observe(img);}
function photoImage(r,eager=false){if(!r.thumbnail_path)return null;const path=r.thumbnail_path;if(!/^[a-zA-Z0-9/_\-.]+$/.test(path)||path.includes('..'))return null;const img=element('img');img.loading=eager?'eager':'lazy';img.decoding='async';if(eager)img.fetchPriority='high';img.alt=name(r);img.dataset.state='loading';img.addEventListener('load',()=>{img.dataset.state='ready';if(eager&&current===r)scheduleAdjacentPreviews(r);});img.addEventListener('error',()=>{img.dataset.state='failed';});if(path.startsWith('db/')){const hit=cachedPreview(r);if(hit){img.src=hit;return img;}const load=async()=>{try{const src=await requestPreview(r);if(src)img.src=src;else{img.dataset.state='failed';img.alt='Thumbnail unavailable';}}catch{img.dataset.state='failed';img.alt='Thumbnail unavailable';}};if(!eager&&'IntersectionObserver' in window)observePreview(img,load);else load();}else img.src=base+'/storage/v1/object/public/'+path;return img;}
function scheduleAdjacentPreviews(r){if(navigator.connection?.saveData||['slow-2g','2g'].includes(navigator.connection?.effectiveType))return;const generation=previewGeneration;const warm=()=>{if(current!==r||!$('detail').open||generation!==previewGeneration)return;const i=shown.indexOf(r);if(i<0)return;for(const n of [shown[i+1],shown[i-1]])if(n?.thumbnail_path?.startsWith('db/'))void requestPreview(n).catch(()=>{});};if('requestIdleCallback' in window)requestIdleCallback(warm,{timeout:1500});else setTimeout(warm,250);}

const lightroomRegions=new Map(),lightroomLinks=new Map();
async function loadLightroomRegions(generation){const next=new Map();for(let offset=0;;offset+=200){const batch=await api('/rest/v1/rpc/'+prefix+'lightroom_region_index',{method:'POST',body:{p_offset:offset,p_limit:200},auth:false});if(!Array.isArray(batch))throw Error('Invalid Lightroom region response');for(const row of batch)next.set(row.photo_id,row);if(batch.length<200)break;}if(generation!==previewGeneration)return;lightroomRegions.clear();for(const [id,row] of next)lightroomRegions.set(id,row);}
async function loadLightroomLinks(generation){const next=new Map();for(let offset=0;;offset+=200){const batch=await api('/rest/v1/rpc/'+prefix+'lightroom_link_index',{method:'POST',body:{p_offset:offset,p_limit:200},auth:false});if(!Array.isArray(batch))throw Error('Invalid recovered genealogy response');for(const row of batch)next.set(row.photo_id,Array.isArray(row.links)?row.links:[]);if(batch.length<200)break;}if(generation!==previewGeneration)return;lightroomLinks.clear();for(const [id,links] of next)lightroomLinks.set(id,links);}
const recoveredTags=r=>(lightroomRegions.get(r.id)?.selected_labels||[]).filter(t=>!/^z[_\s-]*unknown\b|^[\s\d.]+$|^a neighbou?r\b/i.test(t));
const recoveredPersonLink=(r,t)=>{const links=(lightroomLinks.get(r.id)||[]).filter(x=>x.source_label===t);return new Set(links.map(x=>x.gedcom_id)).size===1?links[0]:undefined;};
const originalFields=r=>r.audit_source?.fields||{};
const effectiveFieldCache=new Map();
const fields=r=>{if(!effectiveFieldCache.has(r.id))effectiveFieldCache.set(r.id,approvedPhotoFields(originalFields(r),annotationIndex.get(r.id)||[]));return effectiveFieldCache.get(r.id);};
const inscriptionFor=r=>fields(r)['Approved inscription']??r.inscription??r.audit_source?.inscription??'';
const split=v=>String(v||'').split(';').map(s=>s.trim()).filter(Boolean);
const linkedNames=r=>split(fields(r)['Genealogy person ID(s)']).map(s=>s.replace(/:\s*I\d+\s*$/i,''));
// A leading separator without a surname still denotes a catalog person if
// followed by a full name and birth year. Preserve the raw source tag.
const plainPersonTags=new Set(['art','frank','patty','peter maki','maria liisa kauppila','maria lisa kauppila','grandma','grandmother','grandpa','grandfather','pa','ma','mom','dad','mother','father','pete','baby','uncle tiny','clista','chuckie','claudia','gary','rudy','uncle emil','tiny']);
const familyReferenceTags=new Set(['grandma','grandmother','grandpa','grandfather','pa','ma','mom','dad','mother','father','baby','uncle tiny','uncle emil','tiny']);
// These are source name references, not proof of identity or of face placement.
function sourceNames(t){
 const k=cleanKeyword(t).toLowerCase().replace(/^"+|"+$/g,'');
 if(plainPersonTags.has(k))return [k==='maria lisa kauppila'?'Maria Liisa Kauppila':k.replace(/\b\p{L}/gu,l=>l.toUpperCase())];
 if(/^1964 confirmation day\. peter maki\./i.test(k))return ['Peter Maki'];
 if(/^1948 mom\s*&\s*dad$/i.test(k))return ['Mom','Dad'];
 if(/^2\/18\/63 ma\s*&\s*pete$/i.test(k))return ['Ma','Pete'];
 if(/^grandma\s*&\s*patty left to right/i.test(k))return ['Grandma','Patty'];
 if(/^may day\.\s*mom\./i.test(k))return ['Mom'];
 if(/^uncle tiny and mom reunion/i.test(k))return ['Uncle Tiny','Mom'];
 if(/^patty and her baby/i.test(k))return ['Patty','Baby'];
 if(/^thanksgiving day clista/i.test(k))return ['Clista'];
 if(/^claudia 1969-70 grade 9/i.test(k))return ['Claudia'];
 if(/^don rintala & lawrence lasley/i.test(k))return ['Don Rintala','Lawrence Lasley'];
 if(/^frank maki in shovel/i.test(k))return ['Frank Maki'];
 if(/^richard white installed/i.test(k))return ['Richard White'];
 if(/^steward abbott at his camp/i.test(k))return ['Steward Abbott'];
 if(/^walter lindberg october 1964/i.test(k))return ['Walter Lindberg'];
 if(/^wayne corey oct/i.test(k))return ['Wayne Corey'];
 return [];
}
const sourcePlaceLabels=new Map([
 ['nanaimo','Nanaimo, British Columbia'],['british columbia','British Columbia'],['calumet','Calumet, Michigan'],['champion','Champion, Michigan'],['hancock','Hancock, Michigan'],['hoist dam','Hoist Dam'],['ishpeming','Ishpeming, Michigan'],['marquette','Marquette, Michigan'],['marshall','Marshall, Michigan'],['negaunee','Negaunee, Michigan'],['red jacket','Red Jacket, Michigan'],['st. johns','St. Johns, Michigan'],['st johns','St. Johns, Michigan'],['au train falls','Au Train Falls'],['deadwood south dakota','Deadwood, South Dakota'],['finland','Finland'],['michigan','Michigan'],['mi.','Michigan'],['mich.','Michigan'],['mi','Michigan'],['mich','Michigan'],['alaska?','Alaska (uncertain)'],['gay','Gay, Michigan'],['fire center school','Fire Center School'],['suicide bowl','Suicide Bowl'],['al qual lodge','Al Qual Lodge']
]);
function sourcePlaces(t){
 const k=cleanKeyword(t).toLowerCase().replace(/^"+|"+$/g,'');
 if(sourcePlaceLabels.has(k))return [sourcePlaceLabels.get(k)];
 if(/^custer state park\b/.test(k))return ['Custer State Park, South Dakota'];
 if(/^tacoma narrows bridge\b/.test(k))return ['Tacoma Narrows Bridge, Washington'];
 if(/^silver city mexico\b/.test(k))return ['Silver City, Mexico'];
 if(/^1973 tilden dike job\b/.test(k))return ['Tilden Dike'];
 if(/^negaunee feb\./.test(k))return ['Negaunee, Michigan'];
 if(/^mich\. november/.test(k))return ['Michigan'];
 if(/^may day\.\s*mom\.\s*jackson school/.test(k))return ['Jackson School'];
 if(/^was in negaunee i believe/.test(k))return ['Negaunee, Michigan (uncertain)'];
 if(/^(?:office of lodge 202|steward abbott at his camp).*johnson lake/.test(k))return ['Johnson Lake'];
 if(/^camp red buck wetmore/.test(k))return ['Camp Red Buck, Wetmore, Michigan'];
 if(/^frank maki in shovel at empire mine palmer michigan/.test(k))return ['Empire Mine, Palmer, Michigan'];
 return [];
}
const photographerLabels=new Map([
 ['andrew lidberg 1876-1892','Andrew Lidberg 1876-1892'],["child's art gallery 1892-1931","Child's Art Gallery 1892-1931"],['childs & cole 1888-1891','Childs & Cole 1888-1891'],['f.c. haefer 1884-1910','F.C. Haefer 1884-1910'],['grabill portrait & view co','Grabill Portrait & View Co'],['gustav a. werner 1899-1908','Gustav A. Werner 1899-1908'],['j. sampson photo','J. Sampson Photo'],['sampson studio','Sampson Studio'],['l. winson 1888-1891','L. Winson 1888-1891'],['n. m nelson photographer 1889','N. M. Nelson 1889'],['n.m. nels m. nelson 1891-1911','Nels M. Nelson 1891-1911'],['new york gallery 1890','New York Gallery 1890'],["smith's 1887-1889","Smith's 1887-1889"],['steckbaure william e. 1889-1894','William E. Steckbaure 1889-1894'],['stolt 1894-1912','Stolt 1894-1912'],['stolt 1894-1912 (calumet???)','Stolt 1894-1912']
]);
function photographerKeywords(t){
 const label=cleanKeyword(t),k=label.toLowerCase();
 const known=photographerLabels.get(k);
 if(known)return ['Photographer - '+known];
 if(/^empire studio\b/i.test(label))return ['Photographer - Empire Studio'];
 if(/^photographer\s*-\s*/i.test(label))return ['Photographer - '+label.replace(/^photographer\s*-\s*/i,'')];
 const by=label.match(/\bphotographed by (Frank (?:L\. )?Maki|Walter Lindberg)\b/i);
 if(by)return ['Photographer - '+(/^frank/i.test(by[1])?'Frank Maki':'Walter Lindberg')];
 if(/^"?Walter Lindberg October 1964 by Frank Maki/i.test(label))return ['Photographer - Frank Maki'];
 return [];
}
function plainPersonTag(t){return plainPersonTags.has(cleanKeyword(t).toLowerCase());}
function personKeyword(t){return plainPersonTag(t)||/^[\p{L}'’.-]+(?: [\p{L}'’.-]+)*\s+-\s+[\p{L}]/u.test(t)||/^[-–—]\s*[\p{L}'’.-]+(?:\s+[\p{L}'’.-]+)+\s+(?:18|19|20)\d{2}(?:\s*[-–—]\s*(?:(?:18|19|20)\d{2}|living)?)?$/iu.test(t);}
const nameTags=r=>[...new Set([...recoveredTags(r),...split(fields(r)['Person-like tags (not verified)']),...split(fields(r)['Existing LR keywords']).filter(t=>personKeyword(t)&&!photographerKeywords(t).length&&!sourcePlaces(t).length),...split(fields(r)['Existing LR keywords']).flatMap(sourceNames)])];
const people=r=>(catalogPeople.get(r)||[]).map(x=>x.key);
const surnames=r=>[...new Set(people(r).flatMap(k=>[...(personFamilies.get(k)||[])]))];
const isFarmTag=v=>/^(?:the\s+)?farm$/i.test(String(v||'').trim());
const farmTagged=r=>split(fields(r)['Existing LR keywords']).some(isFarmTag);
const keywordAliases=new Map([['scrapbook',"Tynne's scrapbook"],["tynne's scrapbook","Tynne's scrapbook"],['mi.','Michigan'],['mich.','Michigan'],['mi','Michigan'],['mich','Michigan']]);
// Browse equivalent descriptive keywords together without rewriting the original tags.
function cleanKeyword(v){return String(v||'').normalize('NFKC').replace(/[\u200B\u200C\u200D\u2060\uFEFF]/g,'').replace(/[’‘]/g,"'").replace(/[‐‑‒–—−]/g,'-').replace(/\s+/g,' ').trim();}
function keywordLabel(v){const t=cleanKeyword(v),k=t.toLowerCase();if(/^a neighbou?r(?:\s+\d+)?$/.test(k))return 'A neighbor';if(keywordAliases.has(k))return keywordAliases.get(k);return t.replace(/^[a-z]/,c=>c.toUpperCase());}
function keywordKey(v){return cleanKeyword(keywordLabel(v)).toLowerCase();}
const keywordLabels=new Map(),keywordCounts=new Map();
function descriptiveKeyword(t,r){
 const label=cleanKeyword(t),k=label.toLowerCase(),personKeys=new Set([...recoveredTags(r),...split(fields(r)['Person-like tags (not verified)'])].map(norm));
 if(isFarmTag(t)||personKeys.has(norm(t))||personKeyword(t)||sourceNames(t).length||sourcePlaces(t).length||photographerKeywords(t).length)return false;
 if(/^z[_\s-]*unknown\b/i.test(t)||/\bwritten on back$/i.test(t)||/^[\p{L}'’.-]+\s+-\s+\?+/u.test(t)||/^[\p{L}'’().-]+(?: [\p{L}'’().-]+)*\s+-\s+[\p{L}]/u.test(t))return false;
 // Suppress known non-descriptive source notes; allow new ordinary subject keywords.
 if(/^(?:["\\&]|\d|age\b|back\b|date on back\b|stamped with\b|says\b|possibly born\b|quite dark\b|the other starts\b|taken just before\b|at patty's\b|tiny's$|uncle emil's$|p\.+$|west$|wippola$|ten months$|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+(?:\d|'|day)|thanksgiving day\b)/i.test(k))return false;
 return label.length<=80;
}
function keywordEntries(r){return [...new Set(split(fields(r)['Existing LR keywords']).flatMap(t=>[...photographerKeywords(t),...(descriptiveKeyword(t,r)?[keywordLabel(t)]:[])]))];}
function filterableKeywords(r){return [...new Set(keywordEntries(r).map(keywordKey))];}
function buildKeywordIndex(){keywordLabels.clear();keywordCounts.clear();for(const r of records){const keys=new Set();for(const label of keywordEntries(r)){const k=keywordKey(label);keys.add(k);if(!keywordLabels.has(k))keywordLabels.set(k,label);}for(const k of keys)keywordCounts.set(k,(keywordCounts.get(k)||0)+1);}}
const locationInfo=r=>{
 const f=fields(r),raw=split(f['Existing LR keywords']),extra=raw.flatMap(sourcePlaces);
 const info=locationPresentation(f,farmTagged(r));
 const places=new Map();for(const label of [...info.places,...extra]){const k=norm(label);const mapped=sourcePlaceLabels.get(k)||label;places.set(norm(mapped),mapped);}
 return {...info,places:[...places.values()],notes:[...new Set([...info.notes,...raw.filter(t=>sourcePlaces(t).some(x=>/uncertain/i.test(x)))])]};
};
const locations=r=>locationInfo(r).places;
const present=v=>v!==null&&v!==undefined&&String(v).trim()!=='';
const norm=v=>String(v||'').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ').trim();
const idNames=new Map(),frequency=new Map(),catalogPeople=new Map(),personFamilies=new Map(),personLabels=new Map(),familyLabels=new Map();
function familyKey(v){return norm(String(v||'').replace(/[()]/g,'')).trim();}
function addFamily(k,v){const label=String(v||'').replace(/[()]/g,'').trim(),f=familyKey(label);if(!f||!/\p{L}/u.test(f)||/^i\d+$/i.test(f))return;if(!personFamilies.has(k))personFamilies.set(k,new Set());personFamilies.get(k).add(f);if(!familyLabels.has(f))familyLabels.set(f,label);}
function nameFamilies(label){const plain=label.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/i,'').trim(),trailing=plain.match(/\s+\(([^()]+)\)$/),rest=trailing?plain.slice(0,trailing.index).trim():plain;return [rest.split(/\s+/).pop(),trailing?.[1]].filter(Boolean);}
function recordFamilies(r){for(const x of catalogPeople.get(r)||[]){const label=x.label+(x.birthYear&&!/^I\d+$/i.test(x.key)?' (b. '+x.birthYear+')':'');if(!personLabels.has(x.key)||x.birthYear)personLabels.set(x.key,label);if(x.label.includes(' ')&&!familyReferenceTags.has(norm(x.label)))for(const v of nameFamilies(x.label))addFamily(x.key,v);}
for(const t of actualTags(r)){const k=recoveredPersonLink(r,t)?.gedcom_id||uniqueLocalName(t,new Map((catalogPeople.get(r)||[]).map(x=>[x.key,x.label])))||(catalogPeople.get(r)||[]).find(x=>norm(x.label)===norm(displayTag(t)))?.key;if(k&&t.includes(' - '))addFamily(k,t.split(' - ')[0]);}}
function eligiblePeople(f){return [...personLabels.keys()].filter(k=>personInFamily(personFamilies.get(k),f));}

// A display-only alias approved by the archive owner; never creates a GEDCOM association.
function canonicalArchiveName(label){return /^(?:alan|allan) solst(?:ad|ead)$/i.test(label.trim())?'Alan Solstad':label;}
function exactNameKey(label){return norm(canonicalArchiveName(label));}
function uniqueLocalName(t,m){const key=exactNameKey(displayTag(t));const hits=[...m].filter(([id,label])=>/^I\d+$/.test(id)&&exactNameKey(label)===key);return hits.length===1?hits[0][0]:null;}
function idEntries(r){const original=split(fields(r)['Genealogy person ID(s)']).map(t=>{const m=t.match(/^(?:(.*):\s*)?(I\d+)$/i);return m?{id:m[2].toUpperCase(),label:(m[1]||'').trim()}:null;}).filter(Boolean);return mergeCatalogPersonEntries(original,lightroomLinks.get(r.id)||[]);}
function cleanTag(t){return t.replace(/^[-–—]\s*/,'').replace(/\s+\d{4}\s*(?:[-–—]\s*(?:\d{4}|living)?)?\s*$/i,'').trim();}
function sourceBirthYear(t){return t.match(/\s+((?:18|19|20)\d{2})(?:\s*[-–—]\s*(?:(?:18|19|20)\d{2}|living)?)?\s*$/i)?.[1]||'';}
function displayTag(t){const a=cleanTag(t).split(/\s+-\s+/);return canonicalArchiveName(a.length===2?a[1]+' '+a[0]:cleanTag(t));}
function actualTags(r){const tags=nameTags(r).filter(t=>recoveredTags(r).includes(t)||!/(?:unknown|unidentified|photographer|studio|cabinet|gallery)/i.test(t));return tags.filter(t=>{if(!plainPersonTag(t)||t.trim().includes(' '))return true;const k=norm(t);return !tags.some(other=>other!==t&&norm(displayTag(other)).split(/\s+/).includes(k));});}
function buildPeopleIndex(){
 idNames.clear();frequency.clear();catalogPeople.clear();personFamilies.clear();personLabels.clear();familyLabels.clear();
 // Build labels from explicit per-photo GEDCOM associations only.
 for(const r of records)for(const x of idEntries(r))if(x.label)idNames.set(x.id,x.label);
 for(const r of records){const ids=idEntries(r),tags=actualTags(r),m=new Map();for(const x of ids){const label=x.label||idNames.get(x.id)||x.id;if(label)m.set(x.id,label);}
 for(const t of tags){const direct=recoveredPersonLink(r,t);const k=direct?.gedcom_id||(familyReferenceTags.has(norm(t))?null:uniqueLocalName(t,m)),label=k?(idNames.get(k)||m.get(k)||direct?.label||displayTag(t)):displayTag(t);if(k)m.set(k,label);else if(![...m.values()].some(n=>norm(n)===norm(label)))m.set('tag:'+norm(label),label);}
 const list=approvedPhotoPeople([...m].map(([key,label])=>{const tag=tags.find(t=>norm(displayTag(t))===norm(label));return {key,label,birthYear:tag?sourceBirthYear(tag):''};}),annotationIndex.get(r.id)||[]);catalogPeople.set(r,list);for(const x of list)frequency.set(x.key,(frequency.get(x.key)||0)+1);}
 for(const r of records)recordFamilies(r);
}
function cardPeople(r){const list=catalogPeople.get(r)||[];return list.length<=5?list:[...list].sort((a,b)=>(frequency.get(b.key)||0)-(frequency.get(a.key)||0)||a.label.localeCompare(b.label)).slice(0,5);}
function validYear(v){const n=Number(v);return Number.isInteger(n)&&n>=1700&&n<=2100?n:0;}
function range(a,b){a=validYear(a);b=validYear(b);return a||b?[Math.min(a||b,b||a),Math.max(a||b,b||a)]:null;}
function folderBounds(r){const m=String(fields(r)['Current folder era label']||'').match(/^\s*((?:17|18|19|20)\d0)s(?:\s*\(folder label only\))?\s*$/i);return m?[Number(m[1]),Number(m[1])+9]:null;}
function dateInfo(r){const f=fields(r),db=range(r.year_from,r.year_to),audit=range(f['Date from (year)'],f['Date to (year)']),original=folderBounds(r),status=norm(r.date_status||r.audit_source?.date_status);if(db&&String(f['Date from (year)']??'')===String(originalFields(r)['Date from (year)']??'')&&String(f['Date to (year)']??'')===String(originalFields(r)['Date to (year)']??'')&&['confirmed','verified','historically_confirmed','historical_confirmed'].includes(status))return {bounds:db,source:'Confirmed historical date',label:db[0]===db[1]?String(db[0]):db.join('–')};const approvedDate=String(f['Date from (year)']??'')!==String(originalFields(r)['Date from (year)']??'')||String(f['Date to (year)']??'')!==String(originalFields(r)['Date to (year)']??'');const proposed=approvedDate?audit:db||audit;if(proposed)return {bounds:proposed,source:'Proposed date',label:proposed[0]===proposed[1]?String(proposed[0]):proposed.join('–')};if(original)return {bounds:original,source:'Lightroom folder era',label:original[0]+'s (Lightroom folder)'};return {bounds:null,source:'Date',label:''};}
function era(r){return dateInfo(r).label;}

const bounds=r=>dateInfo(r).bounds;
const defs=[['locationFilter','Location',locations],['familyFilter','Family name',surnames],['personFilter','Individual',people],['decadeFilter','Date period',null],['keywordFilter','Keywords',filterableKeywords]];
const filterStyle=element('style');filterStyle.textContent='#archiveFilters{display:flex;flex-wrap:wrap;gap:.7rem;align-items:end}#archiveFilters label{min-width:0}#archiveFilters select{max-width:min(95vw,19rem)}#detail{width:min(92vw,var(--detail-width,780px));max-width:92vw;max-height:94vh;padding:clamp(.7rem,2vw,1.5rem)}#detailTitle{margin:.45rem 0 1rem;overflow-wrap:anywhere;font-size:1.2rem}.imageViewport{width:fit-content;max-width:100%;max-height:72vh;overflow:auto;background:#e4dac8;display:block;margin:.5rem auto}.imageViewport img{display:block;margin:0;max-width:none!important;max-height:none!important;object-fit:contain}.imageZoom{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin:.5rem 0}.imageZoom span{font-size:.85rem}.card .cardInfo{padding:.6rem .7rem;width:100%;display:flex;flex-direction:column;gap:.2rem}.card .cardInfo span{padding:0;line-height:1.35}.card .cardNames{font-weight:700}.card .cardMeta{font-size:.88rem}.card .cardFile{font-size:.78rem;color:#74634f}.photoGroup{border-top:1px solid var(--line);margin-top:1rem;padding-top:.65rem}.photoGroup h3{margin:0 0 .4rem;font-size:1.05rem;color:var(--accent)}.photoGroup dl{margin:.25rem 0;grid-template-columns:minmax(105px,1fr) 2.2fr}.photoGroup dd{white-space:pre-wrap}.photoGroup dt{font-size:.9rem}@media(max-width:480px){.photoGroup dl{grid-template-columns:1fr}}';document.head.append(filterStyle);
const researchStyle=element('style');researchStyle.textContent='.photoStage{position:relative;width:max-content;line-height:0}.photoStage.marking{touch-action:none;cursor:crosshair}.photoStage img{user-select:none;-webkit-user-drag:none}.regionBox{position:absolute;border:2px solid #d9a642;box-shadow:0 0 0 1px #402b0e;pointer-events:none;line-height:1.15}.regionBox.draft{border-color:#fff;box-shadow:0 0 0 2px #a86b19}.regionBox span{position:absolute;left:0;top:0;font:12px system-ui;background:#fff4cf;color:#302a21;padding:2px 4px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.researchNav{display:flex;gap:.5rem;flex-wrap:wrap;margin:.7rem 0}.researchNav button{font-size:.9rem}.researchSummary{display:flex;gap:.5rem;flex-wrap:wrap;margin:.8rem 0}.researchSummary button{font-size:.85rem}.researchSummary button[aria-pressed=true]{background:#705235;color:#fff}#personChoiceList{max-height:12rem;overflow:auto;display:grid;gap:.25rem}#personChoiceList button{text-align:left}#annotation label{margin:.5rem 0}#annotation input{max-width:100%}#notes article p{margin:.3rem 0}#notes article small{color:#74634f}.photoGroup a{color:#705235}';document.head.append(researchStyle);
const extraStyle=element('style');extraStyle.textContent=`.card:has(>img[data-state="loading"]),.card:has(>img[data-state="failed"]),.photoStage:has(img[data-state="loading"]),.photoStage:has(img[data-state="failed"]){position:relative}.card>img[data-state="loading"],.card>img[data-state="failed"],.photoStage img[data-state="loading"],.photoStage img[data-state="failed"]{visibility:hidden}.photoStage img[data-state="loading"],.photoStage img[data-state="failed"]{width:min(300px,75vw);height:220px}.card:has(>img[data-state="loading"])::before,.photoStage:has(img[data-state="loading"])::before{content:"";position:absolute;top:3rem;left:calc(50% - 14px);width:22px;height:22px;border:3px solid #c9b99c;border-top-color:#705235;border-radius:50%;animation:archiveSpin .9s linear infinite;z-index:1}.card:has(>img[data-state="failed"])::before,.photoStage:has(img[data-state="failed"])::before{content:"Preview unavailable";position:absolute;top:3rem;left:0;width:100%;text-align:center;line-height:1.4;color:#705235}@keyframes archiveSpin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.card::before,.photoStage::before{animation:none!important}}#proposalDialog{width:min(94vw,850px)}#proposalDialog form{display:block}#proposalDialog label{margin:.8rem 0}#proposalDialog textarea{min-height:2.5rem}#proposalDialog .currentValue{font-size:.85rem;color:#74634f;white-space:pre-wrap}#proposalDialog .proposalSuggestion{font-size:.9rem;color:#705235;white-space:pre-wrap}.proposalChanges{white-space:pre-wrap;margin:.4rem 0}.regionBox{box-sizing:border-box}`;document.head.append(extraStyle);
const detailStyle=element('style');detailStyle.textContent=`
.photoPeople{list-style:none;margin:0;padding:0;display:grid;gap:.3rem}
.photoPeople li{display:flex;flex-wrap:wrap;align-items:baseline;gap:.4rem}
.photoBrowseLink{display:inline;padding:.15rem 0;min-height:0;background:transparent;border:0;border-radius:0;color:var(--accent);text-decoration:underline;text-underline-offset:.16em;text-align:left;font:inherit;cursor:pointer}
.photoBrowseLink:hover{color:var(--ink)}
.photoPortraitPreview{margin:.5rem 0}
.photoPortraitPreview canvas{width:min(120px,100%);height:auto;display:block;border-radius:.35rem}
.photoPersonName{padding:0;border:0;background:none;color:var(--accent);text-decoration:underline;font:inherit;text-align:left;cursor:pointer}
.photoPeople .photoBrowseLink{font-size:.82rem;margin-left:.35rem}
.photoActions{margin:1.25rem 0 .5rem}
.photoActions button{background:var(--accent);color:white;border-color:var(--accent)}
.photoResearch{padding:.7rem .85rem;margin:.75rem 0;font-size:.92rem}
.photoResearch>summary{font-weight:600;color:var(--accent)}
.photoGroup dd{overflow-wrap:anywhere;min-width:0}
.photoGroup p{white-space:pre-wrap}
.imageZoom .regionControl{font-size:.85rem}
#annotation:not([hidden]){border-top:1px solid var(--line);padding-top:.7rem}
`;document.head.append(detailStyle);

const collectionNav=element('nav');collectionNav.className='researchSummary';collectionNav.setAttribute('aria-label','Photo collections');$('count').after(collectionNav);let selectedCollection=new URLSearchParams(location.search).get('collection')||'all';if(!photoCollections.some(([id])=>id===selectedCollection))selectedCollection='all';
function renderCollections(){collectionNav.replaceChildren();for(const [id,label] of photoCollections){const count=id==='all'?records.length:records.filter(r=>photoCollection(fields(r))===id).length;const b=element('button',label+(id==='hillman-kauppila'?' (provisional)':'')+' · '+count.toLocaleString());b.type='button';b.setAttribute('aria-pressed',String(selectedCollection===id));b.onclick=()=>{selectedCollection=id;const url=new URL(location.href);if(id==='all')url.searchParams.delete('collection');else url.searchParams.set('collection',id);history.replaceState(null,'',url.href);for(const [key] of defs)$(key).value='';$('search').value='';personQuery=null;queueMode='all';populateIndividuals();filter();};collectionNav.append(b);}}
const controls=element('div');controls.id='archiveFilters';controls.hidden=true;
for(const [id,label] of defs){const l=element('label',label),sel=element('select');sel.id=id;l.append(sel);controls.append(l);sel.addEventListener('change',()=>{if(id==='familyFilter')populateIndividuals();filter();});}
const reset=element('button','Clear filters');reset.type='button';reset.onclick=()=>{for(const [id] of defs)$(id).value='';$('search').value='';queueMode='all';personQuery=null;populateIndividuals();filter();};controls.append(reset);$('search').closest('.toolbar').after(controls);const queue=element('div');queue.className='researchSummary';queue.hidden=true;controls.after(queue);let queueMode='all';
function populateIndividuals(){const sel=$('personFilter'),old=sel.value,f=$('familyFilter').value;sel.replaceChildren(new Option('All individuals',''),new Option(missingFacetLabels.personFilter,MISSING_FACET));const keys=eligiblePeople(f).sort((a,b)=>personLabels.get(a).localeCompare(personLabels.get(b),undefined,{sensitivity:'base'}));for(const k of keys)sel.add(new Option(personLabels.get(k),k));if(old===MISSING_FACET||keys.includes(old))sel.value=old;}
function populateFilters(){controls.hidden=false;for(const [id,label,extract] of defs){if(id==='personFilter')continue;const sel=$(id),old=sel.value;sel.replaceChildren(new Option(id==='familyFilter'?'All family names':id==='keywordFilter'?'All keywords':'All '+label.toLowerCase(),''));let values;if(extract){values=[...new Set(records.flatMap(extract))].sort((a,b)=>(id==='familyFilter'?familyLabels.get(a):id==='keywordFilter'?keywordLabels.get(a):a).localeCompare(id==='familyFilter'?familyLabels.get(b):id==='keywordFilter'?keywordLabels.get(b):b,undefined,{sensitivity:'base'}));}else{const ds=new Set();for(const r of records){const b=bounds(r);if(b)for(let d=Math.floor(Math.max(1700,b[0])/10)*10;d<=Math.min(2100,b[1]);d+=10)ds.add(d);}values=[...ds].sort((a,b)=>a-b).map(String);}for(const v of values)sel.add(new Option(id==='familyFilter'?familyLabels.get(v):id==='keywordFilter'?keywordLabels.get(v)+' ('+keywordCounts.get(v)+')':id==='decadeFilter'?v+'s':v,v));sel.add(new Option(missingFacetLabels[id],id==='decadeFilter'?'unknown':MISSING_FACET),1);if([...sel.options].some(o=>o.value===old))sel.value=old;}populateIndividuals();}
function viewer(r,body){const dialog=$('detail');dialog.style.removeProperty('--detail-width');const img=photoImage(r,true);if(!img){body.append(element('p','Thumbnail pending'));return;}const bar=element('div');bar.className='imageZoom';const viewport=element('div');viewport.className='imageViewport';const readout=element('span');readout.textContent='Loading preview…';let zoom=1,fit=true;
function fitRatio(){return Math.min(1,Math.max(1,window.innerWidth*.92-64)/img.naturalWidth,Math.max(1,window.innerHeight*.72)/img.naturalHeight);}
function size(){if(current!==r||!img.naturalWidth)return;const ratio=fit?fitRatio():zoom;const w=Math.max(1,Math.round(img.naturalWidth*ratio)),h=Math.max(1,Math.round(img.naturalHeight*ratio));dialog.style.setProperty('--detail-width',Math.max(560,w+64)+'px');img.style.width=w+'px';img.style.height=h+'px';viewport.style.width=w+'px';viewport.style.height=h+'px';readout.textContent=Math.round(ratio*100)+'% · '+img.naturalWidth+' × '+img.naturalHeight+' preview pixels';}
function btn(label,action){const b=element('button',label);b.type='button';b.onclick=()=>{if(img.naturalWidth)action();};bar.append(b);}
btn('Fit',()=>{fit=true;size()});btn('100%',()=>{fit=false;zoom=1;size()});for(const [label,m] of [['−',.8],['+',1.25]])btn(label,()=>{zoom=Math.max(.1,Math.min(8,(fit?fitRatio():zoom)*m));fit=false;size()});bar.append(readout);body.append(bar,viewport);const stage=element('div');stage.className='photoStage';stage.append(img);viewport.append(stage);activeStage=stage;wireRegion(stage,img,r,bar);img.addEventListener('load',size);img.addEventListener('error',()=>{readout.textContent='Preview unavailable';});const stateObserver=new MutationObserver(()=>{if(img.dataset.state==='failed')readout.textContent='Preview unavailable';});stateObserver.observe(img,{attributes:true,attributeFilter:['data-state']});viewerAbort.signal.addEventListener('abort',()=>stateObserver.disconnect(),{once:true});if(img.complete)size();requestAnimationFrame(size);viewport.addEventListener('dblclick',()=>{if(!markMode){fit=!fit;zoom=1;size()}});window.addEventListener('resize',size,{signal:viewerAbort.signal});}
let viewerAbort=new AbortController();
function validRegion(v){return v&&['x','y','width','height'].every(k=>Number.isFinite(v[k]))&&v.x>=0&&v.y>=0&&v.width>0&&v.height>0&&v.x+v.width<=1.001&&v.y+v.height<=1.001;}
function drawRegions(){if(!activeStage)return;activeStage.querySelectorAll('.regionBox').forEach(n=>n.remove());function box(v,label,draft=false){if(!validRegion(v))return;const b=element('div');b.className='regionBox'+(draft?' draft':'');Object.assign(b.style,{left:v.x*100+'%',top:v.y*100+'%',width:v.width*100+'%',height:v.height*100+'%'});if(label)b.append(element('span',label));activeStage.append(b);}if(!$('annotation').hidden)for(const n of noteRows)if(n.status!=='rejected')box(n.region,n.proposed_changes?.person_name||n.annotation_type);if(draftRegion)box(draftRegion,'New region',true);}
function wireRegion(stage,img,r,bar){const mark=element('button','Mark region'),clear=element('button','Clear mark');mark.type=clear.type='button';mark.className=clear.className='regionControl';mark.hidden=clear.hidden=true;mark.onclick=()=>{if(!img.naturalWidth)return;markMode=!markMode;stage.classList.toggle('marking',markMode);mark.textContent=markMode?'Cancel marking':'Mark region';};clear.onclick=()=>{draftRegion=null;drawRegions();$('regionStatus').textContent='Whole photograph';};bar.append(mark,clear);let start=null;
function point(e){const b=img.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))};}
function rect(a,b){return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y),coordinate_space:'normalized-preview-v1'};}
stage.addEventListener('pointerdown',e=>{if(!markMode||!img.naturalWidth||e.button!==0)return;e.preventDefault();stage.setPointerCapture(e.pointerId);start=point(e);});stage.addEventListener('pointermove',e=>{if(!start)return;draftRegion=rect(start,point(e));drawRegions();});stage.addEventListener('pointerup',e=>{if(!start)return;draftRegion=rect(start,point(e));start=null;if(draftRegion.width<.005||draftRegion.height<.005)draftRegion=null;draftRegionDigest=draftRegion?{region:draftRegion,sha:archivePreviewDigest(img.currentSrc||img.src)}:null;markMode=false;stage.classList.remove('marking');mark.textContent='Mark region';drawRegions();$('regionStatus').textContent=draftRegion?'Marked region selected':'Whole photograph';if(draftRegion)$('annotation').scrollIntoView({block:'nearest',behavior:'smooth'});});stage.addEventListener('pointercancel',()=>{start=null;draftRegion=null;drawRegions();});img.draggable=false;img.addEventListener('load',drawRegions);}
let treePrefetchScheduled=false;
function scheduleTreePrefetch(){
 if(treePrefetchScheduled||navigator.connection?.saveData||['slow-2g','2g'].includes(navigator.connection?.effectiveType))return;
 treePrefetchScheduled=true;
 const warm=()=>{void import('./data.js').then(m=>m.prefetchFamilyData()).catch(()=>{});};
 // Let the gallery paint and its initial thumbnail requests start first.
 requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>{
   if('requestIdleCallback' in window)requestIdleCallback(warm,{timeout:4000});else warm();
 },500)));
}
function personTreeLink(label,id){
 const a=element('a',label);
 const url=new URL('family-tree.html',document.baseURI);
 url.searchParams.set('person',String(id).replace(/^@|@$/g,'').toUpperCase());
 a.href=url.href;
 a.target='_blank';
 a.rel='noopener noreferrer';
 return a;
}
async function loadTreePeople(){if(!treePromise)treePromise=import('./data.js').then(m=>m.loadFamily()).then(f=>{treePeople=f.people;treePersonIndex=new Map(treePeople.map(p=>[String(p.id).replace(/^@|@$/g,'').toUpperCase(),p]));return treePeople;}).catch(e=>{treePromise=null;throw e;});return treePromise;}
let chosenPerson=null;
function resetPerson(){chosenPerson=null;$('personChoice').value='';$('personChoiceList').replaceChildren();$('personSelected').textContent='';}
async function searchTree(){const q=$('personChoice').value.trim().toLowerCase();chosenPerson=null;$('personSelected').textContent='';const list=$('personChoiceList');list.replaceChildren();if(q.length<2)return;const r=current;try{const people=await loadTreePeople();if(r!==current||$('personChoice').value.trim().toLowerCase()!==q)return;for(const p of people.filter(p=>p.name.toLowerCase().includes(q)||String(p.id).toLowerCase()===q).slice(0,15)){const b=element('button',p.name+(lifespanLabel(p)?' ('+lifespanLabel(p)+')':'')+' · '+p.id);b.type='button';b.onclick=()=>{chosenPerson=p;$('personChoice').value=p.name;$('personSelected').textContent='Selected: '+p.name+' ('+p.id+')';list.replaceChildren();};list.append(b);}}catch(e){list.append(element('p','Family tree unavailable: '+e.message));}}
function hasUnsavedContribution(){return Boolean($('note').value.trim()||draftRegion||chosenPerson||$('proposedValue').value.trim());}
function browseRelated(id,value){
 if(hasUnsavedContribution()&&!confirm('Discard unsaved information and browse related photos?'))return;
 $('detail').close();
 for(const [key] of defs)$(key).value='';
 $('search').value='';personQuery=null;queueMode='all';populateIndividuals();
 $(id).value=value;
 filter();$('gallery').scrollIntoView({block:'start',behavior:'smooth'});
}
function browseLink(label,id,value){const b=element('button',label);b.type='button';b.className='photoBrowseLink';b.onclick=()=>browseRelated(id,value);return b;}
function textDistinct(values){const seen=new Set();return values.map(v=>String(v??'').trim()).filter(v=>{if(!v||seen.has(norm(v)))return false;seen.add(norm(v));return true;});}
function showContribution(show=true){
 $('annotation').hidden=!show;
 const button=$('contributeToggle');if(button){button.setAttribute('aria-expanded',String(show));button.textContent=show?'Hide contribution form':'Add information or suggest a correction';}
 if(!show){markMode=false;if(activeStage)activeStage.classList.remove('marking');}drawRegions();
 for(const el of $('detailBody').querySelectorAll('.regionControl'))el.hidden=!show;
 if(show)$('annotation').scrollIntoView({block:'nearest',behavior:'smooth'});
}
// Use the tree's public, privacy-filtered saved portrait index. An exact
// photo ID match is required: a portrait from another photo is not a face tag.
let publicPortraitIndex;
window.addEventListener('focus',()=>{publicPortraitIndex=null;});
function getPublicPortraitIndex(){
 if(!publicPortraitIndex)publicPortraitIndex=api('/rest/v1/rpc/'+prefix+'profile_photo_index',{method:'POST',body:{},auth:false})
  .then(rows=>{if(!Array.isArray(rows))throw Error('Unexpected portrait index');return new Map(rows.map(row=>[normalizedGedcomId(row.gedcom_id),row]));})
  .catch(error=>{publicPortraitIndex=null;throw error;});
 return publicPortraitIndex;
}
function mountPhotoPersonPreview(r,section,buttons,panel){
 let selection=0;
 return async (name,id,button)=>{
  const request=++selection;
  const stillSelected=()=>request===selection&&current===r&&section.isConnected&&$('detail').open;
  const opening=button.getAttribute('aria-expanded')!=='true';
  for(const item of buttons)item.setAttribute('aria-expanded',String(item===button&&opening));
  panel.hidden=!opening;panel.replaceChildren();
  if(!opening)return;
  const status=element('p','Looking up a crop from this photo…');
  status.setAttribute('role','status');panel.append(status);
  try{
   const row=(await getPublicPortraitIndex()).get(normalizedGedcomId(id));
   if(!stillSelected())return;
   const portraitCrop=row?.photo_id===r.id?Object.fromEntries(['x','y','width','height'].map(k=>{
    const v=row['crop_'+k];return [k,v==null||v===''?NaN:Number(v)];
   })):null;
   const approvedRegions=noteRows.filter(n=>n.status==='approved'&&n.annotation_type==='person'&&
    ['identity:identify','identity:confirm','identity:correct'].includes(n.proposed_changes?.value)&&
    normalizedGedcomId(n.gedcom_id)===normalizedGedcomId(id)).map(n=>n.region)
    .filter(v=>v?.coordinate_space==='normalized-preview-v1'&&validCrop(v)&&v.preview_sha256);
   if(!approvedRegions.length&&!validCrop(portraitCrop)){status.textContent='No saved profile crop from this photo.';return;}
   const img=section.closest('dialog')?.querySelector('.imageViewport img');
   if(!img)throw Error('Preview not found');
   if(r.thumbnail_path?.startsWith('db/')&&!img.getAttribute('src')){
    const src=await requestPreview(r);if(!stillSelected())return;
    if(!src)throw Error('Preview unavailable');img.src=src;
   }
   await img.decode();
   if(!stillSelected())return;
   const digest=approvedRegions.length?await archivePreviewDigest(img.currentSrc||img.src):null;
   if(!stillSelected())return;
   const faceCrop=digest&&approvedRegions.find(region=>region.preview_sha256===digest);
   const crop=faceCrop||portraitCrop;
   if(!validCrop(crop)){status.textContent='No saved profile crop from this photo.';return;}
   const caption=name+(faceCrop?' — identification from this photo':' — saved profile crop');
   const canvas=element('canvas');
   canvas.width=240;canvas.height=300;canvas.setAttribute('role','img');
   canvas.setAttribute('aria-label',caption);
   const w=img.naturalWidth,h=img.naturalHeight;
   canvas.getContext('2d').drawImage(img,crop.x*w,crop.y*h,crop.width*w,crop.height*h,0,0,240,300);
   status.textContent=caption;
   panel.append(canvas);
  }catch{if(stillSelected())status.textContent='Saved portrait preview unavailable.';}
 };
}
function metadata(r,body){
 const f=fields(r),groups=[];
 function group(title){const sec=element('section'),dl=element('dl');sec.className='photoGroup';sec.append(element('h3',title),dl);groups.push({sec,dl});return dl;}
 function row(dl,label,v){if(!present(v))return;dl.append(element('dt',label),element('dd',String(v)));}
 function nodes(dl,label,items){if(!items.length)return;const dd=element('dd');items.forEach((v,i)=>{if(i)dd.append(document.createTextNode(' · '));dd.append(v);});dl.append(element('dt',label),dd);}
 const ppl=group('People'),list=catalogPeople.get(r)||[],lifeLinks=[];
 if(list.length){const dd=element('dd'),ul=element('ul'),panel=element('div'),buttons=[];ul.className='photoPeople';panel.className='photoPortraitPreview';panel.id='photoPersonPortrait';panel.hidden=true;const previewPerson=mountPhotoPersonPreview(r,ppl,buttons,panel);for(const x of list){const li=element('li');if(/^I\d+$/i.test(x.key)){const link=element('button',x.label,'photoPersonName');link.type='button';link.setAttribute('aria-controls',panel.id);link.setAttribute('aria-expanded','false');link.onclick=()=>previewPerson(x.label,x.key,link);buttons.push(link);li.append(link);
 const profile=personTreeLink('Tree profile',x.key);profile.setAttribute('aria-label','Open tree profile for '+x.label);li.append(profile);
 if(editor&&currentPrivatePhotoSession().valid()&&r.published===true&&r.thumbnail_path){const crop=element('a','Crop profile photo');crop.href='family-tree.html?'+new URLSearchParams({person:x.key,portraitPhoto:r.id});crop.target='_blank';crop.rel='noopener';crop.setAttribute('aria-label','Crop profile photo for '+x.label);li.append(crop);}
 lifeLinks.push({key:x.key,link,label:x.label});}else li.append(document.createTextNode(x.label+(x.birthYear?' (b. '+x.birthYear+')':'')));
 if(!familyReferenceTags.has(norm(x.label))&&x.label.includes(' ')&&(frequency.get(x.key)||0)>1)li.append(browseLink('More photos','personFilter',x.key));ul.append(li);}
 dd.append(ul,panel);ppl.append(element('dt','Recorded names'),dd);}
 if(editor&&currentPrivatePhotoSession().valid()){
  const tag=element('button','Tag a person');tag.type='button';
  tag.onclick=()=>{
   if(current!==r||!currentPrivatePhotoSession().valid())return;
   if(!$('note').value.trim()&&!$('proposedValue').value.trim()&&!chosenPerson){
    $('kind').value='person';$('identityAction').value='identify';updateAnnotationFields();
   }
   showContribution(true);
   ($('personFields').hidden||$('personSearchFields').hidden?$('kind'):$('personChoice')).focus();
  };
  nodes(ppl,'Add identification',[tag]);
 }
 const lr=lightroomRegions.get(r.id);if(lr){row(ppl,'Lightroom face regions',lr.region_count);row(ppl,'Recorded face labels',lr.selected_labels?.join('; '));if(Number(lr.unselected_count)>0)row(ppl,'Regions without selected labels',lr.unselected_count);}
 const pstate=peopleReviewState(f,list.length,annotationIndex.get(r.id)||[]);
 const estimated=Number(f['People count (prior estimate)']);if(Number.isFinite(estimated)&&estimated>list.length&&estimated>0)row(ppl,'People not yet named','Possibly '+(estimated-list.length));
 if(!ppl.children.length&&pstate.unnamed)row(ppl,'Identification','No names recorded');
 const time=group('Date'),dating=dateInfo(r),original=String(f['Current folder era label']||'').trim().replace(/\s*\(folder label only\)\s*$/i,'');
 row(time,'Catalog date',original);
 const historical=dating.source==='Proposed date'||dating.source==='Confirmed historical date';
 if(historical)row(time,dating.source==='Proposed date'?'Proposed date':'Confirmed date',dating.label);
 else if(!original)row(time,'Date',dating.label||'Unknown');
 if(lifeLinks.length)loadTreePeople().then(()=>{if(current!==r)return;const linked=[];for(const x of lifeLinks){const p=treePersonIndex.get(x.key.toUpperCase());if(!p)continue;linked.push(p);const life=lifespanLabel(p);if(life)x.link.textContent=x.label+' ('+life+')';}
 if(dating.bounds&&dating.source==='Proposed date'&&/visual dating/i.test(f['Proposed era']||'')){const result=lifespanDateIntersection(dating.bounds,linked);if(result.narrowed)row(time,'If recorded names are correct',result.range[0]===result.range[1]?String(result.range[0]):result.range.join('–'));}
 }).catch(()=>{});
 const loc=group('Location'),info=locationInfo(r);nodes(loc,'Recorded or proposed',info.places.map(v=>browseLink(v,'locationFilter',v)));
 const notes=group('Description');const caption=String(f['Existing LR caption']||'').trim();row(notes,'Caption',caption);
 const inscription=String(inscriptionFor(r)).trim();
 const inscriptionSection=group('Inscriptions');if(inscription&&norm(inscription)!==norm(caption))row(inscriptionSection,'Recorded text',inscription);
 const clues=group('Historical Clues'),clueText=historicalClues(f['Date/location rationale']);
 for(const clue of textDistinct([clueText,...info.notes]).filter(v=>norm(v)!==norm(caption)&&norm(v)!==norm(inscription)&&!info.places.some(p=>norm(p)===norm(v))))row(clues,'Evidence',clue);
 const raw=split(f['Existing LR keywords']);
 const sourceNotes=textDistinct(raw.filter(t=>!descriptiveKeyword(t,r)&&(!personKeyword(t)||sourceNames(t).length)&&!isFarmTag(t)&&!sourcePlaces(t).length&&!photographerKeywords(t).length&&!plainPersonTag(t)&&!/^z[_\s-]*unknown\b/i.test(t)&&!/^[-\d\s\/.]+["\\]*$/.test(t))).filter(t=>norm(t)!==norm(caption)&&norm(t)!==norm(inscription)&&!norm(caption).includes(norm(t))&&!norm(inscription).includes(norm(t)));
 if(sourceNotes.length)row(inscriptionSection,'Other recorded notes',sourceNotes.join('; '));
 const keywords=group('Keywords');const entries=keywordEntries(r);nodes(keywords,'Subjects',entries.filter(v=>!/^Photographer - /i.test(v)).map(v=>browseLink(v,'keywordFilter',keywordKey(v))));nodes(keywords,'Photographer',entries.filter(v=>/^Photographer - /i.test(v)).map(v=>browseLink(v,'keywordFilter',keywordKey(v))));
 const data=group('File Information');row(data,'Collection',photoCollections.find(([id])=>id===photoCollection(f))?.[1]+(photoCollection(f)==='hillman-kauppila'&&!f.Collection?' (provisional)':''));row(data,'Path',archivePath(f['Current folder (relative)'],f.Filename||r.title));row(data,'Dimensions',f.Dimensions);
 for(const {sec,dl} of groups)if(dl.children.length)body.append(sec);
 if(editor){const details=element('details');details.className='photoResearch';details.append(element('summary','Original catalog information'));const dl=element('dl');row(dl,'Original keywords',originalFields(r)['Existing LR keywords']);row(dl,'Estimated people count',f['People count (prior estimate)']);row(dl,'Original file size',f['Original file size']||f['File size']);row(dl,'Catalog rating',f['LR rating']);row(dl,'Original dating notes',f['Date/location rationale']);if(dl.children.length){details.append(dl);body.append(details);}}
}

async function loadAnnotationIndex(){const next=new Map();try{for(let offset=0;;offset+=200){const batch=await api('/rest/v1/'+prefix+'photo_annotations?select=id,photo_id,gedcom_id,status,annotation_type,author_id,proposed_changes,reviewed_at,created_at&order=id&limit=200&offset='+offset);for(const n of batch){if(!next.has(n.photo_id))next.set(n.photo_id,[]);next.get(n.photo_id).push(n);}if(batch.length<200)break;}annotationIndex=next;}catch(e){$('status').textContent+=' Research note index unavailable: '+e.message;}}
function queueMatch(r,mode){
 const f=fields(r),notes=annotationIndex.get(r.id)||[],p=peopleReviewState(f,(catalogPeople.get(r)||[]).length,notes);
 switch(mode){
 case 'suggestions':return ['Caption edit suggested','Keywords to add','Keywords to remove','Proposed folder','Proposed era','Proposed location keyword','Lightroom changes (proposed only)'].some(k=>present(f[k])&&!/^(?:none|no changes?|none proposed|no change recommended|not applicable|n\/a)\.?$/i.test(String(f[k]).trim()));
 case 'missing':return !r.thumbnail_path;
 case 'review':return notes.some(n=>n.status==='proposed'||n.status==='needs_review');
 case 'people':return p.unnamed;
 case 'partial_people':return p.partial;
 case 'people_count':return p.countUnreviewed;
 case 'identity_pending':return p.pending;
 case 'people_reviewed':return p.reviewed;
 case 'date':return !bounds(r);
 case 'location':return !locations(r).length;
 case 'conflict':return p.conflict;
 default:return true;
 }
}
function renderQueue(){queue.hidden=false;queue.replaceChildren();for(const [id,label] of [['all','All photos'],['missing','Missing previews'],['people','People without names'],['partial_people','Potentially unnamed people'],['people_count','People count not reviewed'],['date','Undated'],['location','No proposed location'],['conflict','Identity conflicts'],['review','Research notes to review'],...(editor?[['identity_pending','Identifications awaiting review'],['people_reviewed','People review complete'],['suggestions','Metadata suggestions']]:[])]){const count=records.filter(r=>matchesSearchFilters(r)&&queueMatch(r,id)).length;const b=element('button',label+' · '+count.toLocaleString());b.type='button';b.setAttribute('aria-pressed',String(queueMode===id));b.onclick=()=>{queueMode=id;filter();};queue.append(b);}if(personQuery){const b=element('button','Clear family-tree selection');b.onclick=()=>{personQuery=null;filter();};queue.append(b);}}
function matchesSearchFilters(r,skip=''){if(selectedCollection!=='all'&&photoCollection(fields(r))!==selectedCollection)return false;const q=$('search').value.trim().toLowerCase();if(![name(r),dates(r),editor?r.source_catalog_id:'',JSON.stringify(fields(r))].some(v=>String(v||'').toLowerCase().includes(q)))return false;if(personQuery){const k=personQuery.replace(/^@|@$/g,'').toUpperCase();if(!(catalogPeople.get(r)||[]).some(x=>x.key===k))return false;}for(const [id,,extract] of defs){if(id===skip||(skip==='familyFilter'&&id==='personFilter'))continue;const v=$(id).value;if(!v)continue;if(extract){if(!matchesFacet(extract(r),v))return false;}else{const b=bounds(r);if(v==='unknown'?!!b:!b||b[0]>Number(v)+9||b[1]<Number(v))return false;}}return true;}
function refreshFacetCounts(){for(const [id,label,extract] of defs){const sel=$(id),counts=new Map();let total=0;const family=$('familyFilter').value;for(const r of records){if(!matchesSearchFilters(r,id)||!queueMatch(r,queueMode))continue;total++;let keys;if(extract)keys=facetKeys(extract(r));else{const b=bounds(r);keys=[];if(b){for(let d=Math.floor(b[0]/10)*10;d<=b[1];d+=10)keys.push(String(d));}else keys.push('unknown');}for(const k of new Set(keys)){if(id==='personFilter'&&k!==MISSING_FACET&&!personInFamily(personFamilies.get(k),family))continue;counts.set(k,(counts.get(k)||0)+1);}}for(const o of sel.options){const v=o.value;const title=!v?(id==='familyFilter'?'All family names':id==='keywordFilter'?'All keywords':id==='personFilter'?'All individuals':'All '+label.toLowerCase()):v===MISSING_FACET?missingFacetLabels[id]:id==='familyFilter'?familyLabels.get(v):id==='personFilter'?personLabels.get(v):id==='keywordFilter'?keywordLabels.get(v):id==='decadeFilter'?(v==='unknown'?'Undated':v+'s'):v;o.textContent=title+' ('+(v?counts.get(v)||0:total).toLocaleString()+')';}}}
function filter(){renderCollections();refreshFacetCounts();renderQueue();shown=records.filter(r=>matchesSearchFilters(r)&&queueMatch(r,queueMode));shown.sort((a,b)=>Number(Boolean(b.thumbnail_path))-Number(Boolean(a.thumbnail_path)));page=0;render();}
function render(){previewObserver?.disconnect();$('gallery').replaceChildren();for(const r of shown.slice(page*pageSize,(page+1)*pageSize)){const b=element('button');b.className='card';const img=photoImage(r);if(img)b.append(img);else{const placeholder=element('div','Thumbnail pending');placeholder.className='noimage';b.append(placeholder);}const info=element('div');info.className='cardInfo';{const names=cardPeople(r);if(names.length){const all=catalogPeople.get(r)||[];const n=element('span',names.map(x=>x.label).join('; ')+(all.length>5?' +'+(all.length-5)+' more':''));n.className='cardNames';n.title='People recorded for this photograph';info.append(n);}const loc=locations(r).join('; '),date=era(r);for(const v of [date,loc])if(v){const t=element('span',v);t.className='cardMeta';info.append(t);}const file=element('span',name(r));file.className='cardFile';info.append(file);}b.append(info);b.addEventListener('click',()=>detail(r));$('gallery').append(b);}$('page').textContent=shown.length?((page*pageSize+1)+'–'+Math.min((page+1)*pageSize,shown.length)+' of '+shown.length):'0 results';$('prev').disabled=page===0;$('next').disabled=(page+1)*pageSize>=shown.length;}
async function detail(r){current=r;viewerAbort.abort();viewerAbort=new AbortController();draftRegion=null;markMode=false;activeStage=null;noteRows=[];resetPerson();$('regionStatus').textContent='Whole photograph';$('proposedValue').value='';$('kind').value='general';$('identityAction').value='identify';populateIdentityPrior(r);updateAnnotationFields();$('detailTitle').textContent='Photograph';$('annotation').hidden=true;const body=$('detailBody');body.replaceChildren();const nav=element('div');nav.className='researchNav';const i=shown.indexOf(r);for(const [label,n] of [['Previous photo',i-1],['Next photo',i+1]]){const b=element('button',label);b.type='button';b.disabled=n<0||n>=shown.length;b.onclick=()=>{if(($('note').value.trim()||draftRegion||chosenPerson||$('proposedValue').value.trim())&&!confirm('Discard unsaved research note?'))return;detail(shown[n]);};nav.append(b);}body.append(nav);viewer(r,body);metadata(r,body);const actions=element('div');actions.className='photoActions';const contribute=element('button','Add information or suggest a correction');contribute.id='contributeToggle';contribute.type='button';contribute.setAttribute('aria-controls','annotation');contribute.setAttribute('aria-expanded','false');contribute.onclick=()=>showContribution($('annotation').hidden);actions.append(contribute);body.append(actions);
if(session){const research=element('details');research.className='photoResearch';research.append(element('summary','Research tools'));const nav=element('div');nav.className='researchNav';const edit=element('button','Propose metadata changes');edit.type='button';edit.onclick=()=>openProposal(r);nav.append(edit);const identify=element('button','Identify / correct people');identify.type='button';identify.onclick=()=>{$('kind').value='person';updateAnnotationFields();showContribution();};nav.append(identify);if(editor){const completed=element('button');completed.type='button';completed.id='peopleReviewButton';completed.onclick=()=>togglePeopleReview(r,completed);nav.append(completed);}research.append(nav);body.append(research);updatePeopleReviewButton(r);}$('visitorNameFields').hidden=editor;$('annotationHeading').textContent='Add information or suggest a correction';$('note').value='';$('saveStatus').textContent='';$('notes').replaceChildren();if(!$('detail').open)$('detail').showModal();await loadNotes(r);}

async function loadNotes(r){try{let rows=editor?await api('/rest/v1/'+prefix+'photo_annotations?photo_id=eq.'+r.id+'&order=created_at.desc'):await api('/rest/v1/rpc/'+prefix+'public_notes',{method:'POST',body:{p_photo_id:r.id},auth:false});if(session&&!editor){const own=await api('/rest/v1/'+prefix+'photo_annotations?photo_id=eq.'+r.id+'&order=created_at.desc');rows=[...own,...rows.filter(n=>!own.some(x=>x.id===n.id))].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));}if(current!==r)return;noteRows=rows;const priorIndex=annotationIndex.get(r.id)||[];if(editor){annotationIndex.set(r.id,rows);effectiveFieldCache.delete(r.id);}else{annotationIndex.set(r.id,priorIndex.map(n=>({...n,...(rows.find(x=>x.id===n.id)||{}),proposed_changes:n.proposed_changes||rows.find(x=>x.id===n.id)?.proposed_changes})).concat(rows.filter(n=>!priorIndex.some(x=>x.id===n.id))));}renderQueue();drawRegions();updatePeopleReviewButton(r);const publishedNotes=rows.filter(n=>n.status==='approved'&&!n.proposed_changes?.fields&&n.proposed_changes?.value!==REVIEW_COMPLETE&&String(n.note||'').trim()&&!/^Proposed metadata changes$|^People identification review completed/i.test(n.note));$('notes').replaceChildren();if(publishedNotes.length){const section=element('section');section.className='photoGroup';section.append(element('h3','Contributed information'));for(const n of publishedNotes){const p=element('p',n.note);section.append(p);} $('notes').append(section);}const researchNotes=element('details');researchNotes.className='photoResearch';researchNotes.append(element('summary','Research notes ('+rows.length+')'));if(editor||session) $('notes').append(researchNotes);else if(rows.some(n=>!publishedNotes.includes(n)&&n.status==='approved')) $('notes').append(researchNotes);researchNotes.append(...(rows.length?[]:[element('p','No research notes yet.')]),...rows.map(n=>{const a=element('article');a.append(element('strong',n.annotation_type+' · '+n.status),element('p',n.note));if(n.proposed_changes?.person_name){const p=element('p');if(n.gedcom_id){const l=personTreeLink(n.proposed_changes.person_name,n.gedcom_id);p.append(l);}else p.textContent=n.proposed_changes.person_name;a.append(p);}if(n.proposed_changes?.value)a.append(element('p',actionLabel(n.proposed_changes.value)));if(session&&n.proposed_changes?.fields){for(const [k,v] of Object.entries(n.proposed_changes.fields)){const f=fields(r),actual=v.field==='Inscription'?inscriptionFor(r):Object.hasOwn(f,v.field)?f[v.field]:undefined;const currentValue=actual===undefined?v.before:String(actual??'');const stale=actual!==undefined&&String(v.before??'').trim()!==String(currentValue??'').trim();const p=element('p',k+'\nCurrent: '+(currentValue||'—')+'\nProposed: '+(v.after||'—')+(stale?'\nAt submission: '+(v.before||'—'):''));p.className='proposalChanges';a.append(p);if(editor){const controls=element('div');controls.className='researchNav';const itemStatus=proposalFieldStatus(n,k);controls.append(element('small',itemStatus));for(const [label,status] of [['Approve','approved'],['Veto','rejected'],['Return to review','needs_review']]){if(itemStatus===status||(status==='needs_review'&&itemStatus==='proposed'))continue;const b=element('button',label);b.type='button';b.onclick=async()=>{for(const child of controls.querySelectorAll('button'))child.disabled=true;try{const ok=await api('/rest/v1/rpc/'+prefix+'review_field',{method:'POST',body:{p_note_id:n.id,p_field_key:k,p_status:status}});if(!ok)throw Error('Proposal not found');if(current===r){effectiveFieldCache.delete(r.id);await loadNotes(r);buildPeopleIndex();buildKeywordIndex();populateFilters();filter();await detail(r);const section=$('notes').querySelector('details');if(section)section.open=true;}}catch(e){alert('Unable to review item: '+e.message);}finally{for(const child of controls.querySelectorAll('button'))child.disabled=false;}};controls.append(b);}a.append(controls);}}}a.append(element('small',(n.proposed_changes?.visitor_name?'By '+n.proposed_changes.visitor_name+' · ':'')+(validRegion(n.region)?'Marked region · ':'Whole photograph · ')+new Date(n.created_at).toLocaleDateString()));if(editor&&!n.proposed_changes?.fields){const controls=element('div');controls.className='researchNav';for(const [label,status] of [['Approve','approved'],['Veto','rejected'],['Return to review','needs_review']]){if(n.status===status)continue;const b=element('button',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{const ok=await api('/rest/v1/rpc/'+prefix+'review_note',{method:'POST',body:{p_note_id:n.id,p_status:status}});if(!ok)throw Error('Note not found');if(current===r){await loadNotes(r);effectiveFieldCache.delete(r.id);buildPeopleIndex();buildKeywordIndex();populateFilters();filter();await detail(r);}}catch(e){$('saveStatus').textContent=e.message;alert('Unable to review note: '+e.message);}finally{b.disabled=false;}};controls.append(b);}a.append(controls);}return a;}));}catch(e){$('notes').replaceChildren();if(editor)$('notes').append(element('p','Unable to load research notes: '+e.message));}}
$('search').addEventListener('input',filter);$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};$('close').onclick=()=>$('detail').close();$('detail').addEventListener('close',()=>{if(!$('detail').open){viewerAbort.abort();markMode=false;}});
$('loginForm').onsubmit=async e=>{e.preventDefault();if(!$('password').value){$('magic').click();return}try{saveSession(await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email:$('email').value,password:$('password').value},auth:false}));$('password').value='';if(!wantsTree||!returnToTree())await load()}catch(e){$('authStatus').textContent=e.message}};
$('magic').onclick=async()=>{if(!$('email').reportValidity())return;try{await api('/auth/v1/otp?redirect_to='+encodeURIComponent(location.origin+location.pathname),{method:'POST',body:{email:$('email').value,create_user:false},auth:false});setPendingTreeSignIn(wantsTree);$('authStatus').textContent=wantsTree?'Open the email link in this same browser to return to the tree.':'Check your email for the sign-in link.'}catch(e){$('authStatus').textContent=e.message}};
$('signout').onclick=async()=>{try{await api('/auth/v1/logout',{method:'POST'})}catch{}clearSession();$('login').hidden=false;$('signout').hidden=true;await load()};
function populateIdentityPrior(r){const sel=$('identityPrior');sel.replaceChildren(new Option('Choose recorded person',''));for(const x of catalogPeople.get(r)||[])sel.add(new Option(x.label,x.key));}
function updateAnnotationFields(){const isPerson=$('kind').value==='person',action=$('identityAction').value;$('personFields').hidden=!isPerson;$('identityPriorFields').hidden=action==='identify';$('personSearchFields').hidden=!['identify','correct'].includes(action);$('changeFields').hidden=!['date','location','inscription','damage','duplicate'].includes($('kind').value);}
$('kind').onchange=updateAnnotationFields;
$('identityAction').onchange=()=>{resetPerson();updateAnnotationFields();};
$('personChoice').addEventListener('input',searchTree);
function peopleReviewMarker(r){return (annotationIndex.get(r.id)||[]).filter(n=>n.annotation_type==='person'&&n.author_id&&n.status!=='rejected'&&n.proposed_changes?.value===REVIEW_COMPLETE).sort((a,b)=>Number(b.status==='approved')-Number(a.status==='approved'))[0];}
function updatePeopleReviewButton(r){const b=$('peopleReviewButton');if(!b||current!==r||!editor)return;b.textContent=peopleReviewMarker(r)?.status==='approved'?'Return people review to queue':'Mark people review complete';}
async function togglePeopleReview(r,button){
 if(!editor)return;
 const marker=peopleReviewMarker(r),reopen=marker?.status==='approved';
 if(!reopen&&!confirm('Mark the people review complete for this photograph? This records that you reviewed it; it does not establish that every person is named.'))return;
 button.disabled=true;
 try{
  let id=marker?.id;
  if(!id){id=crypto.randomUUID();const u=await api('/auth/v1/user');await api('/rest/v1/'+prefix+'photo_annotations',{method:'POST',body:{id,photo_id:r.id,author_id:u.id,annotation_type:'person',note:'People identification review completed by a researcher.',proposed_changes:{value:REVIEW_COMPLETE},status:'proposed'}});}
  const ok=await api('/rest/v1/rpc/'+prefix+'review_note',{method:'POST',body:{p_note_id:id,p_status:reopen?'needs_review':'approved'}});
  if(!ok)throw Error('Review record was not found');
  if(current===r){await loadNotes(r);$('saveStatus').textContent=reopen?'Returned to people review.':'People review marked complete.';}
  else{await loadAnnotationIndex();renderQueue();}
 }catch(e){$('saveStatus').textContent=e.message;if(current===r)await loadNotes(r);}
 finally{button.disabled=false;}
}
$('annotation').onsubmit=async e=>{
 e.preventDefault();if(!current)return;
 const r=current,type=$('kind').value,region=draftRegion,change=$('changeFields').hidden?'':$('proposedValue').value.trim(),note=$('note').value.trim(),visitorName=$('visitorName').value.trim();
 let message=note||(change?'Proposed '+type+': '+change:''),gedcomId=null,changes=change?{value:change}:{};
 if(type==='person'){
  const prior=(catalogPeople.get(r)||[]).find(x=>x.key===$('identityPrior').value);
  const chosen=chosenPerson?{key:String(chosenPerson.id).replace(/^@|@$/g,'').toUpperCase(),label:chosenPerson.name}:null;
  const proposed=identityProposal({action:$('identityAction').value,prior,chosen,note});
  if(proposed.error){$('saveStatus').textContent=proposed.error;return;}
  message=proposed.note;gedcomId=proposed.gedcomId;changes=proposed.changes;
 }
 if(!message){$('saveStatus').textContent='Add a note or proposed value.';return;}
 const submit=$('annotation').querySelector('button[type=submit]');submit.disabled=true;
 try{
  let marked=validRegion(region)?region:null;
  if(editor&&type==='person'&&marked&&draftRegionDigest?.region===region){
   const hash=await draftRegionDigest.sha;
   if(hash)marked={...marked,preview_sha256:hash};
  }
  if(editor){const u=await api('/auth/v1/user');await api('/rest/v1/'+prefix+'photo_annotations',{method:'POST',body:{photo_id:r.id,author_id:u.id,annotation_type:type,note:message,region:marked,gedcom_id:gedcomId,proposed_changes:changes,status:'proposed'}});}
  else{await api('/rest/v1/rpc/'+prefix+'submit_visitor_note',{method:'POST',body:{p_photo_id:r.id,p_name:visitorName,p_type:type,p_note:message,p_region:marked,p_gedcom_id:gedcomId,p_changes:changes},auth:false});}
  if(current!==r){if(editor)await loadAnnotationIndex();renderQueue();return;}
  $('note').value='';$('proposedValue').value='';draftRegion=null;resetPerson();$('identityPrior').value='';$('regionStatus').textContent='Whole photograph';
  $('saveStatus').textContent=editor?'Saved for review.':'Thank you. Your note was submitted for review.';
  await loadNotes(r);
 }catch(e){$('saveStatus').textContent=e.message;}
 finally{submit.disabled=false;}
};

const accessPanel=element('section');accessPanel.id='accessPanel';accessPanel.hidden=true;$('login').after(accessPanel);
async function loadAccessPanel(){accessPanel.replaceChildren();accessPanel.hidden=!session;if(!session)return;try{const u=await api('/auth/v1/user');const admins=await api('/rest/v1/'+prefix+'archive_admins?select=user_id');const admin=admins.some(a=>a.user_id===u.id);
if(admin){const reqs=await api('/rest/v1/'+prefix+'access_requests?select=user_id,email,request_note,status,created_at&status=eq.pending&order=created_at.asc');const details=element('details');details.append(element('summary','Research access requests ('+reqs.length+')'));for(const req of reqs){const a=element('article');a.append(element('strong',req.email),element('p',req.request_note));for(const [label,decision] of [['Approve researcher access','approved'],['Reject request','rejected']]){const b=element('button',label);b.type='button';b.onclick=async()=>{if(!confirm(label+' for '+req.email+'?'))return;b.disabled=true;try{const ok=await api('/rest/v1/rpc/'+prefix+'review_access_request',{method:'POST',body:{p_user_id:req.user_id,p_decision:decision}});if(!ok)throw Error('Request already reviewed');await loadAccessPanel();}catch(e){a.append(element('p',e.message));b.disabled=false;}};a.append(b);}details.append(a);}accessPanel.append(details);return;}
if(editor){accessPanel.hidden=true;return;}const rows=await api('/rest/v1/'+prefix+'access_requests?select=status&user_id=eq.'+encodeURIComponent(u.id));if(rows.length){accessPanel.append(element('p','Research access request: '+rows[0].status));return;}
const d=element('details');d.append(element('summary','Request research access'));const f=element('form'),l=element('label','Your family connection / reason for requesting access'),t=element('textarea');t.required=true;t.maxLength=1000;t.rows=3;l.append(t);const b=element('button','Submit request'),status=element('p');b.type='submit';status.setAttribute('role','status');f.append(l,b,status);d.append(f);accessPanel.append(d);f.onsubmit=async e=>{e.preventDefault();if(!t.value.trim())return;b.disabled=true;try{await api('/rest/v1/'+prefix+'access_requests',{method:'POST',body:{request_note:t.value.trim()}});await loadAccessPanel();}catch(e){status.textContent=e.message;b.disabled=false;}};}catch(e){accessPanel.append(element('p','Access requests unavailable: '+e.message));}}

const proposalDialog=element('dialog');proposalDialog.id='proposalDialog';document.body.append(proposalDialog);
const editableFields=[['Collection','Collection',''],['People / names','Person-like tags (not verified)',''],['Caption','Existing LR caption','Caption edit suggested'],['Keywords','Existing LR keywords','Keywords to add'],['Keywords to remove','', 'Keywords to remove'],['Folder','Current folder (relative)','Proposed folder'],['Era','Current folder era label','Proposed era'],['Date from (year)','Date from (year)',''],['Date to (year)','Date to (year)',''],['Location','Historic location (proposed)','Proposed location keyword'],['Rating','LR rating',''],['Inscription','',''],['Setting / subjects','Setting / subjects (prior thumbnail finding)',''],['Restoration','Restoration type / action',''],['Damage','Damage types',''],['Duplicate / related group','Duplicate / related group','']];
// Research-only: an observer supplies ages for already recorded individuals.
// No age, identity, or date is inferred from an unreviewed catalog tag alone.
function mountAgeDating(r,inputs,note,form){
 const linked=(catalogPeople.get(r)||[]).filter(x=>/^I\d+$/i.test(x.key));
 if(!linked.length)return;
 const panel=element('details'),content=element('div');panel.append(element('summary','Narrow date using observed ages'),content);form.append(panel);
 let loaded=false;
 panel.addEventListener('toggle',async()=>{
  if(!panel.open||loaded)return;loaded=true;content.textContent='Loading recorded birth dates…';
  try{
   const persons=await loadTreePeople(),rows=[];
   content.replaceChildren(element('p','Enter an estimated age range only for someone whose identification you can confirm in this image.'));
   for(const x of linked){
    const p=persons.find(p=>String(p.id).replace(/^@|@$/g,'').toUpperCase()===x.key.toUpperCase());
    const birth=gedcomYear(p?.birth?.date,true);
    if(!birth)continue;
    const section=element('section');section.append(element('strong',x.label+' · Born '+p.birth.date));
    const ageInputs=['Minimum observed age','Maximum observed age'].map(label=>{
      const l=element('label',label),input=element('input');input.type='number';input.min='0';input.max='120';input.step='1';l.append(input);section.append(l);return input;
    });
    rows.push({person:x.label,birthYear:birth.year,min:ageInputs[0],max:ageInputs[1]});content.append(section);
   }
   if(!rows.length){content.append(element('p','No unambiguous recorded birth years for these linked people.'));return;}
   const status=element('p');status.setAttribute('role','status');const use=element('button','Use age-based date suggestion');use.type='button';content.append(use,status);
   use.onclick=()=>{
    if(!form.reportValidity())return;
    const observations=rows.filter(x=>x.min.value!==''||x.max.value!=='').map(x=>({person:x.person,birthYear:x.birthYear,minAge:x.min.value,maxAge:x.max.value}));
    const existing=dateInfo(r),candidateBounds=existing.source==='Lightroom folder era'?null:existing.bounds,result=ageDateSuggestion(observations,candidateBounds);
    if(!result.range){status.textContent=result.error||'Enter at least one observed age range.';return;}
    if(existing.source==='Confirmed historical date'){status.textContent='This date is confirmed. Record any contrary age evidence as a research note instead.';return;}
    if(candidateBounds&&result.range[0]===candidateBounds[0]&&result.range[1]===candidateBounds[1]){status.textContent='These ages do not narrow the existing date range.';return;}
    const [from,to]=result.range;
    inputs.find(x=>x.label==='Date from (year)').t.value=String(from);
    inputs.find(x=>x.label==='Date to (year)').t.value=String(to);
    const evidence='Observed ages: '+observations.map(x=>x.person+' (born '+x.birthYear+'), approximately '+x.minAge+'–'+x.maxAge).join('; ')+'. Suggested photo years: '+from+'–'+to+'.';
    if(!note.value.includes(evidence))note.value=[note.value.trim(),evidence].filter(Boolean).join('\n');
    status.textContent='Suggested '+from+'–'+to+'. Review and submit the proposed dates.';
   };
  }catch(e){content.textContent='Birth dates unavailable: '+e.message;}
 });
}

function openProposal(r){const f={...fields(r),Collection:photoCollection(fields(r))};proposalDialog.replaceChildren();const heading=element('h2','Propose metadata changes');const close=element('button','Cancel');close.type='button';close.onclick=()=>proposalDialog.close();const form=element('form');const inputs=[];proposalDialog.append(heading,close,form);const suggestions=element('details');suggestions.append(element('summary','Existing research suggestions'));let count=0;for(const k of ['People identities proposed','Proposed era','Likely date range','Date/location rationale','Historic location (proposed)','Proposed location keyword','Lightroom changes (proposed only)','Caption edit suggested','Keywords to add','Keywords to remove','Proposed folder','Restoration type / action','Duplicate review']){if(present(f[k])){suggestions.append(element('p',k+': '+f[k]));count++;}}if(!count)suggestions.append(element('p','No recorded suggestions.'));form.append(suggestions);
for(const [label,k,suggest] of editableFields){const l=element('label',label),before=k?String(f[k]||''):label==='Inscription'?String(inscriptionFor(r)):'';const t=label==='Collection'?element('select'):element('textarea');if(label==='Collection'){for(const [id,name] of photoCollections)if(id!=='all')t.add(new Option(name,id));}else{t.rows=2;t.maxLength=3000;}t.value=before;if(!editor&&k&&!Object.hasOwn(f,k))t.placeholder='Current value not available to viewers';l.append(t);if(suggest&&present(f[suggest])){const tip=element('span','Research suggestion: '+f[suggest]);tip.className='proposalSuggestion';l.append(tip);const use=element('button','Use suggestion');use.type='button';use.onclick=()=>{t.value=label==='Keywords'?[before,String(f[suggest])].filter(Boolean).join('; '):String(f[suggest]);};l.append(use);}inputs.push({label,k,before,t});form.append(l);}
const note=element('textarea');note.rows=3;note.maxLength=3000;const nl=element('label','Reason / evidence');nl.append(note);form.append(nl);mountAgeDating(r,inputs,note,form);const submit=element('button','Submit for review');submit.type='submit';const status=element('p');status.setAttribute('role','status');form.append(submit,status);form.onsubmit=async e=>{e.preventDefault();if(!session)return;const groups=proposalGroups(inputs.map(x=>({...x,after:x.t.value})));if(!groups.length){status.textContent='No changed fields.';return;}submit.disabled=true;try{const u=await api('/auth/v1/user');await api('/rest/v1/'+prefix+'photo_annotations',{method:'POST',body:groups.map(changes=>({photo_id:r.id,author_id:u.id,annotation_type:'general',note:note.value.trim()||'Proposed metadata changes',proposed_changes:{fields:changes},status:editor?'proposed':'needs_review'}))});proposalDialog.close();if(current===r)await loadNotes(r);}catch(e){status.textContent=e.message;}finally{submit.disabled=false;}};proposalDialog.showModal();}

window.lazyAcresHasUnsavedChanges=()=>hasUnsavedContribution()||Boolean($('proposalDialog')?.open)||Boolean(document.querySelector('dialog.private-photo-upload[open]'));
function openLoginFromLink() {
  if (location.hash === '#login' && !session) $('login').open = true;
}
window.addEventListener('hashchange',openLoginFromLink);
const signedInFromLink = await restore();
if (!((wantsTree || (signedInFromLink && pendingTreeSignIn())) && returnToTree())) {
  openLoginFromLink();
  await load();
}
