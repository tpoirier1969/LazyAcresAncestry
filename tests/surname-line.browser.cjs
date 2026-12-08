const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{
 const entry=new URL(process.env.ENTRY || 'http://127.0.0.1:8355/family-tree.html');
 const remote=entry.protocol==='https:', proxy=remote&&new URL(process.env.HTTPS_PROXY||process.env.https_proxy);
 entry.searchParams.set('person','I40538616551');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl'],...(proxy?{proxy:{server:proxy.origin}}:{})});
 try { for(const width of [1280,390]) {
  const p=await browser.newPage({viewport:{width,height:850},isMobile:width<500,hasTouch:width<500,ignoreHTTPSErrors:remote,reducedMotion:'reduce'});
  await p.route('**/*',r=>new URL(r.request().url()).origin===entry.origin?r.continue():r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
  await p.goto(entry.href,{timeout:90000});
  const panel=p.locator('#personPanel');
  await panel.getByRole('heading',{name:'Tod Poirier'}).waitFor({timeout:40000});
  await p.evaluate(async()=>{
   const {GlobeScene}=await import('./src/scene.js?appv='+window.__lazyAcresRelease);
   const show=GlobeScene.prototype.showRelationshipPath;
   GlobeScene.prototype.showRelationshipPath=function(...args){window.__checkedLineScene=this;return show.apply(this,args)};
  });
  if(width<500)await p.getByRole('button',{name:'Family atlas menu'}).click();
  const extend=p.getByRole('button',{name:'Extend this line'});
  await extend.click();
  await p.getByRole('status').filter({hasText:'Poirier line · 14 generations'}).waitFor();
  const result=await p.evaluate(()=>{
   const scene=window.__checkedLineScene;
   return scene&&{v:window.__lazyAcresRelease,visible:[...scene.visibleIds],controls:scene.parentBranchFamilies.length+scene.branchFamilies.length,
    linkCount:scene.relationships.length,ordinary:[...scene.relationshipView.baseVisibleIds]};
  });
  assert.ok(result,'actual loaded scene was observed');
  if(process.env.EXPECTED_VERSION) assert.equal(result.v,process.env.EXPECTED_VERSION);
  assert.equal(new Set(result.visible).size,29);
  assert.equal(result.linkCount,42);
  assert.ok(result.visible.includes('I352460452290'));
  assert.ok(!result.visible.includes('I352435523781'),'unrelated spouse line stays hidden');
  assert.equal(result.controls,0);
  assert.equal(await p.locator('#personPanel').evaluate(el=>el.classList.contains('open')),false);
  await p.waitForFunction(()=>window.__checkedLineScene.hitAreas.length===29&&!window.__checkedLineScene.focusFrame);
  const framing = await p.evaluate(()=>{
   const s=window.__checkedLineScene, rect=s.canvas.getBoundingClientRect();
   const top=Math.max(rect.top,document.querySelector('.tree-hud').getBoundingClientRect().bottom,
    document.querySelector('.search-shell').getBoundingClientRect().bottom)-rect.top;
   const bottom=Math.min(rect.bottom,document.querySelector('.line-focus-status').getBoundingClientRect().top,
    document.querySelector('.interaction-hint').getBoundingClientRect().top)-rect.top;
   return {outside:s.hitAreas.filter(h=>h.x<0||h.x>rect.width||h.y<top||h.y>bottom).map(h=>h.id),
    selected:s.focusedId, gap:s.cameraGap, oldGap:s.relationshipView.camera.gap};
  });
  assert.deepEqual(framing.outside,[]);
  assert.equal(framing.selected,'I40538616551');
  assert(framing.gap>framing.oldGap,JSON.stringify(framing));
  if(process.env.SHOT_DIR) await p.screenshot({path:process.env.SHOT_DIR+'/surname-'+width+'.png'});
  await p.mouse.move(width*.55,440);
  await p.mouse.wheel(0,-280);
  await p.waitForFunction(gap=>Math.abs(window.__checkedLineScene.cameraGap-gap)>.2,framing.gap);
  if(width<500)await p.getByRole('button',{name:'Family atlas menu'}).click();
  await p.getByRole('button',{name:'Back to tree'}).click();
  assert.equal(await p.locator('#personPanel').evaluate(el=>el.classList.contains('open')),true);
  await p.getByRole('status').filter({hasText:'Poirier line'}).waitFor({state:'hidden'});
  const restored=await p.evaluate(()=>{
   const s=window.__checkedLineScene;return {view:s.viewTargetId,temporary:!!s.relationshipView,ordinary:[...s.baseVisibleIds],gap:s.cameraGap};
  });
  assert.deepEqual(restored,{view:'I40538616551',temporary:false,ordinary:result.ordinary,gap:framing.oldGap});
  console.log(width+'px: 14 generations fit within the usable screen; previous view restored');
  await p.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
