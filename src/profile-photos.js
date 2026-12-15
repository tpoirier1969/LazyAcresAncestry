import { ARCHIVE_SESSION_KEY, normalizeArchiveSession } from './private-family.js';
import { archivePreviewDigest } from './preview-region.js';
import { identityProposal } from './photo-research.js';
import { compactDateLabel, displayPhotoCount, linkedPhotosForPerson } from './gedcom.js';
// Archive-backed profile portraits. A user explicitly chooses the person/crop.
// Original files stay untouched; only a photo reference and normalized crop
// coordinates are persisted. Canvas crops exist in browser memory.
export const normalizedGedcomId = id => String(id||'').trim().replace(/^@|@$/g,'').toUpperCase();
export const validPortraitPhotoId = id => typeof id==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
// A source URL is provenance, not a media ID. Only resolve an exact, unique
// imported source among the published, previewable rows already tagged to this person.
export function linkedCropCandidate(sourceUrl,rows,metadata){
 const canonical=value=>{try{const url=new URL(value);return /^https?:$/.test(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}};
 const source=canonical(sourceUrl);
 if(!source||!Array.isArray(metadata))return null;
 const matches=new Set(metadata.filter(item=>item?.published===true&&canonical(item.original_metadata?.source_url)===source).map(item=>item.id));
 const eligible=rows.filter(row=>row.has_preview&&validPortraitPhotoId(row.photo_id)&&matches.has(row.photo_id));
 return eligible.length===1?eligible[0]:null;
}
export function groupPortraitTarget(record,subjectId,personById){
 const id=normalizedGedcomId(record?.gedcom_id);
 if(!id||id===normalizedGedcomId(subjectId)||!['confirmed','tentative'].includes(record?.certainty))return null;
 const person=personById(id);
 return person&&!person.privateRelative?person:null;
}
export function missingPortraitQueue(people,isDismissed){
 return people.filter(p=>p.photoCount>0&&!p.photo&&!isDismissed(p));
}
export function nextMissingPortrait(people,isDismissed,afterId){
 const eligible=new Set(missingPortraitQueue(people,isDismissed).map(p=>p.id));
 const last=people.findIndex(p=>p.id===afterId);
 return people.slice(last+1).find(p=>eligible.has(p.id))||people.find(p=>eligible.has(p.id))||null;
}
export function cropFromControls(width,height,zoom=1,px=.5,py=.5){
 const z=Math.max(1,Number(zoom)||1),a=.8;
 const w=Math.min(1,a*height/width)/z,h=Math.min(1,width/(a*height))/z;
 return {x:(1-w)*Math.max(0,Math.min(1,px)),y:(1-h)*Math.max(0,Math.min(1,py)),width:w,height:h};
}
export function validCrop(c){
 return !!c&&['x','y','width','height'].every(k=>Number.isFinite(c[k]))&&c.x>=0&&c.y>=0&&c.width>0&&c.height>0&&c.x+c.width<=1.000000001&&c.y+c.height<=1.000000001;
}
export function controlsFromCrop(w,h,c){
 const base=cropFromControls(w,h);if(!validCrop(c))return {zoom:1,px:.5,py:.5};
 return {zoom:Math.max(1,base.width/c.width),px:1-c.width>1e-8?c.x/(1-c.width):.5,py:1-c.height>1e-8?c.y/(1-c.height):.5};
}
// Lightroom image-space rectangles never enter this path. An editor mark
// must refer to the exact preview displayed, not merely the same photo ID.
export function verifiedPreviewRegion(record,digest){
 const region=record?.region;
 return typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest)&&
  region?.preview_sha256===digest&&validCrop(region)?region:null;
}
export function cropControlsForRegion(w,h,region,maxZoom=12){
 if(!Number.isFinite(w)||w<=0||!Number.isFinite(h)||h<=0||!validCrop(region))return null;
 const base=cropFromControls(w,h);
 const zoom=Math.max(1,Math.min(Math.max(1,maxZoom),base.width*.58/region.width,base.height*.54/region.height));
 const view=cropFromControls(w,h,zoom),centerX=region.x+region.width/2,centerY=region.y+region.height/2;
 const clamp=(value,limit)=>Math.min(limit,Math.max(0,value));
 return {zoom,px:1-view.width>1e-8?clamp((centerX-view.width/2)/(1-view.width),1):.5,
  py:1-view.height>1e-8?clamp((centerY-view.height/2)/(1-view.height),1):.5};
}
const fromRow=r=>({x:Number(r.crop_x),y:Number(r.crop_y),width:Number(r.crop_width),height:Number(r.crop_height)});
const sessionKey=ARCHIVE_SESSION_KEY;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b;};
function loadImage(src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Unable to display preview'));img.src=src;});}
function drawCrop(canvas,img,c,contain=false){
 const w=img.naturalWidth,h=img.naturalHeight;
 canvas.width=240;canvas.height=300;
 const ctx=canvas.getContext('2d');
 const sw=c.width*w,sh=c.height*h;
 const fit=Math.min(canvas.width/sw,canvas.height/sh);
 const dw=contain?sw*fit:canvas.width,dh=contain?sh*fit:canvas.height;
 ctx.drawImage(img,c.x*w,c.y*h,sw,sh,(canvas.width-dw)/2,(canvas.height-dh)/2,dw,dh);
}
export function createProfilePhotoController(config,{onChange=()=>{},onCountChange=()=>{},onDismissalsChange=()=>{},onDismiss=()=>{},
 canNavigateMissingPortraits=()=>false,findNextMissingPortrait=()=>null,onNextMissingPortrait=()=>{}}={}){
 const prefix=config.tablePrefix||'lazy_acres_ancestry_',base=config.supabaseUrl,key=config.supabasePublishableKey;
 const people=new Map(),profiles=new Map(),counts=new Map(),previewCache=new Map(),fallbacks=new Map(),pending=new Map();
 const dismissed = new Map();
 let dismissalEditor = false, dismissalStateReady = false, dismissalsRequest = null;
 let priorityIds=[],initPromise=null,indexPromise=null,dialog=null,dirty=false,saving=false,activeToken=0,sessionRefresh=null;
 const readSession=()=>{try{return JSON.parse(localStorage.getItem(sessionKey)||sessionStorage.getItem(sessionKey)||'null');}catch{return null;}};
 async function request(path,body,token,signal){
  if(!base||!key)throw Error('Archive is not configured.');
  const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal});
  const t=await r.text();let data;try{data=JSON.parse(t);}catch{data=t;}
  if(!r.ok)throw Error(data?.message||data?.msg||data?.error_description||'Archive request failed ('+r.status+')');
  return data;
 }
 const rpc=(name,body={},token,signal)=>request('/rest/v1/rpc/'+prefix+name,body,token,signal);
 async function session(){
  let s=readSession();if(!s?.access_token)return null;
  if(s.expires_at&&s.expires_at>Date.now()/1000+60)return s;
  if(!s.refresh_token)return null;
  if(!sessionRefresh)sessionRefresh=(async()=>{
   const run=async()=>{const latest=readSession();if(latest?.access_token&&latest.expires_at>Date.now()/1000+60)return latest;
    if(!latest?.refresh_token)return null;
    try{const next=normalizeArchiveSession(await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:latest.refresh_token},undefined,AbortSignal.timeout(8000)));
     if(!next)return null;
     if(readSession()?.refresh_token!==latest.refresh_token)return readSession();
     localStorage.setItem(sessionKey,JSON.stringify(next));sessionStorage.removeItem(sessionKey);return next;
    }catch{return null;}
   };
   return navigator.locks?.request?await navigator.locks.request(sessionKey,run):await run();
  })().finally(()=>{sessionRefresh=null;});
  return sessionRefresh;
 }
 async function editorSession(){const s=await session();if(!s)return null;try{const me=await request('/rest/v1/'+prefix+'archive_editors?select=user_id',undefined,s.access_token,AbortSignal.timeout(8000));return Array.isArray(me)&&me.length?s:null;}catch{return null;}}
 async function refreshDismissals(){
  if(dismissalsRequest)return dismissalsRequest;
  dismissalsRequest=(async()=>{
   const token=(await editorSession())?.access_token;
   let rows, editor = false;
   if(token){
    try{
     rows=await rpc('review_portrait_dismissals',{},token);
     if(!Array.isArray(rows))throw Error('Invalid dismissed portraits response');
     editor=true;
    }catch(e){console.warn('Editor portrait review unavailable; using the public queue',e);}
   }
   if(!editor)rows=await rpc('shared_portrait_dismissals');
   if(!Array.isArray(rows))throw Error('Invalid shared portrait dismissals response');
   dismissalEditor=editor;
   dismissalStateReady=true;
   dismissed.clear();
   for(const row of rows)if(people.has(row.gedcom_id))dismissed.set(row.gedcom_id,row);
   onDismissalsChange();
  })().finally(()=>{dismissalsRequest=null;});
  return dismissalsRequest;
 }
 async function changeDismissal(person, action){
  if(dismissalsRequest)await dismissalsRequest;
  const s=await editorSession();
  if(!s)throw Error('Researcher sign-in required. Sign in through the archive and retry.');
  const id=normalizedGedcomId(person.id);
  if(await rpc(action+'_portrait',{p_gedcom_id:id},s.access_token)!==true)throw Error('Portrait review was not saved');
  if(action==='dismiss')dismissed.set(id,{gedcom_id:id});
  else dismissed.delete(id);
  onDismissalsChange();
 }
 // The same authoritative gallery query drives both the button count and
 // the gallery. Share in-flight requests, not stale copies of photo metadata.
 async function photoRows(person){
  const id=normalizedGedcomId(person.id);
  if(!pending.has(id)){
   const promise=rpc('person_photo_grid',{p_gedcom_id:id}).then(rows=>{
    if(!Array.isArray(rows))throw Error('Invalid photo gallery response');
    counts.set(id,rows.length);
    person.photoCount=rows.length;
    onCountChange(person,displayPhotoCount(person,rows.length));
    return rows;
   }).finally(()=>pending.delete(id));
   pending.set(id,promise);
  }
  return pending.get(id);
 }
 async function refreshPhotoCount(person){return displayPhotoCount(person,(await photoRows(person)).length);}
 async function preview(id){
  if(previewCache.has(id))return previewCache.get(id);
  const p=rpc('get_thumbnail',{p_photo_id:id},undefined,AbortSignal.timeout(12000)).then(b64=>{if(typeof b64!=='string'||!b64.length)throw Error('No photograph preview available');return 'data:image/jpeg;base64,'+b64;}).catch(e=>{previewCache.delete(id);throw e;});
  previewCache.set(id,p);if(previewCache.size>160)previewCache.delete(previewCache.keys().next().value);return p;
 }
 async function apply(person,row){
  if(!row){person.photo=fallbacks.get(normalizedGedcomId(person.id))||null;onChange(person);return;}
  const c=fromRow(row);if(!validCrop(c))throw Error('Invalid stored crop');
  const img=await loadImage(await preview(row.photo_id)),canvas=el('canvas');drawCrop(canvas,img,c);
  if(profiles.get(normalizedGedcomId(person.id))!==row)return;
  person.photo=canvas.toDataURL('image/jpeg',.92);onChange(person);
 }
 function loadProfileIndex(){
  if(!indexPromise)indexPromise=rpc('profile_photo_index',{},undefined,AbortSignal.timeout(15000)).then(rows=>{
   for(const row of rows||[])profiles.set(row.gedcom_id,row);
  }).catch(e=>{indexPromise=null;throw e;});
  return indexPromise;
 }
 async function initialize(list){
  for(const p of list){
   const id=normalizedGedcomId(p.id);
   people.set(id,p);fallbacks.set(id,p.photo);
   p.linkedPhotoCount=linkedPhotosForPerson(p).length;
  }
  if(!initPromise)initPromise=(async()=>{
   // Counts and dismissal state must not hold up portraits already on screen.
   const totalsTask=(async()=>{try {
    const totals=await rpc('person_photo_counts',{},undefined,AbortSignal.timeout(15000));
    for(const row of totals||[]){const id=normalizedGedcomId(row.gedcom_id),p=people.get(id),count=Number(row.photo_count);counts.set(id,count);if(p)p.photoCount=count;}
    onChange({});
   }catch(e){console.warn('Archive photo counts unavailable',e);}})();
   const dismissalsTask=refreshDismissals().catch(e=>console.warn('Dismissed portraits unavailable',e));
   await loadProfileIndex();
   const waiting=new Map([...profiles].filter(([id])=>people.has(id)));
   const next=()=>{const id=priorityIds.find(id=>waiting.has(id))??waiting.keys().next().value;
    if(!id)return null;
    const row=waiting.get(id);waiting.delete(id);return [id,row];
   };
   await Promise.all(Array.from({length:Math.min(4,waiting.size)},async()=>{
    let item;
    while((item=next())){
     const [id,row]=item;
     try{await apply(people.get(id),row);}
     catch(firstError){
      // Retry transient thumbnail failures once without discarding the saved crop.
      if(profiles.get(id)!==row)continue;
      try{await apply(people.get(id),row);}catch(e){console.warn('Portrait unavailable',id,e);}
     }
    }
   }));
   await Promise.all([totalsTask,dismissalsTask]);
  })();
  return initPromise;
 }
 function installStyles(){
  if(document.getElementById('profile-picker-style'))return;
  const style=el('style');style.id='profile-picker-style';style.textContent=
  '.profile-picker{width:min(1050px,94vw);max-width:94vw;max-height:92vh;overflow:auto;color:#2b2118;background:#fbf6eb;border:1px solid #927c5f;border-radius:10px;padding:clamp(12px,2vw,25px);box-sizing:border-box;z-index:1000}.profile-picker::backdrop{background:rgba(25,18,10,.64)}.profile-picker h2{margin:0 0 .65rem;font-size:1.4rem}.profile-picker button{cursor:pointer;border:1px solid #a99373;background:#fffaf0;border-radius:6px;padding:.55rem .8rem;color:#3a2a1a;font:inherit}.profile-picker button:disabled{opacity:.55;cursor:default}.profile-picker .picker-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:.6rem;margin:.6rem 0 1rem}.profile-picker .picker-toolbar button{white-space:nowrap}.profile-picker .picker-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:.8rem}.profile-picker .picker-card{display:flex;flex-direction:column;text-align:left;gap:.3rem;padding:.45rem;min-width:0;overflow-wrap:anywhere}.profile-picker .picker-card img,.profile-picker .picker-thumb-empty{width:100%;height:130px;object-fit:contain;background:#e7dece;border-radius:3px;display:grid;place-items:center}.profile-picker .picker-source-card{color:inherit;border:1px solid #a99373;border-radius:6px;background:#fffaf0;text-decoration:none}.profile-picker .picker-source-card:hover strong,.profile-picker .picker-source-card:focus-visible strong{text-decoration:underline}.profile-picker .picker-card[aria-current=true]{outline:3px solid #6b5431}.profile-picker small{font-size:.78rem;line-height:1.35;color:#655543}.profile-picker .picker-crop-layout{display:flex;gap:1.2rem;flex-wrap:wrap;align-items:start}.profile-picker .picker-crop-image{position:relative;display:inline-block;line-height:0;max-width:100%;touch-action:none;cursor:crosshair}.profile-picker .picker-crop-image img{display:block;max-width:min(620px,100%);max-height:52vh;width:auto;height:auto;user-select:none;-webkit-user-drag:none}.profile-picker .picker-crop-box{position:absolute;border:2px solid white;box-sizing:border-box;box-shadow:0 0 0 1px #5b3e25,0 0 0 2000px rgba(0,0,0,.24);pointer-events:none}.profile-picker .picker-crop-image{overflow:hidden}.profile-picker .picker-controls{display:grid;gap:.6rem;min-width:180px;max-width:100%}.profile-picker .picker-controls label{display:grid;gap:.15rem}.profile-picker .picker-controls canvas{width:144px;height:180px;object-fit:contain;border:1px solid #a99373}.profile-picker .picker-save{background:#705235;color:white;font-weight:bold}.profile-picker p{margin:.55rem 0}.profile-picker a{color:#705235;text-decoration:underline}';
  document.head.append(style);
 }
 function closePicker(){if(saving)return;if(dirty&&!confirm('Discard the unsaved profile photo crop?'))return;dirty=false;activeToken++;dialog?.close();}
 function toolbar(person,back){const bar=el('div',null,'picker-toolbar');if(back)bar.append(button('Back to photo grid',back));bar.append(button('Close',closePicker));const link=el('a','Open photo archive');link.href='photos.html?person='+encodeURIComponent(normalizedGedcomId(person.id));link.target='_blank';link.rel='noopener';bar.append(link);return bar;}
 function title(person,label){const heading=el('h2',label+' — '+person.name);return heading;}
 function picker(){
  installStyles();
  if(!dialog){
   dialog=el('dialog',null,'profile-picker');
   dialog.addEventListener('cancel',e=>{e.preventDefault();closePicker();});
   document.body.append(dialog);
  }
  return dialog;
 }
 async function openMissingPortraits(getPeople){
  if(!canNavigateMissingPortraits()||dirty||saving)return;
  picker().setAttribute('aria-label','Missing Portraits');
  const token=++activeToken;
  const heading=el('h2','Missing Portraits'),bar=el('div',null,'picker-toolbar');
  bar.append(button('Close',closePicker));
  const status=el('p','Checking the portrait queue…');
  status.setAttribute('role','status');
  dialog.replaceChildren(heading,bar,status);
  if(!dialog.open)dialog.showModal();
  const current=()=>token===activeToken&&dialog.open&&canNavigateMissingPortraits();
  try{
   await refreshDismissals();
   if(!current())return;
   if(!getPeople().length){status.textContent='No missing portraits with linked photos.';return;}
   const label=el('label','Find a person','picker-queue-search');
   const query=el('input');query.type='search';query.autocomplete='off';
   label.append(query);
   const list=el('ul',null,'picker-queue-list');
   const render=()=>{
    if(!current())return;
    const term=query.value.trim().toLocaleLowerCase();
    const results=getPeople().filter(person=>person.name.toLocaleLowerCase().includes(term));
    list.replaceChildren(...results.map(person=>{
     const row=el('li');
     const choose=button('',()=>{
      if(!current())return;
      if(!getPeople().some(candidate=>candidate.id===person.id)){render();return;}
      onNextMissingPortrait(person);
      void open(person);
     });
     const born=compactDateLabel(person.birth?.date),died=compactDateLabel(person.death?.date);
     const dates=[born&&'b. '+born,died&&'d. '+died].filter(Boolean);
     const count=person.photoCount;
     choose.append(el('strong',person.name),el('small',[...dates,count+' linked '+(count===1?'photo':'photos')].join(' · ')));
     row.append(choose);
     return row;
    }));
    status.textContent=results.length ? results.length+(results.length===1?' person':' people') : 'No matching people.';
   };
   dialog.append(label,list);
   query.addEventListener('input',render);
   render();
  }catch(e){
   if(!current())return;
   status.textContent='Could not load the portrait list.';
   bar.append(button('Retry',()=>void openMissingPortraits(getPeople)));
  }
 }
 async function openDismissed(){
  picker().setAttribute('aria-label','Dismissed portraits');
  const token=++activeToken;dirty=false;
  const heading=el('h2','Dismissed portraits'),bar=el('div',null,'picker-toolbar');
  bar.append(button('Close',closePicker));
  dialog.replaceChildren(heading,bar,el('p','Checking for new portrait evidence…'));
  if(!dialog.open)dialog.showModal();
  try{
   await refreshDismissals();
   if(token!==activeToken||!dialog.open)return;
   const list=el('ul'),status=el('p');status.setAttribute('role','status');
   dialog.replaceChildren(heading,bar,list,status);
   if(!dismissalEditor){list.replaceWith(el('p','Sign in through the archive to review dismissed portraits.'));return;}
   if(!dismissed.size){list.replaceWith(el('p','No dismissed portraits.'));return;}
   const sorted=[...dismissed.keys()].map(id=>people.get(id)).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name));
   for(const person of sorted){
    const li=el('li'),restore=button('Return to queue',async()=>{
     restore.disabled=true;status.textContent='';
     try{
      await changeDismissal(person,'restore');
      if(token===activeToken){
       li.remove();status.textContent=person.name+' returned to the queue if still missing a portrait.';
       if(!list.children.length)list.replaceWith(el('p','No dismissed portraits.'));
      }
     }catch(e){if(token===activeToken)status.textContent=e.message;restore.disabled=false;}
    });
    restore.setAttribute('aria-label','Return '+person.name+' to the queue');
    li.append(person.name+' ',restore);list.append(li);
   }
  }catch(e){if(token===activeToken)dialog.replaceChildren(heading,bar,el('p',e.message),button('Retry',openDismissed));}
 }
 function linkedPhotoCard(photo){
  const link=el('a',null,'picker-card picker-source-card');
  link.href=photo.url;link.target='_blank';link.rel='noopener noreferrer';
  link.setAttribute('aria-label',photo.title+' — open linked photo');
  const placeholder=el('div','Preview at source','picker-thumb-empty');
  // Preview only direct raster files. A source page or PDF remains a link.
  const url=new URL(photo.url);
  if(url.protocol==='https:'&&/\.(?:jpe?g|png|webp|gif|avif)$/i.test(url.pathname)){
   const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
   img.addEventListener('error',()=>img.replaceWith(placeholder),{once:true});
   img.src=url.href;
   link.append(img);
  }else link.append(placeholder);
  link.append(el('strong',photo.title),el('small','Linked photo · opens source'));
  return link;
 }
 function linkedPhotoSection(person){
  const photos=linkedPhotosForPerson(person);
  if(!photos.length)return null;
  const section=el('section',null,'picker-linked-photos'),grid=el('div',null,'picker-grid');
  section.append(el('h3','Linked photos'),grid);
  for(const photo of photos)grid.append(linkedPhotoCard(photo));
  return section;
 }
 async function open(person,requestedPhotoId){
  picker().setAttribute('aria-label','Person photo gallery');
  dirty=false;const token=++activeToken,id=normalizedGedcomId(person.id);
  const heading=title(person,'Photos'),bar=toolbar(person),linked=linkedPhotoSection(person);
  dialog.replaceChildren(heading,bar,...(linked?[linked]:[]),el('p','Loading archive photographs…'));
  if(!dialog.open)dialog.showModal();
  try{
   const [rows,editor]=await Promise.all([photoRows(person),editorSession()]);
   if(editor)await refreshDismissals().catch(e=>console.warn('Dismissed portraits unavailable',e));
   if(token!==activeToken||!dialog.open)return;
   if(editor&&validPortraitPhotoId(requestedPhotoId)){
    const candidate=rows.find(row=>row.has_preview&&row.photo_id===requestedPhotoId.toLowerCase());
    if(candidate){void editCrop(person,candidate,rows,true);return;}
    renderGrid(person,rows,true,token);
    const notice=el('p','That photo is not available for this profile.');notice.setAttribute('role','status');dialog.prepend(notice);
    return;
   }
   renderGrid(person,rows,!!editor,token);
  }catch(e){if(token===activeToken)dialog.replaceChildren(heading,bar,...(linked?[linked]:[]),el('p','Unable to load archive photos: '+e.message),button('Retry',()=>open(person)));}
 }
 function renderGrid(person,rows,editor,token){
  const id=normalizedGedcomId(person.id),current=profiles.get(id);
  const header=title(person,editor?'Choose Profile Photo':'All Photos');
  const bar=toolbar(person);
  if(!editor){const login=el('a','Sign in through the archive to edit');login.href='photos.html?person='+encodeURIComponent(id);login.target='_blank';login.rel='noopener';bar.append(login,button('Refresh access',()=>open(person)));}
  if(editor&&current)bar.append(button('Remove selected portrait',async()=>{if(!confirm('Remove the selected archive portrait?'))return;try{await save(person,null,null);await open(person);}catch(e){alert(e.message);}}));
  const navigationStatus=el('span');
  navigationStatus.setAttribute('role','status');
  const queueButtons=[];
  let queueBusy=false;
  const markBusy=busy=>{
   queueBusy=busy;
   for(const control of queueButtons)control.disabled=busy;
  };
  if(editor&&dismissalEditor&&!person.photo&&!current&&rows.length&&!dismissed.has(id)){
   const dismiss=button('No Usable Portrait',async()=>{
    if(queueBusy)return;
    markBusy(true);navigationStatus.textContent='Saving…';
    try{
     await changeDismissal(person,'dismiss');
     if(token===activeToken){closePicker();onDismiss(person);}
    }catch(e){if(token===activeToken){navigationStatus.textContent=e.message;markBusy(false);}}
   });
   queueButtons.push(dismiss);
   bar.append(dismiss);
  }
  if(canNavigateMissingPortraits()){
   const next=button('Next Missing Portrait',async()=>{
    if(queueBusy||dirty||saving||!canNavigateMissingPortraits())return;
    markBusy(true);navigationStatus.textContent='Checking the portrait queue…';
    try{
     await refreshDismissals();
     if(token!==activeToken||!dialog.open||!canNavigateMissingPortraits())return;
     const candidate=findNextMissingPortrait(person);
     if(!candidate){navigationStatus.textContent='No other missing portraits.';return;}
     onNextMissingPortrait(candidate);
     void open(candidate);
    }catch(e){if(token===activeToken)navigationStatus.textContent=e.message;}
    finally{if(token===activeToken)markBusy(false);}
   });
   queueButtons.push(next);
   bar.append(next);
  }
  if(queueButtons.length)bar.append(navigationStatus);
  const linked=linkedPhotosForPerson(person);
  const total=rows.length+linked.length;
  const label=(n,singular)=>n+' '+singular+(n===1?'':'s');
  const summary=el('p',[label(total,'photo'),label(rows.length,'archive photo'),
   ...(linked.length?[label(linked.length,'linked photo')]:[]),
   ...(rows.some(row=>!row.has_preview)?[label(rows.filter(row=>row.has_preview).length,'archive preview')+' available']:[])].join(' · '));
  const grid=el('div',null,'picker-grid');
  dialog.replaceChildren(header,bar,summary,grid);
  const sorted=[...rows].sort((a,b)=>Number(b.photo_id===current?.photo_id)-Number(a.photo_id===current?.photo_id));
  const cards=[];
  for(const row of sorted){
   const card=el('button',null,'picker-card');card.type='button';card.setAttribute('aria-current',String(row.photo_id===current?.photo_id));card.disabled=!row.has_preview;
   const thumb=el('div',row.has_preview?'Loading preview…':'Preview unavailable','picker-thumb-empty');
   const date=row.year_from?(row.year_to&&row.year_to!==row.year_from?row.year_from+'–'+row.year_to:String(row.year_from)):(row.folder_era||'Undated');
   card.append(thumb,el('strong',row.title||'Photograph'),el('small',date),el('small',row.photo_id===current?.photo_id?'Current profile photo':row.association||'Catalog name link'));
   card.onclick=()=>editCrop(person,row,rows,editor);grid.append(card);if(row.has_preview)cards.push({row,thumb,card});
  }
  const sourceCards=linked.map(photo=>{
   const link=linkedPhotoCard(photo);
   if(!editor){grid.append(link);return null;}
   const wrapper=el('div'),notice=el('small','Checking for a matching archive copy…');
   notice.setAttribute('role','status');wrapper.append(link,notice);grid.append(wrapper);
   return {photo,wrapper,notice};
  }).filter(Boolean);
  if(sourceCards.length)void (async()=>{
   try{
    const s=await editorSession();
    if(!s)throw Error('Archive editor session required');
    const ids=[...new Set(rows.filter(row=>row.has_preview&&validPortraitPhotoId(row.photo_id)).map(row=>row.photo_id))];
    const batches=[];
    for(let i=0;i<ids.length;i+=40){
     const query=new URLSearchParams({select:'id,published,source_url:original_metadata->>source_url',id:'in.('+ids.slice(i,i+40).join(',')+')',published:'eq.true'});
     batches.push(request('/rest/v1/'+prefix+'photos?'+query,undefined,s.access_token,AbortSignal.timeout(8000)));
    }
    const metadata=(await Promise.all(batches)).flat().map(item=>({...item,original_metadata:{source_url:item.source_url}}));
    if(token!==activeToken||!dialog.open)return;
    for(const {photo,wrapper,notice} of sourceCards){
     const candidate=linkedCropCandidate(photo.url,rows,metadata);
     if(candidate)notice.replaceWith(button('Crop linked photo',()=>editCrop(person,candidate,rows,true)));
     else notice.textContent='To crop this photo, first add a permitted copy to the archive and tag this person.';
    }
   }catch{
    if(token===activeToken&&dialog.open)for(const {notice} of sourceCards)notice.textContent='Could not check for an archive copy. Open Photos again to retry.';
   }
  })();
  if(!total)grid.append(el('p','No photographs are linked to this GEDCOM record yet.'));
  let index=0;
  void Promise.all(Array.from({length:Math.min(4,cards.length)},async()=>{while(index<cards.length&&token===activeToken){const {row,thumb,card}=cards[index++];try{const src=await preview(row.photo_id);if(token!==activeToken)break;const img=el('img');img.alt=row.title||'Archive photograph';img.decoding='async';img.src=src;thumb.replaceWith(img);}catch{thumb.textContent='Preview unavailable';card.disabled=true;}}}));
 }
 async function portraitPeople(person,photoId){
  const s=await editorSession();
  if(!s)return [];
  const rows=await rpc('portrait_people',{p_photo_id:photoId,p_gedcom_id:normalizedGedcomId(person.id)},s.access_token);
  if(!Array.isArray(rows))throw Error('Invalid person labels response');
  return rows;
 }
 function peoplePanel(person,records,digest,stage,focusFace,switchPerson){
  const section=el('aside',null,'picker-people');section.setAttribute('aria-label','People in this photo');
  section.append(el('h3','People in this photo'),el('p','Profile subject: '+person.name));
  if(!records.length){section.append(el('p','No person labels recorded.'));return section;}
  const list=el('ul'),markers=[],targetIds=new Set(),subjectId=normalizedGedcomId(person.id);
  const certainty={confirmed:'Confirmed',tentative:'Tentative',tag:'Name tag only'};
  const priority=record=>8*Number(normalizedGedcomId(record.gedcom_id)===subjectId)+4*Number(record.certainty==='confirmed')+2*Number(Boolean(verifiedPreviewRegion(record,digest)));
  const sorted=[...records].sort((a,b)=>priority(b)-priority(a));
  const markerFor=(region,label,num,isSubject,action)=>{
   const mark=button(String(num),action);
   mark.className='picker-face-marker'+(isSubject?' is-subject':'');
   mark.setAttribute('aria-label','Center crop on '+label);
   Object.assign(mark.style,{left:(region.x+region.width/2)*100+'%',top:(region.y+region.height/2)*100+'%'});
   mark.addEventListener('pointerdown',event=>event.stopPropagation());
   stage.append(mark);markers.push(mark);
  };
  for(const record of sorted){
   const gid=normalizedGedcomId(record.gedcom_id),isSubject=gid===subjectId;
   const label=record.label||people.get(gid)?.name;
   if(!label)continue;
   const item=el('li');if(isSubject)item.className='is-subject';
   const region=verifiedPreviewRegion(record,digest),target=groupPortraitTarget(record,subjectId,id=>people.get(id));
   if(region){
    const action=target?()=>void switchPerson(target,region):()=>focusFace(region);
    const num=markers.length+1;markerFor(region,label,num,isSubject,action);
    item.append(button(num+'. '+label,action));
   }else item.append(el('strong',label));
   const details=[certainty[record.certainty]||'Unverified',record.source];
   if(isSubject)details.push('Profile subject');
   if(!region)details.push('No reliable face position');
   item.append(el('small',details.filter(Boolean).join(' · ')));
   if(target&&!targetIds.has(gid)){
    targetIds.add(gid);
    const choose=button('Crop portrait for '+target.name,()=>void switchPerson(target,region));
    choose.className='picker-crop-other';item.append(choose);
   }
   list.append(item);
  }
  if(markers.length){
   const toggle=button('Hide labels',()=>{
    const show=toggle.getAttribute('aria-pressed')!=='true';
    toggle.setAttribute('aria-pressed',String(show));
    toggle.textContent=show?'Hide labels':'Show labels';
    for(const mark of markers)mark.hidden=!show;
   });
   toggle.setAttribute('aria-pressed','true');section.append(toggle);
  }
  section.append(list);
  return section;
 }
 function showSavedCrops(section,img,photoId,records=[],digest=null){
  const entries=new Map();
  const add=(id,name,crop,status)=>{
   const key=JSON.stringify([id||name.trim().toLowerCase(),...['x','y','width','height'].map(k=>crop[k].toFixed(6))]);
   if(!entries.has(key))entries.set(key,{name,crop,statuses:new Set()});
   entries.get(key).statuses.add(status);
  };
  for(const row of profiles.values()){
   if(row.photo_id!==photoId)continue;
   const id=normalizedGedcomId(row.gedcom_id),person=people.get(id),crop=fromRow(row);
   if(person&&!person.privateRelative&&validCrop(crop))add(id,person.name,crop,'Profile portrait');
  }
  for(const record of records){
   if(!['confirmed','tentative'].includes(record.certainty))continue;
   const crop=verifiedPreviewRegion(record,digest);
   const id=normalizedGedcomId(record.gedcom_id),person=people.get(id);
   if(!crop||id&&(!person||person.privateRelative))continue;
   add(id,person?.name||record.label||'Unidentified person',crop,
    record.certainty==='confirmed'?'Confirmed identification':'Tentative identification');
  }
  section.hidden=!entries.size;
  const grid=el('ul',null,'picker-saved-crop-grid');
  for(const {name,crop,statuses} of [...entries.values()].sort((a,b)=>a.name.localeCompare(b.name))){
   const item=el('li'),thumb=el('canvas');
   drawCrop(thumb,img,crop,true);
   const labels=[...statuses].filter(status=>status!=='Tentative identification'||!statuses.has('Confirmed identification')).join(' · ');
   thumb.setAttribute('role','img');
   thumb.setAttribute('aria-label',name+' — '+labels);
   item.append(thumb,el('small',name),el('small',labels,'picker-saved-crop-status'));
   grid.append(item);
  }
  section.replaceChildren(el('h3','Saved face crops from this photo'),grid);
 }
 async function editCrop(person,row,rows,editor,seedRegion=null){
  const token=++activeToken;dirty=false;
  const back=()=>{if(saving)return;if(dirty&&!confirm('Discard the unsaved crop?'))return;dirty=false;renderGrid(person,rows,editor,++activeToken);};
  dialog.replaceChildren(title(person,row.title||'Photograph'),toolbar(person,back),el('p','Loading photograph…'));
  try{
   const labels=editor?portraitPeople(person,row.photo_id).then(records=>({records}),()=>({error:true})):null;
   const [src]=await Promise.all([preview(row.photo_id),editor?loadProfileIndex():null]);
   const img=await loadImage(src);if(token!==activeToken)return;
   const head=title(person,row.title||'Photograph'),bar=toolbar(person,back);
   if(!editor){img.style.maxWidth='100%';img.style.maxHeight='70vh';dialog.replaceChildren(head,bar,img,el('p',row.association));return;}
   const layout=el('div',null,'picker-crop-layout'),stage=el('div',null,'picker-crop-image'),box=el('div',null,'picker-crop-box');stage.append(img,box);
   const photoColumn=el('div',null,'picker-photo-column'),savedCrops=el('section',null,'picker-saved-crops');
   savedCrops.setAttribute('aria-label','Saved face crops from this photo');
   photoColumn.append(stage,savedCrops);
   let savedRegions=[],savedDigest=null;
   const renderSavedCrops=()=>showSavedCrops(savedCrops,img,row.photo_id,savedRegions,savedDigest);
   renderSavedCrops();
   const controls=el('div',null,'picker-controls'),canvas=el('canvas'),status=el('p');status.setAttribute('role','status');
   const current=profiles.get(normalizedGedcomId(person.id));
   const initial=current?.photo_id===row.photo_id?controlsFromCrop(img.naturalWidth,img.naturalHeight,fromRow(current)):
    (cropControlsForRegion(img.naturalWidth,img.naturalHeight,seedRegion)||controlsFromCrop(img.naturalWidth,img.naturalHeight,null));
   const slider=(label,min,max,step,value)=>{const l=el('label',label),input=el('input');input.type='range';input.min=min;input.max=max;input.step=step;input.value=value;l.append(input);controls.append(l);return input;};
   controls.append(el('strong','Portrait preview'),canvas);
   const zoom=slider('Zoom',1,Math.max(12,initial.zoom),.05,initial.zoom),x=slider('Horizontal position',0,100,.1,initial.px*100),y=slider('Vertical position',0,100,.1,initial.py*100);
   let crop,lastIdentification=null;
   const isSavedIdentification=()=>lastIdentification!==null&&JSON.stringify(crop)===lastIdentification;
   const update=(changed=true)=>{crop=cropFromControls(img.naturalWidth,img.naturalHeight,+zoom.value,+x.value/100,+y.value/100);Object.assign(box.style,{left:crop.x*100+'%',top:crop.y*100+'%',width:crop.width*100+'%',height:crop.height*100+'%'});drawCrop(canvas,img,crop);saveIdentification.disabled=saving||isSavedIdentification();if(changed)dirty=true;};
   for(const input of [zoom,x,y])input.oninput=()=>update();
   const place=e=>{const rect=stage.getBoundingClientRect();const cx=(e.clientX-rect.left)/rect.width,cy=(e.clientY-rect.top)/rect.height;x.value=String(Math.max(0,Math.min(100,(cx-crop.width/2)/Math.max(1e-8,1-crop.width)*100)));y.value=String(Math.max(0,Math.min(100,(cy-crop.height/2)/Math.max(1e-8,1-crop.height)*100)));update();};
   stage.onpointerdown=e=>{if(e.button!==0)return;stage.setPointerCapture(e.pointerId);place(e);};stage.onpointermove=e=>{if(stage.hasPointerCapture(e.pointerId))place(e);};
   const digestPromise=archivePreviewDigest(src);
   const saveIdentification=button('Save identification only',async()=>{
    if(saving||isSavedIdentification())return;
    saving=true;use.disabled=saveIdentification.disabled=true;stage.inert=true;
    for(const input of [zoom,x,y,reset])input.disabled=true;
    status.textContent='Saving…';
    try{
     const digest=await digestPromise;
     await saveFaceIdentification(person,row.photo_id,crop,digest);
     lastIdentification=JSON.stringify(crop);
     if(token===activeToken){
      dirty=false;
      status.textContent='Identification saved for review. '+person.name+'’s profile portrait is unchanged.';
      void refreshPeople(portraitPeople(person,row.photo_id).then(records=>({records}),()=>({error:true})));
     }
    }catch(e){if(token===activeToken)status.textContent=e.message;}
    finally{saving=false;use.disabled=false;saveIdentification.disabled=isSavedIdentification();stage.inert=false;for(const input of [zoom,x,y,reset])input.disabled=false;}
   });
   const use=button('Use as Profile Photo',async()=>{
    if(saving)return;
    const existing=profiles.get(normalizedGedcomId(person.id));
    if(existing&&existing.photo_id!==row.photo_id&&!confirm('Replace '+person.name+'’s current profile photo?'))return;
    saving=true;use.disabled=saveIdentification.disabled=true;stage.inert=true;for(const input of [zoom,x,y,reset])input.disabled=true;status.textContent='Saving…';
    try{
     await save(person,row.photo_id,crop);
     if(token===activeToken){dirty=false;renderSavedCrops();status.textContent='Profile photo saved for '+person.name+'. Choose another person to crop from this photo.';}
    }catch(e){if(token===activeToken)status.textContent=e.message;}
    finally{saving=false;use.disabled=false;saveIdentification.disabled=isSavedIdentification();stage.inert=false;for(const input of [zoom,x,y,reset])input.disabled=false;}
   });use.className='picker-save';
   const reset=button('Reset crop',()=>{zoom.value=1;x.value=50;y.value=50;update();});
   let switching=false;
   const switchPerson=async(target,region)=>{
    if(saving||switching||token!==activeToken)return;
    if(dirty&&!confirm('Discard the unsaved crop for '+person.name+'?'))return;
    switching=true;
    try{
     const targetRows=await photoRows(target);
     if(token!==activeToken||!dialog.open||saving)return;
     const candidate=targetRows.find(item=>item.photo_id===row.photo_id&&item.has_preview);
     if(!candidate){status.textContent='This photo is not linked to '+target.name+'’s profile yet. Confirm the tag in the photo collection first.';return;}
     // A region suggests where to start, not who the person is. Save remains an explicit action.
     await editCrop(target,candidate,targetRows,true,region);
    }catch(e){if(token===activeToken)status.textContent=e.message;}
    finally{switching=false;}
   };
   controls.append(reset,use,...(person.living!==false||person.privateRelative?[]:[saveIdentification]),status);layout.append(photoColumn,controls);
   dialog.replaceChildren(head,bar,el('p','Position the frame over '+person.name+'. Drag on the photograph or adjust the sliders.'),layout,el('small',row.association||'Catalog association; verify the pictured individual before saving.'));update(false);
   layout.classList.add('with-people');
   const placeholder=el('aside','Loading person labels…','picker-people');layout.append(placeholder);
   let panel=placeholder,refreshSequence=0;
   const refreshPeople=async request=>{
    const sequence=++refreshSequence;
    const [result,digest]=await Promise.all([request,digestPromise]);
    if(sequence!==refreshSequence||token!==activeToken||!dialog.open)return;
    if(result.error){if(panel===placeholder)placeholder.textContent='Person labels unavailable. You can still crop this photo manually.';return;}
    savedRegions=result.records;savedDigest=digest;renderSavedCrops();
    for(const old of stage.querySelectorAll('.picker-face-marker'))old.remove();
    const nextPanel=peoplePanel(person,result.records,digest,stage,region=>{
     const next=cropControlsForRegion(img.naturalWidth,img.naturalHeight,region,Number(zoom.max));
     if(!next)return;
     zoom.value=String(next.zoom);x.value=String(next.px*100);y.value=String(next.py*100);update();
    },switchPerson);
    panel.replaceWith(nextPanel);panel=nextPanel;
   };
   void refreshPeople(labels);
  }catch(e){if(token===activeToken)dialog.replaceChildren(title(person,'Photograph unavailable'),toolbar(person,back),el('p',e.message));}
 }
 async function saveFaceIdentification(person,photoId,crop,digest){
  const s=await editorSession();
  if(!s)throw Error('Researcher sign-in required. Sign in through the archive and retry.');
  if(!validPortraitPhotoId(photoId)||!validCrop(crop)||!digest)throw Error('Could not verify the crop against the archived preview.');
  const proposal=identityProposal({action:'identify',chosen:{key:normalizedGedcomId(person.id),label:person.name}});
  if(proposal.error||!proposal.gedcomId||person.living!==false||person.privateRelative)throw Error('Could not identify this person in the public archive.');
  const user=await request('/auth/v1/user',undefined,s.access_token);
  if(!user?.id)throw Error('Could not verify the signed-in editor.');
  await request('/rest/v1/'+prefix+'photo_annotations',{
   photo_id:photoId,author_id:user.id,annotation_type:'person',gedcom_id:proposal.gedcomId,
   note:proposal.note,proposed_changes:proposal.changes,status:'proposed',
   region:{...crop,coordinate_space:'normalized-preview-v1',preview_sha256:digest},
  },s.access_token);
 }
 async function save(person,photoId,crop){
  const s=await editorSession();if(!s)throw Error('Researcher sign-in required. Sign in through the archive and retry.');
  if(photoId&&!validCrop(crop))throw Error('Invalid crop');
  const id=normalizedGedcomId(person.id),body={p_gedcom_id:id,p_photo_id:photoId,p_crop_x:crop?.x??null,p_crop_y:crop?.y??null,p_crop_width:crop?.width??null,p_crop_height:crop?.height??null};
  if(await rpc('set_profile_photo',body,s.access_token)!==true)throw Error('Profile photo was not saved');
  if(photoId){const row={gedcom_id:id,photo_id:photoId,crop_x:crop.x,crop_y:crop.y,crop_width:crop.width,crop_height:crop.height};profiles.set(id,row);await apply(person,row);}else{profiles.delete(id);await apply(person,null);}
 }
 const hasUnsavedChanges=()=>Boolean(dialog?.open&&(dirty||saving));
 return {initialize,open,openMissingPortraits,openDismissed,refreshDismissals,refreshPhotoCount,hasUnsavedChanges,
  prioritizePortraits(visibleIds=[],focusedId){priorityIds=[...new Set([focusedId,...visibleIds].filter(Boolean).map(normalizedGedcomId))];},
  restoreArchiveSession:session, archiveEditorSession:editorSession,
  hasDismissalAccess:()=>dismissalEditor,
  hasDismissalState:()=>dismissalStateReady,
  isDismissed:person=>dismissed.has(normalizedGedcomId(person.id)),
  photoCount(person){
   const archiveCount=counts.get(normalizedGedcomId(person.id));
   return archiveCount==null ? null : displayPhotoCount(person,archiveCount);
  }};
}
