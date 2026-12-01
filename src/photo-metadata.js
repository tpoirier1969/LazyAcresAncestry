// Presentation-only helpers: source strings remain intact in Supabase.
function values(v) {
  const text = String(v ?? ''), items = [];
  let start = 0, depth = 0, note = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (!depth && /[—–]/.test(c) && /\s/.test(text[i-1] || '') && /\s/.test(text[i+1] || '')) note = true;
    else if (c === ';' && !depth && !note) { items.push(text.slice(start, i)); start = i + 1; }
  }
  items.push(text.slice(start));
  return items.map(s => s.trim()).filter(Boolean);
}
const clean = v => String(v ?? '').trim();
const key = v => clean(v).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
const miPlaces = /^(Ishpeming|Marquette|Negaunee|Houghton|Marshall|St\.? Johns|Ann Arbor|Pittsfield)(?:\s+(Township|County))?(?:,?\s+(?:Michigan|Mich\.?|MI\.?))?$/i;
function normalizePlace(v) {
  const p = clean(v).replace(/\s+/g, ' ').replace(/\.$/, '');
  if (/^(?:the\s+)?farm$/i.test(p)) return 'The Farm';
  const m = p.match(miPlaces);
  if (m) {
    const place = m[1].toLowerCase() === 'st johns' || m[1].toLowerCase() === 'st. johns' ? 'St. Johns' : m[1].toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
    return place + (m[2] ? ' ' + m[2][0].toUpperCase() + m[2].slice(1).toLowerCase() : '') + ', Michigan';
  }
  if (/^Fort Wilkins historical marker$/i.test(p)) return 'Fort Wilkins';
  if (/^michigan$/i.test(p)) return 'Michigan';
  return p;
}
export function locationPresentation(fields, farm = false) {
  const entries = [...values(fields['Historic location (proposed)']), ...values(fields['Proposed location keyword'])];
  const places = new Map(), notes = new Map();
  for (const raw of entries) {
    // Only split the documented, explicitly multi-place archive entry.
    const base = raw.replace(/\s+\([^()]*\)\s*\.?$/, '').split(/\s+[—–]\s+/)[0].trim();
    const parts = /^Ann Arbor\s*\/\s*Pittsfield Township and Negaunee$/i.test(base) ? ['Ann Arbor', 'Pittsfield Township', 'Negaunee'] : [base];
    for (const part of parts) {
      const label = normalizePlace(part);
      if (label && !/^(?:unknown|not recorded|n\/a|none)$/i.test(label)) places.set(key(label), label);
    }
    if (key(base) !== key(raw) || parts.length > 1 || /^Fort Wilkins historical marker$/i.test(base)) notes.set(key(raw), raw);
  }
  if (farm) places.set('the farm', 'The Farm');
  return {places: [...places.values()], notes: [...notes.values()]};
}
export function archivePath(folder, filename) {
  const f = clean(folder).replace(/[\\/]+$/, '');
  const n = clean(filename).replace(/^[\\/]+/, '');
  if (!f) return n;
  if (!n) return f;
  return f + (f.includes('\\') && !f.includes('/') ? '\\' : '/') + n;
}
export function historicalClues(raw) {
  let t = clean(raw);
  if (!t) return '';
  // Drop audit bookkeeping, but retain actual observations and printed/inscribed dates.
  t = t.split(/\b(?:Viewed Contact Sheet|Source (?:Contact Sheet|series)|No independent proof|No historical date verified|Date is not verified|no verified photographic exposure year|Folder decade and scan\/import time excluded|Estimate is photographic exposure)\b/i)[0];
  const visual = /^(?:second-pass\s+)?(?:visual\s+(?:date|dating|estimate)|photographic exposure estimate)/i.test(t);
  if (visual) {
    const marker = t.match(/\b(?:Dating clues|Visible clues|Observed cues|Cues|Evidence)\s*:/i);
    if (marker) t = t.slice(marker.index + marker[0].length);
    else if (t.includes(':')) t = t.slice(t.indexOf(':') + 1);
    else {
      const m = t.match(/\b(?:low|moderate|high)\s+confidence[.;]\s*/i);
      if (!m) return '';
      t = t.slice(m.index + m[0].length);
    }
    t = t.split(/\b(?:Image\/print characteristics|Photographic format|Format|Print\/mount|Print medium|Photo medium|Studio\/print mount)\s*:/i)[0];
  } else if (!/\b(?:inscri(?:bed|ption)|printed|print processing|processing border|border mark|dated|date evidence|visible original text|LR keyword|handwritten|place evidence|studio|certificate|document)\b/i.test(t)) return '';
  return t.replace(/;?\s*(?:contradicts|does not overlap)\s+(?:the\s+)?(?:\d{4}s\s+)?(?:original\s+)?(?:Lightroom\s+|catalog\s+)?folder(?:\s+era)?\b[^.;]*/gi, '').replace(/;?\s*identification not verified\b/gi, '').replace(/\s*\(see original contact sheet\)/gi, '').replace(/\.{2,}/g, '.').trim().replace(/[.; ]+$/, '');
}
// A visually estimated completed-age range maps to possible calendar years.
// Include the year before the next birthday; never force contradictory evidence to fit.
export function ageDateSuggestion(observations, current = null) {
  const candidates = [];
  for (const o of observations) {
    const birth = Number(o.birthYear), lo = Number(o.minAge), hi = Number(o.maxAge);
    if (o.minAge === '' || o.maxAge === '' || !Number.isInteger(birth) || birth < 1700 || birth > 2100 || !Number.isInteger(lo) || !Number.isInteger(hi) || lo < 0 || hi > 120 || lo > hi) return {range: null, error: 'Enter a valid minimum and maximum age for each observation.'};
    candidates.push([birth + lo, birth + hi + 1]);
  }
  if (!candidates.length) return {range: null, error: ''};
  const from = Math.max(...candidates.map(b => b[0]), current?.[0] ?? 1700);
  const to = Math.min(...candidates.map(b => b[1]), current?.[1] ?? 2100);
  return from <= to ? {range: [from, to], error: ''} : {range: null, error: 'The age observations conflict with each other or the existing date range; review the evidence.'};
}

// Display only years actually recorded in the GEDCOM. Do not turn a missing
// death date into a declaration that someone is living.
export function gedcomYear(date, exactOnly = false) {
  const raw = String(date ?? '').trim();
  if (!raw) return null;
  const exact = raw.match(/^(?:(?:\d{1,2}\s+[A-Za-z]+|[A-Za-z]+\s+\d{1,2},?|[A-Za-z]+)\s+)?(\d{4})$/);
  if (exact && !/^(?:ABT|BEF|AFT|EST|CAL|circa|approx(?:imately)?|BET|FROM|TO|BCE|BC)\b/i.test(raw)) {
    const year = Number(exact[1]);
    return year >= 1 && year <= 2100 ? {year, label:exact[1], exact:true} : null;
  }
  if (exactOnly) return null;
  const years = raw.match(/\b\d{4}\b/g) || [];
  if (years.length !== 1 || Number(years[0]) > 2100 || /(?:BCE|BC)\b/i.test(raw)) return null;
  const year = Number(years[0]);
  const label = /^BEF\b/i.test(raw) ? 'before '+year : /^AFT\b/i.test(raw) ? 'after '+year : 'c. '+year;
  return {year,label,exact:false};
}
export function lifespanLabel(person) {
  const b = gedcomYear(person?.birth?.date), d = gedcomYear(person?.death?.date);
  return b && d ? b.label+'–'+d.label : b ? 'b. '+b.label : d ? 'd. '+d.label : '';
}
// Hard bounds use only unqualified GEDCOM years. A conditional date does
// not verify the catalog identification, and a conflict never forces a date.
export function lifespanDateIntersection(bounds, people) {
  if (!Array.isArray(bounds) || bounds.length !== 2 || !bounds.every(Number.isInteger)) return {range:null, conflict:false, narrowed:false};
  let from = bounds[0], to = bounds[1];
  for (const p of people) {
    const b = gedcomYear(p?.birth?.date,true), d = gedcomYear(p?.death?.date,true);
    if (b) from = Math.max(from,b.year);
    if (d) to = Math.min(to,d.year);
  }
  return from>to ? {range:null,conflict:true,narrowed:false} :
    {range:[from,to],conflict:false,narrowed:from!==bounds[0]||to!==bounds[1]};
}
