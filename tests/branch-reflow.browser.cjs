// Serve the repository locally, then run with Playwright installed.
// Optional: TREE_ENTRY, PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const entry = new URL(process.env.TREE_ENTRY || 'http://127.0.0.1:8127/family-tree.html');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname), 'Use a local application server');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--disable-webgl'] });
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: {width, height: 835}, isMobile: width < 500,
        hasTouch: width < 500, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== entry.origin) return route.fulfill({ json: [] });
        if (!url.pathname.endsWith('/src/app.js')) return route.continue();
        const response = await route.fetch();
        const body = (await response.text()).replace('const scene = new GlobeScene(canvas, selectPerson);',
          'const scene = new GlobeScene(canvas, selectPerson); window.testScene = scene;');
        return route.fulfill({ response, body });
      });
      await page.goto(entry.href);
      await page.locator('#personPanel.open #personCloseInner').click();

      const sharedControls = await page.evaluate(() => {
        const s = window.testScene;
        const parents = s.relationships.filter(r => r.type==='parent' && r.to===s.homeId);
        const familyIds = new Set(parents.map(r=>r.familyId));
        return {parents:parents.length,
          duplicate:s.branchFamilies.some(c=>c.action==='expand'&&familyIds.has(c.familyId)),
          sibling:s.siblingBranchFamilies.some(c=>c.personId===s.homeId&&c.actionableIds.length)};
      });
      assert.deepEqual(sharedControls,{parents:2,duplicate:false,sibling:true},
        'an already-shown child uses the sibling control, not a duplicate down arrow on its parents');

      const choices = await page.evaluate(async () => {
        const s = window.testScene;
        const { idsAfterAncestorFolds } = await import('./src/tree-view.js');
        const { LAYOUT_GAPS } = await import('./src/layout.js');
        const parents = id => [...new Set(s.fullRelationships.filter(r => r.type === 'parent' && r.to === id).map(r => r.from))];
        const size = ids => idsAfterAncestorFolds(s.visibleIds, new Set(ids), s.fullRelationships, s.homeId).size;
        const [a, b] = parents(s.homeId).sort((a,b) => size([b]) - size([a]));
        const grandparents = parents(b).sort((first,second) => size([a,first]) - size([a,second]));
        const greatGrandparent = parents(grandparents[0]).find(id => s.visibleIds.has(id) && parents(id).length);
        return { a, b, grandparents, greatGrandparent, rowPitch: LAYOUT_GAPS.GENERATION_GAP * 1.20 };
      });

      const read = id => page.evaluate(id => new Promise(resolve => requestAnimationFrame(() => {
        const s = window.testScene;
        const points = [...s.positions.values()].map(unit => s.surfaceXY(unit));
        const x = points.map(p => p.x), levels = [...new Set(points.map(p => p.y.toFixed(2)))].map(Number).sort((a,b)=>a-b);
        const px = s.hitAreas.find(hit => hit.id === id);
        const arrow = s.ancestorButtons.get(id)?.getBoundingClientRect();
        const parents = s.fullRelationships.filter(r => r.type === 'parent' && r.to === s.homeId).map(r => r.from);
        resolve({ positions:[...s.positions].map(([id,unit])=>[id,s.surfaceXY(unit)]), count: points.length, span: Math.max(...x) - Math.min(...x),
          maxPitch: Math.max(...levels.slice(1).map((y, i) => y - levels[i])),
          order: parents.toSorted((a,b) => s.surfaceXY(s.positions.get(a)).x - s.surfaceXY(s.positions.get(b)).x),
          focus: s.focusedId, zoom: s.cameraGap, hit: px && [px.x, px.y],
          arrow: arrow && [arrow.x + arrow.width / 2, arrow.y + arrow.height / 2] });
      })), id);

      const bringIntoView = id => page.evaluate(id => {
        const s = window.testScene;
        s.focus(id, { resetZoom: true, targetPoint: { x: innerWidth < 500 ? 230 : 660, y: 450 } });
        // Make the preferred branch anchor differ from the current selection.
        s.focusedId = s.homeId;
      }, id);

      const toggle = async (id, open) => {
        const escaped = id.replaceAll('"', '\\"');
        const button = page.locator(`.tree-ancestor-arrow:not(.tree-sibling-arrow):not(.tree-family-button)[data-person-id="${escaped}"]`);
        if (!await button.isVisible()) await bringIntoView(id);
        await button.waitFor({ state: 'visible' });
        const before = await read(id);
        // The phone HUD can cover cards if they were visible near the top.
        const arrowTappable = await page.evaluate(([x,y]) => document.elementFromPoint(x,y)?.matches('.tree-ancestor-arrow:not(.tree-sibling-arrow):not(.tree-family-button)'), before.arrow);
        const previous = arrowTappable ? before : (await bringIntoView(id), await read(id));
        assert(previous.hit && previous.arrow);
        if (width < 500) await button.tap(); else await button.click();
        const after = await read(id);
        assert.equal(await button.getAttribute('aria-expanded'), String(open));
        assert(Math.hypot(after.hit[0]-previous.hit[0], after.hit[1]-previous.hit[1]) < 2.5, 'clicked person stays in place');
        assert(Math.hypot(after.arrow[0]-previous.arrow[0], after.arrow[1]-previous.arrow[1]) < 4, 'arrow stays within reach');
        assert.equal(after.zoom, previous.zoom);
        assert.equal(after.focus, id,'clicked branch owner becomes the focus');
        const beforePoints=new Map(previous.positions),afterPoints=new Map(after.positions);
        const common=[...beforePoints.keys()].filter(id=>afterPoints.has(id));
        for(const id of common){
          assert(Math.abs(beforePoints.get(id).y-afterPoints.get(id).y)<1e-5,'surviving cards stay in their generation');
          for(const other of common){
            const a=beforePoints.get(id),b=beforePoints.get(other);
            if(Math.abs(a.y-b.y)<.12&&a.x<b.x-1e-5)
              assert(afterPoints.get(id).x<afterPoints.get(other).x,'no existing row order reversal');
          }
        }
        assert.deepEqual(after.order, previous.order);
        assert(after.maxPitch <= choices.rowPitch + .02, 'the branch stays within the intended one-generation pitch');
        return after;
      };

      await bringIntoView(choices.a);
      const open = await read(choices.a);
      const folded = await toggle(choices.a, false);
      assert(folded.count < open.count - 10 && folded.span <= open.span + .01);
      await bringIntoView(choices.grandparents[0]);
      const nested = await toggle(choices.grandparents[0], false);
      assert(nested.span <= folded.span + .01);
      const back = await toggle(choices.grandparents[0], true);
      assert.equal(back.count, folded.count);
      if (width < 500) {
        // Pan a branch control to the edge of the real Reset expansions
        // overlay. The adjacent free slot must remain tappable.
        await page.evaluate(id => {
          const scene = window.testScene;
          const reset = document.querySelector('.tree-reset').getBoundingClientRect();
          const canvas = scene.canvas.getBoundingClientRect();
          const hit = scene.hitAreas.find(h => h.id === id);
          const arrow = scene.ancestorButtons.get(id).getBoundingClientRect();
          const anchorOffset = {
            x: arrow.x + arrow.width / 2 - canvas.left - hit.placement.anchor.x,
            y: arrow.y + arrow.height / 2 - canvas.top - hit.placement.anchor.y,
          };
          const target = {
            x: reset.right - canvas.left - anchorOffset.x - 1,
            y: reset.top + reset.height / 2 - canvas.top - anchorOffset.y,
          };
          scene.focus(id, {resetZoom:true, targetPoint:target});
          scene.focusedId = scene.homeId;
        }, choices.grandparents[0]);
        await page.waitForFunction(() => !window.testScene.focusFrame);
        const arrow = page.locator(`.tree-ancestor-arrow:not(.tree-sibling-arrow):not(.tree-family-button)[data-person-id="${choices.grandparents[0]}"]`);
        await arrow.waitFor({state:'visible'});
        const nearOverlay = await arrow.evaluate(button => {
          const r = button.getBoundingClientRect();
          const reset = document.querySelector('.tree-reset').getBoundingClientRect();
          const x = r.x + r.width / 2, y = r.y + r.height / 2;
          return { tappable: document.elementFromPoint(x,y) === button,
            distance: Math.hypot(x-reset.right,y-reset.top-reset.height/2) };
        });
        assert(nearOverlay.tappable && nearOverlay.distance < 38, JSON.stringify(nearOverlay));
        if (process.env.BRANCH_SCREENSHOT) await page.screenshot({path:process.env.BRANCH_SCREENSHOT});
        await arrow.tap();
        assert.equal(await arrow.getAttribute('aria-expanded'), 'false');
        await bringIntoView(choices.grandparents[0]);
        await toggle(choices.grandparents[0], true);
      }
      assert.equal(back.count,folded.count);
      assert(choices.greatGrandparent, 'the same branch reaches a third ancestor generation');
      await bringIntoView(choices.greatGrandparent);
      const deeperFold = await toggle(choices.greatGrandparent, false);
      assert(deeperFold.count < folded.count);
      const deeperOpen = await toggle(choices.greatGrandparent, true);
      assert.equal(deeperOpen.count, folded.count);
      await bringIntoView(choices.a);
      const restored = await toggle(choices.a, true);
      assert.equal(restored.count, open.count);
      assert.equal(restored.count,open.count);
      await bringIntoView(choices.b);
      const other = await toggle(choices.b, false);
      assert(other.count < open.count - 10);
      await toggle(choices.b, true);
      // Exercise the real household from the report, starting at the default
      // tree, with both parent and sibling controls on separate cards.
      const { person, recordedParents, home } = await page.evaluate(() => {
        const scene = window.testScene;
        const person = scene.fullPeople.find(p => p.id === 'I352435523781').id;
        const recordedParents = scene.fullRelationships.filter(r => r.type === 'parent' && r.to === person).map(r => r.from);
        return { person, recordedParents, home: scene.homeId };
      });
      const inspectHousehold = () => page.evaluate(id => {
        const scene = window.testScene;
        const rows = scene.relationships.filter(r => r.type === 'parent' && r.to === id).map(r => ({
          id: r.from,
          above: scene.surfaceXY(scene.positions.get(r.from)).y > scene.surfaceXY(scene.positions.get(id)).y,
        }));
        const siblings = scene.lateralSiblingIds?.get(id) || [];
        return { rows, siblings };
      }, person);
      const clickBranch = async (id, sibling = false) => {
        const selector = sibling ? '.tree-sibling-arrow' : '.tree-ancestor-arrow:not(.tree-sibling-arrow):not(.tree-family-button)';
        const button = page.locator(`${selector}[data-person-id="${id}"]`);
        assert(await page.evaluate(id => window.testScene.visibleIds.has(id), id), 'the branch arrow belongs to a visible person');
        await bringIntoView(id);
        await button.waitFor({ state: 'visible' });
        if (width < 500) await button.tap(); else await button.click();
      };
      await clickBranch(person);
      assert.deepEqual((await inspectHousehold()).rows, recordedParents.map(id => ({ id, above: true })));
      await clickBranch(recordedParents[0]);
      await clickBranch(recordedParents[1]);
      const siblingsBefore = (await inspectHousehold()).siblings;
      await clickBranch(recordedParents[0], true);
      await clickBranch(recordedParents[0], true);
      assert.deepEqual(await inspectHousehold(), {
        rows: recordedParents.map(id => ({ id, above: true })), siblings: siblingsBefore,
      });
      // Switching couples hides the inactive side temporarily before its
      // previous parent/sibling choices return on switching back.
      await clickBranch(home);
      assert.deepEqual((await inspectHousehold()).rows, []);
      await clickBranch(person);
      assert.deepEqual((await inspectHousehold()).rows, recordedParents.map(id => ({ id, above: true })));
      await clickBranch(person);
      assert.deepEqual((await inspectHousehold()).rows, []);
      await clickBranch(person);
      assert.deepEqual((await inspectHousehold()).rows, recordedParents.map(id => ({ id, above: true })));
      // Two recorded half-sibling households. Expanding Peter's father's
      // children and then folding Peter's ancestors must keep the same
      // four exact parent edges, without falling back to a dotted bridge.
      const familyEntry = new URL(entry);
      familyEntry.searchParams.set('person', 'I352464229895');
      await page.goto(familyEntry.href);
      await page.locator('#personPanel.open #personCloseInner').click();
      const fixed = {mary:'I352464229895',peter:'I352503221680',agnes:'I352464367530',
        mike:'I352503221679',simon:'I352464367529'};
      await bringIntoView(fixed.agnes);
      const familyButton=page.locator(`.tree-family-button[data-person-id="${fixed.agnes}"]`);
      await familyButton.click();
      const household=page.locator('#treeFamilyPicker');
      const mikeName=await page.evaluate(id=>window.testScene.fullPeople.find(p=>p.id===id).name,fixed.mike);
      await household.getByRole('checkbox',{name:new RegExp(mikeName.split(' ')[0])}).setChecked(true);
      await household.getByRole('button',{name:'Done'}).click();
      await page.waitForFunction(id=>window.testScene.familyChoices.get(id)?.familyIds.has('F2517'),fixed.agnes);
      await bringIntoView(fixed.peter);
      const peterArrow = page.locator(`.tree-ancestor-arrow:not(.tree-sibling-arrow):not(.tree-family-button)[data-person-id="${fixed.peter}"]`);
      assert.equal(await peterArrow.getAttribute('aria-expanded'), 'true');
      if (width < 500) await peterArrow.tap(); else await peterArrow.click();
      assert.equal(await peterArrow.getAttribute('aria-expanded'), 'false');
      const pair = await page.evaluate(({mary,peter}) => {
        const s = window.testScene;
        return {
          parents:s.relationships.filter(r => r.type==='parent' && [mary,peter].includes(r.to))
            .map(r => [r.from,r.to,r.familyId].join(':')).sort(),
          dotted:s.siblingBridgeLinks.some(l => [mary,peter].includes(l.from) && [mary,peter].includes(l.to)),
        };
      }, fixed);
      assert.deepEqual(pair, {
        parents:[
          [fixed.agnes,fixed.mary,'F2534'], [fixed.simon,fixed.mary,'F2534'],
          [fixed.agnes,fixed.peter,'F2517'], [fixed.mike,fixed.peter,'F2517'],
        ].map(row => row.join(':')).sort(),
        dotted:false,
      });
      assert.deepEqual(errors, []);
      console.log(`${width}px branch reflow: ${open.count} → ${folded.count} → ${nested.count}, anchored across three ancestor generations`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
