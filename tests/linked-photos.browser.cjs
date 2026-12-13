const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const tree = new URL(process.env.TREE_URL || 'http://127.0.0.1:8133/family-tree.html');
const portrait = 'https://pgsnys.org/wp-content/uploads/2023/05/SearchersIssue65_Spring2014.pdf#page=12';
const source = 'Portrait of Carl Dysarz and Francisca Aszyk';

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl'],
    ...(tree.protocol==='https:'&&process.env.HTTPS_PROXY?{proxy:{server:new URL(process.env.HTTPS_PROXY).origin}}:{})});
  try{
    for(const [width,id,archiveCount] of [[390,'I_LAA_CARL_DYSARZ_WYSIN',0],[1280,'I_LAA_FRANCISCA_ASZYK_WYSIN',2]]){
      const target = new URL(tree); target.searchParams.set('person',id);
      const context = await browser.newContext({viewport:{width,height:850},hasTouch:width<500,isMobile:width<500,ignoreHTTPSErrors:true});
      await context.addInitScript(()=>{
        const original=CanvasRenderingContext2D.prototype.fillText;
        window.frameCounts=[];
        CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
          if(this.fillStyle==='#ffd45c')window.frameCounts.push(text);
          return original.call(this,text,x,y,...rest);
        };
      });
      let archiveUnavailable=false;
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url()),p=url.pathname;
        if(url.origin===tree.origin)return route.continue();
        const headers={'access-control-allow-origin':tree.origin,'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
        if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
        if(p.endsWith('_person_photo_grid')){
          if(archiveUnavailable)return route.fulfill({headers,status:503,json:{message:'Test outage'}});
          return route.fulfill({headers,json:Array.from({length:archiveCount},(_,i)=>({photo_id:'p'+i,title:'Archive test '+i,has_preview:false}))});
        }
        if(p.endsWith('_person_photo_counts'))return route.fulfill({headers,json:[{gedcom_id:id,photo_count:archiveCount}]});
        return route.fulfill({headers,json:[]});
      });
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(target.href);
      const photos = page.getByRole('button',{name:'Photos ('+(archiveCount+1)+')',exact:true});
      await photos.waitFor();
      await page.waitForFunction(expected=>window.frameCounts.includes(expected),String(archiveCount+1));
      await photos.click();
      const photoDialog=page.getByRole('dialog',{name:'Person photo gallery'});
      let photoLink=photoDialog.getByRole('link',{name:new RegExp(source)});
      await photoLink.waitFor();
      assert.equal(await photoLink.getAttribute('href'),portrait);
      await photoDialog.getByRole('button',{name:'Close',exact:true}).click();
      const recordsButton=page.locator('#personRecordsBtn');
      const compact=await recordsButton.isVisible();
      if(compact)await recordsButton.click();
      const records=compact
        ? page.getByRole('dialog',{name:/saved records for/i})
        : page.locator('#personPanel .inline-person-records');
      const recordLink=records.locator('.saved-record').filter({hasText:source}).getByRole('link',{name:'Open photo source'});
      await recordLink.waitFor();
      assert.equal(await recordLink.getAttribute('href'),portrait);
      if(compact)await records.getByRole('button',{name:'Close records'}).click();
      archiveUnavailable=true;
      await photos.click();
      await photoDialog.getByText(/Unable to load archive photos/).waitFor();
      assert.equal(await photoLink.getAttribute('href'),portrait);
      assert.deepEqual(errors,[]);
      console.log(width,'px: canvas count, Photos, Saved Records, and archive-outage fallback passed');
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
