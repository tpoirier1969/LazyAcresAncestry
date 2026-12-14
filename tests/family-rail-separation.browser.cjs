// Run against a read-only local checkout with Playwright and Chromium.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8127/family-tree.html');
assert(['127.0.0.1','localhost','[::1]'].includes(entry.hostname));

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl']});
  try {
    for (const width of [1801,390]) {
      const page = await browser.newPage({viewport:{width,height:width>500?957:844},
        reducedMotion:'reduce',isMobile:width<500,hasTouch:width<500});
      const errors=[];
      page.on('pageerror', error=>errors.push(error.message));
      await page.route('**/*',async route=>{
        const url=new URL(route.request().url());
        if(url.origin!==entry.origin)return route.fulfill({json:[]});
        if(!url.pathname.endsWith('/src/app.js'))return route.continue();
        const response=await route.fetch();
        const body=(await response.text()).replace('const scene = new GlobeScene(canvas, selectPerson);',
          'const scene = new GlobeScene(canvas, selectPerson); window.testScene=scene; window.testSelect=selectPerson;');
        return route.fulfill({response,body});
      });
      await page.goto(entry.href);
      await page.waitForFunction(()=>window.testScene?.relationshipPlan.ready && window.testScene?.fullPeople.length>9000);
      const testBranch = async (min) => {
        const result=await page.evaluate(async()=>{
          const scene=window.testScene;
          const {familyRouteParts,clearsFamilyRails}=await import('./src/scene.js');
          const routes=scene.relationshipPlan.familyRoutes;
          const rails=routes.flatMap(route=>familyRouteParts(route)
            .filter(part=>part.key==='rail')
            .map(({points:[[a,y],[b]]})=>({id:route.familyId,y,left:Math.min(a,b),right:Math.max(a,b)})));
          const overlaps=rails.flatMap((a,i)=>rails.slice(i+1).filter(b=>
            Math.abs(a.y-b.y)<.16 && Math.min(a.right,b.right)-Math.max(a.left,b.left)>.02
          ).map(b=>[a.id,b.id]));
          const blocked=[...scene.ancestorButtons.values()].filter(b=>!clearsFamilyRails(
            {x:parseFloat(b.style.left),y:parseFloat(b.style.top)},
            parseFloat(b.style.getPropertyValue('--tree-arrow-radius')),scene.projectedFamilyRails,b.dataset.personId
          )).length;
          const mismatches=routes.flatMap(r=>r.parents.flatMap(from=>r.children.filter(({id})=>
            !scene.relationships.some(e=>e.type==='parent' && e.from===from && e.to===id)
          ).map(c=>[from,c.id])));
          return {overlaps,blocked,mismatches,count:scene.visibleIds.size};
        });
        assert.deepEqual(result.overlaps,[],JSON.stringify(result));
        assert.equal(result.blocked,0,JSON.stringify(result));
        assert.deepEqual(result.mismatches,[]);
        assert(result.count>=min);
      };
      // Select Tony without repacking the home view, as in the report.
      await page.evaluate(()=>window.testSelect('I40538615166'));
      await page.waitForFunction(()=>!window.testScene.focusFrame && window.testScene.focusedId==='I40538615166');
      await testBranch(50);
      // Then open the entire separate Bucco branch, which has more crossings.
      await page.evaluate(()=>{const s=window.testScene;s.setViewTarget('I40538615166');s.focus('I40538615166');});
      await page.waitForFunction(()=>window.testScene.relationshipPlan.ready && !window.testScene.focusFrame);
      await testBranch(90);
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('Bucco home and focused branch rails stay distinct at desktop and phone widths');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
