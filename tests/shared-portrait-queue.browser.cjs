// Serves the actual tree with synthetic archive RPCs. No production writes.
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const target = new URL(process.env.TREE_URL || 'http://127.0.0.1:8151/family-tree.html');
assert(['127.0.0.1','localhost','[::1]'].includes(target.hostname));
const personId = 'I40538615635'; // Public archive candidate with no built-in portrait.
target.searchParams.set('person',personId);

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
  let dismissed=true, reviewed=0, publicReads=0;
  const errors=[];
  const open=async(role,width)=>{
    const context=await browser.newContext({viewport:{width,height:850},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
    await context.addInitScript(({role})=>{
      if(role!=='anon'&&!sessionStorage.getItem('test-archive-seeded')){
        localStorage.setItem('lazy-acres-ancestry-archive-session',JSON.stringify({
          access_token:role,expires_at:Date.now()/1000+3600,
        }));
        sessionStorage.setItem('test-archive-seeded','1');
      }
    },{role});
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),s=url.pathname;
      if(url.origin===target.origin)return route.continue();
      const headers={'access-control-allow-origin':target.origin,
        'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
      if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
      const auth=req.headers().authorization;
      const state=dismissed?[{gedcom_id:personId}]:[];
      let json=[];
      if(s.endsWith('_archive_editors'))json=role==='editor'?[{user_id:'test'}]:[];
      if(s.endsWith('_person_photo_counts'))json=[{gedcom_id:personId,photo_count:1}];
      if(s.endsWith('_person_photo_grid'))json=[{photo_id:'abc',title:'Test archive image',has_preview:false}];
      if(s.endsWith('_shared_portrait_dismissals')){
        assert.equal(auth,undefined);
        json=state;publicReads++;
      }
      if(s.endsWith('_review_portrait_dismissals')){
        assert.equal(auth,'Bearer editor');
        json=state;reviewed++;
      }
      if(s.endsWith('_dismiss_portrait')||s.endsWith('_restore_portrait')){
        assert.equal(auth,'Bearer editor');
        assert.equal(req.postDataJSON().p_gedcom_id,personId);
        dismissed=s.endsWith('_dismiss_portrait');
        json=true;
      }
      return route.fulfill({headers,json});
    });
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(target.href);
    return page;
  };
  const queue=(page,n)=>page.getByRole('button',{name:'Missing portraits ('+n+')',exact:true});
  const review=page=>page.getByRole('button',{name:'Review dismissed',exact:true});
  const refresh=page=>page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  try{
    const phone=await open('anon',390);
    const editor=await open('editor',1280);
    const other=await open('unauthorized',1280);
    const publicDesktop=await open('anon',1280);
    const signedIn=[editor,other];
    const assertHidden=async(page)=>{
      await page.waitForFunction(()=>document.getElementById('sourcePill')?.textContent.includes('GEDCOM'),null,{timeout:60000});
      assert.equal(await page.locator('.portrait-queue').isVisible(),false);
      assert.equal(await page.getByRole('button',{name:/missing portraits/i}).count(),0);
    };
    await Promise.all([phone,publicDesktop].map(assertHidden));
    await Promise.all(signedIn.map(p=>queue(p,0).waitFor()));
    assert.equal(await review(phone).count(),0);
    assert.equal(await review(other).count(),0);
    assert.equal(await review(editor).count(),1);
    await review(editor).click();
    await editor.getByRole('dialog',{name:'Dismissed portraits'}).getByRole('button',{name:/return .+ to the queue/i}).click();
    await editor.getByRole('dialog',{name:'Dismissed portraits'}).getByRole('button',{name:'Close',exact:true}).click();
    await Promise.all([other].map(refresh));
    await Promise.all(signedIn.map(p=>queue(p,1).waitFor()));
    await queue(editor,1).click();
    await editor.getByRole('dialog',{name:'Missing Portraits',exact:true}).locator('.picker-queue-list button').click();
    const gallery=editor.getByRole('dialog',{name:'Person photo gallery'});
    await gallery.getByRole('button',{name:'No Usable Portrait',exact:true}).click();
    await gallery.waitFor({state:'hidden'});
    await Promise.all([other].map(refresh));
    await Promise.all(signedIn.map(p=>queue(p,0).waitFor()));
    dismissed=false; // Fixture for server-side reactivation when new evidence arrives.
    await Promise.all(signedIn.map(refresh));
    await Promise.all(signedIn.map(p=>queue(p,1).waitFor()));
    const logout=editor.waitForEvent('framenavigated',frame=>frame===editor.mainFrame());
    await editor.evaluate(()=>{localStorage.removeItem('lazy-acres-ancestry-archive-session');window.dispatchEvent(new Event('focus'));});
    await logout;
    await assertHidden(editor);
    assert.ok(reviewed>=3 && publicReads>=6);
    assert.deepEqual(errors,[]);
    console.log('Actual tree: no signed-out queue on mobile or desktop; signed-in queue, editor-only restore and dismissal, reactivation and sign-out verified.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
