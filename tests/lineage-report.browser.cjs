const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const entry=new URL(process.env.TREE_ENTRY||'http://127.0.0.1:8267/family-tree.html');
const local=['127.0.0.1','localhost'].includes(entry.hostname);
const id='I_LAA_PRIVATE_LINEAGE_FIXTURE',name='Synthetic Private Lineage Relative';
const key='lazy-acres-ancestry-archive-session';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--disable-webgl','--no-sandbox']});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  let graphCalls=0;
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===entry.origin)return route.continue();
   const options={headers:{'access-control-allow-origin':entry.origin,'access-control-allow-headers':'authorization,apikey,content-type','access-control-allow-methods':'GET,POST,OPTIONS'}};
   if(req.method()==='OPTIONS')return route.fulfill({...options,status:204});
   if(u.pathname.endsWith('_private_family_graph')){
    graphCalls++;
    return route.fulfill({...options,json:req.headers().authorization==='Bearer fixture-approved'?[{payload:{people:[{id,name,sex:'U'}],families:[{id:'F2166',children:[{id,pedigree:'birth'}]}]}}]:[]});
   }
   return route.fulfill({...options,json:[]});
  });
  const url=new URL(entry);url.searchParams.set('person','I352251011921');
  const page=await ctx.newPage();page.on('pageerror',e=>console.log('pageerror',e.message));
  await page.goto(url.href);
  const panel=page.locator('#personPanel');
  await panel.getByRole('heading',{name:/Basile Laperche/}).waitFor({timeout:60000});
  const button=panel.getByRole('button',{name:'Lineage report'});await button.click();
  const dialog=page.getByRole('dialog',{name:/Lineage report for Basile/});
  await dialog.getByRole('heading',{name:'Ancestors',exact:true}).waitFor();
  await dialog.getByRole('heading',{name:'Descendants',exact:true}).waitFor();
  assert.match(await dialog.innerText(),/Generation 1 · Children/);
  assert.match(await dialog.innerText(),/Marie-Amable Lacasse/);
  assert(!((await dialog.innerText()).includes(name)));
  assert.equal(graphCalls,0);
  const bounds=await dialog.boundingBox();assert(bounds.width<=390 && bounds.height<=844);
  await dialog.getByLabel('Report scope').selectOption('descendants');
  assert.equal(await dialog.getByRole('heading',{name:'Ancestors',exact:true}).count(),0);
  const d=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download text'}).click();
  const download=await d;const txt=fs.readFileSync(await download.path(),'utf8');
  assert.match(txt,/DESCENDANTS/);assert.doesNotMatch(txt,/^ANCESTORS$/m);
  assert.match(txt,/Marie-Amable Lacasse/);assert.doesNotMatch(txt,/Synthetic Private/);
  await dialog.getByLabel('Report scope').selectOption('both');
  // PDF is made through the browser print path; generate a print-media PDF
  // through Chromium so pagination and text can be inspected without OS UI.
  await page.evaluate(()=>{window.print=()=>{window.dispatchEvent(new Event('beforeprint'));};});
  await dialog.getByRole('button',{name:'Print / Save PDF'}).click();
  assert.equal(await page.locator('.lineage-print-root').count(),1);
  await page.pdf({path:process.env.LINEAGE_PDF||'/tmp/lineage-test.pdf',preferCSSPageSize:true});
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('.lineage-print-root').count(),0);
  if(process.env.LINEAGE_SCREENSHOT)await page.screenshot({path:process.env.LINEAGE_SCREENSHOT});
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  assert.equal(await dialog.count(),0);
  await page.setViewportSize({width:1280,height:900});
  await button.click();await dialog.waitFor();
  assert((await dialog.boundingBox()).width>390);
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  if(local){
   // Signed-in tree uses only authorized graph and includes protected people.
   await page.evaluate(([key])=>localStorage.setItem(key,JSON.stringify({access_token:'fixture-approved',expires_at:4102444800})),[key]);
   const privateUrl=new URL(entry);privateUrl.searchParams.set('person',id);await page.goto(privateUrl.href);
   await page.locator('#sourcePill').filter({hasText:'Complete GEDCOM'}).waitFor({timeout:60000});
   // Private IDs are deliberately not deep-linkable, use real search instead.
   await page.locator('#searchInput').fill(name);
   await page.locator('#searchResults button').filter({hasText:name}).click({timeout:60000});
   await panel.getByRole('heading',{name}).waitFor();
   await panel.getByRole('button',{name:'Lineage report'}).click();
   const pd=page.getByRole('dialog',{name:'Lineage report for '+name});
   await pd.waitFor();assert.match(await pd.innerText(),/Generation 1 · Parents/);
   const privDownload=page.waitForEvent('download');await pd.getByRole('button',{name:'Download text'}).click();
   assert.match(fs.readFileSync(await (await privDownload).path(),'utf8'),new RegExp(name));
   // On stale session, clicking download must not create another file.
   await page.evaluate(key=>localStorage.removeItem(key),key);
   await pd.getByRole('button',{name:'Download text'}).click();
   assert.equal(await pd.count(),0);
  }
  console.log('Lineage dialog, mobile and desktop layout, text download, print PDF and authorized private graph passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
