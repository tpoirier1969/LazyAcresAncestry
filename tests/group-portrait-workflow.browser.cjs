const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createHash}=require('node:crypto');
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:8133';
const I1='I40538615779',I2='I40538615602',I3='I40538616653';
const id='10000000-1000-4000-8000-000000000000',other='20000000-1000-4000-8000-000000000000';
const title='Synthetic group photo',known=[I1,I2,I3];
const row={photo_id:id,title,has_preview:true},personRow={id,title,published:true,thumbnail_path:'db/synthetic',source_catalog_id:'test',audit_source:{fields:{'Genealogy person ID(s)':known.map((id,i)=>'Fixture Person '+(i+1)+': '+id).join('; ')}}};
const original={gedcom_id:I1,photo_id:other,crop_x:0,crop_y:0,crop_width:.4,crop_height:.6};
const saved=new Map([[I1,original],[I3,{...original,gedcom_id:I3}]]);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
 const writes=[],annotationWrites=[];
 try{
  for(const [editor,width] of [[true,390],[false,1280]]){
   const context=await browser.newContext({viewport:{width,height:850},hasTouch:width<500});
   if(editor)await context.addInitScript(()=>localStorage.setItem('lazy-acres-ancestry-archive-session',JSON.stringify({access_token:'fixture-editor',expires_at:4102444800})));
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const bytes=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=480;c.height=300;const ctx=c.getContext('2d');
    ctx.fillStyle='#ea394d';ctx.fillRect(0,0,240,300);ctx.fillStyle='#186cc1';ctx.fillRect(240,0,240,300);
    return c.toDataURL('image/jpeg').split(',')[1];
   });
   const sha=createHash('sha256').update(Buffer.from(bytes,'base64')).digest('hex');
   await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname;
    if(url.origin===origin)return route.continue();
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
    const request=()=>req.postDataJSON();
    let json=[];
    if(p.endsWith('/auth/v1/user'))json={id:'fixture-editor'};
    if(p.endsWith('_photo_annotations')&&req.method()==='POST'){
     assert.equal(editor,true);
     annotationWrites.push(request());
    }
    if(p.endsWith('_photo_annotations')&&req.method()==='GET')json=[{
     id:'fixture-region',photo_id:id,gedcom_id:I3,annotation_type:'person',status:'approved',note:'',
     proposed_changes:{person_name:'Fixture Person 3',value:'identity:identify'},
     region:{x:.7,y:.2,width:.2,height:.4,coordinate_space:'normalized-preview-v1',preview_sha256:sha},
     created_at:'2026-12-01T00:00:00Z',
    }];
    if(p.endsWith('_archive_count'))json=1;
    if(p.endsWith('_archive_editors'))json=editor?[{user_id:'fixture'}]:[];
    if(p.endsWith('_photos')||p.endsWith('_public_gallery'))json=[personRow];
    if(p.endsWith('_person_photo_grid'))json=request().p_gedcom_id===I3?[]:[row];
    if(p.endsWith('_get_thumbnail'))json=bytes;
    if(p.endsWith('_profile_photo_index'))json=[...saved.values()];
    if(p.endsWith('_portrait_people')){
     assert.equal(editor,true);assert.equal(request().p_photo_id,id);
     json=[{label:'First',gedcom_id:I1,certainty:'confirmed'},{label:'Second',gedcom_id:I2,certainty:'confirmed',region:{x:.72,y:.30,width:.12,height:.19,preview_sha256:sha}},{label:'Third',gedcom_id:I3,certainty:'tentative',region:{x:.1,y:.1,width:.2,height:.2,preview_sha256:sha}},
      {label:'Third confirmed',gedcom_id:I3,certainty:'confirmed',region:{x:.1,y:.1,width:.2,height:.2,preview_sha256:sha}},
      {label:'Third second position',gedcom_id:I3,certainty:'tentative',region:{x:.2,y:.5,width:.2,height:.2,preview_sha256:sha}},
      {label:'Stale hash',certainty:'confirmed',region:{x:.1,y:.1,width:.2,height:.2,preview_sha256:'0'.repeat(64)}},
      {label:'Name only',certainty:'tag'},
      ...annotationWrites.map(a=>({label:'First',gedcom_id:I1,certainty:'tentative',region:a.region}))];
    }
    if(p.endsWith('_set_profile_photo')){
     assert.equal(editor,true);
     const r=request();writes.push(r);saved.set(r.p_gedcom_id,Object.fromEntries(Object.entries(r).map(([k,v])=>[k.slice(2),v])));
     json=true;
    }
    return route.fulfill({headers,json});
   });
   const detail=page.locator('#detail');
   await page.goto(origin+'/photos.html');
   await page.locator('#gallery').getByRole('button',{name:new RegExp(title)}).click();
   const firstName=detail.getByRole('button',{name:/Fixture Person 1/});
   await firstName.waitFor();
   if(editor){
    await detail.getByRole('button',{name:'Tag a person',exact:true}).click();
    assert.equal(await detail.locator('#kind').inputValue(),'person');
    assert.equal(await detail.locator('#personChoice').evaluate(el=>document.activeElement===el),true);
    await detail.getByRole('button',{name:/Fixture Person 3/}).click();
    const identification=detail.getByRole('img',{name:'Fixture Person 3 — identification from this photo'});
    await identification.waitFor();
    assert.ok(await identification.evaluate(c=>{const [r,,b]=c.getContext('2d').getImageData(120,150,1,1).data;return b>r;}));
    await firstName.click();
    await detail.getByText('No saved profile crop from this photo.').waitFor();
    const cropLink=detail.getByRole('link',{name:'Crop profile photo for Fixture Person 1'});
    const editorUrl=await cropLink.getAttribute('href');
    assert.match(editorUrl,new RegExp('person='+I1+'&portraitPhoto='+id));
    const tree=await context.newPage();
    tree.on('pageerror',e=>errors.push(e.message));
    await tree.goto(new URL(editorUrl,origin).href);
    const dialog=tree.getByRole('dialog',{name:'Person photo gallery'});
    const cropOther=dialog.getByRole('button',{name:/Crop portrait for /});
    await cropOther.first().waitFor();
    assert.equal(await cropOther.count(),2); // named tags without linked tree IDs cannot be saved
    const savedStrip=dialog.getByRole('region',{name:'Saved face crops from this photo'});
    await savedStrip.getByRole('img').first().waitFor();
    assert.equal(await savedStrip.getByRole('img').count(),3,'only distinct verified regions, including a second region for one person');
    assert.equal(await savedStrip.getByRole('img',{name:/Profile portrait|Stale hash/}).count(),0,'no portrait from another photo or stale face region');
    await dialog.getByRole('button',{name:'Save identification only',exact:true}).click();
    await dialog.getByText(/Identification saved for review/).waitFor();
    assert.equal(await dialog.getByRole('button',{name:'Save identification only',exact:true}).isDisabled(),true);
    assert.deepEqual(saved.get(I1),original,'the existing profile picture is not replaced');
    assert.deepEqual(writes,[],'identification does not call the profile photo RPC');
    assert.equal(annotationWrites.length,1);
    const annotation=annotationWrites[0];
    assert.equal(annotation.photo_id,id);
    assert.equal(annotation.gedcom_id,I1);
    assert.equal(annotation.proposed_changes.value,'identity:identify');
    assert.equal(annotation.region.preview_sha256,sha);
    assert.equal(annotation.region.coordinate_space,'normalized-preview-v1');
    assert.equal(annotation.status,'proposed');
    await savedStrip.getByRole('img',{name:/Tentative identification/}).nth(1).waitFor();
    assert.equal(await savedStrip.getByRole('img').count(),4);
    tree.once('dialog',prompt=>prompt.accept());
    await dialog.getByRole('button',{name:'Use as Profile Photo'}).click();
    await dialog.getByText(/Profile photo saved for/).waitFor();
    await savedStrip.getByRole('img').first().waitFor();
    assert.equal(await savedStrip.getByRole('img').count(),4,'identical profile and identification regions share a thumbnail');
    await cropOther.last().click();
    await dialog.getByText(/not linked to .* profile yet/).waitFor();
    await cropOther.first().click();
    await dialog.getByText(/Profile subject:/).waitFor();
    await cropOther.first().waitFor();
    assert.equal(await cropOther.count(),2);
    await dialog.getByRole('button',{name:'Use as Profile Photo'}).click();
    await dialog.getByText(/Profile photo saved for/).waitFor();
    assert.equal(await savedStrip.getByRole('img',{name:/Profile portrait/}).count(),2);
    const secondLabel=await dialog.locator('.picker-people p').textContent();
    const second=await savedStrip.getByRole('img',{name:secondLabel.replace('Profile subject: ','')+' — Profile portrait',exact:true}).evaluate(c=>{
      const [r,,b]=c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data;
      return b>r;
    });
    assert.equal(second,true,'the strip uses that person’s saved crop from the selected photo');
    assert.deepEqual(writes.map(r=>[r.p_gedcom_id,r.p_photo_id]),[[I1,id],[I2,id]]);
    assert.ok(writes[1].p_crop_x>.55,'verified face marker should seed second person independently');
    assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    await tree.reload();
    assert.ok(!new URL(tree.url()).searchParams.has('portraitPhoto'));
    await tree.close();
   }else{
    assert.equal(await detail.getByRole('link',{name:/Crop profile photo/}).count(),0);
    assert.equal(await detail.getByRole('button',{name:'Tag a person',exact:true}).count(),0);
    await firstName.click();
    await detail.getByRole('img',{name:'Fixture Person 1 — saved profile crop'}).waitFor();
    await detail.getByRole('button',{name:/Fixture Person 2/}).click();
    const crop=detail.getByRole('img',{name:'Fixture Person 2 — saved profile crop'});
    await crop.waitFor();
    assert.ok(await crop.evaluate(c=>{const [r,,b]=c.getContext('2d').getImageData(120,150,1,1).data;return b>r;}));
    await detail.getByRole('button',{name:/Fixture Person 3/}).click();
    await detail.getByText('No saved profile crop from this photo.').waitFor();
    assert.equal(await crop.isVisible(),false);
    await page.goto(origin+'/family-tree.html?person='+I1+'&portraitPhoto='+id);
    await page.getByRole('dialog',{name:'Person photo gallery'}).getByText('All Photos',{exact:false}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Use as Profile Photo'}).count(),0);
    assert.equal(await page.getByRole('button',{name:'Save identification only'}).count(),0);
   }
   assert.deepEqual(errors,[]);
   console.log(width+'px '+(editor?'editor reused one photo for two people':'signed-out gallery showed only same-photo saved crops'));
   await context.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
