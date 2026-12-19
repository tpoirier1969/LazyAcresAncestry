// Published historical reading, keyed by stable tree identity. Not genealogical assertions.
const links = new Map([
  ["I_LAA_MATTS_ESKILSSON_HOGBERG_1692","A corporal who earned a pension","Military roll research, Pyhäjoki company no. 101","https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Netti-Kirja/Ruodut/PK_101_.pdf#page=1"],
  ["I40538616835","Twenty years a soldier, then a farmer","Military roll research, Pyhäjoki company no. 105","https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Netti-Kirja/Ruodut/PK_105_.pdf#page=1"],
  ["I350039315998","The landowner who petitioned two governments","Université de Saint-Boniface","https://sites.ustboniface.ca/francoidentitaire/acadie/texte/T1057.htm"],
  ["I352460271127","The surgeon who built a settlement","Dictionary of Canadian Biography","https://www.biographi.ca/en/bio/bourgeois_jacques_2E.html"],
  ["I350057071739","The widow at the center of an Acadian power struggle","Dictionary of Canadian Biography","https://www.biographi.ca/en/bio/479?revision_id=30629"],
  ["I350039316063","From teenage emigrant to governor","Dictionary of Canadian Biography","https://www.biographi.ca/en/bio/254?revision_id=30689"],
  ["I40539172030","The joiner behind a Swiss settlement grant","Dictionary of Canadian Biography","https://www.biographi.ca/en/bio/473?revision_id=295"],
  ["I40538615046","A soldier in Detroit’s first decade","Cadillac’s Village, printed directory","https://upload.wikimedia.org/wikipedia/commons/6/61/%22Cadillac%27s_village%2C%22_or_%22Detroit_under_Cadillac.%22_With_list_of_property_owners%2C_and_a_history_of_the_settlement_1701_to_1710_%28IA_0236283.0001.001.umich.edu%29.pdf#page=23"],
  ["I40538615129","The magistrate still in office at 85","Annapolis Heritage Society","https://annapolisheritagesociety.com/genealogy/family-histories/acadian-boudreau-family/"],
].map(([id, title, source, url]) => [id, Object.freeze({ title, source, url })]));

export function remarkableLifeFor(person) {
  if (person?.privateRelative || person?.living) return null;
  return links.get(person?.id) ?? null;
}
