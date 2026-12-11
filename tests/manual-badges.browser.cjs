const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const app = process.env.TREE_URL || 'http://127.0.0.1:8420/family-tree.html';
const origin = new URL(app).origin;
const id = 'I352484824510';

async function run() {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),
    args:['--no-sandbox','--disable-webgl'],
    ...(process.env.HTTPS_PROXY && !origin.startsWith('http://127.0.0.1')
      ? {proxy:{server:new URL(process.env.HTTPS_PROXY).origin}} : {}),
  });
  try {
    for (const [role, width] of [['editor',1100],['editor-expired',390],['unapproved',390],['anonymous',900],['email-link',390]]) {
      const editor = role.startsWith('editor');
      const context = await browser.newContext({viewport:{width,height:760},isMobile:width===390,hasTouch:width===390,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
      if(role!=='anonymous'&&role!=='email-link')await context.addInitScript(role=>{
        if(localStorage.getItem('lazy-acres-ancestry-archive-session')) return;
        localStorage.setItem('lazy-acres-ancestry-archive-session',JSON.stringify({access_token:'fixture-'+role,refresh_token:'mock-refresh',expires_at:Date.now()/1000+(role==='editor-expired'?-3600:3600)}));
      },role);
      const page=await context.newPage(); let record=null,reads=0,writes=0,denied=false,refreshes=0,readFailure=role==='editor-expired';
      await context.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url()), headers={'access-control-allow-origin':'*',
          'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'};
        if(u.origin===origin)return route.continue();
        if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
        if(u.pathname==='/auth/v1/token'){
          if (u.searchParams.get('grant_type') === 'password') {
            assert.equal(role,'anonymous');
            assert.deepEqual(req.postDataJSON(),{email:'editor@example.invalid',password:'fixture-password'});
            return route.fulfill({headers,json:{access_token:'fixture-editor',expires_in:3600}});
          }
          assert.equal(role,'editor-expired');
          refreshes++;
          return route.fulfill({headers,json:{access_token:'fixture-editor',refresh_token:'rotated',expires_at:Date.now()/1000+3600}});
        }
        if(u.pathname==='/auth/v1/otp'){
          assert.equal(role,'email-link');
          assert.equal(u.searchParams.get('redirect_to'),origin+'/photos.html');
          return route.fulfill({headers,json:{}});
        }
        if(u.pathname.endsWith('_archive_editors')){
          return route.fulfill({headers,json:req.headers().authorization==='Bearer fixture-editor'?[{user_id:'fixture'}]:[]});
        }
        if(u.pathname.endsWith('_private_family_graph'))return route.fulfill({headers,status:503,json:{message:'Protected graph unavailable'}});
        if(u.pathname.endsWith('_public_tree_badges')){
          assert.equal(req.method(),'GET');
          assert.equal(req.headers().authorization,undefined);
          assert.equal(u.searchParams.get('select'),'person_id,badges');
          return route.fulfill({headers,json:editor?(record?[{person_id:id,badges:record.badges}]:[]):[{person_id:id,badges:['military']}]});
        }
        if(u.pathname.endsWith('_tree_badge_assignments')){
          assert.equal(req.headers()['authorization'],'Bearer fixture-editor');
          if(req.method()==='GET'){reads++;if(readFailure)return route.fulfill({headers,status:503,json:{message:'Transient badge read failure'}});return route.fulfill({headers,json:record?[record]:[]});}
          writes++;
          if(denied)return route.fulfill({headers,status:403,json:{message:'Denied'}});
          if(req.method()==='POST'){record=req.postDataJSON();return route.fulfill({headers,json:[record]});}
          if(req.method()==='DELETE'){const before=record;record=null;return route.fulfill({headers,json:before?[before]:[]});}
        }
        return route.fulfill({headers,json:[]});
      });
      await page.goto(app+'?person='+id+'&verify='+Date.now());
      const panel=page.locator('#personPanel'); await panel.getByRole('heading',{name:/Francois Dessureau/i}).waitFor({timeout:25000});
      assert.equal(await page.locator('#appVersion').textContent(),'v'+(await import('../src/version.js')).APP_VERSION);
      assert.equal(await panel.getByRole('button',{name:'Edit badges'}).count(),editor?1:0);
      const account = page.locator('#treeAccountLink');
      const signedOut=role==='anonymous'||role==='email-link';
      assert.equal(await account.innerText(), signedOut ? 'Sign in' : 'Account');
      assert.equal(await account.getAttribute('href'),signedOut?'photos.html?return=tree#login':'photos.html');
      const accountBox = await account.boundingBox();
      assert.ok(accountBox && accountBox.x >= 0 && accountBox.x + accountBox.width <= width);

      if(editor){
        const geometry = await panel.evaluate(el=>{
          const root=el.getBoundingClientRect();
          return {
            overflow:el.scrollWidth-el.clientWidth,
            everyActionFits:[...el.querySelectorAll('.panel-actions button')].every(btn=>{
              const r=btn.getBoundingClientRect();
              return r.left>=root.left && r.right<=root.right;
            }),
          };
        });
        assert.ok(geometry.overflow<=1 && geometry.everyActionFits,'profile actions fit without sideways travel');
        const recordButton = panel.getByRole('button',{name:/Saved records/});
        if (await recordButton.isVisible()) {
          await recordButton.click();
          const records = page.getByRole('dialog',{name:/Saved records for/});
          await records.getByRole('link',{name:'Open record'}).first().waitFor();
          await records.getByRole('button',{name:'Close records'}).click();
          await records.waitFor({state:'hidden'});
          assert.equal(await recordButton.evaluate(el=>document.activeElement===el),true);
        }
        const edit=()=>panel.getByRole('button',{name:'Edit badges'}).click();
        if (role==='editor-expired') {
          assert.equal(refreshes,1);
          await edit();
          await panel.getByRole('alert').filter({hasText:'Couldn’t load saved badges'}).waitFor();
          assert.equal(writes,0);
          readFailure=false;
        }
        await edit();
        const dialog=page.getByRole('dialog',{name:/edit badges/i});
        const military=dialog.getByRole('checkbox',{name:'Military War Standard',exact:true});
        await military.check();
        await dialog.getByRole('status').filter({hasText:'Military War Standard'}).waitFor();
        assert.equal(writes,0);
        assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
        await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
        assert.equal(writes,0);
        await edit();
        await military.check();
        await dialog.getByRole('textbox',{name:'Source or note (optional)'}).fill('Cited by family; not a recorded service event.');
        denied=true;
        await dialog.getByRole('button',{name:'Save badges'}).click();
        await dialog.getByRole('alert').filter({hasText:/couldn’t be confirmed/i}).waitFor();
        assert.equal(record,null);
        denied=false;
        await dialog.getByRole('button',{name:'Save badges'}).click();
        await dialog.waitFor({state:'hidden'});
        assert.equal(record.person_id,id);
        await panel.getByText('Added by an editor',{exact:true}).waitFor();
        assert.equal(await panel.getByText(/Recorded military service:/).count(),0);
        await page.reload(); await panel.getByText('Added by an editor',{exact:true}).waitFor();
        assert.ok(reads>=2);
        await edit(); assert.equal(await military.isChecked(),true);
        await military.uncheck();
        await dialog.getByRole('button',{name:'Save badges'}).click();
        await dialog.waitFor({state:'hidden'});
        await panel.getByText('Added by an editor',{exact:true}).waitFor({state:'hidden'});
        assert.equal(record,null);
        assert.equal(writes,3);
      } else {
        assert.equal(reads,0);
        assert.equal(writes,0);
        await panel.getByText('Added by an editor',{exact:true}).waitFor();
        assert.equal(await panel.getByText('Military War Standard',{exact:true}).count(),1);
        assert.equal(await panel.getByText(/Cited by family/).count(),0);
        if (signedOut) {
          await account.click();
          await page.locator('#login[open] #email').fill('editor@example.invalid');
          assert.equal(new URL(page.url()).hash,'#login');
          const waitForTree = tab => tab.waitForURL(url => url.pathname.endsWith('/family-tree.html'));
          if(role==='anonymous'){
            await page.locator('#password').fill('fixture-password');
            await Promise.all([waitForTree(page),page.locator('#loginForm').getByRole('button',{name:'Sign in',exact:true}).click()]);
            await panel.getByRole('button',{name:'Edit badges'}).waitFor({timeout:25000});
          }else{
            await page.getByRole('button',{name:'Send sign-in link'}).click();
            await page.getByText('Open the email link in this same browser to return to the tree.').waitFor();
            // Match emailed links opened in a fresh tab with the existing redirect URL.
            const callback = await context.newPage();
            await callback.goto(origin+'/photos.html#access_token=fixture-editor&expires_in=3600');
            await waitForTree(callback);
            await callback.locator('#personPanel').getByRole('button',{name:'Edit badges'}).waitFor({timeout:25000});
            assert.equal(new URL(callback.url()).hash,'');
            await callback.close();
            await page.goto(app+'?person='+id);
            await panel.getByRole('button',{name:'Edit badges'}).waitFor({timeout:25000});
          }
          assert.equal(await account.innerText(),'Account');
          assert.equal(writes,0);
        }
      }
      await context.close();
      console.log(role,width,'passed');
    }
  } finally {await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1});
