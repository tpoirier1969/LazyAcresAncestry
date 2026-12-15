// Serve the project locally or set TREE_URL to the published tree.
// Archive endpoints use synthetic images and never write production data.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const entry=new URL(process.env.TREE_URL||'http://127.0.0.1:8133/family-tree.html');
const first='I40538615779',second='I40538615602'; // existing deceased profiles
const people=[first,second];
const token='portrait-test';

(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_EXECUTABLE,
    args:['--no-sandbox','--disable-webgl'],
    ...(entry.protocol==='https:'&&process.env.HTTPS_PROXY?{proxy:{server:new URL(process.env.HTTPS_PROXY).origin}}:{}),
  });
  try{
    for(const [role,width] of [['editor',1280],['private-family-editor',390],['anonymous',1280]]){
      const signedIn=role.endsWith('editor');
      const context=await browser.newContext({viewport:{width,height:850},hasTouch:width<500,
        isMobile:width<500,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
      await context.addInitScript(({signedIn,token})=>{
        if(signedIn)localStorage.setItem('lazy-acres-ancestry-archive-session',JSON.stringify({
          access_token:token,expires_at:Date.now()/1000+3600,
        }));
        window.fixtureCropDraws=new Set();
        const original=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
          if(image instanceof HTMLImageElement&&image.naturalWidth===240&&image.naturalHeight===300
            &&image.src.startsWith('data:image/jpeg'))window.fixtureCropDraws.add(image.src);
          return original.call(this,image,...args);
        };
      },{signedIn,token});
      const page=await context.newPage(), errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      const images=await page.evaluate(()=>{
        const c=document.createElement('canvas');c.width=32;c.height=40;const ctx=c.getContext('2d');
        return ['#bd136f','#178e61'].map(color=>{
          ctx.fillStyle=color;ctx.fillRect(0,0,c.width,c.height);return c.toDataURL('image/jpeg',.95).split(',')[1];
        });
      });
      await context.route('**/*',async route=>{
        const req=route.request(), url=new URL(req.url()), p=url.pathname;
        if(url.origin===entry.origin){
          if(!p.endsWith('/src/app.js'))return route.continue();
          const res=await route.fetch(),body=(await res.text()).replace('const scene = new GlobeScene(canvas, selectPerson);',
            'const scene = new GlobeScene(canvas, selectPerson); window.fixtureScene=scene;');
          return route.fulfill({response:res,body});
        }
        const headers={'access-control-allow-origin':entry.origin,
          'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
        if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
        if(p.endsWith('_private_family_graph'))return route.fulfill({headers,json:role==='private-family-editor'?[
          {payload:{people:[],families:[]}},
        ]:[]});
        if(p.endsWith('_archive_editors'))return route.fulfill({headers,json:signedIn?[{user_id:token}]:[]});
        if(p.endsWith('_person_photo_counts'))return route.fulfill({headers,json:people.map(gedcom_id=>({gedcom_id,photo_count:2}))});
        if(p.endsWith('_person_photo_grid'))return route.fulfill({headers,json:[{},{}]});
        if(p.endsWith('_profile_photo_index'))return route.fulfill({headers,json:people.map((gedcom_id,i)=>({
          gedcom_id,photo_id:'photo-'+i,crop_x:0,crop_y:0,crop_width:1,crop_height:1,
        }))});
        if(p.endsWith('_get_thumbnail'))return route.fulfill({headers,json:images[Number(req.postDataJSON().p_photo_id.slice(-1))]});
        return route.fulfill({headers,json:[]});
      });
      for(const id of people){
        const url=new URL(entry);url.searchParams.set('person',id);
        await page.goto(url.href);
        await page.waitForFunction(()=>document.querySelector('#profilePhotoBtn img')?.naturalWidth===240);
        await page.waitForFunction(id=>{
          const scene=window.fixtureScene,person=scene?.fullPeople.find(p=>p.id===id);
          const panel=document.querySelector('#profilePhotoBtn img');
          // Verify both the shared record and a real canvas draw of that crop.
          return !!panel&&person?.photo===panel.src&&window.fixtureCropDraws.has(panel.src)
            && scene.people.some(p=>p.id===id && p.photo===panel.src);
        },id,{timeout:6500});
        assert.equal(await page.locator('#personPanel').getByRole('button',{name:'Edit badges'}).count(),signedIn?1:0);
        assert.equal(await page.getByRole('button',{name:'Missing portraits (0)',exact:true}).count(),signedIn?1:0);
      }
      assert.deepEqual(errors,[]);
      console.log(role,width,'both saved portraits reached the panel and tree canvas');
      await context.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
