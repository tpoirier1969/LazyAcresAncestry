import { PRIVATE_BUCKET, isPrivatePhotoPath, privatePhotoSource, listPrivatePhotoCollections } from './private-photos.js';

const extensions = new Map([['image/jpeg','jpeg'],['image/png','png'],['image/webp','webp']]);
const limit = 20 * 1024 * 1024;
const validPerson = /^I[A-Z0-9_]{1,95}$/;

function authHeaders(config,session,type) {
  if (!session?.token || !session.valid()) throw Error('Sign in again to finish this upload.');
  return { apikey:config.supabasePublishableKey, Authorization:'Bearer '+session.token, 'Content-Type':type };
}
function requestOptions(session) {
  if (!session.valid()) throw Error('Sign in again to finish this upload.');
  return {method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'};
}
async function rpc(config,session,name,body,request) {
  const r=await request(new URL('/rest/v1/rpc/lazy_acres_ancestry_'+name,config.supabaseUrl),{
    ...requestOptions(session),headers:authHeaders(config,session,'application/json'),body:JSON.stringify(body),
  });
  if (!r.ok) {
    const e=await r.json().catch(()=>null);
    if (e?.code==='23505') throw Error('This original is already in the collection. No copy was added.');
    if (e?.code==='22023') throw Error(e.message || 'Choose a valid collection.');
    if ([401,403].includes(r.status)) throw Error('This account cannot upload private photos. Sign in as the archive administrator.');
    throw Error('Could not save the private photo. Check the details or try again.');
  }
  if (!session.valid()) throw Error('Sign in again to finish this upload.');
  return r.json();
}

export async function canUploadPrivatePhoto(config,session,request=fetch) {
  try { return await rpc(config,session,'can_upload_private_photo',{},request) === true; }
  catch { return false; }
}

export async function savePrivatePhoto(config,session,{file,people,fields,collectionId='unassigned',newCollectionName=null}, {request=fetch, digest=crypto.subtle, decode=createImageBitmap}={}) {
  const ext=extensions.get(file?.type);
  if (!ext || !file.size || file.size>limit) throw Error('Choose a JPEG, PNG or WebP image up to 20 MB.');
  if (!fields?.title?.trim() || !fields.confirmed_permission
    || !Array.isArray(people) || people.length<1 || people.length>100 || people.some(id=>!validPerson.test(id))) {
    throw Error('Enter a title, select the people pictured, and confirm permission.');
  }
  if (fields.source_url && !privatePhotoSource(fields.source_url)) throw Error('Use an HTTPS source link, or leave it blank.');
  const bitmap=await decode(file).catch(()=>null);
  if (!bitmap) throw Error('This file could not be read as a photograph.');
  bitmap.close();
  const hash=Array.from(new Uint8Array(await digest.digest('SHA-256',await file.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
  const path=await rpc(config,session,'prepare_private_photo_in_collection',{
    p_sha:hash,p_mime:file.type,p_size:file.size,p_people:[...new Set(people)],
    p_metadata:{...fields,original_filename:file.name},
    p_collection_id:collectionId,p_new_collection_name:newCollectionName
  },request);
  if (!isPrivatePhotoPath(path,hash) || path !== hash+'/original.'+ext) throw Error('Unexpected upload path. Nothing was uploaded.');
  const headers={...authHeaders(config,session,file.type),'x-upsert':'false','Cache-Control':'private, no-store'};
  try {
    await request(new URL('/storage/v1/object/'+PRIVATE_BUCKET+'/'+path.split('/').map(encodeURIComponent).join('/'),config.supabaseUrl),
      {...requestOptions(session),headers,body:file});
  } catch { /* A successful upload may have lost its response. Commit checks storage. */ }
  const result=await rpc(config,session,'finish_private_photo',{p_sha:hash},request);
  if(result!==true)throw Error('The upload could not be verified. Try the same original again.');
  return hash;
}

export function showPrivatePhotoUpload({config,session,people,person,initialCollection,onSaved,host=window}) {
  if (!session.valid() || !session.activate()) return;
  const doc=host.document;
  const make=(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n;};
  const dialog=make('dialog'), form=make('form'), close=make('button','Close'), status=make('p');
  dialog.className='family-private-gallery private-photo-upload';
  dialog.setAttribute('aria-label','Add private photo');
  close.type='button';close.onclick=()=>dialog.close();
  status.setAttribute('role','status');
  const field=(label,type,max,required=false)=>{
    const n=make('label',label),i=make(type==='textarea'?'textarea':'input');
    if (type!=='textarea')i.type=type;
    if(max)i.maxLength=max;
    i.required=required;n.append(i);form.append(n);return i;
  };
  const original=field('Original photo','file',null,true);
  original.accept='image/jpeg,image/png,image/webp';
  const collectionLabel=make('label','Collection'),collection=make('select');
  collection.required=true;
  collection.setAttribute('aria-label','Collection');
  collectionLabel.append(collection);form.append(collectionLabel);
  const option=(val,label)=>{const o=make('option',label);o.value=val;return o;};
  collection.append(option('','Loading collections…'));
  collection.disabled=true;
  const newName=field('New collection name','text',80);
  function toggleNewName() {
    const creating=collection.value==='__new__';
    newName.parentElement.hidden=!creating;
    newName.required=creating;
  }
  collection.addEventListener('change',toggleNewName);toggleNewName();
  const title=field('Title','text',200,true), date=field('Date or approximate date','text',150);
  const place=field('Location','text',300), desc=field('Description','textarea',4000);
  const credit=field('Photographer or credit','text',500), source=field('Source link (optional)','url',1000);
  const n=make('label','Find people in the tree'),search=make('input');search.type='search';search.autocomplete='off';n.append(search);form.append(n);
  const results=make('div'),selectedList=make('ul');form.append(results,selectedList);
  const selected=new Map(person&&validPerson.test(person.id)?[[person.id,person.name]]:[]);
  const pick=(choice)=>{selected.set(choice.id,choice.name);search.value='';update();};
  const update=()=>{
    selectedList.replaceChildren();
    for(const [id,name] of selected){const li=make('li'),b=make('button','Remove '+name);b.type='button';b.onclick=()=>{selected.delete(id);update();};li.append(make('span',name+' '),b);selectedList.append(li);}
    results.replaceChildren();
    const term=search.value.trim().toLowerCase();
    if(term.length<2)return;
    for(const p of people.filter(p=>!selected.has(p.id)&&validPerson.test(p.id)&&p.name.toLowerCase().includes(term)).slice(0,12)){
      const b=make('button',p.name+' ('+(p.birth?.date||p.id)+')');
      b.type='button';b.onclick=()=>pick(p);results.append(b);
    }
  };
  search.addEventListener('input',update);
  const identification=field('Identification or left-to-right order','textarea',4000);
  const permissionLabel=make('label','I have permission to share this original with approved family members.');
  const permission=make('input');permission.type='checkbox';permission.required=true;permissionLabel.prepend(permission);
  const save=make('button','Save private photo');save.type='submit';
  form.append(permissionLabel,save,status);
  dialog.append(close,make('h2','Add private photo'),form);doc.body.append(dialog);update();dialog.showModal();
  save.disabled=true;
  void listPrivatePhotoCollections(config,session).then(rows=>{
    if (!dialog.open || !session.valid()) return;
    if(!rows.some(x=>x.id==='unassigned'))throw Error('Collection list is incomplete.');
    collection.replaceChildren(...rows.map(({id,name})=>option(id,name)),option('__new__','Create new collection…'));
    collection.value=rows.some(x=>x.id===initialCollection)?initialCollection:'unassigned';
    collection.disabled=false;
    save.disabled=false;
  }).catch(()=>{
    if (dialog.open && session.valid()) status.textContent='Collections could not be loaded. Close and reopen this form to try again.';
  });
  let saving=false;
  const expire=()=>{if (!session.valid() && dialog.open) dialog.close();};
  const leave=()=>{if (dialog.open) dialog.close();};
  host.addEventListener('storage',expire);
  host.addEventListener('focus',expire);
  host.addEventListener('pagehide',leave);
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  dialog.addEventListener('close',()=>{
    host.removeEventListener('storage',expire);host.removeEventListener('focus',expire);host.removeEventListener('pagehide',leave);
    dialog.remove();
  },{once:true});
  form.onsubmit=async(e)=>{
    e.preventDefault();
    if (!dialog.open || save.disabled) return;
    const controls=[...form.elements];
    const fields={title:title.value,capture_date_text:date.value,location_text:place.value,description:desc.value,
      credit:credit.value,source_url:source.value,identification:identification.value,confirmed_permission:permission.checked};
    const file=original.files?.[0];const ids=[...selected.keys()];
    const creating=collection.value==='__new__';
    const collectionId=creating?null:collection.value;
    const newCollectionName=creating?newName.value.trim():null;
    if((creating && !newCollectionName) || (!creating && !collectionId)){
      status.textContent='Choose a collection or enter a new collection name.';return;
    }
    saving=true;
    controls.forEach(x=>x.disabled=true);close.disabled=true;status.textContent='Saving and verifying the original…';
    try{await savePrivatePhoto(config,session,{file,people:ids,fields,collectionId,newCollectionName});dialog.close();onSaved?.();}
    catch(err){status.textContent=err.message;}
    finally{saving=false;controls.forEach(x=>x.disabled=false);close.disabled=false;}
  };
}
