const assert=require('node:assert/strict'),{chromium}=require('playwright'),{createHash}=require('node:crypto');
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:8393';
const root=process.env.TEST_ROOT||'';
const id='I_LAA_PRIVATE_UPLOAD_FIXTURE',name='Synthetic Upload Relative';
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgaPgPAAIDAYAkYfWXAAAAAElFTkSuQmCC','base64');
const second=Buffer.concat([image,Buffer.from('synthetic second original')]);
const hashOf=buf=>createHash('sha256').update(buf).digest('hex');
const fixtures=new Map([[hashOf(image),image],[hashOf(second),second]]);
const payload={people:[{id,name,sex:'U'}],families:[{id:'F2166',children:[{id,pedigree:'birth'}]}]};
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});const album='private-00000000-0000-0000-0000-000000000001';
const albums=[{id:'kim',name:'Kim’s extended family'},{id:'unassigned',name:'Unassigned'}];
const rows=new Map();let pending,writes=0;
try{
 for(const [role,width] of [['admin',390],['editor',1280],['anonymous',390]]){
  const ctx=await browser.newContext({viewport:{width,height:800},hasTouch:width===390});
  if(role!=='anonymous')await ctx.addInitScript(role=>localStorage.setItem('lazy-acres-ancestry-archive-session',JSON.stringify({access_token:'fixture-'+role,expires_at:4102444800})),role);
  await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.origin===origin)return route.continue();
   const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,apikey,content-type,x-upsert,cache-control','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
   if(p.endsWith('_private_family_graph'))return route.fulfill({headers,json:role==='anonymous'?[]:[{payload}]});
   if(p.endsWith('_archive_editors'))return route.fulfill({headers,json:role==='anonymous'?[]:[{user_id:'fixture'}]});
   if(p.endsWith('_archive_count'))return route.fulfill({headers,json:0});
   if(p.endsWith('_can_upload_private_photo'))return route.fulfill({headers,json:role==='admin'});
   if(p.endsWith('_prepare_private_photo_in_collection')){
    assert.equal(role,'admin');pending=req.postDataJSON();assert.ok(fixtures.has(pending.p_sha));
    assert.ok(pending.p_people.includes(id));
    if(pending.p_sha===hashOf(second)){assert.equal(pending.p_collection_id,'kim');assert.equal(pending.p_new_collection_name,null);}
    else {assert.equal(pending.p_collection_id,null);assert.equal(pending.p_new_collection_name,'Family gathering');}
    if(rows.has(pending.p_sha))return route.fulfill({status:409,headers,json:{code:'23505'}});
    return route.fulfill({headers,json:pending.p_sha+'/original.png'});
   }
   if(p.includes('/object/authenticated/'))return route.fulfill({headers,contentType:'image/png',body:image});
   if(p.endsWith('/'+pending?.p_sha+'/original.png')){
    assert.equal(role,'admin');assert.equal(req.headers()['x-upsert'],'false');
    assert.deepEqual(req.postDataBuffer(),fixtures.get(pending.p_sha));writes++;
    return route.fulfill({headers,json:{}});
   }
   if(p.endsWith('_finish_private_photo')){
    assert.equal(role,'admin');assert.ok(writes);
    if(pending.p_new_collection_name)albums.push({id:album,name:pending.p_new_collection_name});
    const h=pending.p_sha;
    rows.set(h,{collection_id:pending.p_collection_id||album,photo_key:h,sha256:h,original_path:h+'/original.png',rights_basis:'private_permission',...pending.p_metadata});
    return route.fulfill({headers,json:true});
   }
   if(p.endsWith('_private_photo_collections')){
    assert.notEqual(role,'anonymous');return route.fulfill({headers,json:albums});
   }
   if(p.endsWith('_private_photos')){
    const filter=url.searchParams.get('collection_id');
    return route.fulfill({headers,json:role==='anonymous'?[]:[...rows.values()].filter(row=>!filter||filter==='eq.'+row.collection_id)});
   }
   if(p==='/auth/v1/user')return route.fulfill({headers,json:{id:'fixture'}});
   return route.fulfill({headers,json:[]});
  });
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const chooseFile=async (dialog,buffer=image,title='Synthetic photo shared across both views')=>{
   await dialog.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer});
   await dialog.getByLabel('Title',{exact:true}).fill(title);
   await dialog.getByLabel('Date or approximate date').fill('Summer 1975');
   await dialog.getByLabel('Location').fill('Synthetic location');
   await dialog.getByRole('checkbox').check();
  };
  await page.goto(origin+root+'/family-tree.html');
  await page.locator('#sourcePill.source-ready').waitFor({state:'attached'});
  if(role==='admin'){
    const close=page.getByRole('button',{name:'Close person details',exact:true});
    if(await close.isVisible())await close.click();
    await page.locator('#searchInput').fill(name);
    await page.locator('#searchResults button').filter({hasText:name}).click();
    await page.getByRole('heading',{name,exact:true}).waitFor();
    const add=page.getByRole('button',{name:'Add private photo',exact:true});
    await add.click();const d=page.getByRole('dialog',{name:'Add private photo'});
    await d.getByText(name,{exact:false}).first().waitFor();await chooseFile(d);
    await d.getByLabel('Collection',{exact:true}).selectOption('__new__');
    await d.getByLabel('New collection name').fill('Family gathering');
    assert.equal(await d.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    await d.getByRole('button',{name:'Save private photo'}).click();
    const g=page.getByRole('dialog',{name:'Private photos'});try{await g.getByText('Synthetic photo shared across both views').waitFor({timeout:7500});}catch(error){console.error('Upload state',await d.locator('p[role=status]').textContent({timeout:1000}).catch(()=>''),pending?.p_sha,writes,errors);throw error;}
    await g.getByText('Collection: Family gathering').waitFor();await g.getByText('Location: Synthetic location').waitFor();await g.getByRole('button',{name:'View photo'}).click();await g.getByRole('img').waitFor();
  }else assert.equal(await page.getByRole('button',{name:'Add private photo',exact:true}).count(),0);
  await page.goto(origin+root+'/photos.html?collection=kim');
  await page.locator('#status').filter({hasText:/Research records loaded|No photographs/}).waitFor({timeout:15000});
  if(role==='admin'){
    await page.getByRole('button',{name:'Private photos',exact:true}).click();
    const g=page.getByRole('dialog',{name:'Private photos'});await g.getByText('Synthetic photo shared across both views').waitFor();
    await g.getByLabel('Collection').selectOption('kim');
    await g.getByText('No private photos in this collection.').waitFor();
    await g.getByLabel('Collection').selectOption(album);
    await g.getByText('Synthetic photo shared across both views').waitFor();
    await g.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'Add private photo',exact:true}).click();
    const d=page.getByRole('dialog',{name:'Add private photo'});
    await d.getByLabel('Find people in the tree').fill(name);
    await d.getByRole('button',{name:new RegExp(name)}).click();
    await chooseFile(d,second,'Synthetic photo in an existing collection');
    await d.getByLabel('Collection',{exact:true}).selectOption({label:'Kim’s extended family'});
    assert.equal(await d.getByLabel('Collection',{exact:true}).inputValue(),'kim');
    await d.getByRole('button',{name:'Save private photo'}).click();
    const saved=page.getByRole('dialog',{name:'Private photos'});
    await saved.getByText('Synthetic photo in an existing collection').waitFor();
    await saved.getByText('Collection: Kim’s extended family').waitFor();
    assert.equal(writes,2);
  }else{
    assert.equal(await page.getByRole('button',{name:'Add private photo',exact:true}).count(),0);
    if(role==='editor'){await page.getByRole('button',{name:'Private photos',exact:true}).click();await page.getByText('Synthetic photo shared across both views').waitFor();}
    else assert.equal(await page.getByRole('button',{name:'Private photos',exact:true}).count(),0);
  }
  assert.deepEqual(errors,[]);console.log(role,width,'private upload permissions and collection OK');await ctx.close();
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
