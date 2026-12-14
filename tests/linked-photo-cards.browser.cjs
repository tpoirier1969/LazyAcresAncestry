const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:8133';
const external='https://www.stantontownship.com/history-assets/images/Frank-Klara-Eilola-1-Medium.jpg';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const bytes=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=32;return c.toDataURL('image/jpeg').split(',')[1];});
  let catalogDelivered=false, tagsBeforeCatalog=false, editor=false, sourceMatches=false, saveRequest;
  const archiveId='10000000-1000-4000-8000-000000000001';
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.origin===origin)return route.continue();
   if(url.href===external)return route.fulfill({body:Buffer.from(bytes,'base64'),contentType:'image/jpeg'});
   const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
   let json=[];
   if(p.endsWith('_archive_count'))json=1;
   if(p.endsWith('_public_gallery')){
    await new Promise(r=>setTimeout(r,1100));catalogDelivered=true;
    json=[{id:archiveId,title:'Family group portrait',published:true,thumbnail_path:'db/test.jpg'}];
   }
   if(p.endsWith('_lightroom_link_index')&&!catalogDelivered)tagsBeforeCatalog=true;
   if(p.endsWith('_person_photo_grid'))json=[{photo_id:archiveId,title:'Family group portrait',has_preview:true}];
   if(p.endsWith('_person_photo_counts'))json=['I40538616845','I40538616861'].map(gedcom_id=>({gedcom_id,photo_count:1}));
   if(p.endsWith('_get_thumbnail'))json=bytes;
   if(p.endsWith('_archive_editors')&&editor)json=[{user_id:'fixture'}];
   if(p.endsWith('_photos')&&editor&&sourceMatches){
    assert.equal(url.searchParams.get('id'),'in.('+archiveId+')');
    json=[{id:archiveId,published:true,source_url:external}];
   }
   if(p.endsWith('_set_profile_photo')){saveRequest=req.postDataJSON();json=true;}
   return route.fulfill({headers,json});
  });
  await page.goto(origin+'/photos.html');
  await page.locator('#gallery').getByRole('button',{name:/Family group portrait/}).waitFor();
  assert.equal(tagsBeforeCatalog,true,'Independent Lightroom metadata loads while the catalog is in flight');
  for(const id of ['I40538616845','I40538616861']){
   await page.goto(origin+'/family-tree.html?person='+id);
   await page.getByRole('button',{name:'Photos (2)',exact:true}).click();
   const d=page.getByRole('dialog',{name:'Person photo gallery'});
   await d.getByText('2 photos · 1 archive photo · 1 linked photo',{exact:true}).waitFor();
   assert.equal(await d.locator('.picker-grid .picker-card').count(),2);
   const photo=d.getByRole('link',{name:'Frank & Klara Eilola (portrait) — open linked photo'});
   assert.equal(await photo.getAttribute('href'),external);
   await page.waitForFunction(()=>document.querySelector('.picker-source-card img')?.naturalWidth===32);
   assert.equal(await d.getByRole('button',{name:/Family group portrait/}).count(),1);
  }
  editor=true;
  await page.addInitScript(()=>localStorage.setItem('lazy-acres-ancestry-archive-session',JSON.stringify({access_token:'fixture-editor',expires_at:4102444800})));
  for(const matches of [false,true]){
   sourceMatches=matches;
   await page.goto(origin+'/family-tree.html?person=I40538616845');
   await page.getByRole('button',{name:'Photos (2)',exact:true}).click();
   const d=page.getByRole('dialog',{name:'Person photo gallery'});
   if(!matches) {
    await d.getByText('To crop this photo, first add a permitted copy to the archive and tag this person.').waitFor();
    assert.equal(await d.getByRole('button',{name:'Crop linked photo'}).count(),0);
   } else {
    await d.getByRole('button',{name:'Crop linked photo'}).click();
    await d.getByRole('button',{name:'Use as Profile Photo'}).click();
    await d.getByText(/Profile photo saved for Frank/).waitFor();
    assert.equal(saveRequest.p_photo_id,archiveId);
    assert.equal(saveRequest.p_gedcom_id,'I40538616845');
   }
  }
  console.log('Frank and Klaara each show two visual photo cards, with the archive count and linked source distinguished; archive metadata started before catalog completion.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
