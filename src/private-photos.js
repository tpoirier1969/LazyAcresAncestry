// Protected assets use authenticated Storage requests, never public or signed URLs.
export const PRIVATE_FAMILY_NOTICE = 'Information about living family members is private. Sign in with an authorized account to view their details.';
export const PRIVATE_FAMILY_SIGN_IN = 'photos.html?return=tree#login';
export const PRIVATE_BUCKET = 'lazy_acres_ancestry_private_photos';
const VALID_ID = /^I[A-Z0-9_]{1,95}$/i;
const JPEG_PNG_WEBP = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SHA = /^[a-f0-9]{64}$/;
const COLLECTION_ID = /^(?:unassigned|hillman-kauppila|bucco-poirier|kim|private-[a-f0-9-]{36})$/;
const MAX_BYTES = 20 * 1024 * 1024;

function requestOptions(config, session, signal) {
  if (!session?.token || !session.valid() || !config.supabaseUrl || !config.supabasePublishableKey) return null;
  return {
    method: 'GET', signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers: { apikey: config.supabasePublishableKey, Authorization: 'Bearer ' + session.token },
  };
}

export function isPrivatePhotoPath(path, hash, kind = 'original') {
  return typeof path === 'string' && typeof hash === 'string' && SHA.test(hash)
    && new RegExp('^'+hash+'/'+kind+'\\.(jpeg|jpg|png|webp)$').test(path);
}

export function privatePhotoSource(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
  } catch { return null; }
}

export async function listPrivatePhotoCollections(config, session, {signal, request=fetch} = {}) {
  const options=requestOptions(config,session,signal);
  if (!options) return [];
  const url=new URL('/rest/v1/lazy_acres_ancestry_private_photo_collections',config.supabaseUrl);
  url.searchParams.set('select','id,name');
  url.searchParams.set('order','name.asc,id.asc');
  url.searchParams.set('limit','200');
  const collections=[];
  for(let offset=0;;offset+=200){
    url.searchParams.set('offset',String(offset));
    const response=await request(url,options);
    if(!response.ok)throw Error('Could not load private photo collections.');
    const rows=await response.json();
    if(!session.valid()||signal?.aborted)return [];
    if(!Array.isArray(rows))throw Error('Invalid collection list.');
    collections.push(...rows.filter(r=>r && typeof r.name==='string' && COLLECTION_ID.test(r.id)));
    if(rows.length<200) return collections;
  }
}

export async function listPrivatePhotos(config, session, id, { signal, request = fetch, offset = 0, collection = '' } = {}) {
  const opts = requestOptions(config, session, signal);
  if (!opts || id !== null && (typeof id !== 'string' || !VALID_ID.test(id))) return [];
  const url = new URL('/rest/v1/lazy_acres_ancestry_private_photos', config.supabaseUrl);
  url.searchParams.set('select', 'photo_key,sha256,title,credit,source_url,identification,provenance,rights_basis,rights_evidence,original_path,thumbnail_path,capture_date_text,location_text,description,original_filename,collection_id');
  if(id!==null) url.searchParams.set('person_ids', 'cs.{'+id+'}');
  if(collection){
    if(!COLLECTION_ID.test(collection))return [];
    url.searchParams.set('collection_id','eq.'+collection);
  }
  if(offset) url.searchParams.set('offset', String(offset));
  url.searchParams.set('order', 'created_at.desc,photo_key.asc');
  url.searchParams.set('limit', '200');
  const response = await request(url, opts);
  if (!response.ok || !session.valid()) return [];
  const rows = await response.json();
  if (!session.valid() || !Array.isArray(rows)) return [];
  return rows.filter(r => r && typeof r.title === 'string'
    && (
      r.rights_basis === 'source_only'
        ? !r.original_path && !r.thumbnail_path && privatePhotoSource(r.source_url) !== null
        : isPrivatePhotoPath(r.original_path,r.sha256)
          && (!r.thumbnail_path || isPrivatePhotoPath(r.thumbnail_path,r.sha256,'thumbnail'))
    ));
}

export async function fetchPrivatePhoto(config, session, photo, { thumbnail = false, signal, request = fetch } = {}) {
  const opts = requestOptions(config, session, signal);
  const kind = thumbnail && photo.thumbnail_path ? 'thumbnail' : 'original';
  const path = kind === 'thumbnail' ? photo.thumbnail_path : photo.original_path;
  if (!opts || !isPrivatePhotoPath(path, photo.sha256, kind)) return null;
  const url = new URL('/storage/v1/object/authenticated/' + PRIVATE_BUCKET + '/' +
    path.split('/').map(encodeURIComponent).join('/'), config.supabaseUrl);
  const response = await request(url, opts);
  if (!response.ok || !session.valid()) return null;
  const blob = await response.blob();
  return session.valid() && blob.size > 0 && blob.size <= MAX_BYTES && JPEG_PNG_WEBP.has(blob.type) ? blob : null;
}

export function createPrivatePhotoViewer(config, session, host = window) {
  const doc = host.document;
  let dialog = null, controller = null, observer = null, urls = new Set();
  const revoke = () => {
    for (const u of urls) host.URL.revokeObjectURL(u);
    urls = new Set();
  };
  function clear() {
    observer?.disconnect();
    observer = null;
    controller?.abort();
    controller = null;
    revoke();
    if (dialog?.open) dialog.close();
    dialog?.remove();
    dialog = null;
  }
  host.addEventListener('pagehide', clear);
  host.addEventListener('focus', () => { if (!session.valid()) clear(); });
  host.addEventListener('storage', () => { if (!session.valid()) clear(); });
  const el = (tag, value) => {
    const node = doc.createElement(tag);
    if (value !== undefined) node.textContent = value;
    return node;
  };
  function button(label, click) {
    const node = el('button', label);
    node.type = 'button';
    node.addEventListener('click', click);
    return node;
  }
  function protectedUrl(blob) {
    const url = host.URL.createObjectURL(blob);
    urls.add(url);
    return url;
  }
  async function open(person = null, offset = 0, collection = '') {
    clear();
    if (!session.valid() || !session.activate()) return;
    const ctl = new AbortController();
    controller = ctl;
    const signal = ctl.signal;
    const valid = () => controller === ctl && !signal.aborted && session.valid();
    const scope = el('dialog');
    scope.className = 'family-private-gallery';
    scope.setAttribute('aria-label', 'Private photos');
    dialog = scope;
    const status = el('p', 'Loading private photos…');
    status.setAttribute('role','status');
    const grid = el('div');
    grid.className = 'family-private-photo-list';
    scope.append(button('Close', clear), el('h2', 'Private photos'), status, grid);
    scope.addEventListener('close', () => { if (dialog === scope) clear(); }, { once:true });
    doc.body.append(scope);
    scope.showModal();
    try {
      const [images,collections] = await Promise.all([
        listPrivatePhotos(config, session, person?.id ?? null, {signal,offset,collection}),
        listPrivatePhotoCollections(config, session, {signal}),
      ]);
      if (!valid()) return;
      const names=new Map(collections.map(({id,name})=>[id,name]));
      if (collections.length) {
        const label=el('label','Collection '), select=el('select');
        select.setAttribute('aria-label','Collection');
        for(const [id,name] of [['','All collections'],...names]){
          const option=el('option',name);option.value=id;select.append(option);
        }
        select.value=collection;
        select.addEventListener('change',async()=>{
          const chosen=select.value;
          await open(person,0,chosen);
        });
        label.append(select);scope.insertBefore(label,status);
        if(collection) select.focus({preventScroll:true});
      }
      status.textContent = images.length ? '' : collection?'No private photos in this collection.':person?'No private photos are available for this person.':'No private photos are available.';
      if(offset || images.length===200){
        const nav=el('nav');
        if(offset)nav.append(button('Previous photos',()=>void open(person,offset-200,collection)));
        if(images.length===200)nav.append(button('More photos',()=>void open(person,offset+200,collection)));
        scope.insertBefore(nav,grid);
      }
      const previews = new Map();
      if (typeof host.IntersectionObserver === 'function') observer = new host.IntersectionObserver(entries => {
        for (const entry of entries) if (entry.isIntersecting) {
          observer?.unobserve(entry.target);
          void previews.get(entry.target)?.();
          previews.delete(entry.target);
        }
      }, {root:scope,rootMargin:'100px'});
      for (const p of images) {
        const figure = el('figure');
        const caption = el('figcaption', p.title);
        const metadata = [
          ['Collection',names.get(p.collection_id)],['Date',p.capture_date_text],['Location',p.location_text],['Description',p.description],['Original file',p.original_filename],['Credit',p.credit],['Identification',p.identification],['Provenance',p.provenance],['Rights',p.rights_evidence],
        ];
        for (const [label,value] of metadata) if (typeof value === 'string' && value) caption.append(el('p',label + ': ' + value));
        const link = privatePhotoSource(p.source_url);
        if (link) {
          const a = el('a','Original source');a.href=link;a.target='_blank';a.rel='noopener noreferrer';
          caption.append(a);
        }
        let showingOriginal = false;
        const openButton = button('View photo', async () => {
          if (!valid()) return;
          showingOriginal = true;
          openButton.disabled = true;
          try {
            const b = await fetchPrivatePhoto(config,session,p,{signal});
            if (!valid()) return;
            if (!b) throw Error('Private image unavailable');
            const img = el('img'); img.alt=p.title; img.decoding='async'; img.src=protectedUrl(b);
            preview.replaceChildren(img);
            openButton.remove();
          } catch {
            if (valid()) {status.textContent='This private photo could not be opened.';openButton.disabled=false;}
          }
        });
        const preview = el('div');
        if (p.rights_basis === 'source_only') {
          figure.append(el('p','Source link only. No copy is hosted here.'),caption);
        } else {
          figure.append(preview,openButton,caption);
        }
        grid.append(figure);
        if (observer && p.thumbnail_path) {
          previews.set(figure, async () => {
            try {
              if (!valid() || showingOriginal) return;
              const blob = await fetchPrivatePhoto(config,session,p,{thumbnail:true,signal});
              if (!blob || !valid() || showingOriginal) return;
              const img = el('img'); img.alt=p.title; img.decoding='async'; img.src=protectedUrl(blob);
              preview.replaceChildren(img);
            } catch { /* The early view is optional; the full image can be requested. */ }
          });
          observer.observe(figure);
        }
      }
    } catch {
      if (valid()) status.textContent = 'Private photos could not be loaded. Please try again.';
    }
  }
  return {open,close:clear};
}

