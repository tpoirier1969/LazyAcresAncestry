const RECORD_KEYS = ['saved_records', 'savedRecords', 'source_records', 'sourceRecords', 'records', 'sources', 'citations'];

export function extractSavedRecords(rawGedcom = {}) {
  if (!rawGedcom || typeof rawGedcom !== 'object' || Array.isArray(rawGedcom)) return [];
  const found = [];
  for (const key of RECORD_KEYS) collectRecords(rawGedcom[key], found, key);
  return dedupe(found.map((record, index) => normalizeRecord(record, index)).filter(Boolean));
}

// Only confirmed, explicitly tagged links for public profiles appear as photos.
export function linkedPhotosForPerson(person) {
  if (!person || person.privateRelative || person.living) return [];
  const seen = new Set();
  return extractSavedRecords(person.rawGedcom).filter(record => {
    if (record.kind !== 'linked-photo' || !record.url || seen.has(record.url)) return false;
    seen.add(record.url);
    return true;
  });
}

export function displayPhotoCount(person, archiveCount = person.photoCount ?? 0) {
  return person.privateRelative ? 0 : archiveCount + (person.linkedPhotoCount ?? 0);
}

export function savedRecordLinkLabel(record) {
  if (record.kind === 'linked-photo') return 'Open photo source';
  const url = safeHttpUrl(record.url);
  if (!url) return 'Open record';
  const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'familysearch.org' || host.endsWith('.familysearch.org')) return 'Open on FamilySearch (free account may be required)';
  if (/(?:^|\.)(?:ancestry\.(?:com(?:\.au)?|co\.uk|ca|de|fr|it|se)|fold3\.com|newspapers\.com|findmypast\.(?:com|co\.uk)|myheritage\.com|genealogybank\.com)$/.test(host)) {
    return 'Open record (subscription may be required)';
  }
  return 'Open record';
}

export function extractAlternateNames(rawGedcom = {}) {
  const value = rawGedcom?.alternate_names ?? rawGedcom?.alternateNames ?? [];
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(item => String(item || '').trim()).filter(Boolean))];
}

const DATE_MONTH = '(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)';
const GEDCOM_YEAR = new RegExp('^(?:(?:[0-9]{1,2} )?' + DATE_MONTH + ' )?([0-9]{1,4})$', 'i');
const YEAR_LABEL_PREFIX = { BEF: 'Before', AFT: 'After', ABT: 'About', CAL: 'Calculated', EST: 'Estimated' };

function compactDateEndpoint(date) {
  const gedcomYear = date.match(GEDCOM_YEAR)?.[1];
  if (gedcomYear) return gedcomYear;
  const numericYear = date.match(/^\d{1,2}[/-]\d{1,2}[/-](\d{4}|\d{2})$/)?.[1];
  if (!numericYear || numericYear.length === 4) return numericYear || date;
  const year = Number(numericYear);
  return String(year <= 30 ? 2000 + year : 1900 + year);
}

// For labels only. Keep chronological filtering separate, and never strip unknown qualifiers.
export function compactDateLabel(value) {
  const date = String(value ?? '').trim().replace(/\s+/g, ' ');
  const estimate = date.match(/^(BEF|AFT|ABT|CAL|EST) (.+)$/i);
  if (estimate) return YEAR_LABEL_PREFIX[estimate[1].toUpperCase()] + ' ' + compactDateEndpoint(estimate[2]);
  const range = date.match(/^BET (.+) AND (.+)$/i);
  if (range) return 'Between ' + compactDateEndpoint(range[1]) + ' and ' + compactDateEndpoint(range[2]);
  const period = date.match(/^FROM (.+) TO (.+)$/i);
  if (period) return 'From ' + compactDateEndpoint(period[1]) + ' to ' + compactDateEndpoint(period[2]);
  const openPeriod = date.match(/^(FROM|TO) (.+)$/i);
  if (openPeriod) return (openPeriod[1].toUpperCase() === 'FROM' ? 'From ' : 'To ') + compactDateEndpoint(openPeriod[2]);
  return compactDateEndpoint(date);
}

function collectRecords(value, out, sourceKey) {
  if (!value) return;
  if (Array.isArray(value)) {
    value.forEach(item => collectRecords(item, out, sourceKey));
    return;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) out.push({ title: trimmed, kind: sourceKey });
    return;
  }
  if (typeof value !== 'object') return;

  const looksLikeRecord = ['title', 'titl', 'name', 'page', 'text', 'data', 'url', 'href', 'source', 'repository', 'repo', 'date', 'type'].some(key => value[key] != null);
  if (looksLikeRecord) {
    out.push({ ...value, kind: value.kind || sourceKey });
    return;
  }

  Object.values(value).forEach(item => collectRecords(item, out, sourceKey));
}

function normalizeRecord(record, index) {
  if (!record || typeof record !== 'object') return null;
  const title = firstText(record.title, record.titl, record.name, record.source, record.page, record.type) || `Saved record ${index + 1}`;
  const detailParts = [];
  addDetail(detailParts, 'Page', record.page);
  addDetail(detailParts, 'Date', record.date);
  addDetail(detailParts, 'Repository', record.repository ?? record.repo);
  addDetail(detailParts, 'Text', record.text ?? record.data);
  // Publish the structured grave locator, not the rest of the archived
  // citation text (which can mention other people).
  const locator = typeof record.detail === 'string'
    ? /^Contexts: buri · Page: (Section [A-Z0-9-]{1,12}, lot [A-Z0-9-]{1,12}, space [A-Z0-9-]{1,12})(?=[;.]|$)/i.exec(record.detail)?.[1]
    : null;
  if (locator) detailParts.push(locator);
  const url = safeHttpUrl(record.url ?? record.href);
  return {
    title,
    kind: firstText(record.kind, record.type) || 'record',
    detail: detailParts.join(' · '),
    url,
  };
}

function addDetail(parts, label, value) {
  const text = scalarText(value);
  if (text) parts.push(`${label}: ${text}`);
}

function scalarText(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value).trim();
  if (Array.isArray(value)) return value.map(scalarText).filter(Boolean).join('; ');
  if (typeof value === 'object') {
    return Object.entries(value)
      .filter(([, item]) => item == null || ['string', 'number', 'boolean'].includes(typeof item))
      .map(([key, item]) => `${key}: ${String(item ?? '').trim()}`)
      .filter(item => !item.endsWith(': '))
      .join('; ');
  }
  return '';
}

function firstText(...values) {
  for (const value of values) {
    const text = scalarText(value);
    if (text) return text;
  }
  return '';
}

function safeHttpUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function dedupe(records) {
  const seen = new Set();
  return records.filter(record => {
    const key = `${record.title}|${record.detail}|${record.url}|${record.kind}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
