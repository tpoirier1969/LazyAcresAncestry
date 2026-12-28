// Client-side reports from the currently authorized tree, never from the raw GEDCOM.
// Follow exactly the parent edge semantics used by relationships.js.
const ordinary = link => {
  const pedigree = String(link.pedigree || '').trim().toLowerCase();
  return ['parent','alternate-parent'].includes(link.type) &&
    (['birth','biological','natural'].includes(pedigree) || (link.type === 'parent' && !pedigree));
};
const eventText = event => [event?.date,event?.place].filter(Boolean).join(' · ');
const clean = value => String(value ?? '').replace(/[\r\n\t]+/g,' ').trim();

export function buildLineageReport(graph, subjectId) {
  const people = new Map((graph.people || []).map(person => [person.id,person]));
  if (!people.has(subjectId)) throw Error('This person is not available in the current tree.');
  const ancestors = new Map(), descendants = new Map(), spouses = new Map(), otherParents = new Map(), otherChildren = new Map();
  const marriages = new Map((graph.families || []).map(family => [family.id,family.marriage]));
  function add(map,id,other,extra = {}) {
    if (!map.has(id)) map.set(id,[]);
    const list = map.get(id);
    if (!list.some(item => item.id === other && item.familyId === extra.familyId && item.pedigree === extra.pedigree)) list.push({id:other,...extra});
  }
  for (const link of graph.relationships || []) {
    const {from,to,familyId} = link;
    if (from === to || !people.has(from) || !people.has(to)) continue;
    if (link.type === 'spouse') {
      const event = marriages.get(familyId);
      add(spouses,from,to,{familyId,event}); add(spouses,to,from,{familyId,event});
    } else if (ordinary(link) && Boolean(people.get(from).ancestryResearch) === Boolean(people.get(to).ancestryResearch)) {
      add(ancestors,to,from); add(descendants,from,to);
    } else if (['parent','alternate-parent'].includes(link.type)) {
      const pedigree = ordinary(link) ? 'unverified ancestry link' : (clean(link.pedigree) || 'alternate parentage');
      add(otherParents,to,from,{pedigree}); add(otherChildren,from,to,{pedigree});
    }
  }
  function generations(map) {
    const depth = new Map([[subjectId,0]]), queue = [subjectId], groups = [];
    for (let i=0;i<queue.length;i++) {
      const id = queue[i], next = depth.get(id)+1;
      for (const {id:other} of map.get(id) || []) {
        if (depth.has(other)) continue;
        depth.set(other,next); queue.push(other);
        (groups[next-1] ||= []).push(other);
      }
    }
    return groups;
  }
  const up = generations(ancestors), down = generations(descendants);
  const included = new Set([subjectId,...up.flat(),...down.flat()]);
  const ordered = ids => ids.sort((a,b)=>people.get(a).name.localeCompare(people.get(b).name) || a.localeCompare(b));
  const names = (list,onlyLineage) => [...new Set((list || []).filter(x=>!onlyLineage || included.has(x.id)).map(x=>x.id))].map(id=>{
    const person=people.get(id);
    const year=String(person.birth?.date || '').match(/\b\d{3,4}\b/)?.[0];
    return person.name+(year?' (b. '+year+')':'');
  }).join('; ');
  const otherNames = list => [...new Set((list || []).map(x=>people.get(x.id).name+' ('+x.pedigree+')'))].join('; ');
  function card(id) {
    const p = people.get(id);
    const fields = [];
    function field(label,value) { if (value) fields.push({label,value:clean(value)}); }
    field('Born',eventText(p.birth)); field('Died',eventText(p.death));
    if (!p.living && !p.privateRelative) for(const event of p.burials || []) field('Burial',eventText(event));
    field('Parents',names(ancestors.get(id),false));
    field('Children in this lineage',names(descendants.get(id),true));
    for(const spouse of spouses.get(id) || []) {
      const other = people.get(spouse.id);
      field('Spouse',other.name + (eventText(spouse.event) ? ' · Married '+eventText(spouse.event) : ''));
    }
    field('Other recorded parents',otherNames(otherParents.get(id)));
    field('Other recorded children',otherNames(otherChildren.get(id)));
    if (p.ancestryResearch) field('Research', 'This branch has unresolved ancestry; relationships are not independently confirmed.');
    return {id,name:clean(p.name),fields};
  }
  return {
    subject:card(subjectId),
    ancestors:up.map((ids,i)=>({generation:i+1,people:ordered(ids).map(card)})),
    descendants:down.map((ids,i)=>({generation:i+1,people:ordered(ids).map(card)})),
  };
}
export function lineageGenerationLabel(direction,generation,count) {
  let relationship;
  if (generation===1) relationship=direction==='ancestors'?'Parents':'Children';
  else if (generation===2) relationship=direction==='ancestors'?'Grandparents':'Grandchildren';
  else if (generation===3) relationship=direction==='ancestors'?'Great-grandparents':'Great-grandchildren';
  else relationship=(generation-2)+'× great-'+(direction==='ancestors'?'grandparents':'grandchildren');
  return 'Generation '+generation+' · '+relationship+' ('+count+')';
}
export const reportNotice = 'Only recorded relationships accessible in this view are included. Each person is listed once per direction at the nearest generation; spouses are shown for context, not expanded into their own families. Alternative or unverified parentage is identified separately.';
export function lineageReportText(report,direction='both') {
  const count = groups => groups.reduce((sum,g)=>sum+g.people.length,0);
  const lines=['LAZY ACRES ANCESTRY','Lineage report: '+report.subject.name,
    count(report.ancestors)+' ancestors · '+count(report.descendants)+' descendants',reportNotice,'','Generation 0 · Selected person'];
  const card = person => { lines.push(person.name,...person.fields.map(f=>'  '+f.label+': '+f.value),''); };
  card(report.subject);
  for(const d of ['ancestors','descendants']) {
    if(direction!=='both' && direction!==d) continue;
    lines.push(d.toUpperCase());
    if(!report[d].length) lines.push('No recorded '+d+' in this view.','');
    for(const g of report[d]) { lines.push(lineageGenerationLabel(d,g.generation,g.people.length));g.people.forEach(card); }
  }
  return lines.join('\n')+'\n';
}

export function openLineageReport({getGraph,subjectId,opener,authorized=()=>true}) {
  if (!authorized()) return;
  const report=buildLineageReport(getGraph(),subjectId);
  const dialog=document.createElement('dialog');
  dialog.className='lineage-report-dialog';
  dialog.setAttribute('aria-label','Lineage report for '+report.subject.name);
  const tools=document.createElement('div');tools.className='lineage-report-tools';
  const heading=document.createElement('h2');heading.textContent='Lineage report';tools.append(heading);
  const controls=document.createElement('div');controls.className='lineage-report-buttons';
  const scope=document.createElement('select');scope.setAttribute('aria-label','Report scope');
  for(const [value,label] of [['both','Ancestors & descendants'],['ancestors','Ancestors only'],['descendants','Descendants only']]) {
    const opt=new Option(label,value);scope.add(opt);
  }
  function button(label,handler) {const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=handler;controls.append(b);return b;}
  controls.append(scope);
  const print=button('Print / Save PDF',()=>{if(!authorized()){dialog.close();return;} window.print();});
  button('Download text',()=>{
    if(!authorized()){dialog.close();return;}
    const url=URL.createObjectURL(new Blob([lineageReportText(report,scope.value)],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=report.subject.name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/\s+/g,'-').slice(0,100)+'-lineage.txt';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  button('Close',()=>dialog.close());
  tools.append(controls);
  const content=document.createElement('div');content.className='lineage-report-content';
  function elem(tag,text,cls) { const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el; }
  function render(){
    if(!authorized()){dialog.close();return;}
    const root=document.createDocumentFragment();
    root.append(elem('p','LAZY ACRES ANCESTRY','lineage-eyebrow'),elem('h1',report.subject.name));
    const count=groups=>groups.reduce((sum,g)=>sum+g.people.length,0);
    root.append(elem('p',count(report.ancestors)+' ancestors · '+count(report.descendants)+' descendants','lineage-totals'),elem('p',reportNotice,'lineage-scope-note'));
    function section(title,persons){
      const group=elem('section',null,'lineage-generation');
      persons.forEach((p,i)=>{
        const card=elem('article',null,'lineage-person');
        if(i===0)card.append(elem('h3',title,'lineage-generation-label'));
        card.append(elem('h4',p.name));
        const dl=document.createElement('dl');
        for(const f of p.fields){const row=document.createElement('div');row.append(elem('dt',f.label),elem('dd',f.value));dl.append(row);}
        card.append(dl);group.append(card);
      });
      root.append(group);
    }
    section('Generation 0 · Selected person',[report.subject]);
    for(const d of ['ancestors','descendants']){
      if(scope.value!=='both' && scope.value!==d)continue;
      root.append(elem('h2',d==='ancestors'?'Ancestors':'Descendants','lineage-direction'));
      if(!report[d].length)root.append(elem('p','No recorded '+d+' in this view.'));
      for(const g of report[d])section(lineageGenerationLabel(d,g.generation,g.people.length),g.people);
    }
    content.replaceChildren(root);
  }
  scope.onchange=render;
  dialog.append(tools,content);
  document.body.append(dialog);
  // Native print creates selectable, Unicode-capable PDFs using the browser.
  // A temporary print copy avoids top-layer dialog clipping and never persists.
  let printRoot;
  function clearPrint(){printRoot?.remove();printRoot=null;document.body.classList.remove('lineage-printing');}
  function beforePrint(){
    clearPrint();
    if(!dialog.open)return;
    if(!authorized()){
      printRoot=document.createElement('div');
      printRoot.className='lineage-print-root';
      printRoot.textContent='Sign in again to export this report.';
      document.body.append(printRoot);document.body.classList.add('lineage-printing');
      return;
    }
    printRoot=content.cloneNode(true);printRoot.className='lineage-print-root';printRoot.setAttribute('aria-hidden','true');
    document.body.append(printRoot);document.body.classList.add('lineage-printing');
  }
  window.addEventListener('beforeprint',beforePrint);
  window.addEventListener('afterprint',clearPrint);
  dialog.addEventListener('close',()=>{
    clearPrint();window.removeEventListener('beforeprint',beforePrint);window.removeEventListener('afterprint',clearPrint);
    dialog.remove();if(opener?.isConnected)opener.focus();
  },{once:true});
  dialog.showModal();
  render();print.focus();
  return dialog;
}
