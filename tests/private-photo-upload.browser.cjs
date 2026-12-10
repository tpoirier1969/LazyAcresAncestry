const assert=require('node:assert/strict'),{chromium}=require('playwright'),{createHash}=require('node:crypto');
const origin='http://127.0.0.1:8393';
const id='I_LAA_PRIVATE_UPLOAD_FIXTURE',name='Synthetic Upload Relative';
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgaPgPAAIDAYAkYfWXAAAAAElFTkSuQmCC','base64');
const hash=createHash('sha256').update(image).digest('hex'),path=hash+'/original.png';
const payload={people:[{id,name,sex:'U'}],families:[{id:'F2166',children:[{id,pedigree:'birth'}]}]};
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});let row,pending,writes=0;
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
   if(p.endsWith('_prepare_private_photo')){
    assert.equal(role,'admin');pending=req.postDataJSON();assert.equal(pending.p_sha,hash);
    assert.ok(pending.p_people.includes(id));
    if(row)return route.fulfill({status:409,headers,json:{code:'23505'}});
    return route.fulfill({headers,json:path});
   }
   if(p.includes('/object/authenticated/'))return route.fulfill({headers,contentType:'image/png',body:image});
   if(p.endsWith('/'+path)){
    assert.equal(role,'admin');assert.equal(req.headers()['x-upsert'],'false');
    assert.deepEqual(req.postDataBuffer(),image);writes++;
    return route.fulfill({headers,json:{}});
   }
   if(p.endsWith('_finish_private_photo')){
    assert.equal(role,'admin');assert.ok(writes);
    row={photo_key:hash,sha256:hash,original_path:path,rights_basis:'private_permission',...pending.p_metadata};
    return route.fulfill({headers,json:true});
   }
   if(p.endsWith('_private_photos'))return route.fulfill({headers,json:role==='anonymous'||!row?[]:[row]});
   if(p==='/auth/v1/user')return route.fulfill({headers,json:{id:'fixture'}});
   return route.fulfill({headers,json:[]});
  });
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const chooseFile=async dialog=>{
   await dialog.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:image});
   await dialog.getByLabel('Title',{exact:true}).fill('Synthetic photo shared across both views');
   await dialog.getByLabel('Date or approximate date').fill('Summer 1975');
   await dialog.getByLabel('Location').fill('Synthetic location');
   await dialog.getByRole('checkbox').check();
  };
  await page.goto(origin+'/family-tree.html');
  await page.locator('#sourcePill.source-ready').waitFor({state:'attached'});
  if(role==='admin'){
    const close=page.getByRole('button',{name:'Close person details',exact:true});
    if(await close.isVisible())await close.click();
    await page.locator('#searchInput').fill(name);
    await page.locator('#searchResults button').filter({hasText:name}).click();
    await page.getByRole('heading',{name,exact:true}).waitFor();
    const add=page.getByRole('button',{name:'Add private photo',exact:true});
    await add.click();const d=page.getByRole('dialog',{name:'Add private photo'});
    await d.getByText(name,{exact:false}).first().waitFor();await chooseFile(d);await d.getByRole('button',{name:'Save private photo'}).click();
    const g=page.getByRole('dialog',{name:'Private photos'});try{await g.getByText('Synthetic photo shared across both views').waitFor({timeout:7500});}catch(error){console.error('Upload state',await d.locator('p[role=status]').textContent({timeout:1000}).catch(()=>''),pending?.p_sha,writes,errors);throw error;}
    await g.getByText('Location: Synthetic location').waitFor();await g.getByRole('button',{name:'View photo'}).click();await g.getByRole('img').waitFor();
  }else assert.equal(await page.getByRole('button',{name:'Add private photo',exact:true}).count(),0);
  await page.goto(origin+'/photos.html');
  await page.locator('#status').filter({hasText:/Research records loaded|No photographs/}).waitFor({timeout:15000});
  if(role==='admin'){
    await page.getByRole('button',{name:'Private photos',exact:true}).click();
    const g=page.getByRole('dialog',{name:'Private photos'});await g.getByText('Synthetic photo shared across both views').waitFor();
    await g.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'Add private photo',exact:true}).click();
    const d=page.getByRole('dialog',{name:'Add private photo'});
    await d.getByLabel('Find people in the tree').fill(name);
    await d.getByRole('button',{name:new RegExp(name)}).click();await chooseFile(d);
    await d.getByRole('button',{name:'Save private photo'}).click();
    await d.getByText(/already in the collection/).waitFor();
    assert.equal(writes,1);
  }else{
    assert.equal(await page.getByRole('button',{name:'Add private photo',exact:true}).count(),0);
    if(role==='editor'){await page.getByRole('button',{name:'Private photos',exact:true}).click();await page.getByText('Synthetic photo shared across both views').waitFor();}
    else assert.equal(await page.getByRole('button',{name:'Private photos',exact:true}).count(),0);
  }
  assert.deepEqual(errors,[]);console.log(role,width,'private upload permissions and collection OK');await ctx.close();
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
