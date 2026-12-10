// Historical images are optional display assets, not proof of a family connection.
const portrait = (file, hash, description) => ({
  url: 'https://upload.wikimedia.org/wikipedia/commons/'+hash+'/'+encodeURIComponent(file.replaceAll(' ','_')),
  source: 'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(file.replaceAll(' ','_')),
  description, rights: 'Public domain historical artwork'
});
const charlemagne = portrait('Albrecht Dürer - Emperor Charlemagne.jpg','b/b3','Albrecht Dürer, early 16th-century retrospective painting');
const louisVII = portrait('Decaisne - Louis VII of France.jpg','3/37','Henri Decaisne, 19th-century Versailles retrospective portrait');
const louisVIII = portrait('Lehmann - Louis VIII of France.jpg','e/ef','Henri Lehmann, 19th-century Versailles retrospective portrait');
const pepin = portrait('Pepin le Bref.jpg','b/b3','Jean Fouquet, 15th-century manuscript illustration');
export const HISTORICAL_PORTRAITS = {
  // The archival O2203 image is a crop of this miniature. Transfer its
  // head crop to the public-domain full image, without importing another copy.
  I352546292797: {
    ...portrait('Barbarossa.jpg','5/53','Frederick I Barbarossa, dedicatory miniature circa 1188 (Biblioteca Apostolica Vaticana, Vat. lat. 2001, fol. 1r); artwork already represented by archival media O2203'),
    focalCrop: [183/591, 38/800, 157/591, 157/800],
  },
  // The crowned central figure, not the patriarch or attendants. Keep the
  // complete source miniature and frame its subject with the existing crop.
  I352549396620: {
    ...portrait('Couronnement de Foulque de Jérusalem.jpg','7/7c','Fulk of Anjou at his coronation, a thirteenth-century retrospective miniature from Acre (Bibliothèque nationale de France, Français 9084, fol. 169)'),
    focalCrop: [272/690, 132/809, 143/690, 167/809],
  },
  // Bride in the full wedding scene; see KBR MS IV 684, fol. 21r (p. 34).
  // The archive's public-domain source remains whole and linked for inspection.
  I350057339026: {
    ...portrait('Matilda Robert Artois.jpg','8/88','Matilda marrying Robert I of Artois in a fifteenth-century retrospective miniature, KBR MS IV 684, fol. 21r'),
    focalCrop: [515/1007, 128/768, 142/1007, 195/768],
  },
  // The archived O456 object names this same 7,894-byte, 163×148 crop.
  // Pin the archived revision, not the newer reprocessed image at the file name.
  I350039327941: {
    url: 'https://upload.wikimedia.org/wikipedia/commons/archive/c/c0/20251104054451%21RobertArtois_maly.jpg',
    source: 'https://commons.wikimedia.org/wiki/File:RobertArtois_maly.jpg#filehistory',
    description: '14th-century retrospective manuscript miniature, Toulouse Bibliothèque municipale Ms. 450, fol. 191r (archival GEDCOM media O456)',
    rights: 'Public domain historical artwork',
  },
  I350039331113:portrait('King Hugh Capet.jpg','2/20','Carl von Steuben, 19th-century Versailles retrospective portrait'),
  I350039331800:pepin,
  I350039396149:pepin,
  I350146034694:portrait('Enameled stone effigy of Eleanor of Aquitane from her tomb in the Abbey of Fontevrand, France LCCN98508792.jpg','8/8a','1901 print of Eleanor of Aquitaine’s Fontevraud tomb effigy (Library of Congress)'),
  I350146216731:portrait('Henry2.jpg','4/46','Anonymous medieval manuscript portrait'),
  I350157018120:portrait('Konrad2.jpg','0/08','Anonymous 11th-century miniature'),
  I350157016757:portrait('Henry4, Holy Roman Emperor.jpg','2/24','Anonymous 12th-century manuscript portrait'),
  I350039331543:charlemagne,
  I350057370809:portrait('Louis IX of France.jpg','4/4b','Anonymous 14th-century manuscript image'),
  I350039331064:portrait('Blondel - Robert II of France.jpg','a/a4','Merry-Joseph Blondel, 19th-century Versailles retrospective portrait'),
  I350039331018:portrait('Blondel - Henry I of France.jpg','f/fc','Merry-Joseph Blondel, 19th-century Versailles retrospective portrait'),
  I350039330911:portrait('Saint-Èvre - Philip I of France.jpg','7/7e','Gillot Saint-Èvre, 19th-century Versailles retrospective portrait'),
  I350057371619:portrait('Blondel - Louis VI of France.jpg','8/8e','Merry-Joseph Blondel, 19th-century Versailles retrospective portrait'),
  I350039330848:louisVII,
  I350146497626:louisVII,
  I350039328083:portrait('Louis-Félix Amiel-Philippe II dit Philippe-Auguste Roi de France (1165-1223).jpg','9/9d','Louis-Félix Amiel, 19th-century Versailles retrospective portrait'),
  I350039328018:louisVIII,
  I350057371036:louisVIII,
  I352548097066:portrait('Henry the Young King.jpg','7/72','Retrospective manuscript illustration from the Becket Leaves, British Library Loan MS 88'),
  I352548097868:portrait('John of England (John Lackland).jpg','0/0c','Matthew Paris, 13th-century retrospective portrait, British Library Royal MS 14 C VII, folio 9'),
  I352548097355:portrait('Richard Leon.jpg','c/c6','Anonymous manuscript image, circa 1255'),
  I352545065634:portrait('Konrad III Miniatur 13 Jahrhundert (cropped).jpg','0/00','Retrospective miniature from the Cologne Kings’ Chronicle, circa 1240 (KBR MS 467), cropped'),
  I352548638654:portrait('BL MS Royal 14 C VII f.8v (Henry I).jpg','8/84','Retrospective 13th-century miniature of Henry I with Reading Abbey, Matthew Paris (British Library, Royal MS 14 C VII, fol. 8v)'),
  I352548638795:portrait('Edith Matilda of Scots.JPG','5/5c','1851 retrospective illustration of Matilda of Scotland, published in Mary Howitt’s Biographical Sketches of the Queens of Great Britain')
};
// Mark documented identity, not a calculated ancestry fraction or a
// descendant's inferred identity. Keep self-identification separate from
// an historical record's description. This public roster is deceased only.
const PUBLIC_INDIGENOUS_IDENTITIES = Object.freeze({
  I350181028221: Object.freeze({
    kind: 'historical-record',
    displayName: 'Marie Aubois',
    source: 'https://archives.novascotia.ca/acadian/archives/?ID=1211',
    sourceTitle: '1706 Port-Royal marriage register',
    description: 'The register identifies Marie, wife of Jean Roy, as Indigenous of Acadia. The original does not name a specific nation.',
  }),
});

// Identified historical individuals, not a name-matching rule or an inherited
// distinction. Each match was cross-checked against the recorded spouse.
const FILLES_DU_ROI_ROSTER = 'https://www.histoirefillesroy.ca/wp-content/uploads/2023/01/2023-01-15-mise-a-jour-recension.pdf';
const FILLES_DU_ROI = Object.freeze({
  I_LAA_JEANNE_SAVONNET: [1670, 894], // Rivière-Ouelle marriage to François Miville
  I40538615025: [1670, 472], // Marguerite Housseau and Jean Meunier
  I40538616666: [1666, 826], // Andrée Remondière and Thomas Rondeau
  I350123959218: [1671, 818], // Madeleine Raclos and Nicolas Perreault
  I350022561757: [1671, 551], // Marguerite de Laplace and Pierre Lesiège
  I350122432013: [1670, 333], // Marguerite Dusson and Jean Lavallée dit Petitjean
  I350025058931: [1668, 131], // Jeanne (Marguerite) Boucault and Louis Coulombe
  I350187306520: [1670, 592], // Élisabeth Agnès Lefebvre and François Thibault
  I352251012733: [1667, 235], // Françoise Conflans and Charles Rancin
  I350025262566: [1671, 100], // Renée Biret/Birette and Pierre Balan dit Lacombe (entries 100–102)
  I48574664157: [1670, 380], // Anne Galet/Gallet and Sylvain Veau
  I48574661187: [1670, 881], // Anne Roy and Nicolas Bouchard, 30 September 1670
  I350134546048: [1667, 214], // Françoise Chevalier and Jacques Habert, distinct first marriage
  I350134546022: [1672, 594], // Marie Lecomte and Jacques Habert; Montréal burial confirms identity
});
// The original claim remains in the archive. Origo Gentis Langobardorum
// §§1–2 names Gambara as the chiefs' mother and calls Agilmund the first
// named king; it does not document a queenship for her.
const UNVERIFIED_ROYAL_TITLES = {
  I350158017181: 'https://penelope.uchicago.edu/Thayer/L/Roman/Texts/Origo_Gentis_Langobardorum*.html',
};

export function recordedRoyalTitle(individual) {
  if (!individual) return null;
  const lines = individual.rawLines || [];
  for (const line of lines) {
    const title = line.match(/^1 TITL (.+)$/i)?.[1];
    const name = line.match(/^1 NAME (.+)$/i)?.[1] || '';
    if (/\bfille(?:s)? du roi\b|\bgunsmith for\b|\bcrusad[ea]\b/i.test(name)) continue;
    const suffix = name.match(/\/[^/]*\/\s*(.+)$/)?.[1] || '';
    const inside = name.match(/\/([^/]+)\//)?.[1] || '';
    const candidates = [title, suffix, inside.match(/,\s*((?:king|queen|emperor|empress|(?:grand )?prince|princess)\b.*)/i)?.[1]];
    for (const part of candidates) {
      if (!part) continue;
      const match = part.match(/(?:^|[,;&]\s*|\b(?:I|II|III|IV|V|VI|VII|VIII|IX|X)\s*,?\s+)(?:(?:holy roman|grand|lombard|rus)\s+)?(?:king|queen|emperor|empress|prince|princess)\b[^,;]*/i);
      if (match) return match[0].replace(/^[,;&]\s*/,'').trim();
    }
  }
  return null;
}
// Match explicit ranks, not courtesy prefixes, surnames, or ancestry.
const NOBLE_RANK = /^(?:(?:\d+(?:st|nd|rd|th)|[IVXLCDM]+)\.?\s+)?(?:archduke|archduchess|duke|duchess|marquess|marchioness|marquis|marquise|earl|count|countess|viscount|viscountess|baron|baroness|duc|duchesse|comte|comtesse|vicomte|vicomtesse|baronne|herzog|gräfin|graf|seigneur)(?:(?:\s+(?:of|de|du|des|von|zu)\s+|\s+d['’])\S.*)?$/i;
const KNIGHTHOOD = /^(?:knighthood|knight(?:\s+(?:bachelor|banneret|commander|grand cross|(?:of|in)\s+\S.*))?|knighted(?:\s+(?:by|in|as|at|for)\s+\S.*)?|chevalier(?:(?:\s+(?:de|du|des)\s+|\s+d['’])\S.*)?)$/i;
const NON_ASSERTED_TITLE = /\b(?:alleged|apocryphal|claimed|legendary|possibly|probably|purported|reputed|speculative|uncertain|unconfirmed|unverified|disputed|supposed|pretender|titular)\b|\?|\b(?:ancestor|descendant|daughter|son|wife|husband|widow|widower|sister|brother|cousin|servant)\s+of\b/i;

export function recordedNobleTitle(individual) {
  const explicit = [], suffixes = [];
  for (const line of individual?.rawLines || []) {
    const title = line.match(/^1 TITL (.+)$/i)?.[1];
    if (title) explicit.push(title);
    const name = line.match(/^1 NAME (.+)$/i)?.[1];
    if (!name) continue;
    const suffix = name.match(/\/[^/]*\/\s*(.+)$/)?.[1];
    if (suffix) suffixes.push(suffix);
  }
  for (const field of [...explicit, ...suffixes]) {
    if (NON_ASSERTED_TITLE.test(field)) continue;
    for (const part of field.split(/[,;&]/)) {
      const rank = part.trim();
      if (NOBLE_RANK.test(rank) || KNIGHTHOOD.test(rank)) return rank;
    }
  }
  return null;
}

// Match explicit role fields only; never infer service from a relative's
// occupation, a surname, a war-era date, or an ambiguous civilian rank.
export function recordedServiceRoles(individual) {
  const result = {};
  let event = false;
  for (const line of individual?.rawLines || []) {
    if (/^1\s/.test(line)) event = /^1 EVEN(?:\s|$)/i.test(line);
    const field = line.match(/^1 (?:OCCU|TITL|MILI|_MILT) (.+)$/i)?.[1];
    const name = line.match(/^1 NAME (.+)$/i)?.[1] || '';
    const suffix = name.match(/\/[^/]*\/\s*(.+)$/)?.[1];
    const prefix = name.match(/^(?:Rev(?:erend)?\.?|Father|Fr\.|Bishop|Archbishop|Pope)\s+/i)?.[0]?.trim();
    const militaryEvent = /^1 (?:MILI|_MILT)(?:\s|$)/i.test(line)
      ? field || 'Military service' : null;
    const eventType = event ? line.match(/^2 TYPE (.+)$/i)?.[1] : null;
    for (const value of [field, suffix, prefix, eventType, militaryEvent].filter(Boolean)) {
      const role = value.trim();
      // A bishop-elect is not itself an ordained role. Some historical records
      // list an actual subsequent office after this designation.
      const laterArchbishop = role.match(/^bishop[- ]elect of [^,;]+[,;]\s*(archbishop of [^,;]+)(?:[,;]|$)/i)?.[1];
      if (laterArchbishop) result.clergyRole ||= laterArchbishop;
      if (/^(?:retired\s+)?(?:catholic\s+|orthodox\s+|anglican\s+|lutheran\s+|methodist\s+|baptist\s+|parish\s+|ordained\s+|roman catholic\s+)?(?:priest|pastor|bishop|archbishop|cardinal|pope|vicar|chaplain|clergyman|clergy|curé|prêtre|pappi|präst|reverend|rev\.?|father|fr\.)(?:$|[\s,;(])/i.test(role) ||
          /^(?:ordained|christian|church|religious|methodist|baptist|presbyterian|lutheran|protestant) minister\b/i.test(role)) {
        result.clergyRole ||= role;
      }
      if (/^(?:retired\s+)?(?:soldier|soldat|sotilas|military (?:service|veteran|officer|personnel)|armed forces|army (?:service|officer|veteran|soldier)|navy (?:service|officer|veteran|sailor)|air force (?:service|officer|veteran|pilot)|marine corps|war veteran|infantryman|cavalryman|enlisted in (?:the )?(?:army|navy|air force|marines))\b/i.test(role) ||
          /^(?:U\.?S\.?\s+|Canadian\s+|British\s+|French\s+)?(?:Army|Navy|Air Force|Marine Corps|Coast Guard)\b(?:\s*[,;]|\s*$|\s+(?:veteran|service|officer|enlisted|reserve))/i.test(role) ||
          /^(?:(?:master|staff|technical) sergeant|sergeant|corporal|colonel|lieutenant colonel|brigadier general|major general|lieutenant general)\b/i.test(role) ||
          /\b(?:corporal|sergeant)\s*,\s*U\.?S\.?\s+Army Air (?:Corps|Forces)\b/i.test(role) || (value === militaryEvent && !KNIGHTHOOD.test(role))) {
        result.militaryRole ||= role;
      }
    }
  }
  return result;
}

export function historicalPortraitCrop(person) {
  return person.photo && person.photo === person.historicalPortrait?.url
    ? person.historicalPortrait.focalCrop || null : null;
}

export function attachHistoricalDistinctions(person, individual) {
  const image = HISTORICAL_PORTRAITS[person.id];
  if (image) {
    person.historicalPortrait = image;
    if (!person.photo) person.photo = image.url;
  }
  const title = UNVERIFIED_ROYAL_TITLES[person.id] ? null : recordedRoyalTitle(individual);
  if (title) person.royalTitle = title;
  else {
    const nobleTitle = recordedNobleTitle(individual);
    if (nobleTitle) person.nobleTitle = nobleTitle;
  }
  Object.assign(person, recordedServiceRoles(individual));
  const filleDuRoi = FILLES_DU_ROI[person.id];
  if (filleDuRoi && !person.living && !person.privateRelative) {
    const [arrivalYear, rosterEntry] = filleDuRoi;
    person.filleDuRoi = { arrivalYear, rosterEntry, source: FILLES_DU_ROI_ROSTER };
  }
  const identity = PUBLIC_INDIGENOUS_IDENTITIES[person.id];
  if (identity && !person.living && !person.privateRelative) person.indigenousIdentity = identity;
}


// Do not derive a badge through an explicitly disputed parental link, even
// if it is temporarily retained in the tree for further research. F266's
// Anne Marie Comeau has not been established as Honoré Savoie's wife.
// A founder is 1 for badge purposes, then 1/2^n along each recorded line.
// A sixth-generation descendant is exactly 1/64; the seventh is below it.
export const MAX_FEATHER_DESCENT_GENERATIONS = 6;
const DISPUTED_DESCENT_LINKS = new Set([
  'F266|I350179551515|I350179551330',
]);

export function recordedFeatherDescendants(family, known) {
  const descendants = new Map();
  for (const {from,to,type,familyId,pedigree} of family.relationships) {
    const parent = known.get(from), child = known.get(to);
    if (type !== 'parent' || !parent || !child || parent.ancestryResearch || child.ancestryResearch) continue;
    const origin = String(pedigree || '').trim().toLowerCase();
    if (origin && !['birth','biological','natural'].includes(origin)) continue;
    if (DISPUTED_DESCENT_LINKS.has(`${familyId}|${from}|${to}`)) continue;
    if (!descendants.has(from)) descendants.set(from, []);
    descendants.get(from).push(to);
  }
  return descendants;
}

// Build separate attribution for descendants over the recorded birth-family
// graph. The return value never mutates public people when an approved
// protected-family session adds living relatives to the working graph.
export function withIndigenousDescent(family) {
  const approved = family.privateFamilyAccess === true;
  const permitted = person => approved || !(person.living || person.privateRelative);
  const direct = person => ['self-identified','historical-record'].includes(person.indigenousIdentity?.kind);
  const known = new Map(family.people.filter(permitted).map(person => [person.id, person]));
  const descendants = recordedFeatherDescendants(family, known);
  const documented = [...known.values()].filter(direct).sort((a,b) => a.id.localeCompare(b.id));
  const documentedIds = new Set(documented.map(person => person.id));
  const laterIdentities = new Set();
  // A separately documented identity later on the same line retains its
  // own badge, but must not restart its ancestor's eligibility window.
  for (const person of documented) {
    const visited = new Set([person.id]);
    for (const id of visited) for (const child of descendants.get(id) || []) {
      if (visited.has(child)) continue;
      if (documentedIds.has(child)) laterIdentities.add(child);
      visited.add(child);
    }
  }
  const nearest = new Map(), queue = [];
  for (const person of documented) {
    if (laterIdentities.has(person.id) || person.ancestryResearch) continue;
    nearest.set(person.id,{ancestor:person, generations:0});
    queue.push(person.id);
  }
  for (let i=0; i<queue.length; i++) {
    const id=queue[i], origin=nearest.get(id);
    if (origin.generations >= MAX_FEATHER_DESCENT_GENERATIONS) continue;
    for (const child of descendants.get(id) || []) {
      if (nearest.has(child)) continue;
      nearest.set(child,{ancestor:origin.ancestor,generations:origin.generations+1});
      queue.push(child);
    }
  }
  const people = family.people.map(person => {
    if (permitted(person) && direct(person)) return person;
    const inherited = nearest.get(person.id);
    if (!inherited) {
      if (!person.indigenousIdentity) return person;
      const {indigenousIdentity, ...other} = person;
      return other;
    }
    const {ancestor,generations} = inherited;
    const evidence = ancestor.indigenousIdentity;
    return {...person, indigenousIdentity:{
      kind:'documented-descent', ancestorId:ancestor.id,
      ancestorName:evidence.displayName || ancestor.name, generations,
      source:evidence.source, sourceTitle:evidence.sourceTitle,
    }};
  });
  return {...family,people};
}
