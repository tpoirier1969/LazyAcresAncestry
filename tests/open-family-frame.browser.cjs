// Test the menu action through the real application, with write-free public data.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry=new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8137/family-tree.html');
assert(['localhost','127.0.0.1','[::1]'].includes(entry.hostname));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [1280,390]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==entry.origin)return route.fulfill({json:[]});
    if(!u.pathname.endsWith('/src/app.js')) return route.continue();
    const r=await route.fetch();
    return route.fulfill({response:r,body:(await r.text()).replace('scene.onOpenFamily = openFamilyPicker;',
       'scene.onOpenFamily = openFamilyPicker;window.testFamilyScene=scene;')});
   });
   await page.goto(entry.href);
   await page.waitForFunction(()=>window.testFamilyScene?.fullPeople.length>9000 && document.querySelector('.person-heading'),{},{timeout:90000});
   if(await page.locator('.panel-close').isVisible()) await page.locator('.panel-close').click();
   const before=await page.evaluate(()=>{
    const s=window.testFamilyScene;
    // Isolate a compact, recorded marriage already visible in the running
    // scene. The fit should not inspect or reopen anybody outside this view.
    const pair=s.relationshipPlan.spousePairs.find(([a,b])=>s.positions.has(a)&&s.positions.has(b));
    if(!pair)throw Error('No visible recorded couple in home view');
    const ids=[...s.visibleIds], focus=s.focusedId, records=[...s.relationships];
    s.testFitCalls=0;
    const orig=s.fitOpenFamily;
    s.fitOpenFamily=function(bounds) {
      s.testFitCalls++;
      s.testFitBefore=JSON.stringify(s.captureBrowserView());
      const result=orig.call(s,bounds);
      s.testFitResult=result;
      return result;
    };
    // This part tests a normal small viewport layout, independently of how
    // many default household branches this particular deployment opens.
    const original=s.positions;
    s.positions=new Map(pair.map(id=>[id,original.get(id)]));
    return {ids, focus, records};
   });
   if(width<500)await page.getByRole('button',{name:'Family atlas menu'}).click();
   await page.getByRole('button',{name:'Fit open family'}).click();
   const after=await page.evaluate(()=>{
    const s=window.testFamilyScene;
    return {ids:[...s.visibleIds],focus:s.focusedId,records:s.relationships,
      calls:s.testFitCalls,fit:s.testFitResult};
   });
   assert.equal(after.calls,1);assert(after.fit,'small open family should fit');
   assert.deepEqual(after.ids,before.ids);assert.equal(after.focus,before.focus);assert.deepEqual(after.records,before.records);
   assert.deepEqual(errors,[]);
   if(process.env.TREE_SCREENSHOT_DIR) await page.screenshot({path:process.env.TREE_SCREENSHOT_DIR+'/fit-open-family-'+width+'.png'});
   console.log(width,'Fit open family menu click passed without opening or changing a branch');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
