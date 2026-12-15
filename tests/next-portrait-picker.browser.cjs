// Browser regression against the actual tree using synthetic archive data.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const target=new URL(process.env.TREE_URL||'http://127.0.0.1:8151/family-tree.html');
assert(['127.0.0.1','localhost','[::1]'].includes(target.hostname));
const wilma='I40538615635', marvin='I79006781081';
target.searchParams.set('person',wilma);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
 try{
  for(const [role,width] of [['anon',390],['reader',390],['editor',1280]]){
   let dismissMarvin=false;
   const errors=[],requests=[];
   const ctx=await browser.newContext({viewport:{width,height:800},hasTouch:width<500,isMobile:width<500,reducedMotion:'reduce'});
   await ctx.addInitScript(r=>{
    if(r!=='anon'&&!sessionStorage.getItem('seeded'))localStorage.setItem('lazy-acres-ancestry-archive-session',
      JSON.stringify({access_token:r,expires_at:Date.now()/1000+3600}));
    sessionStorage.setItem('seeded','yes');
   },role);
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.origin===target.origin)return route.continue();
    const headers={'access-control-allow-origin':target.origin,
      'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
    requests.push(path);
    let json=[];
    if(path.endsWith('_archive_editors')&&role==='editor')json=[{user_id:'test'}];
    if(path.endsWith('_person_photo_counts'))json=[{gedcom_id:wilma,photo_count:1},{gedcom_id:marvin,photo_count:1}];
    if(path.endsWith('_person_photo_grid')){
      const id=req.postDataJSON().p_gedcom_id;
      json=[{photo_id:'fixture-'+id,title:id===wilma?'Wilma archive image':'Marvin archive image',has_preview:false}];
    }
    if(path.endsWith('_shared_portrait_dismissals')||path.endsWith('_review_portrait_dismissals'))json=dismissMarvin?[{gedcom_id:marvin}]:[];
    return route.fulfill({headers,json});
   });
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto(target.href);
   const gallery=page.getByRole('dialog',{name:'Person photo gallery'});
   const next=gallery.getByRole('button',{name:'Next Missing Portrait',exact:true});
   const openWilma=async()=>{
    await page.getByRole('button',{name:'Photos (1)',exact:true}).click({timeout:90000});
    await gallery.getByRole('heading',{name:/Wilma Marie Hillman/}).waitFor();
    await gallery.getByText('Wilma archive image').waitFor();
   };
   await openWilma();
   assert.equal(await next.count(),role==='anon'?0:1);
   if(role!=='anon'){
    await gallery.getByRole('button',{name:'Close',exact:true}).click();
    if(width<500)await page.locator('#personCloseInner').click();
    const entry=page.getByRole('button',{name:'Missing portraits (2)',exact:true});
    const list=page.getByRole('dialog',{name:'Missing Portraits',exact:true});
    await entry.click();
    await list.getByRole('button',{name:/Marvin Kosola/}).waitFor();
    assert.equal(await list.locator('.picker-queue-list button').count(),2);
    await list.getByRole('searchbox',{name:'Find a person'}).fill('nonexistent');
    await list.getByText('No matching people.').waitFor();
    await list.getByRole('searchbox',{name:'Find a person'}).fill('marvin');
    assert.equal(await list.locator('.picker-queue-list button').count(),1);
    await list.getByRole('button',{name:/Marvin Kosola/}).click();
    await gallery.getByText('Marvin archive image').waitFor();
    await next.click();
    await gallery.getByText('Wilma archive image').waitFor();
    dismissMarvin=true;
    await next.click();
    await gallery.getByText('No other missing portraits.').waitFor();
    assert.equal(await gallery.getByRole('heading',{name:/Wilma Marie Hillman/}).count(),1);
    dismissMarvin=false;
    await next.click();
    await gallery.getByRole('heading',{name:/Marvin Kosola/}).waitFor();
    await gallery.getByText('Marvin archive image').waitFor();
    assert.equal(await page.locator('#personPanel h2').textContent(),'Marvin Kosola');
    const box=await next.boundingBox();
    assert(box.x>=0&&box.x+box.width<=width+1);
    assert(!requests.some(url=>/_(set_profile_photo|dismiss_portrait|restore_portrait)$/.test(url)));
    await next.click();
    await gallery.getByRole('heading',{name:/Wilma Marie Hillman/}).waitFor();
    await gallery.getByText('Wilma archive image').waitFor();
    const nav=page.waitForEvent('framenavigated',frame=>frame===page.mainFrame());
    await page.evaluate(()=>{localStorage.removeItem('lazy-acres-ancestry-archive-session');window.dispatchEvent(new Event('focus'));});
    await nav;
    await openWilma();
    assert.equal(await next.count(),0);
   }
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log('Wilma’s picker: anonymous hidden, reader/editor can skip, dismissals respected, direct open, wrap, sign-out and no writes.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
