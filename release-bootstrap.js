// Shared release loader for the landing page, family atlas and photo archive.
// The page inserts this small classic script with a unique URL before any modules load.
(function () {
  'use strict';
  const entry = document.currentScript.dataset.entry || '';
  const modules = ["src/app.js","src/atlas-map.js","src/browser-tree-view.js","src/camera-behavior.js","src/data.js","src/gedcom-reconciliation.js","src/gedcom-family-parser.js","src/gedcom.js","src/europe-americas.js","src/family-display.js","src/geometry.js","src/globe-webgl.js","src/historical-distinction.js","src/historical-family.js","src/layout-spacing.js","src/layout.js","src/lineage-report.js","src/manual-badge-editor.js","src/manual-badges.js","src/photo-archive.js","src/photo-metadata.js","src/photo-research.js","src/preview-region.js","src/private-family.js","src/private-photos.js","src/private-photo-upload.js","src/profile-photos.js","src/public-genealogy-release.js","src/places-view.js","src/places.js","src/plaque-metal.js","src/plaque-projection.js","src/plaque.js","src/proof-family.js","src/relationship-path.js","src/remarkable-lives.js","src/surname-line.js","src/relationship-worker.js","src/relationships.js","src/sample-portraits.js","src/scene-core.js","src/scene.js","src/sibling-rail-routing.js","src/tree-view.js","src/version-checker.js","src/version.js","src/zoom-anchor.js"];
  const marker = './src/version.js';
  const fallback = '0.4.78';
  const pollMs = 15000;
  const page = new URL(location.href);
  const valid = v => /^\d+\.\d+\.\d+$/.test(v || '');
  const versioned = (path, release) => {
    const url = new URL(path, document.baseURI);
    url.searchParams.set('appv', release);
    return url.href;
  };
  let active = null, checking = false, reloading = false, pending = null;
  window.__lazyAcresReleaseManaged = true;
  async function deployedVersion() {
    try {
      const url = new URL(marker, document.baseURI);
      url.searchParams.set('releaseCheck', String(Date.now()));
      const response = await fetch(url, {cache:'no-store'});
      if (!response.ok) return null;
      const version = (await response.text()).match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];
      return valid(version) ? version : null;
    } catch { return null; }
  }
  function reload(release) {
    if (reloading) return;
    reloading = true;
    const url = new URL(location.href);
    url.searchParams.set('appv', release);
    url.searchParams.delete('refresh');
    location.replace(url.href);
  }
  function isDirty() {
    try {
      if (document.querySelector('.manual-badge-editor[open]')) return true;
      if (typeof window.lazyAcresHasUnsavedChanges === 'function') return Boolean(window.lazyAcresHasUnsavedChanges());
      return Boolean(document.querySelector('#proposalDialog[open]') || document.querySelector('#note')?.value?.trim() || document.querySelector('#proposedValue')?.value?.trim());
    } catch { return true; }
  }
  function updateNotice() {
    let button = document.querySelector('#archiveUpdate');
    if (!button) {
      button = document.createElement('button');
      button.id = 'archiveUpdate';
      button.type = 'button';
      button.style.cssText = 'font:600 .8rem system-ui;padding:.45rem .65rem;min-height:0';
      button.onclick = () => {
        if (!pending) return;
        if (isDirty() && !confirm('Reload now? Unsaved changes will be lost.')) return;
        reload(pending);
      };
      (document.querySelector('.mast, .topbar') || document.body).append(button);
    }
    button.textContent = 'Update available · v' + pending;
  }
  async function check() {
    if (checking || reloading || !active) return;
    checking = true;
    try {
      const latest = await deployedVersion();
      if (latest && latest !== active) pending = latest;
      else if (latest === active) { pending = null; document.querySelector('#archiveUpdate')?.remove(); }
      if (pending) {
        if (isDirty()) updateNotice();
        else reload(pending);
      }
    } finally { checking = false; }
  }
  function installImportMap(release) {
    const imports = {};
    for (const name of modules) imports[new URL(name, document.baseURI).href] = versioned(name, release);
    const map = document.createElement('script');
    map.type = 'importmap';
    map.textContent = JSON.stringify({imports});
    document.head.append(map);
  }
  function loadConfig(release) {
    return new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = versioned('config.js',release);
      script.onload = resolve;
      script.onerror = () => reject(new Error('Unable to load archive configuration'));
      document.head.append(script);
    });
  }
  async function boot() {
    const remote = await deployedVersion();
    const requested = page.searchParams.get('appv');
    if (remote && requested !== remote) { reload(remote); return; }
    active = remote || (valid(requested) ? requested : fallback);
    window.__lazyAcresRelease = active;
    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
      const url = new URL(link.href,document.baseURI);
      if (url.origin === page.origin) link.href = versioned(url.href,active);
    }
    installImportMap(active);
    for (const id of ['version','appVersion']) {
      const label = document.getElementById(id);
      if (label) label.textContent = 'v'+active;
    }
    setInterval(check,pollMs);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void check();});
    window.addEventListener('focus',()=>void check());
    window.addEventListener('pageshow',event=>{if(event.persisted)void check();});
    if (entry) {
      await loadConfig(active);
      await import(versioned(entry,active));
    }
  }
  void boot().catch(error => {
    const status = document.getElementById('status') || document.getElementById('sourcePill');
    if(status)status.textContent = 'Unable to start: '+(error?.message || 'Unknown error');
    console.error(error);
  });
})();
