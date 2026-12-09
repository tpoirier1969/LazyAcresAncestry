const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{const base=process.env.BASE||'http://127.0.0.1:8287',proxy=process.env.BASE?new URL(process.env.HTTPS_PROXY||process.env.https_proxy):null;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl'],...(proxy?{proxy:{server:proxy.origin}}:{})});
try {for(const width of [390,1280]) {
 const c=await browser.newContext({viewport:{width,height:850},hasTouch:width<500,isMobile:width<500,reducedMotion:'reduce',ignoreHTTPSErrors:!!proxy});
 await c.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
 const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+(proxy?'/LazyAcresAncestry':'')+'/family-tree.html?person=I352545065634');
 await p.getByRole('heading',{name:'Conrad III of Hohenstaufen'}).waitFor({timeout:30000});
 const deployed=await p.evaluate(async()=>{
  const file=new URL('./src/version.js',document.baseURI);
  file.searchParams.set('readback',String(Date.now()));
  const response=await fetch(file,{cache:'no-store'});
  return response.ok && (await response.text()).match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/i)?.[1];
 });
 assert.match(deployed,/^\d+\.\d+\.\d+$/);
 if(process.env.EXPECTED_VERSION)assert.equal(deployed,process.env.EXPECTED_VERSION);
 assert.equal(await p.locator('#appVersion').textContent(),'v'+deployed);
 await p.locator('#personCloseInner').click();
 if(width<500){
  const rail=p.locator('#atlasRail'),toggle=p.locator('#atlasRailToggle,.rail-toggle').first();
  if(!await rail.locator('[data-action="people"]').isVisible())await toggle.click();
 }
 await p.locator('#atlasRail [data-action="people"]').click();
 await p.getByRole('heading',{name:'Family index'}).waitFor();
 const filter=p.getByLabel('Distinction'), counts={};
 for(const v of ['royalty','nobility','military','clergy','indigenous','filles-du-roi','settlement']){
  await filter.selectOption(v);
  const total=(await p.locator('#peopleCount').innerText()).match(/of (\d+) matches/)?.[1];
  assert(total!==undefined,v);counts[v]=Number(total);
  const num=await p.locator('#peopleIndex button').count();
  assert(num<=50);
  if(v==='filles-du-roi')assert.equal(counts[v],13);
  if(v==='indigenous'){assert.equal(num,3);assert.equal(counts[v],3);}
  else assert(counts[v]>0,v);
 }
 await p.locator('#peopleIndex button').first().click();
 const proof=p.locator('#personPanel').getByText('Europe to the Americas',{exact:true});await proof.waitFor();
 assert.match(await proof.locator('..').innerText(),/Residence|Naturalization/);
 const peopleButton=p.locator('#atlasRail [data-action="people"]');
 if(width<500 && !await peopleButton.isVisible())await p.locator('#atlasRailToggle,.rail-toggle').first().click();
 await peopleButton.click();
 await p.getByLabel('Distinction').selectOption('filles-du-roi');
 for(const [id,entry] of [['I40538615025',472],['I48574661187',881],['I350134546022',594],['I350134546048',214]]){
  await p.locator('#peopleIndex button[data-id="'+id+'"]').click();
  await p.locator('#personPanel').getByText('Fille du roi',{exact:true}).waitFor();
  await p.getByRole('link',{name:'Société d’histoire des Filles du Roy, entry '+entry}).waitFor();
  if(width<500 && !await peopleButton.isVisible())await p.locator('#atlasRailToggle,.rail-toggle').first().click();
  await peopleButton.click();
  await p.getByLabel('Distinction').selectOption('filles-du-roi');
 }
 await p.getByRole('heading',{name:'Family index'}).waitFor();
 await p.getByLabel('Distinction').selectOption('indigenous');
 await p.locator('#peopleIndex button[data-id="I350181028221"]').click();
 const indigenous=p.locator('#personPanel').getByText('Indigenous identity',{exact:true});
 await indigenous.waitFor();
 assert.match(await indigenous.locator('..').innerText(),/Recorded in a historical source/);
 assert.doesNotMatch(await indigenous.locator('..').innerText(),/%|Self-identified/);
 await p.getByRole('link',{name:'1706 Port-Royal marriage register'}).waitFor();
 if(width<500 && !await peopleButton.isVisible())await p.locator('#atlasRailToggle,.rail-toggle').first().click();
 await peopleButton.click();
 await p.getByLabel('Distinction').selectOption('indigenous');
 await p.locator('#peopleIndex button[data-id="I350179551789"]').click();
 const descent=p.locator('#personPanel').getByText('Indigenous descent',{exact:true});
 await descent.waitFor();
 assert.match(await descent.locator('..').innerText(),/Through Marie Aubois in the recorded tree/);
 assert.doesNotMatch(await descent.locator('..').innerText(),/Self-identified|%/);
 assert.equal(await descent.locator('..').getByRole('link',{name:'Marie Aubois'}).getAttribute('href'),'?person=I350181028221');

 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 assert.deepEqual(errors,[]);
 console.log(width,JSON.stringify(counts));await c.close();
}}finally{await browser.close()}})().catch(e=>{console.error(e.message);process.exitCode=1})
