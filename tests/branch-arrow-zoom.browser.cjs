const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const entry=new URL(process.env.ENTRY||'http://127.0.0.1:8389/family-tree.html');
entry.searchParams.set('person','I40538616551');
(async()=>{
 const remote=entry.protocol==='https:',proxy=remote&&new URL(process.env.HTTPS_PROXY||process.env.https_proxy);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl'],...(proxy?{proxy:{server:proxy.origin}}:{})});
 try{await Promise.all([320,375,390,430,1280].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:850},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce',ignoreHTTPSErrors:remote});
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==entry.origin)return route.fulfill({json:[],headers:{'access-control-allow-origin':'*'}});
   if(!url.pathname.endsWith('/src/app.js'))return route.continue();
   const response=await route.fetch();
   await route.fulfill({response,body:(await response.text()).replace('const scene = new GlobeScene(canvas, selectPerson);','const scene = new GlobeScene(canvas, selectPerson); window.testScene=scene;')});
  });
  await page.goto(entry.href,{timeout:90000});
  await page.locator('#personPanel.open #personCloseInner').click();
  if(process.env.EXPECTED_VERSION)assert.equal(await page.locator('#appVersion').textContent(),'v'+process.env.EXPECTED_VERSION);
  const read=async gap=>{
   await page.evaluate(gap=>testScene.focus(testScene.homeId,{fitGap:gap}),gap);
   // Moving the camera queues a paint; the DOM still describes the old view until it runs.
   await page.waitForFunction(gap=>!testScene.focusFrame&&!testScene.needsDraw&&Math.abs(testScene.cameraGap-gap)<.1,gap);
   return page.evaluate(async()=>{
    const {branchControlClearance}=await import('./src/tree-view.js?appv='+window.__lazyAcresRelease);
    const scene=testScene, w=scene.canvas.clientWidth,h=scene.canvas.clientHeight;
    const arrows=Array.from(document.querySelectorAll('.tree-ancestor-arrow'));
    const dom=arrows.map(b=>({x:parseFloat(b.style.left),y:parseFloat(b.style.top),r:parseFloat(getComputedStyle(b,'::before').width)/2}));
    const art=dom.concat(scene.branchControlAreas.map(p=>({...p,r:p.r-(p.label.includes('other family')?3:4)})));
    const clear=branchControlClearance(scene.hitAreas,w,h);
    let collisionCount=0;
    for(const p of art){if(!clear.fits(p.x,p.y,p.r))collisionCount++;clear.reserve(p.x,p.y,p.r);}
    const focus=arrows.find(b=>b.dataset.personId===scene.homeId&&!b.classList.contains('tree-sibling-arrow'));
    return {focus:focus&&parseFloat(getComputedStyle(focus,'::before').width),count:art.length,collisionCount};
   });
  };
  const samples=[];
  for(const gap of [7.2,14,19,32,46]) samples.push({gap,...await read(gap)});
  const drawn=samples.map(sample=>sample.focus).filter(Number.isFinite);
  const diagnosis=JSON.stringify({width,samples});
  assert(samples[0].focus&&drawn.length>1&&drawn.at(-1)<drawn[0],diagnosis);
  for(let i=1;i<drawn.length;i++) assert(drawn[i]<=drawn[i-1],diagnosis);
  for(const value of samples) assert.equal(value.collisionCount,0,diagnosis);
  if(process.env.SHOT_DIR) {await read(19);await page.screenshot({path:process.env.SHOT_DIR+'/arrow-zoom-'+width+'.png'});}
  console.log(width+' px: '+drawn.join(' → ')+' px, no collisions');await page.close();
 }));}finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
