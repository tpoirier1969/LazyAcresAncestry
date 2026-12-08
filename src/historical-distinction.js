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
  I350039331113:portrait('King Hugh Capet.jpg','2/20','Carl von Steuben, 19th-century Versailles retrospective portrait'),
  I350039331800:pepin,
  I350039396149:pepin,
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
  I352548097355:portrait('Richard Leon.jpg','c/c6','Anonymous manuscript image, circa 1255')
};
// Explicit evidence only. Do not infer ethnicity from names, appearance, or
// a speculative link. A future documented fraction is entered with provenance.
export const DOCUMENTED_INDIGENOUS_ANCESTRY = {};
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
export function attachHistoricalDistinctions(person, individual) {
  const image = HISTORICAL_PORTRAITS[person.id];
  if (image) {
    person.historicalPortrait = image;
    if (!person.photo) person.photo = image.url;
  }
  const title = recordedRoyalTitle(individual);
  if (title) person.royalTitle = title;
  const ancestry = DOCUMENTED_INDIGENOUS_ANCESTRY[person.id];
  if (ancestry && Number.isFinite(ancestry.fraction) && ancestry.fraction >= .25 && ancestry.fraction <= 1 && ancestry.source) person.documentedIndigenousAncestry = ancestry;
}
