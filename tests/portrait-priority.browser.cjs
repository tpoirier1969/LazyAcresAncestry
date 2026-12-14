const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8133';
const focusId = 'I40538615779';
const photo = '10000000-1000-4000-8000-000000000000';
const makeRow = (gedcom_id, photo_id) => ({ gedcom_id, photo_id, crop_x:.24, crop_y:.22, crop_width:.29, crop_height:.39 });
(async()=>{
 const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_EXECUTABLE, args:['--no-sandbox','--disable-webgl'] });
 try {
  const page = await browser.newPage({ viewport:{width:1440,height:950} });
  const bytes = await page.evaluate(()=>{const c=document.createElement('canvas'); c.width=540;c.height=400;
   const ctx=c.getContext('2d');ctx.fillStyle='#a03050';ctx.fillRect(0,0,540,400);
   return c.toDataURL('image/jpeg').split(',')[1];
  });
  const rows = ['I40538616653','I40538615602','I40538615582','I40538615585','I40538615615','I40538615631']
   .map((person, index)=>makeRow(person,'20000000-1000-4000-8000-'+String(index).padStart(12,'0')));
  rows.push(makeRow(focusId, photo));
  let countCompleted=false, visits=[];
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin)return route.continue();
   const path=url.pathname, headers={'access-control-allow-origin':origin,'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
   let json=[];
   if(path.endsWith('_person_photo_counts')){ await new Promise(r=>setTimeout(r,12000));countCompleted=true; }
   if(path.endsWith('_profile_photo_index'))json=rows;
   if(path.endsWith('_get_thumbnail')){
    const id=req.postDataJSON().p_photo_id; visits.push(id);
    if(id===photo && visits.filter(x=>x===photo).length===1) return route.fulfill({headers,status:503,json:{message:'Transient failure'}});
    if(id!==photo) await new Promise(r=>setTimeout(r,4000));
    json=bytes;
   }
   return route.fulfill({headers,json});
  });
  await page.goto(origin+'/family-tree.html?person='+focusId);
  const img=page.locator('#profilePhotoBtn img');
  await img.waitFor({timeout:9000});
  assert.equal(await img.evaluate(el=>el.naturalWidth||240),240);
  assert.equal(visits[0],photo,'The focused person must be fetched first, even if their index row is last');
  assert.equal(visits.filter(x=>x===photo).length,2,'Retry a failed thumbnail once');
  assert.equal(countCompleted,false,'Slow photo counts must not block the portrait');
  console.log('Focused portrait rendered before slow counts/faraway requests and recovered after a thumbnail failure');
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
