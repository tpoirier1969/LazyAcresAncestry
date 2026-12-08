const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--disable-webgl'],
  });
  try {
    const page = await browser.newPage();
    const origin = 'http://127.0.0.1:8233';
    const project = process.argv[2] || path.resolve(__dirname, '..');
    await page.route(origin + '/**', async route => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Portrait opacity regression</title>' });
      if (!pathname.startsWith('/src/') || !pathname.endsWith('.js')) return route.abort();
      const body = fs.readFileSync(path.join(project, pathname));
      return route.fulfill({ contentType: 'text/javascript', body });
    });
    await page.goto(origin);
    const result = await page.evaluate(async () => {
      const { GlobeScene } = await import('/src/scene-core.js');
      const { plaqueArtworkGeometry } = await import('/src/plaque.js');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 720;
      const ctx = canvas.getContext('2d');
      const scene = Object.assign(Object.create(GlobeScene.prototype), { ctx, hitAreas: [] });
      const camera = { cx: 360, cy: 400, centerZ: 232.2, focal: 1200, near: .1 };
      const unit = { x: 0, y: 0, z: -1 };
      const person = { id: 'hypothesis', name: 'Historical hypothesis', sex: 'F', royalTitle: 'Queen of the fixture', ancestryResearch: { status: 'speculative' } };
      const render = color => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        scene.drawPlaque({ person, unit, projected: { z: 7.2 } }, camera);
        const { placement, width, height } = scene.hitAreas.at(-1);
        const { cx, cy, ry } = plaqueArtworkGeometry(width).portrait;
        const sample = (x, y) => {
          const u = x - width / 2, v = y - height / 2;
          return Array.from(ctx.getImageData(Math.round(placement.e + placement.a * u + placement.c * v),
            Math.round(placement.f + placement.b * u + placement.d * v), 1, 1).data);
        };
        const gold = [];
        for (let y = 0; y < cy - ry * .48; y += 5) {
          for (let x = width * .20; x <= width * .80; x += 5) {
            const pixel = sample(x, y);
            if (pixel[0] > 165 && pixel[0] >= pixel[1] && pixel[1] > 100
              && pixel[1] - pixel[2] > 38) gold.push(pixel);
          }
        }
        return { oval: sample(cx, cy + ry * .53), exterior: sample(3, 3), gold: gold.length };
      };
      const red = render('#e00000'), blue = render('#0012e0');
      const plain = scene.hitAreas.at(-1);
      scene.drawPlaque({ person:{...person,indigenousIdentity:{kind:'self-identified'}}, unit, projected:{z:7.2} },camera);
      const pendant = scene.hitAreas.at(-1);
      return { red,blue,unchangedAnchor: JSON.stringify(plain.placement) === JSON.stringify(pendant.placement)
        && plain.height === pendant.height && plain.r === pendant.r };
    });
    console.log(JSON.stringify(result));
    assert.deepEqual(result.red.oval, result.blue.oval, 'relationship color must not show through the lower portrait oval');
    assert.equal(result.unchangedAnchor,true,'a hanging feather must not shift the plaque or its controls');
    assert.equal(result.red.oval[0], result.red.oval[1]);
    assert.equal(result.red.oval[1], result.red.oval[2]);
    assert.deepEqual(result.red.exterior, [224, 0, 0, 255], 'outside the artwork the underlying color remains visible');
    assert.deepEqual(result.blue.exterior, [0, 18, 224, 255]);
    assert.ok(result.red.gold > 10 && result.blue.gold > 10,
      'the gilded crown must retain its gold coloring on a speculative plaque');
    const badges = await page.evaluate(async () => {
      const { plaqueArtworkGeometry, plaqueTexture, shieldInsetGeometry, traceMilitaryShield } = await import('/src/plaque.js');
      const size = 520;
      const geometry = plaqueArtworkGeometry(size);
      const sampleHeight = geometry.height + Math.ceil(size*.45);
      const person = {
        id:'badge-clearance', name:'Alexandria Wilhelmina Valois with a Long Name', sex:'F',
        birth:{date:'15 March 1216'}, death:{date:'8 February 1250'}, photoCount:14,
      };
      const noble = { nobleTitle:'Count of Artois' };
      const crown = { royalTitle:'King' };
      const mitre = { clergyRole:'Archbishop' };
      const shield = { militaryRole:'Army veteran' };
      const ship = { atlanticSettlement:true };
      const fille = { filleDuRoi:{arrivalYear:1670,rosterEntry:472} };
      const feather = { indigenousIdentity:{kind:'self-identified'} };
      const read = flags => plaqueTexture({...person, ...flags}, size).getContext('2d')
        .getImageData(0, 0, size, sampleHeight).data;
      const baseline = read({});
      const shieldBaseline = read(shield);
      const shipImage = read(ship);
      const hullAt = (Math.round(geometry.barTop-size*.029)*size+Math.round(size*.195))*4;
      const [r,g,b,alpha] = shipImage.slice(hullAt,hullAt+4);
      const warmWood = alpha===255 && r>150 && r-g>15 && g-b>20;
      const inset = shieldInsetGeometry(size);
      const shieldPath = document.createElement('canvas').getContext('2d');
      traceMilitaryShield(shieldPath, size, geometry.height);
      const raisedPeak = shieldPath.isPointInPath(size*.5,size*.15)
        && !shieldPath.isPointInPath(size*.2,size*.15)
        && shieldPath.isPointInPath(size*.07,size*.26)
        && shieldPath.isPointInPath(size*.5,geometry.height-size*.055);
      const bottomY = inset.y + inset.scale * (geometry.barTop + geometry.baseHeight * .31);
      const plateInside = [0.052,0.948].every(x =>
        shieldPath.isPointInPath(inset.x + inset.scale * size * x, bottomY - 2));
      const relativeRoom = .80 / inset.scale;
      // The blue field must surround the actual composition on every side,
      // including above the portrait and below the centered nameplate.
      const blue = (x,y) => {
        const i = (Math.round(y)*size+Math.round(x))*4;
        const [r,g,b,a] = shieldBaseline.slice(i,i+4);
        return a===255 && r<g && g<b;
      };
      const crestPixel = (Math.round(size*.068)*size+Math.round(size*.439))*4;
      const [cr,cg,cb,ca] = shieldBaseline.slice(crestPixel,crestPixel+4);
      const crest = ca>230 && cr>cg && cg>cb;
      const surrounds = [
        blue(size*.22,size*.285),
        blue(size*.096,inset.y+geometry.portrait.cy*inset.scale),
        blue(size*.904,inset.y+geometry.portrait.cy*inset.scale),
        blue(size*.50,geometry.height-size*.08),
      ];
      const bounds = Object.fromEntries(Object.entries({
        noble, crown, mitre, shield, ship, feather, fille,
        nobleCombination:{...noble, ...mitre, ...shield, ...ship, ...feather, ...fille},
        crownCombination:{...crown, ...mitre, ...shield, ...ship, ...feather, ...fille},
      }).map(([key, flags]) => {
        const data = read(flags);
        const mounted = flags.militaryRole && key !== 'shield';
        const reference = mounted ? shieldBaseline : key === 'shield' ? new Uint8ClampedArray(baseline.length) : baseline;
        let x0=size, x1=-1, y0=sampleHeight, y1=-1, face=0, text=0;
        for (let y=0;y<sampleHeight;y++) for (let x=0;x<size;x++) {
          const at = (y*size+x)*4;
          if ([0,1,2,3].every(channel => data[at+channel] === reference[at+channel])) continue;
          x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
          const insideX = mounted ? (x-inset.x)/inset.scale : x;
          const insideY = mounted ? (y-inset.y)/inset.scale : y;
          if (insideX>=size*.36&&insideX<=size*.65&&Math.abs(insideY-geometry.portrait.cy)<=size*.18) face++;
          if (insideX>=size*.13&&insideX<=size*.87&&insideY>=geometry.barTop+size*.044&&insideY<=geometry.barTop+size*.28) text++;
        }
        return [key,{x0,x1,y0,y1,face,text,size,plate:geometry.barTop,plateBottom:geometry.barTop+geometry.baseHeight*.31,height:flags.indigenousIdentity?sampleHeight:geometry.height}];
      }));
      return { bounds, surrounds, warmWood, crest, plateInside, relativeRoom, raisedPeak };
    });
    const { noble, crown, mitre, shield, ship, feather } = badges.bounds;
    assert(badges.crest, 'Hooked gold beak visibly contrasts with the blue head');
    assert(badges.raisedPeak, 'the shield has a raised central point and a long pointed taper');
    assert(badges.plateInside, 'Both lower plate corners sit inside the curved shield');
    assert(badges.relativeRoom >= 1.09 && badges.relativeRoom <= 1.11, 'Give the field about 10% more room relative to the insets');
    assert.deepEqual(badges.surrounds,[true,true,true,true],
      'the visible shield field surrounds the whole portrait and nameplate');
    assert(noble.x1-noble.x0 > noble.size*.47 && noble.y1-noble.y0 > noble.size*.43,
      'the fleur must be roughly three times its old extent');
    assert(noble.y1 >= noble.plate-4, 'the fleur is seated against the nameplate');
    assert(crown.x1-crown.x0 > crown.size*.73, 'the crown fits across the oval');
    assert(mitre.y1-mitre.y0 > mitre.size*.20, 'the mitre stays readable');
    assert(shield.x1-shield.x0 > shield.size*.94 && shield.y1 > shield.height*.96,
      'the shield frames both portrait and nameplate');
    assert(ship.x1-ship.x0 > ship.size*.40, 'the ship silhouette stays readable');
    assert(feather.y1-feather.y0 > feather.size*.46, 'the pendant is about 15 percent larger');
    assert(feather.y0 > feather.plateBottom-feather.size*.06 && feather.y1 > feather.plateBottom+feather.size*.39,
      'the pendant attaches at the lower cap and hangs below the nameplate');
    assert(ship.y1 >= ship.plate-3 && badges.warmWood, 'the warm light-wood ship sits on the nameplate');
    const fille = badges.bounds.fille;
    assert(fille.x1-fille.x0 > fille.size*.22 && fille.y1-fille.y0 > fille.size*.17, 'the chest badge is readable');
    for (const [badge, part] of Object.entries(badges.bounds)) {
      assert(part.x0>0 && part.y0>0 && part.x1<part.size-1 && part.y1<part.height-1,
        badge+' artwork must not be clipped');
      if (badge !== 'shield') {
        assert.equal(part.face, 0, badge+' does not cover the center of the face');
        assert.equal(part.text, 0, badge+' does not cover names or dates');
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
