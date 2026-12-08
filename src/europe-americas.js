// Favor explicit geographic labels over inferring a country from a town name.
// These are exact final comma-separated components, not substring searches.
const europe = new Set([
  'albania', 'andorra', 'austria', 'belarus', 'belgium', 'bosnia and herzegovina',
  'bulgaria', 'croatia', 'czech republic', 'czechia', 'czechoslovakia',
  'denmark', 'england', 'estonia', 'finland', 'france', 'germany', 'greece',
  'hungary', 'iceland', 'ireland', 'italy', 'kosovo', 'latvia', 'liechtenstein',
  'lithuania', 'luxembourg', 'malta', 'moldova', 'monaco', 'montenegro',
  'netherlands', 'north macedonia', 'northern ireland', 'norway', 'poland',
  'portugal', 'romania', 'san marino', 'scotland', 'serbia', 'slovakia',
  'slovenia', 'spain', 'sweden', 'switzerland', 'ukraine', 'united kingdom',
  'vatican city', 'wales', 'yugoslavia',
]);
const americas = new Set([
  'antigua and barbuda', 'argentina', 'bahamas', 'barbados', 'belize', 'bolivia',
  'brazil', 'canada', 'chile', 'colombia', 'costa rica', 'cuba', 'dominica',
  'dominican republic', 'ecuador', 'el salvador', 'grenada', 'guatemala',
  'guyana', 'haiti', 'honduras', 'jamaica', 'mexico', 'nicaragua', 'panama',
  'paraguay', 'peru', 'puerto rico', 'saint kitts and nevis', 'saint lucia',
  'saint vincent and the grenadines', 'suriname', 'trinidad and tobago',
  'united states', 'united states of america', 'usa', 'u.s.a', 'uruguay', 'venezuela',
  'alaska', 'arkansas', 'colorado', 'connecticut', 'illinois', 'indiana',
  'iowa', 'kansas', 'kentucky', 'louisiana', 'massachusetts', 'michigan',
  'minnesota', 'mississippi', 'missouri', 'nebraska', 'nevada', 'new hampshire',
  'new jersey', 'new mexico', 'north carolina', 'north dakota', 'oklahoma',
  'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota',
  'tennessee', 'texas', 'utah', 'vermont', 'west virginia', 'wisconsin',
  'wyoming', 'british columbia', 'new brunswick', 'newfoundland and labrador',
  'nova scotia', 'ontario', 'quebec', 'saskatchewan',
]);
function placeSuffix(value) {
  return value.split(',').at(-1).trim().replace(/\.$/, '')
    .normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/\s+/g, ' ');
}

export function settleAcrossAtlantic(individual) {
  const birthPlace = typeof individual?.birth?.place === 'string'
    ? individual.birth.place.trim() : '';
  if (!europe.has(placeSuffix(birthPlace))) return null;

  let event = null;
  let best = null;
  let bestRank = 0;
  let birthEvent = false;
  let sawBirthEvent = false;
  const recordedBirthPlaces = [];
  const consider = () => {
    if (!event?.place || !americas.has(placeSuffix(event.place))) return;
    // Prefer dated evidence, then naturalization over residence.
    const rank = 1 + (event.date ? 2 : 0) + (event.tag === 'NATU' ? 1 : 0);
    if (rank <= bestRank) return;
    bestRank = rank;
    const label = event.tag === 'NATU' ? 'Naturalization' : 'Residence';
    best = {
      birthPlace,
      settlementPlace: event.place,
      evidence: event.date ? `${label} · ${event.date}` : label,
    };
  };

  for (const rawLine of individual.rawLines || []) {
    const match = /^\uFEFF?(\d+)\s+(?:(?:@[^@]+@)\s+)?([A-Za-z0-9_]+)(?:\s+(.*))?$/.exec(rawLine);
    if (!match) continue;
    const level = Number(match[1]);
    const tag = match[2].toUpperCase();
    const value = (match[3] || '').trim();
    if (level <= 1) {
      consider();
      birthEvent = level === 1 && tag === 'BIRT';
      if (birthEvent) sawBirthEvent = true;
      event = level === 1 && (tag === 'RESI' || tag === 'NATU') && !/^N$/i.test(value)
        ? { tag, date: '', place: '' } : null;
    } else if (level === 2) {
      if (birthEvent && tag === 'PLAC' && value) recordedBirthPlaces.push(value);
      if (event && tag === 'PLAC' && !event.place) event.place = value;
      if (event && tag === 'DATE' && !event.date) event.date = value;
    }
  }
  consider();
  // A deeper citation PLAC must not masquerade as the individual's birthplace.
  if (sawBirthEvent && (
    !recordedBirthPlaces.includes(birthPlace) ||
    !recordedBirthPlaces.every(place => europe.has(placeSuffix(place)))
  )) return null;
  return best;
}
