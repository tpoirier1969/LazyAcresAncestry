// Live browser rendering, with no authenticated requests or backend writes.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry=new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8137/family-tree.html');
assert(['localhost','127.0.0.1','[::1]'].includes(entry.hostname));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [1280,390]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==entry.origin)return route.fulfill({json:[]});
    if(!url.pathname.endsWith('/src/app.js')) return route.continue();
    const response=await route.fetch();
    return route.fulfill({response,body:(await response.text()).replace('scene.onOpenFamily = openFamilyPicker;',
      'scene.onOpenFamily = openFamilyPicker;window.testFamilyScene=scene;window.testSelect=selectPerson;')});
   });
   await page.goto(entry.href);
   await page.waitForFunction(()=>window.testFamilyScene?.fullPeople.length>9000 && document.querySelector('.person-heading'),{},{timeout:90000});
   const family=await page.evaluate(()=>{
    const s=window.testFamilyScene;
    const [id,groups]=[...s.households.byParent].find(([p,gs])=>{
      const nuclear=gs.filter(g=>g.parents.size===2 && g.children.size>0);
      if(nuclear.length!==2 || gs.length!==2) return false;
      const [a,b]=nuclear.map(g=>[...g.parents].find(x=>x!==p));
      return a!==b && ![...nuclear[0].children].some(x=>nuclear[1].children.has(x));
    });
    const data=groups.map(g=>({id:g.id,partner:[...g.parents].find(p=>p!==id),children:[...g.children]}));
    s.setViewTarget(id);window.testSelect(id);
    s.setHouseholdDisplay(id,[data[0].partner],false);
    return {id,groups:data};
   });
   await page.waitForFunction(id=>window.testFamilyScene.focusedId===id && !window.testFamilyScene.focusFrame,family.id);
   const overlay=page.locator('.tree-family-button[data-person-id="'+family.id+'"]');
   const fallback=page.getByRole('button',{name:'Family',exact:true});
   const picker=page.locator('#treeFamilyPicker');
   if(await overlay.isVisible()) await overlay.click();
   else await fallback.click();
   await picker.waitFor();
   const boxes=picker.getByRole('checkbox');
   assert.equal(await boxes.count(),3);
   for(let i=0;i<2;i++) await boxes.nth(i).setChecked(true);
   await page.waitForFunction(({groups})=>groups.every(g=>window.testFamilyScene.visibleIds.has(g.partner)&&g.children.every(c=>window.testFamilyScene.visibleIds.has(c))),family);
   // Close the picker after revealing everyone, then reopen it to hide a spouse.
   await picker.getByRole('button',{name:'Done'}).click();
   await page.waitForFunction(id=>window.testFamilyScene.hasMultipleHouseholds(id)
     && !document.querySelector('[data-open-person-family]')?.hidden,family.id);
   if(await overlay.isVisible()) await overlay.click();
   else await fallback.click();
   await picker.waitFor();
   assert(await boxes.nth(0).isChecked() && await boxes.nth(1).isChecked());
   await boxes.nth(1).setChecked(false);
   await page.waitForFunction(({groups})=>!window.testFamilyScene.visibleIds.has(groups[1].partner)&&groups[1].children.every(c=>!window.testFamilyScene.visibleIds.has(c)),family);
   await page.waitForFunction(id=>window.testFamilyScene.hasMultipleHouseholds(id)
     && !document.querySelector('[data-open-person-family]')?.hidden,family.id);
   // All children with neither spouse selected: only their real parent edges remain.
   await boxes.nth(0).setChecked(false);
   await picker.getByRole('checkbox',{name:'Display All Children'}).setChecked(true);
   const view=await page.evaluate(({id,groups})=>{
     const s=window.testFamilyScene;
     return groups.map(g=>({spouse:s.visibleIds.has(g.partner),
       kids:g.children.map(child=>[s.visibleIds.has(child),s.relationships.some(e=>e.from===id&&e.to===child&&e.familyId===g.id),
         s.relationships.some(e=>e.from===g.partner&&e.to===child&&e.familyId===g.id)])}));
   },family);
   assert(view.every(g=>!g.spouse&&g.kids.every(k=>k[0]&&k[1]&&!k[2])),JSON.stringify(view));
   const rect=await picker.boundingBox();
   assert(rect.x>=0 && rect.x+rect.width<=width+1 && rect.y>=0 && rect.y+rect.height<=845);
   await picker.getByRole('button',{name:'Done'}).click();
   await page.waitForFunction(id=>JSON.parse(localStorage.getItem('lazy_acres_ancestry_tree_view')||'{}').familyChoices?.some(row=>row[0]===id&&row[2]),family.id);
   await page.reload();
   await page.waitForFunction(id=>window.testFamilyScene?.fullPeople.length>9000&&window.testFamilyScene.viewTargetId===id&&window.testFamilyScene.familyChoices.get(id)?.allChildren,family.id,{timeout:90000});
   assert.deepEqual(errors,[]);
   console.log(width,family.id,'multi-spouse, all children, and refresh passed');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
