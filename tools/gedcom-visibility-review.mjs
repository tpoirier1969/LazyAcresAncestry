// Offline review queue only. Dates in a GEDCOM can be wrong or attached to
// the wrong person. Nothing returned by this helper is approved for release.
function years(value) {
  return [...String(value ?? '').matchAll(/\b([1-9][0-9]{2,3})\b/g)].map(match => Number(match[1]));
}
function boundedHistoricalDate(value, cutoff) {
  const date = String(value ?? '').trim();
  // An open upper bound, dual year, narrative note or malformed date is not
  // enough to clear anyone. Allow only single calendar dates or closed ranges.
  if (!/^(?:(?:ABT|CAL|EST|BEF) )?(?:\d{1,2} )?(?:(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) )?\d{3,4}$/i.test(date) &&
      !/^(?:BET|FROM) \d{3,4} (?:AND|TO) \d{3,4}$/i.test(date)) return false;
  const identified = years(date);
  return identified.length > 0 && identified.every(year => year <= cutoff);
}
function supplementaryDates(person) {
  const found = [];
  let type;
  for (const line of person.rawLines) {
    if (/^1 /.test(line)) type = /^1 (BAPM|CHR|BURI|CREM)(?: |$)/.exec(line)?.[1];
    if (type && line.startsWith('2 DATE ')) found.push([type, line.slice(7)]);
  }
  return found;
}
export function queueHistoricalVisibilityReview(views, {cutoff}) {
  if (!Number.isInteger(cutoff) || cutoff < 1000) throw new TypeError('Expected explicit historical review cutoff year');
  const result = {directDates:[], supplementalDates:[], datedSpouseRecord:[], manual:[], restricted:[], protected:[]};
  result.protected.push(...views.approved.people.map(person=>person.id));
  for (const [id, p] of views.unmarked.individuals) {
    const direct = [p.birth?.date, p.death?.date];
    const extra = supplementaryDates(p);
    const marriages = p.fams.map(fid => views.unmarked.families.get(fid))
      .filter(f => f && [f.husb, f.wife].includes(id)).map(f => f.marriage?.date);
    const ownDates = [...direct,...extra.map(([,date])=>date)];
    let group;
    if (p.rawLines.some(line => /^1 RESN\b/i.test(line))) group = 'restricted';
    else if ([...ownDates,...marriages].some(date=>years(date).some(year=>year>cutoff)) ||
        (p.birth?.date && p.death?.date && Math.min(...years(p.birth.date)) > Math.max(...years(p.death.date)) &&
         years(p.birth.date).length && years(p.death.date).length)) group = 'manual';
    else if (direct.some(date => boundedHistoricalDate(date, cutoff))) group = 'directDates';
    else if (extra.some(([,date]) => boundedHistoricalDate(date, cutoff))) group = 'supplementalDates';
    else if (marriages.some(date => boundedHistoricalDate(date, cutoff))) group = 'datedSpouseRecord';
    else group = 'manual';
    result[group].push(id);
  }
  return result;
}
