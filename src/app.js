import { openLineageReport } from './lineage-report.js';
import { remarkableLifeFor } from './remarkable-lives.js';
import { familyDisplayIndex } from './family-display.js';
import { APP_VERSION } from './version.js';
import { startVersionChecker } from './version-checker.js';
import { loadFamily } from './data.js';
import { historicalPortraitCrop, withIndigenousDescent } from './historical-distinction.js';
import { addAuthorizedPrivateFamily, watchPrivateFamilySession } from './private-family.js';
import { TREE_BADGES, applyManualBadges, applyPublicBadges, createManualBadgeStore, hasTreeBadge, loadPublicBadges } from './manual-badges.js';
import { openManualBadgeEditor } from './manual-badge-editor.js';
import { canUploadPrivatePhoto, showPrivatePhotoUpload } from './private-photo-upload.js';
import { createPrivatePhotoViewer, PRIVATE_FAMILY_NOTICE, PRIVATE_FAMILY_SIGN_IN } from './private-photos.js';
import { compactDateLabel, extractAlternateNames, extractSavedRecords, savedRecordLinkLabel } from './gedcom.js';
import { describeRelationship, describePairRelationship } from './relationships.js';
import { findRelationshipPath } from './relationship-path.js';
import { findSurnameLine } from './surname-line.js';
import { GlobeScene } from './scene.js';
import { browserTreeViewStore, normalizeTreePersonId, resolveTreePersonLink } from './browser-tree-view.js';
import { approvedMerges } from './gedcom-reconciliation.js';
import { createProfilePhotoController, missingPortraitQueue, nextMissingPortrait, validPortraitPhotoId } from './profile-photos.js';
import { buildPlaceIndex, countPlacesByPerson } from './places.js';

const config = window.LAZY_ACRES_ANCESTRY_CONFIG || {};
const canvas = document.getElementById('globeCanvas');
const search = document.getElementById('searchInput');
const source = document.getElementById('sourcePill');
const details = document.getElementById('personPanel');
const scaleReadout = document.getElementById('scaleReadout');
const homePersonBtn = document.getElementById('homePersonBtn');
const appVersion = document.getElementById('appVersion');
const rail = document.getElementById('atlasRail');
const railToggle = document.getElementById('railToggle');
const lineButton = rail.querySelector('[data-action="extend-line"]');
const lineStatus = document.getElementById('lineFocusStatus');
let linePrevious = null;
const compactRail = window.matchMedia('(max-width: 860px)');
const placesWorkspace = document.getElementById('placesWorkspace');
const scene = new GlobeScene(canvas, selectPerson);
scene.onOpenFamily = openFamilyPicker;
const NOTE_AUTHOR_KEY = 'lazy_acres_ancestry_note_author';
const profilePhotos = createProfilePhotoController(config, {onCountChange(person,count) {
  scene.requestDraw();
  if(selectedPerson?.id===person.id){const btn=details.querySelector('#galleryBtn');if(btn)btn.textContent=`Photos (${count})`;}
},onChange(person) {
  scene.requestDraw();
  updateMissingPortraitButton();
  if (selectedPerson?.id === person.id && details.querySelector('.person-heading')) {
    const old = details.querySelector('.person-profile');
    if (old) { old.outerHTML = renderProfileImage(person); document.getElementById('profilePhotoBtn')?.addEventListener('click', () => showGallery(person)); }
  }
},onDismissalsChange(){
  updateMissingPortraitButton();
},canNavigateMissingPortraits(){
  return archiveQueueSession?.valid() === true;
},findNextMissingPortrait(person){
  if(!portraitQueueReady)throw Error('The missing portrait list is still loading. Try again in a moment.');
  return nextMissingPortrait(portraitPeople,p=>p.id===person.id||profilePhotos.isDismissed(p),person.id);
},onNextMissingPortrait(person){
  showMissingPortraitPerson(person);
},onDismiss(person){
  advanceMissingPortrait(person.id);
}});

let archiveQueueSession = null;
let missingPortraitButton = null;
let dismissedPortraitButton = null;
let lastMissingPortraitId = null;
let portraitQueueReady = false;
let family = { people: [], relationships: [] };
let publicFamily;
let byId = new Map();
let homePerson = null;
let selectedPerson = null;
let distances = new Map();
let placesView = null;
let placesImportPromise = null;
let placeCounts = new Map();
const PEOPLE_INDEX_BATCH = 50;
let alphabeticalPeople = [];
let portraitPeople = [];
let privateFamilyAccess = false;
let lineageSession = null;
let privatePhotoViewer, privatePhotoUploader;
let manualBadgeStore;
let peopleIndexPage = 0;
const peopleIndexRelationshipCache = new Map();

if (appVersion) appVersion.textContent = `v${APP_VERSION}`;
wireRailToggle();

boot().catch(error => {
  console.error(error);
  source.textContent = 'Family tree failed to load: ' + (error?.message || 'Unknown error');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Retry';
  retry.onclick = () => location.reload();
  source.append(' ', retry);
});

async function boot() {
  const publicBadges = loadPublicBadges(config).catch(error => {
    console.warn('Public badges could not be loaded', error);
    return new Map();
  });
  // Renew the archive session before capturing its token for protected views.
  [publicFamily] = await Promise.all([loadFamily(), profilePhotos.restoreArchiveSession()]);
  const privateSession = watchPrivateFamilySession(window);
  lineageSession = privateSession;
  const accountLink = document.getElementById('treeAccountLink');
  if (accountLink && privateSession.token) {
    accountLink.textContent = 'Account';
    accountLink.href = 'photos.html';
  }
  const [combinedFamily, editorSession] = await Promise.all([
    addAuthorizedPrivateFamily(publicFamily, config, privateSession),
    privateSession.token ? profilePhotos.archiveEditorSession() : null,
  ]);
  family = combinedFamily;
  privateFamilyAccess = family.privateFamilyAccess === true;
  if (privateFamilyAccess) {
    privatePhotoViewer = createPrivatePhotoViewer(config, privateSession);
    if (await canUploadPrivatePhoto(config, privateSession)) {
      privatePhotoUploader = person => showPrivatePhotoUpload({
        config,session:privateSession,people:family.people,person,
        onSaved:()=>void privatePhotoViewer?.open(person)
      });
    }
  }
  if (privateFamilyAccess) family = withIndigenousDescent(family);
  // Badge permissions come from the archive editor allowlist, not the
  // availability or validity of the separate protected-relative dataset.
  if (editorSession?.access_token === privateSession.token && privateSession.activate()) {
    manualBadgeStore = createManualBadgeStore(config, privateSession);
    family = { ...family, manualBadgeAccess: true, people: family.people.map(person => ({ ...person })) };
    try {
      await manualBadgeStore.load();
      applyManualBadges(family, manualBadgeStore.rows);
    } catch (error) { console.warn('Manual badges could not be loaded', error); }
  }
  if (!manualBadgeStore?.loaded) applyPublicBadges(family, await publicBadges);
  byId = new Map(family.people.map(person => [person.id, person]));
  placeCounts = countPlacesByPerson(buildPlaceIndex(publicFamily.people, publicFamily.families || []));
  alphabeticalPeople = [...family.people].sort((a, b) => a.name.localeCompare(b.name));
  portraitPeople = alphabeticalPeople.filter(person => !person.privateRelative);
  homePerson = family.people.find(person => person.role === 'root') || family.people[0] || null;
  const params = new URLSearchParams(location.search);
  const requestedPerson = params.get('person');
  const publicIds = new Set(publicFamily.people.filter(person => !person.privateRelative).map(person => person.id));
  const publicFamilyIds = new Set(familyDisplayIndex(publicFamily.people.filter(p=>publicIds.has(p.id)), publicFamily.relationships).families.keys());
  const reviewedPublicAliasIds = new Set(publicFamily.reviewedPublicAliasIds || []);
  const historicalAliasYears = new Map(publicFamily.publicAliasHistoricalYears || []);
  const releasedAliases = publicFamily.aliases?.map(([remove,keep])=>({
    remove, keep, historicalBirth:reviewedPublicAliasIds.has(remove), historicalYear:historicalAliasYears.get(remove),
  })) ?? approvedMerges;
  const viewStore = browserTreeViewStore(window, publicIds, publicFamilyIds,
    retiredId => resolveTreePersonLink(retiredId, publicFamily.people, publicIds, releasedAliases)?.id);
  const savedView = params.has('person') ? null : viewStore.load();
  const target = resolveTreePersonLink(requestedPerson, family.people, publicIds, releasedAliases);
  distances = computeDistances(homePerson?.id);
  source.textContent = 'Preparing family tree…';
  // Paint the requested branch directly rather than building the home branch first.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  scene.setFamily(family.people, family.relationships, target?.id || savedView?.viewTargetId, savedView);
  source.textContent = family.source;
  // Use the public-profile objects shared by the canvas and details panel.
  // The signed-in badge/ancestry views may have cloned the source graph.
  profilePhotos.prioritizePortraits(scene.visibleIds,target?.id || savedView?.selectedId);
  void profilePhotos.initialize(portraitPeople).then(()=>{portraitQueueReady=true;updateMissingPortraitButton();}).catch(error => console.warn('Archive profile photos unavailable',error));
  scaleReadout.textContent = `${scene.diameter.toFixed(0)} plaque-width sphere · 9,099-person capacity model`;
  wireSearch();
  wireNavigation(privateSession);
  window.lazyAcresHasUnsavedChanges=()=>profilePhotos.hasUnsavedChanges()||Boolean(document.querySelector('dialog.private-photo-upload[open]'));
  startVersionChecker(APP_VERSION);
  if (target) {
    selectPerson(target.id, { zoomToPerson: true });
    const requestedPhoto = params.get('portraitPhoto');
    if (!target.privateRelative && validPortraitPhotoId(requestedPhoto)) {
      // One-shot editor hint; don't retain a photo selection in browser view state.
      params.delete('portraitPhoto');
      history.replaceState(history.state,'',location.pathname+'?'+params+location.hash);
      void profilePhotos.open(target,requestedPhoto);
    }
  }
  else if (savedView) {
    selectedPerson = byId.get(savedView.selectedId || scene.focusedId) || homePerson;
    if (savedView.panelOpen && selectedPerson) showPerson(selectedPerson);
  } else if (homePerson) {
    selectPerson(homePerson.id, { resetZoom: true });
    if (requestedPerson && !privateFamilyAccess && /^I_LAA_PRIVATE_[A-Z0-9_]+$/.test(normalizeTreePersonId(requestedPerson))) {
      const signIn = document.createElement('a');
      signIn.href = PRIVATE_FAMILY_SIGN_IN;
      signIn.textContent = 'Sign In';
      source.replaceChildren(PRIVATE_FAMILY_NOTICE + ' ', signIn);
    } else if (requestedPerson) source.textContent = 'Requested person not found · showing home person';
  }
  // Keep loading, retry and access notices available even on a small screen.
  source.classList.toggle('source-ready', source.textContent === family.source);
  rememberBrowserTreeView(viewStore, publicIds);
}

function rememberBrowserTreeView(store, publicIds) {
  let timer;
  const flush = () => {
    clearTimeout(timer);
    // A private branch must not replace the last share-safe view.
    if ([...scene.visibleIds].some(id => !publicIds.has(id))) return;
    const view = scene.captureBrowserView();
    if (!view) return;
    store.save({ ...view,
      selectedId: selectedPerson?.id ?? null,
      panelOpen: details.classList.contains('open') && Boolean(details.querySelector('.person-heading')),
    });
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(flush, 200);
  };
  scene.onTreeViewDraw = () => {
    syncPersonBranchControls();
    profilePhotos.prioritizePortraits(scene.visibleIds,selectedPerson?.id);
    schedule();
  };
  new MutationObserver(schedule).observe(details, { attributes: true, attributeFilter: ['class'], childList: true });
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
}


function wireSearch() {
  search.addEventListener('input', () => renderSearchResults(search.value));
}

function renderSearchResults(value) {
  const query = value.trim().toLowerCase();
  const list = document.getElementById('searchResults');
  if (!query) { list.hidden = true; list.innerHTML = ''; return; }
  const matches = family.people.filter(person => person.name.toLowerCase().includes(query)).slice(0, 10);
  list.innerHTML = matches.map(person => `<button type="button" data-id="${escapeHtml(person.id)}"><strong>${escapeHtml(person.name)}</strong><span>${escapeHtml(compactDateLabel(person.birth?.date))}</span></button>`).join('');
  list.hidden = !matches.length;
  list.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
    list.hidden = true;
    search.value = byId.get(button.dataset.id)?.name || '';
    selectPerson(button.dataset.id, { zoomToPerson: true });
  }));
}

function missingPortraitPeople() {
  return missingPortraitQueue(portraitPeople, profilePhotos.isDismissed);
}
function updateMissingPortraitButton() {
  if (!missingPortraitButton) return;
  const count=missingPortraitPeople().length;
  const hasDismissals=profilePhotos.hasDismissalState();
  missingPortraitButton.textContent=!portraitQueueReady ? 'Missing portraits (…)'
    : !hasDismissals ? 'Retry missing portraits' : 'Missing portraits ('+count+')';
  missingPortraitButton.disabled=!portraitQueueReady || (hasDismissals && !count);
  if(dismissedPortraitButton)dismissedPortraitButton.hidden=!profilePhotos.hasDismissalAccess();
}
function advanceMissingPortrait(afterId=lastMissingPortraitId){
  const next=nextMissingPortrait(portraitPeople,profilePhotos.isDismissed,afterId);
  if(next)showMissingPortraitPerson(next);
}
function showMissingPortraitPerson(person){
  lastMissingPortraitId=person.id;
  selectPerson(person.id,{zoomToPerson:true});
}
function setRailOpen(open, { restoreFocus = false } = {}) {
  open = compactRail.matches && open;
  rail.classList.toggle('is-open', open);
  railToggle.setAttribute('aria-expanded', String(open));
  if (restoreFocus) railToggle.focus();
}

function wireRailToggle() {
  const isOpen = () => rail.classList.contains('is-open');
  railToggle.addEventListener('click', () => setRailOpen(!isOpen()));
  document.addEventListener('click', event => {
    if (!isOpen() || rail.contains(event.target) || railToggle.contains(event.target)) return;
    setRailOpen(false, { restoreFocus: rail.contains(document.activeElement) });
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !isOpen()) return;
    event.preventDefault();
    setRailOpen(false, { restoreFocus: true });
  });
  compactRail.addEventListener('change', () => setRailOpen(false, {
    restoreFocus: compactRail.matches && rail.contains(document.activeElement),
  }));
}

function wirePortraitQueue(archiveSession) {
  missingPortraitButton=document.createElement('button');
  missingPortraitButton.type='button';
  missingPortraitButton.title='Choose a person with linked photographs but no profile picture';
  missingPortraitButton.setAttribute('aria-haspopup','dialog');
  const portraitQueue=document.querySelector('.portrait-queue');
  dismissedPortraitButton=document.createElement('button');
  dismissedPortraitButton.type='button';
  dismissedPortraitButton.textContent='Review dismissed';
  dismissedPortraitButton.hidden=true;
  portraitQueue.append(missingPortraitButton,dismissedPortraitButton);
  portraitQueue.hidden=false;
  missingPortraitButton.addEventListener('click',()=>void profilePhotos.openMissingPortraits(missingPortraitPeople));
  dismissedPortraitButton.addEventListener('click',()=>void profilePhotos.openDismissed());
  const refreshPortraitQueue=()=>{
    if(archiveSession.valid() && portraitQueueReady)void profilePhotos.refreshDismissals().catch(e=>console.warn('Dismissed portraits unavailable',e));
  };
  window.addEventListener('focus',refreshPortraitQueue);
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')refreshPortraitQueue();
  });
  updateMissingPortraitButton();
}

function wireNavigation(archiveSession) {
  if (archiveSession.activate()) {
    archiveQueueSession = archiveSession;
    wirePortraitQueue(archiveSession);
  }
  homePersonBtn.addEventListener('click', goHome);
  rail.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    if (rail.classList.contains('is-open')) {
      setRailOpen(false, { restoreFocus: button.dataset.action !== 'search' });
    }
    if (button.dataset.action === 'fit-family') { fitOpenFamily(); return; }
    rail.querySelectorAll('button').forEach(item => item.classList.toggle('active', item === button));
    switch (button.dataset.action) {
      case 'home': goHome(); break;
      case 'extend-line': toggleSurnameLine(); break;
      case 'search': search.focus(); search.select(); break;
      case 'people': showPeopleIndex(); break;
      case 'places': void showPlaces(); break;
      case 'media': selectedPerson ? showGallery(selectedPerson) : showSectionStatus('media'); break;
      default: showSectionStatus(button.dataset.action);
    }
  });
}

function setLineStatus(text = '') {
  lineStatus.textContent = text;
  lineStatus.hidden = !text;
}
function leaveSurnameLine({restorePanel = false} = {}) {
  if (!linePrevious) { setLineStatus(); return; }
  const previous = linePrevious;
  linePrevious = null;
  scene.exitRelationshipPath();
  lineButton.setAttribute('aria-pressed', 'false');
  lineButton.querySelector('b').textContent = 'Extend this line';
  lineButton.classList.remove('active');
  setLineStatus();
  if (restorePanel) {
    selectedPerson = previous.person;
    if (previous.panelOpen && selectedPerson) showPerson(selectedPerson);
    else details.classList.remove('open');
  }
}
function toggleSurnameLine() {
  if (linePrevious) { leaveSurnameLine({restorePanel:true}); return; }
  const start = selectedPerson || byId.get(scene.focusedId) || homePerson;
  if (!start) return;
  const result = findSurnameLine(start.id, family.people, family.relationships);
  const stopMessage = {
    'unknown-surname':'No recorded surname for this person.',
    'no-recorded-parent':'No recorded parent continues this line.',
    'surname-gap':'No recorded surname or alias links to the next generation.',
    'ambiguous':'Stopped where more than one parent matches.',
    'cycle':'Stopped at a repeated ancestor.',
  };
  if (!result || result.path.length < 2) {
    lineButton.classList.remove('active');
    setLineStatus(stopMessage[result?.stop] || 'No recorded surname line.');
    return;
  }
  placesView?.hide();
  if (scene.relationshipView) scene.exitRelationshipPath();
  linePrevious = {person:start,panelOpen:details.classList.contains('open')};
  details.classList.remove('open');
  lineButton.setAttribute('aria-pressed', 'true');
  lineButton.querySelector('b').textContent = 'Back to tree';
  const count = result.path.length - 1;
  const caution = result.stop === 'ambiguous' || result.stop === 'surname-gap' || result.stop === 'cycle'
    ? ' ' + stopMessage[result.stop] : '';
  setLineStatus(result.label + ' line · ' + count + (count === 1 ? ' generation' : ' generations') + caution);
  const rect = canvas.getBoundingClientRect();
  const bottomOf = selector => document.querySelector(selector)?.getBoundingClientRect().bottom ?? rect.top;
  const topOf = selector => document.querySelector(selector)?.getBoundingClientRect().top ?? rect.bottom;
  const bounds = {
    left:(rail?.offsetWidth || 0)+12,
    right:rect.width-12,
    top:Math.max(rect.top,bottomOf('.tree-hud'),bottomOf('.search-shell'))-rect.top+10,
    bottom:Math.min(rect.bottom,topOf('.line-focus-status'),topOf('.interaction-hint'))-rect.top-10,
  };
  scene.showRelationshipPath(result, visibleMapFocusPoint(),bounds);
}

function fitOpenFamily() {
  const rect = canvas.getBoundingClientRect();
  const obstacle = selector => {
    const element = document.querySelector(selector);
    return element?.getClientRects().length ? element.getBoundingClientRect() : null;
  };
  const railBounds = !compactRail.matches ? obstacle('.rail') : null;
  const top = Math.max(rect.top, obstacle('.search-shell label')?.bottom ?? rect.top,
    ...[...document.querySelectorAll('.tree-hud button, .source-pill, .scale-pill, .density-warning')]
      .filter(element => element.getClientRects().length)
      .map(element => element.getBoundingClientRect().bottom));
  const fit = scene.fitOpenFamily({
    left: Math.max(0,(railBounds?.right ?? rect.left)-rect.left)+18,
    right: rect.width-18,
    top: top-rect.top+18,
    bottom: Math.min(rect.bottom,obstacle('.interaction-hint')?.top ?? rect.bottom)-rect.top-18,
  });
  if (!fit) {
    setLineStatus('These open branches are too wide to fit at a readable size. Close a branch and try again.');
    return;
  }
  placesView?.hide();
  details.classList.remove('open');
  if (!linePrevious) setLineStatus();
}

function goHome() {
  if (!homePerson) return;
  search.value = '';
  document.getElementById('searchResults').hidden = true;
  selectPerson(homePerson.id, { resetZoom: true });
}

function selectPerson(id, options = {}) {
  const person = byId.get(id);
  if (!person) return;
  placesView?.hide();
  if (linePrevious && (!scene.visibleIds.has(id) || options.resetZoom)) leaveSurnameLine();
  else if (!linePrevious && scene.relationshipView) scene.exitRelationshipPath();
  if (!linePrevious) setLineStatus();
  selectedPerson = person;
  profilePhotos.prioritizePortraits(scene.visibleIds,id);
  showPerson(person);
  scene.focus(id, {
    ...options,
    targetPoint: visibleMapFocusPoint(),
  });
}

function visibleMapFocusPoint() {
  const rect = canvas.getBoundingClientRect();
  const leftInset = rail?.offsetWidth || 0;
  const rightInset = details.classList.contains('open') ? (details.offsetWidth + 18) : 0;
  const usableWidth = Math.max(1, rect.width - leftInset - rightInset);
  return {
    x: leftInset + usableWidth / 2,
    y: rect.height / 2,
  };
}

// A crowded or far-zoomed chart may not have room for a tappable arrow.
// Offer the very same branch actions from the selected person's details.
let familyPicker;
let familyPickerTrigger;

function openFamilyPicker(id, trigger) {
  if (!scene.hasMultipleHouseholds(id)) return;
  const view = scene.householdDisplay(id);
  const person = byId.get(id);
  if (!view || !person) return;
  if (!familyPicker) {
    familyPicker = document.createElement('div');
    familyPicker.id = 'treeFamilyPicker';
    familyPicker.className = 'tree-family-picker';
    familyPicker.setAttribute('popover','auto');
    familyPicker.setAttribute('role','group');
    document.body.append(familyPicker);
    familyPicker.addEventListener('toggle', event => {
      if (event.newState !== 'closed') return;
      familyPickerTrigger?.setAttribute('aria-expanded','false');
      familyPickerTrigger = null;
    });
  }
  if (familyPicker.matches(':popover-open')) {
    if (familyPickerTrigger === trigger) { familyPicker.hidePopover(); return; }
    familyPickerTrigger?.setAttribute('aria-expanded','false');
  }
  familyPickerTrigger = trigger;
  trigger.setAttribute('aria-expanded','true');
  const caption = document.createElement('strong');
  caption.id = 'treeFamilyPickerTitle';
  caption.textContent = 'Family of '+person.name;
  familyPicker.setAttribute('aria-labelledby',caption.id);
  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'tree-family-picker-done';
  done.textContent = 'Done';
  done.addEventListener('click',()=>{
    familyPicker.hidePopover();
    if (trigger.isConnected) trigger.focus({preventScroll:true});
  });
  const title = document.createElement('div');
  title.className = 'tree-family-picker-title';
  title.append(caption,done);
  const body = document.createElement('div');
  body.className = 'tree-family-picker-options';
  const choices = [];
  const checkbox = (text,checked,description='') => {
    const row = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    const content = document.createElement('span');
    content.textContent = text;
    if (description) {
      const extra=document.createElement('small');
      extra.textContent=description;
      content.append(extra);
    }
    row.append(input,content);
    body.append(row);
    return input;
  };
  for (const {id:partnerId,checked} of view.spouses) {
    const partner = byId.get(partnerId);
    if (!partner) continue;
    const years = [partner.birth?.date,partner.death?.date].map(dt=>String(dt || '').match(/\b\d{4}\b/)?.[0]).filter(Boolean);
    const input = checkbox(partner.name,checked,years.join('–'));
    choices.push({input,id:partnerId});
  }
  const all = view.hasChildren ? checkbox('Display All Children',view.allChildren) : null;
  body.addEventListener('change',()=>scene.setHouseholdDisplay(id,
    choices.filter(c=>c.input.checked).map(c=>c.id),Boolean(all?.checked)));
  familyPicker.replaceChildren(title,body);
  const rect=trigger.getBoundingClientRect();
  familyPicker.style.setProperty('--family-picker-x',Math.max(8,Math.min(window.innerWidth-318,rect.left))+'px');
  const placeAbove=rect.bottom+255>window.innerHeight && rect.top>window.innerHeight/2;
  familyPicker.dataset.above = placeAbove ? 'yes' : 'no';
  familyPicker.style.setProperty('--family-picker-y',(placeAbove ? window.innerHeight-rect.top+7 : rect.bottom+7)+'px');
  if (!familyPicker.matches(':popover-open')) familyPicker.showPopover();
  (choices[0]?.input || all || done).focus({preventScroll:true});
}

function syncPersonBranchControls() {
  const menu = details.querySelector('[data-person-branches]');
  const familyButton = details.querySelector('[data-open-person-family]');
  if (!menu || !details.classList.contains('open') || menu.dataset.personBranches !== selectedPerson?.id) return;
  const id = selectedPerson.id;
  if (familyButton) {
    familyButton.hidden = !scene.hasMultipleHouseholds(id);
    if (!familyButton.onclick) familyButton.onclick = () => openFamilyPicker(id,familyButton);
  }
  const sibling = scene.siblingBranchFamilies.find(control => control.personId === id);
  const key = JSON.stringify([sibling?.expanded ?? null,sibling?.actionableIds?.length ?? 0]);
  if (menu.dataset.state === key) return;
  menu.dataset.state = key;
  menu.hidden = !sibling;
  const list = menu.querySelector('.panel-actions');
  const focused = list.contains(document.activeElement);
  if (!sibling) { list.replaceChildren(); return; }
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = sibling.expanded ? 'Hide siblings' : 'Show siblings';
  button.setAttribute('aria-expanded',String(sibling.expanded));
  button.addEventListener('click',()=>scene.toggleSiblingBranch(id));
  list.replaceChildren(button);
  if (focused) button.focus({preventScroll:true});
}

function showPerson(person) {
  const story = remarkableLifeFor(person);
  const photoCount = person.privateRelative ? null : profilePhotos.photoCount(person);
  const noteCount = person.privateRelative ? null : readNotes(person.id).length;
  const placeCount = placeCounts.get(person.id) || 0;
  const relationship = describeRelationship(homePerson?.id, person.id, family.people, family.relationships);
  details.innerHTML = `
    <button class="panel-close" id="personCloseInner" aria-label="Close person details">×</button>
    <div class="panel-kicker">FOCUSED PERSON</div>
    <div class="person-heading">
      ${renderProfileImage(person)}
      <div><h2>${escapeHtml(person.name)}</h2><div class="person-relationship">${escapeHtml(relationship)}</div>${person.royalTitle ? '<p>Recorded royal title: '+escapeHtml(person.royalTitle)+'</p>' : ''}${person.nobleTitle && !person.royalTitle ? '<p>Recorded noble rank or knighthood: '+escapeHtml(person.nobleTitle)+'</p>' : ''}${person.clergyRole ? '<p>Recorded clergy role: '+escapeHtml(person.clergyRole)+'</p>' : ''}${person.militaryRole ? '<p>Recorded military service: '+escapeHtml(person.militaryRole)+'</p>' : ''}${person.historicalPortrait && person.photo === person.historicalPortrait.url ? '<p><a href="'+escapeHtml(person.historicalPortrait.source)+'" target="_blank" rel="noopener noreferrer">Historical portrait source</a> · '+escapeHtml(person.historicalPortrait.description)+'</p>' : ''}${person.ancestryResearch ? '<p><strong>'+escapeHtml(person.ancestryResearch.label)+'</strong></p><p>'+escapeHtml(person.ancestryResearch.note)+'</p>' : ''}</div>
    </div>
    <div class="panel-actions">
      ${privateFamilyAccess ? '<button type="button" id="privateGalleryBtn">Private photos</button>' : ''}
      ${privatePhotoUploader ? '<button type="button" id="privateUploadBtn">Add private photo</button>' : ''}
      ${manualBadgeStore ? '<button type="button" id="personBadgesBtn">Edit badges</button>' : ''}
      ${person.privateRelative ? '' : `<button type="button" id="galleryBtn">Photos (${photoCount ?? '…'})</button>
      <button type="button" id="notesBtn">Notes (${noteCount})</button>`}
      ${person.privateRelative ? '' : `<button type="button" id="personPlacesBtn">Places (${placeCount})</button>`}
      <button type="button" id="lineageReportBtn">Lineage report</button>
      <button type="button" data-open-person-family aria-controls="treeFamilyPicker" aria-expanded="false" hidden>Family</button>
    </div>
    ${story ? `<div class="note-card remarkable-life"><div class="note-meta"><strong>Remarkable life</strong><span>${escapeHtml(story.source)}</span></div><a href="${escapeHtml(story.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(story.title)}</a></div>` : ''}
    <details data-person-branches="${escapeHtml(person.id)}" hidden><summary>Siblings</summary><div class="panel-actions"></div></details>
    <dl>
      <div><dt>Born</dt><dd>${escapeHtml(person.birth?.date || 'Unknown')}<br>${escapeHtml(person.birth?.place || '')}</dd></div>
      <div><dt>Died</dt><dd>${person.death?.date ? `${escapeHtml(person.death.date)}<br>${escapeHtml(person.death?.place || '')}` : 'No death recorded'}</dd></div>
      ${!person.living && !person.privateRelative ? (person.burials || []).map(event => `<div><dt>Burial</dt><dd>${[event.date, event.place].filter(Boolean).map(escapeHtml).join('<br>')}</dd></div>`).join('') : ''}
      ${person.atlanticSettlement ? `<div><dt>Europe to the Americas</dt><dd>${escapeHtml(person.atlanticSettlement.birthPlace)} → ${escapeHtml(person.atlanticSettlement.settlementPlace)}<br>${escapeHtml(person.atlanticSettlement.evidence)}</dd></div>` : ''}
      ${renderIndigenousDistinction(person.indigenousIdentity)}
      ${person.manualBadgeKinds?.length ? `<div><dt>Added by an editor</dt><dd>${person.manualBadgeKinds.map(kind=>escapeHtml(TREE_BADGES[kind])).join(', ')}${person.manualBadgeNote ? `<br>${escapeHtml(person.manualBadgeNote)}` : ''}</dd></div>` : ''}
      ${person.manualFeatherFrom && !person.indigenousIdentity && !person.manualBadgeKinds?.includes('indigenous') ? `<div><dt>Manually marked Indigenous descent</dt><dd>Through ${escapeHtml(person.manualFeatherFrom.name)}. Not a claim of self-identification or a verified ancestry percentage.</dd></div>` : ''}
      ${person.filleDuRoi ? `<div><dt>Fille du roi</dt><dd>Arrived in New France in ${person.filleDuRoi.arrivalYear}<br><a href="${escapeHtml(person.filleDuRoi.source)}" target="_blank" rel="noopener noreferrer">Société d’histoire des Filles du Roy, entry ${person.filleDuRoi.rosterEntry}</a></dd></div>` : ''}
      <div><dt>GEDCOM ID</dt><dd>${escapeHtml(person.id)}</dd></div>
    </dl>
    <button type="button" class="compact-records-button text-action" id="personRecordsBtn">Saved records (${extractSavedRecords(person.rawGedcom).length})</button>
    <div class="inline-person-records">${renderGedcomDetails(person)}</div>
    ${person.note ? `<p class="data-note"><strong>Data-quality note:</strong> ${escapeHtml(person.note)}</p>` : ''}
    <section class="relationship-finder"><h3>Find relationship</h3><input type="search" id="relationSearch" placeholder="Search another person…" autocomplete="off"><div id="relationMatches"></div><div id="relationResult" role="status"></div></section>`;
  openPanel();
  syncPersonBranchControls();
  document.getElementById('galleryBtn')?.addEventListener('click', () => showGallery(person));
  document.getElementById('privateGalleryBtn')?.addEventListener('click', () => void privatePhotoViewer?.open(person));
  document.getElementById('privateUploadBtn')?.addEventListener('click', () => privatePhotoUploader?.(person));
  const badgeButton = document.getElementById('personBadgesBtn');
  badgeButton?.addEventListener('click', async () => {
    if (!manualBadgeStore.loaded) {
      details.querySelector('#personBadgeLoadError')?.remove();
      badgeButton.disabled = true;
      badgeButton.textContent = 'Loading badges…';
      try {
        await manualBadgeStore.load();
        applyManualBadges(family,manualBadgeStore.rows);
        scene.requestDraw();
      } catch {
        badgeButton.after(Object.assign(document.createElement('span'),{
          id:'personBadgeLoadError',role:'alert',textContent:'Couldn’t load saved badges. Try Edit badges again.',
        }));
        return;
      } finally {
        badgeButton.textContent = 'Edit badges';
        badgeButton.disabled = false;
      }
      if (!badgeButton.isConnected || selectedPerson?.id !== person.id) return;
    }
    openManualBadgeEditor(person, {
      store:manualBadgeStore, opener:badgeButton,
      onSave() {
        applyManualBadges(family,manualBadgeStore.rows);
        scene.requestDraw();
        if (document.getElementById('filterDistinction')) renderPeopleList();
        if (selectedPerson?.id === person.id) {
          showPerson(person);
          document.getElementById('personBadgesBtn')?.focus();
        }
      },
    });
  });
  document.getElementById('notesBtn')?.addEventListener('click', () => showNotes(person));
  const lineageButton = details.querySelector('#lineageReportBtn');
  lineageButton?.addEventListener('click', () => openLineageReport({
    getGraph: () => family, subjectId: person.id, opener: lineageButton,
    authorized: () => !privateFamilyAccess || lineageSession?.valid() === true,
  }));
  const recordsButton = details.querySelector('#personRecordsBtn');
  recordsButton?.addEventListener('click', () => showPersonRecords(person, recordsButton));
  document.getElementById('personPlacesBtn')?.addEventListener('click', () => void showPlaces({ personId: person.id }));
  document.getElementById('profilePhotoBtn')?.addEventListener('click', () => showGallery(person));
  wireRelationshipFinder(person);
  const photoButton = document.getElementById('galleryBtn');
  if (!person.privateRelative) void profilePhotos.refreshPhotoCount(person).catch(error=>{
    if(selectedPerson?.id===person.id && details.querySelector('#galleryBtn')===photoButton){
      photoButton.textContent=person.linkedPhotoCount ? `Photos (${person.linkedPhotoCount}+)` : 'Photos (?)';
      photoButton.title='Photo count unavailable; click to retry the gallery.';
    }
    console.warn('Unable to load associated photo count',error);
  });
}

function wireRelationshipFinder(person) {
  const input = document.getElementById('relationSearch');
  const matches = document.getElementById('relationMatches');
  input.addEventListener('input', () => {
    const query = input.value.trim().toLowerCase();
    const found = query.length < 2 ? [] : family.people.filter(p =>
      p.id !== person.id && p.name.toLowerCase().includes(query)).slice(0, 8);
    matches.innerHTML = found.map(p =>
      '<button type="button" data-id="' + escapeHtml(p.id) + '">' +
      escapeHtml(p.name) + '</button>').join('');
  });
  matches.addEventListener('click', event => {
    const button = event.target.closest('button[data-id]');
    if (!button) return;
    const target = byId.get(button.dataset.id);
    const result = findRelationshipPath(person.id, target.id, family.people, family.relationships);
    matches.innerHTML = '';
    input.value = target.name;
    const output = document.getElementById('relationResult');
    const relationshipName = describePairRelationship(
      person.id, target.id, family.people, family.relationships,
    );
    if (!result) {
      output.textContent = relationshipName;
      return;
    }
    if (linePrevious) leaveSurnameLine();
    scene.showRelationshipPath(result, visibleMapFocusPoint());
    const chain = result.segments.map(segment =>
      segment.ids.map(id => escapeHtml(byId.get(id)?.name || id)).join(' & ')
    ).join(' → ');
    output.innerHTML = '<p><strong>' + escapeHtml(person.name) + ' ↔ ' +
      escapeHtml(target.name) + '</strong></p><p><strong>Relationship: ' +
      escapeHtml(relationshipName) + '</strong></p><p>' + chain +
      '</p><button type="button" id="exitRelationView">Return to previous tree</button>';
    document.getElementById('exitRelationView').addEventListener('click', () => {
      scene.exitRelationshipPath();
      output.innerHTML = '';
      input.value = '';
    });
  });
}

function renderIndigenousDistinction(identity) {
  if (!identity) return '';
  const inherited = identity.kind === 'documented-descent';
  const heading = inherited ? 'Indigenous descent' : 'Indigenous identity';
  const detail = inherited
    ? `Through <a href="?person=${encodeURIComponent(identity.ancestorId)}">${escapeHtml(identity.ancestorName)}</a> in the recorded tree`
    : (identity.kind === 'self-identified' ? 'Self-identified' : 'Recorded in a historical source');
  const caveat = inherited ? '<br><small>Badge convention only; not a verified ancestry percentage.</small>' : '';
  const source = identity.source
    ? `<br><a href="${escapeHtml(identity.source)}" target="_blank" rel="noopener noreferrer">${escapeHtml(identity.sourceTitle || 'Identity source')}</a>` : '';
  return `<div><dt>${heading}</dt><dd>${detail}${identity.description ? `<br>${escapeHtml(identity.description)}` : ''}${source}${caveat}</dd></div>`;
}

function renderProfileImage(person) {
  if (person.privateRelative) return '<span class="person-profile person-profile-placeholder" aria-label="Private relative">•</span>';
  if (person.photo) {
    const crop = historicalPortraitCrop(person);
    const region = crop ? [crop[1],1-crop[0]-crop[2],1-crop[1]-crop[3],crop[0]].map(value => (value*100).toFixed(3)+'%').join(' ') : '';
    const framing = region ? ` style="object-view-box:inset(${region})"` : '';
    return `<button class="person-profile person-profile-button" id="profilePhotoBtn" type="button" aria-label="Open ${escapeHtml(person.name)} photo gallery"><img src="${escapeHtml(person.photo)}" alt="${escapeHtml(person.name)}"${framing}></button>`;
  }
  const initial = (person.name || '?').trim().charAt(0).toUpperCase() || '?';
  return `<button class="person-profile person-profile-placeholder person-profile-button" id="profilePhotoBtn" type="button" aria-label="View ${escapeHtml(person.name)} photos">${escapeHtml(initial)}</button>`;
}

function renderGedcomDetails(person) {
  const records = extractSavedRecords(person.rawGedcom);
  const alternateNames = extractAlternateNames(person.rawGedcom);
  const recordMarkup = records.length
    ? `<div class="saved-record-list">${records.map(record => `<article class="saved-record"><strong>${escapeHtml(record.title)}</strong>${record.detail ? `<span>${escapeHtml(record.detail)}</span>` : ''}${record.url ? `<a href="${escapeHtml(record.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(savedRecordLinkLabel(record))}</a>` : ''}</article>`).join('')}</div>`
    : '<p class="record-empty">No saved source records were preserved in the current prototype import.</p>';
  const aliases = alternateNames.length
    ? `<div class="gedcom-aliases"><span>Also recorded as</span>${alternateNames.map(name => `<strong>${escapeHtml(name)}</strong>`).join('')}</div>`
    : '';
  return `<section class="gedcom-section" aria-label="GEDCOM saved records">
    <div class="section-heading"><h3>Saved records</h3><span>${records.length}</span></div>
    ${recordMarkup}
    ${aliases}
  </section>`;
}

function showPersonRecords(person, opener) {
  const dialog = document.createElement('dialog');
  dialog.className = 'person-records-dialog';
  dialog.setAttribute('aria-label', `Saved records for ${person.name}`);
  dialog.innerHTML = `<button type="button" class="text-action">Close records</button>${renderGedcomDetails(person)}`;
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (opener.isConnected) opener.focus();
  }, {once:true});
  document.body.append(dialog);
  dialog.showModal();
}

function showGallery(person) {
  if (!person.privateRelative) void profilePhotos.open(person);
}

function showNotes(person) {
  if (person.privateRelative) return;
  const notes = readNotes(person.id).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  const savedAuthor = localStorage.getItem(NOTE_AUTHOR_KEY) || '';
  details.innerHTML = `
    <button class="panel-close" id="personCloseInner" aria-label="Close notes">×</button>
    <div class="panel-kicker">FAMILY NOTES</div>
    <h2>${escapeHtml(person.name)}</h2>
    <div class="note-history">
      ${notes.length ? notes.map(renderNoteCard).join('') : '<p class="empty-copy">No family notes have been saved for this person yet.</p>'}
    </div>
    <div class="note-entry">
      <div class="note-entry-title">Add a note</div>
      <label class="notes-author">Author<input id="noteAuthor" type="text" maxlength="80" autocomplete="name" placeholder="Your name" value="${escapeHtml(savedAuthor)}"></label>
      <label class="notes-field">Note<textarea id="personNotes" rows="6" placeholder="Add research notes, family stories, corrections, or questions…"></textarea></label>
      <div class="notes-actions"><button type="button" id="saveNotes">Save note</button><button class="text-action" type="button" id="backToPerson">Back</button></div>
      <p class="note-status" id="noteStatus" role="status" aria-live="polite"></p>
    </div>
    <p class="microcopy">Each note is saved as a separate dated entry in this browser. Cross-device note storage will move to the project-specific ancestry data store.</p>`;
  openPanel();
  document.getElementById('saveNotes').addEventListener('click', () => saveNote(person));
  document.getElementById('backToPerson').addEventListener('click', () => showPerson(person));
}

function saveNote(person) {
  const authorInput = document.getElementById('noteAuthor');
  const bodyInput = document.getElementById('personNotes');
  const status = document.getElementById('noteStatus');
  const author = authorInput.value.trim();
  const body = bodyInput.value.trim();

  if (!author) {
    status.textContent = 'Enter an author name before saving.';
    authorInput.focus();
    return;
  }
  if (!body) {
    status.textContent = 'Enter a note before saving.';
    bodyInput.focus();
    return;
  }

  const notes = readNotes(person.id);
  notes.push({
    id: typeof globalThis.crypto?.randomUUID === 'function' ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    author,
    body,
    createdAt: new Date().toISOString(),
  });
  writeNotes(person.id, notes);
  localStorage.setItem(NOTE_AUTHOR_KEY, author);
  showNotes(person);
}

function renderNoteCard(note) {
  const stamp = note.createdAt ? new Date(note.createdAt) : null;
  const validStamp = stamp && !Number.isNaN(stamp.valueOf());
  const date = validStamp ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(stamp) : 'Date unavailable';
  const time = validStamp ? new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(stamp) : 'Time unavailable';
  return `<article class="note-card">
    <div class="note-meta"><strong>${escapeHtml(note.author || 'Unknown author')}</strong><span>${escapeHtml(date)} · ${escapeHtml(time)}</span></div>
    <div class="note-body">${escapeHtml(note.body || '')}</div>
  </article>`;
}

function readNotes(personId) {
  const key = notesKey(personId);
  let stored;
  try { stored = localStorage.getItem(key); } catch { return []; }
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) return parsed.filter(note => note && typeof note === 'object');
    } catch {
      // If structured note data is damaged, preserve any legacy note below.
    }
  }

  const legacy = localStorage.getItem(legacyNoteKey(personId));
  if (!legacy) return [];
  const migrated = [{ id: `legacy-${personId}`, author: 'Previous browser note', body: legacy, createdAt: null }];
  try { writeNotes(personId, migrated); } catch { /* Keep legacy data readable even without write access. */ }
  return migrated;
}

function writeNotes(personId, notes) {
  localStorage.setItem(notesKey(personId), JSON.stringify(notes));
}

async function showPlaces({ personId = null } = {}) {
  // Keep the globe and GEDCOM loaded; Places is a second view, not an
  // independent copy of the family dataset.
  rail.querySelectorAll('button[data-action]').forEach(button =>
    button.classList.toggle('active', button.dataset.action === 'places'));
  if (!placesView) {
    placesImportPromise ||= import('./places-view.js?appv=' + encodeURIComponent(APP_VERSION));
    const { PlacesView } = await placesImportPromise;
    if (!placesView) {
      placesView = new PlacesView({
        workspace: placesWorkspace,
        details,
        family: publicFamily,
        peopleById: new Map(publicFamily.people.map(person => [person.id, person])),
        selectPerson: id => selectPerson(id, { zoomToPerson: true }),
        onClose: () => {
          if (selectedPerson) showPerson(selectedPerson);
          else details.classList.remove('open');
          rail.querySelectorAll('button[data-action]').forEach(button =>
            button.classList.toggle('active', button.dataset.action === 'home'));
        },
      });
    }
  }
  await placesView.open({ personId });
}

function showPeopleIndex() {
  placesView?.hide();
  const centuries = [...new Set(family.people.map(person => centuryFrom(person.birth?.date)).filter(Boolean))].sort((a, b) => a - b);
  details.innerHTML = `
    <button class="panel-close" id="personCloseInner" aria-label="Close people list">×</button>
    <div class="panel-kicker">PEOPLE</div>
    <h2>Family index</h2>
    <p class="panel-note">${privateFamilyAccess
      ? 'Private relatives: signed in'
      : `${PRIVATE_FAMILY_NOTICE} <a href="${PRIVATE_FAMILY_SIGN_IN}">Sign In</a>`}</p>
    <div class="people-filters">
      <label>Family side<select id="filterSide"><option value="all">All sides</option><option value="paternal">Paternal</option><option value="maternal">Maternal</option><option value="center">Immediate / spouse</option></select></label>
      <label>Century<select id="filterCentury"><option value="all">All centuries</option>${centuries.map(c => `<option value="${c}">${ordinal(c)} century</option>`).join('')}</select></label>
      <label>Relation distance<select id="filterDistance"><option value="all">Any distance</option><option value="0">Home person</option><option value="1">1 step</option><option value="2">2 steps</option><option value="3">3 steps</option><option value="4+">4+ steps</option></select></label>
      <label>Distinction<select id="filterDistinction"><option value="all">All distinctions</option><option value="royalty">Royalty</option><option value="nobility">Nobility and knighthood</option><option value="military">Military service</option><option value="clergy">Clergy</option><option value="indigenous">Indigenous identity or descent</option><option value="settlement">Europe to the Americas</option><option value="filles-du-roi">Filles du Roi</option></select></label>
      <label>Name<input id="filterName" type="search" autocomplete="off" placeholder="Filter names"></label>
    </div>
    <div class="people-count" id="peopleCount"></div>
    <div class="people-index" id="peopleIndex"></div>
    <div class="people-index-pager">
      <button type="button" id="peopleIndexPrev">Previous 50</button>
      <span id="peopleIndexPage">Page 1</span>
      <button type="button" id="peopleIndexNext">Next 50</button>
    </div>`;
  openPanel();
  peopleIndexPage = 0;
  ['filterSide', 'filterCentury', 'filterDistance', 'filterDistinction', 'filterName'].forEach(id =>
    document.getElementById(id).addEventListener('input', () => {
      peopleIndexPage = 0;
      renderPeopleList();
    }),
  );
  document.getElementById('peopleIndex').addEventListener('click', event => {
    const button = event.target.closest('button[data-id]');
    if (button) selectPerson(button.dataset.id);
  });
  document.getElementById('peopleIndexPrev').addEventListener('click', () => {
    peopleIndexPage = Math.max(0, peopleIndexPage - 1);
    renderPeopleList();
  });
  document.getElementById('peopleIndexNext').addEventListener('click', () => {
    peopleIndexPage += 1;
    renderPeopleList();
  });
  renderPeopleList();
}

function renderPeopleList() {
  const side = document.getElementById('filterSide').value;
  const century = document.getElementById('filterCentury').value;
  const distance = document.getElementById('filterDistance').value;
  const name = document.getElementById('filterName').value.trim().toLowerCase();
  const distinction = document.getElementById('filterDistinction').value;
  const matches = alphabeticalPeople.filter(person => {
    if (Object.hasOwn(TREE_BADGES,distinction) && !hasTreeBadge(person,distinction)) return false;
    if (side !== 'all' && (person.branch || 'center') !== side) return false;
    if (century !== 'all' && String(centuryFrom(person.birth?.date)) !== century) return false;
    const d = distances.get(person.id);
    if (distance !== 'all') {
      if (distance === '4+' && !(Number.isFinite(d) && d >= 4)) return false;
      if (distance !== '4+' && d !== Number(distance)) return false;
    }
    return !name || person.name.toLowerCase().includes(name);
  });
  const pageCount = Math.max(1, Math.ceil(matches.length / PEOPLE_INDEX_BATCH));
  peopleIndexPage = Math.min(peopleIndexPage, pageCount - 1);
  const start = peopleIndexPage * PEOPLE_INDEX_BATCH;
  const shown = matches.slice(start, start + PEOPLE_INDEX_BATCH);
  document.getElementById('peopleCount').textContent =
    `Showing ${matches.length ? start + 1 : 0}–${start + shown.length} of ${matches.length} matches · ${family.people.length} people total`;
  document.getElementById('peopleIndexPage').textContent = `Page ${peopleIndexPage + 1} of ${pageCount}`;
  document.getElementById('peopleIndexPrev').disabled = peopleIndexPage === 0;
  document.getElementById('peopleIndexNext').disabled = peopleIndexPage >= pageCount - 1;
  const list = document.getElementById('peopleIndex');
  // Format labels only for the visible page; the relationship index is
  // shared with the profile and hover card for the same full graph.
  list.innerHTML = shown.map(person => {
    if (!peopleIndexRelationshipCache.has(person.id)) {
      peopleIndexRelationshipCache.set(person.id,
        describeRelationship(homePerson?.id, person.id, family.people, family.relationships));
    }
    return `<button type="button" data-id="${escapeHtml(person.id)}"><strong>${escapeHtml(person.name)}</strong><span>${escapeHtml(compactDateLabel(person.birth?.date) || 'date unknown')} · ${escapeHtml(peopleIndexRelationshipCache.get(person.id))}</span></button>`;
  }).join('') || '<p class="empty-copy">No people match these filters.</p>';

}

function showSectionStatus(section) {
  placesView?.hide();
  const labels = { places: 'Places', stories: 'Stories', media: 'Media' };
  details.innerHTML = `
    <button class="panel-close" id="personCloseInner" aria-label="Close panel">×</button>
    <div class="panel-kicker">${escapeHtml(labels[section] || section).toUpperCase()}</div>
    <h2>${escapeHtml(labels[section] || section)}</h2>
    <p class="panel-note">The navigation is active. This section will populate from the full GEDCOM/media import after the globe and family navigation are stable.</p>`;
  openPanel();
}

function openPanel() {
  details.classList.add('open');
  document.getElementById('personCloseInner')?.addEventListener('click', () => details.classList.remove('open'));
}

function computeDistances(rootId) {
  const graph = new Map(family.people.map(person => [person.id, new Set()]));
  family.relationships.forEach(link => {
    if (!graph.has(link.from) || !graph.has(link.to)) return;
    graph.get(link.from).add(link.to);
    graph.get(link.to).add(link.from);
  });
  const result = new Map();
  if (!rootId) return result;
  const queue = [rootId];
  result.set(rootId, 0);
  for (let i = 0; i < queue.length; i += 1) {
    const id = queue[i];
    for (const next of graph.get(id) || []) {
      if (result.has(next)) continue;
      result.set(next, result.get(id) + 1);
      queue.push(next);
    }
  }
  return result;
}

function yearFrom(value = '') {
  const fourDigit = String(value).match(/(?:^|\D)(\d{4})(?:\D|$)/)?.[1];
  if (fourDigit) return fourDigit;
  const shortDate = String(value).match(/\b\d{1,2}[\/-]\d{1,2}[\/-](\d{2})\b/);
  if (!shortDate) return '';
  const year = Number(shortDate[1]);
  return String(year <= 30 ? 2000 + year : 1900 + year);
}
function centuryFrom(value = '') { const y = Number(yearFrom(value)); return y ? Math.floor((y - 1) / 100) + 1 : null; }
function ordinal(value) {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  return `${value}${value % 10 === 1 ? 'st' : value % 10 === 2 ? 'nd' : value % 10 === 3 ? 'rd' : 'th'}`;
}
function notesKey(id) { return `lazy_acres_ancestry_notes_v2_${id}`; }
function legacyNoteKey(id) { return `lazy_acres_ancestry_note_${id}`; }
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}