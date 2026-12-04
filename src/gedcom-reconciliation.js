// Approved identity corrections, preserving the archival source file.
export const approvedMerges = [
 {keep:'I40538615092',remove:'I40538615697',reason:'Jeanne Blanchard: same parents, birth and death; retain Olivier Daigle marriage'},
 {keep:'I40538616650',remove:'I352006082085',reason:'Henrich Heikki Nevanpera: identical parents and birth; retain death record'},
 {keep:'I40538615173',remove:'I352330952184',reason:'Michael Mateo Bucco: same parents in F718, birth, death, and 25 May 1937 spouse'},
 {keep:'I40538615662',remove:'I352542179017',reason:'Gertrude Husby: same spouse and 25 May 1937 marriage; retain supported 1918 birth over 1919 estimate'}
];
// GEDCOM Corrections row 294; the original family ID remains in the immutable export.
export const approvedFamilyMerges = [
 {keep:'F2429',remove:'F891',reason:'Bucco–Husby 25 May 1937 marriage; F2429 retains the child, marriage citation, and divorce'}
];
const splitFields=block=>block.split(/\r?\n(?=1 )/);
const uniqueFields=fields=>[...new Set(fields.map(field=>field.trimEnd()))];

export function reconcileGedcom(text, merges=approvedMerges, familyMerges=merges===approvedMerges?approvedFamilyMerges:[]) {
 // Normalize only the derived tree: archival GEDCOM contains mixed newline styles.
 const newline='\n';
 text=text.replace(/\r\n/g,newline);
 let blocks=text.split(/\r?\n(?=0 )/);
 for(const {keep,remove} of merges){
  const a=blocks.findIndex(b=>b.startsWith('0 @'+keep+'@ INDI')),b=blocks.findIndex(b=>b.startsWith('0 @'+remove+'@ INDI'));
  if(a<0||b<0)throw Error('Missing approved merge record '+keep+'/'+remove);
  const existing=splitFields(blocks[a]).slice(1), incoming=splitFields(blocks[b]).slice(1);
  const combined=uniqueFields([...existing,...incoming]);
  blocks[a]='0 @'+keep+'@ INDI'+newline+combined.join(newline);
  blocks.splice(b,1);
  blocks=blocks.map(block=>block.replaceAll('@'+remove+'@','@'+keep+'@'));
  // Remove only identical complete level-one subtrees, preserving citations.
  blocks=blocks.map(block=>{const parts=block.split(/\r?\n(?=1 )/);return [parts[0],...new Set(parts.slice(1).map(x=>x.trimEnd()))].join(newline);});
 }
 for(const {keep,remove} of familyMerges){
  const oldRef='@'+remove+'@', newRef='@'+keep+'@';
  const a=blocks.findIndex(block=>block.startsWith('0 '+newRef+' FAM'));
  const b=blocks.findIndex(block=>block.startsWith('0 '+oldRef+' FAM'));
  if(a<0||b<0) throw Error('Missing approved family merge '+keep+'/'+remove);
  const [header,...existing]=splitFields(blocks[a]);
  const incoming=splitFields(blocks[b]).slice(1);
  for(const role of ['1 HUSB ','1 WIFE ']){
   if(!incoming.find(field=>field.startsWith(role)) ||
      incoming.find(field=>field.startsWith(role))!==existing.find(field=>field.startsWith(role))) {
    throw Error('Approved family merge spouses no longer match '+keep+'/'+remove);
   }
  }
  const kept=uniqueFields(existing);
  // A less-detailed marriage event adds nothing if the retained event
  // contains the same text verbatim plus citations. Keep independently
  // sourced or otherwise distinct subtrees.
  const extra=incoming.filter(field=>{
   const normalized=field.trimEnd();
   return !kept.some(other=>other===normalized ||
     (normalized.startsWith('1 MARR') && other.startsWith(normalized+newline)));
  });
  blocks[a]=[header,...uniqueFields([...kept,...extra])].join(newline);
  blocks.splice(b,1);
  blocks=blocks.map(block=>{
   if(!block.includes(oldRef)) return block;
   const [id,...fields]=splitFields(block.replaceAll(oldRef,newRef));
   return [id,...uniqueFields(fields)].join(newline);
  });
 }
 return applyRecordCorrections(blocks,newline).join(newline)+newline;
}

// Documented corrections to effective GEDCOM, without modifying the original Ancestry export.
// Simon Hellman: City of Sturgis cemetery register p. 46 and Lawrence County official history.
// https://www.lawrence.sd.us/257/History
export const approvedRecordCorrections = [
  {"id": "I352093461331", "changes": [["1 BIRT\n2 DATE 4 Nov 1907\n2 PLAC Andreis, Pordenone, Friuli-Venezia Giulia, Italy\n2 SOUR @S_427827933@\n3 PAGE Number: 054-07-1158; Issue State: New York; Issue Date: Before 1951\n3 _APID 1,3693::7799975\n2 SOUR @S1257640006@\n3 PAGE Year: 1920; Census Place: Union, Belmont, Ohio; Roll: T625_1350; Page: 12A; Enumeration District: 55\n3 _APID 1,6061::112141287\n2 SOUR @S_427828011@\n3 PAGE Year: 1930; Census Place: Brooklyn, Kings, New York; Page: 17B; Enumeration District: 0382; FHL microfilm: 2341269\n3 _APID 1,6224::39959935\n2 SOUR @S_438005688@\n3 PAGE Year: 1910; Census Place: Flushing, Belmont, Ohio; Roll: T624_1156; Page: 11A; Enumeration District: 0003; FHL microfilm: 1375169\n3 _APID 1,7884::135098357\n1 BIRT\n2 DATE 4 Nov 1907\n2 PLAC Flushing, Ohio\n2 SOUR @S1276997362@\n3 PAGE National Archives at St. Louis; St. Louis, Missouri; WWII Draft Registration Cards for New York City, 10/16/1940 - 03/31/1947; Record Group: Records of the Selective Service System, 147\n3 _APID 1,2238::193791367\n", "1 BIRT\n2 DATE 4 Nov 1907\n2 PLAC Flushing, Ohio\n2 SOUR @S_LAA_US_CENSUS_1910_FLUSHING_11A@\n3 PAGE T624 roll 1156, Belmont County, Flushing Township, ED 3, sheet 11A, line 47: Americo Bucco, age 2, born in Ohio, son of Peter and Augustina; https://archive.org/download/13thcensus1910po1156unit/page/n600.jpg\n2 NOTE The 1910 original reports Ohio. Flushing is the town in the recorded WWII draft source; exact town not supplied by the census. Another archival birth entry claimed Andreis, Italy; its 1910 citation was misread.\n2 SOUR @S1276997362@\n3 PAGE National Archives at St. Louis; St. Louis, Missouri; WWII Draft Registration Cards for New York City, 10/16/1940 - 03/31/1947; Record Group: Records of the Selective Service System, 147\n3 _APID 1,2238::193791367\n"], ["1 SEX M", "1 NAME Americo /Bucco/\n2 SOUR @S_LAA_US_CENSUS_1910_FLUSHING_11A@\n3 PAGE T624 roll 1156, Belmont County, Flushing Township, ED 3, sheet 11A, line 47: Americo Bucco, age 2, born in Ohio, son of Peter and Augustina; https://archive.org/download/13thcensus1910po1156unit/page/n600.jpg\n1 SEX M"]]},
  {"id": "I352093458973", "changes": [["1 EVEN\n2 TYPE Arrival\n2 DATE 1903", "1 EVEN\n2 TYPE Arrival\n2 DATE 1903\n2 SOUR @S_LAA_US_CENSUS_1910_FLUSHING_11A@\n3 PAGE T624 roll 1156, Flushing, ED 3, sheet 11A, line 42: Peter Bucco, 35, coal miner, reports 1903 arrival; https://archive.org/download/13thcensus1910po1156unit/page/n600.jpg"]]},
  {"id": "F370", "changes": [["3 _WPID 1,9864::753718", "3 _WPID 1,9864::753718\n2 SOUR @S_LAA_PARIKKALA_MARRIAGES_1841_1870_57@\n3 PAGE 16 December 1860, Mårten Mattsson Pajari (Tyrjä no. 26) and Anna Johansdotter Sikiö (Tyrjä no. 14); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/vihityt_1841-1870_tk2125/57.htm"]]},
  {"id": "I40538616276", "changes": [["1 SEX M", "1 NAME Mårten Mattsson /Pajari/\n2 SOUR @S_LAA_PARIKKALA_MARRIAGES_1841_1870_57@\n3 PAGE 16 December 1860, Mårten Mattsson Pajari (Tyrjä no. 26) and Anna Johansdotter Sikiö (Tyrjä no. 14); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/vihityt_1841-1870_tk2125/57.htm\n1 SEX M"]]},
  {"id": "I40538616784", "changes": [["1 SEX F", "1 NAME Anna Johansdotter /Sikiö/\n2 SOUR @S_LAA_PARIKKALA_MARRIAGES_1841_1870_57@\n3 PAGE 16 December 1860, Mårten Mattsson Pajari (Tyrjä no. 26) and Anna Johansdotter Sikiö (Tyrjä no. 14); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/vihityt_1841-1870_tk2125/57.htm\n1 NOTE Original 1860 marriage and later Tyrjä children’s register use Johansdotter. Archival names remain as alternate evidence; recheck the Finnish birth and origin before changing that link.\n1 SEX F"]]},
  {"id": "I40538616277", "changes": [["2 PLAC Parikkala, Viipuri, Finland", "2 PLAC Parikkala, Viipuri, Finland\n2 SOUR @S_LAA_PARIKKALA_CHILDREN_1865_1880_1040@\n3 PAGE p.1040, Tyrjä no. 26 B, Johan born 24 February 1868; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/lastenkirja_1865-1880_mko17-36/525.htm\n1 DEAT\n2 DATE 8 MAR 1869\n2 PLAC Tyrjä, Parikkala, Finland\n2 SOUR @S_LAA_PARIKKALA_DEATHS_1838_1872_139@\n3 PAGE March 1869, entry 87, Johan Mårtensson Pajari of Tyrjä no. 26, died 8 March, buried 14 March, age one year and a quarter-month; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/kuolleet_1838-1872_mko1-6/139.htm\n1 BURI\n2 DATE 14 MAR 1869\n2 PLAC Parikkala, Finland\n2 SOUR @S_LAA_PARIKKALA_DEATHS_1838_1872_139@\n3 PAGE March 1869, entry 87, Johan Mårtensson Pajari of Tyrjä no. 26, died 8 March, buried 14 March, age one year and a quarter-month; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/kuolleet_1838-1872_mko1-6/139.htm"], ["1 SEX M", "1 NAME Johan Mårtensson /Pajari/\n2 SOUR @S_LAA_PARIKKALA_DEATHS_1838_1872_139@\n3 PAGE March 1869, entry 87, Johan Mårtensson Pajari of Tyrjä no. 26, died 8 March, buried 14 March, age one year and a quarter-month; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/kuolleet_1838-1872_mko1-6/139.htm\n1 SEX M"]]},
  {"id": "I40538616279", "changes": [["1 UID 54BFC1937740D364B390A78320000280", "1 DEAT\n2 DATE 17 MAR 1873\n2 PLAC Tyrjä, Parikkala, Finland\n2 SOUR @S_LAA_PARIKKALA_DEATHS_1873_1879_3@\n3 PAGE March 1873, p. 3, Lars Petter Mårtensson Pajari of Tyrjä no. 26, died 17 March, buried 23 March, age seven months; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/kuolleet_1873-1879_mko7-8/3.htm\n1 BURI\n2 DATE 23 MAR 1873\n2 PLAC Parikkala, Finland\n2 SOUR @S_LAA_PARIKKALA_DEATHS_1873_1879_3@\n3 PAGE March 1873, p. 3, Lars Petter Mårtensson Pajari of Tyrjä no. 26, died 17 March, buried 23 March, age seven months; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/kuolleet_1873-1879_mko7-8/3.htm\n1 UID 54BFC1937740D364B390A78320000280"]]},
  {"id": "I40538616275", "changes": [["\n1 FAMC @F370@", ""], ["\n1 BAPM\n2 DATE 02 Dec 1866\n2 PLAC Parikkala, Viipuri, Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::1217029", "\n1 NOTE The 2 December 1866 Parikkala baptism formerly attached here belongs to Maria Matilda Pajari, born 28 October 1866, who died in 1867. The Parikkala parents were linked through that mistaken identification. Elsa's own parentage and baptism remain unverified.\n1 SOUR @S_LAA_PARIKKALA_CHILDREN_1865_1880_1040@\n2 PAGE Proof of exclusion only: Tyrjä no. 26 B, p. 1040, Maria Matilda born 28 Oct 1866 and deceased in 1867; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/lastenkirja_1865-1880_mko17-36/525.htm"], ["\n1 SOUR @S_436247514@\n2 _APID 1,9863::1217029", ""], ["\n1 NAME Elsa Maria Matilda /Pajari I. Bajari/\n2 GIVN Elsa Maria Matilda\n2 SURN Pajari I. Bajari\n2 SOUR @S_436247514@\n3 _APID 1,9863::1217029", "\n1 NAME Elsa Matilda /Pajari I. Bajari/\n2 GIVN Elsa Matilda\n2 SURN Pajari I. Bajari"]]},
  {"id": "F370", "changes": [["1 CHIL @I40538616275@", "1 CHIL @I_LAA_MARIA_MATILDA_PAJARI_18661028@"]]},
  {"id": "I352467708202", "changes": [["1 FAMC @F39@", "1 FAMC @F_LAA_MATTS_MERILAINEN_KAISA_HUMALALAMPI@"], ["2 PLAC Perho, Humalalampi (kaksosena)", "2 PLAC Perho, Humalalampi (kaksosena)\n2 SOUR @S_LAA_PERHO_COMMUNION_1857_1867_112@\n3 PAGE folio 112, Humalalampi no. 24, Matts Eriksson Meriläinen and wife Kaisa Abrahamsdotter, followed by sons Erik and Ismael (twins born 27 April 1862) and Apram (born 8 August 1866); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/perho/rippikirja_1857-1867_uk530/229.htm"], ["1 SEX M", "1 NAME Erik Mattsson /Meriläinen/\n1 SEX M"]]},
  {"id": "I352467708201", "changes": [["1 FAMC @F39@", "1 FAMC @F_LAA_MATTS_MERILAINEN_KAISA_HUMALALAMPI@"], ["2 PLAC Perho, Humalalampi", "2 PLAC Perho, Humalalampi\n2 SOUR @S_LAA_PERHO_COMMUNION_1857_1867_112@\n3 PAGE folio 112, Humalalampi no. 24, Matts Eriksson Meriläinen and wife Kaisa Abrahamsdotter, followed by sons Erik and Ismael (twins born 27 April 1862) and Apram (born 8 August 1866); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/perho/rippikirja_1857-1867_uk530/229.htm"], ["1 SEX M", "1 NAME Apram Mattsson /Meriläinen/\n1 SEX M"]]},
  {"id": "F39", "changes": [["\n1 CHIL @I352467708202@", ""], ["\n1 CHIL @I352467708201@", ""]]},
  {"id": "I350048194825", "changes": [["1 FAMS @F1685@", "1 FAMC @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 FAMS @F1685@"], ["1 BIRT\n2 DATE 30 May 1857\n2 PLAC Oulainen, Finland", "1 BIRT\n2 DATE 30 May 1857\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_BIRTHS_IC5@\n3 PAGE May 1857, right foot, Helena born at Kastari in Petäjäskoski, daughter of Lukas Lukasson and wife Maria Christersdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet_1855-1879_ik341-342/23.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210: Helena, 30 May 1857; same date in the 1876–1881 register, folio 18; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm ; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1876-1881_mko133-141/18.htm"]]},
  {"id": "I350002089607", "changes": [["1 FAMC @F988@", "1 NOTE An archival secondary family F988 is not Anna Hilja’s family of origin. Its recorded father Johan, son of Henrik Hentilä of Paavola, died aged 10 on 18 October 1877, 24 years before her birth. https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/paavola/kuolleet_1872-1879_mko9/9.htm\n2 SOUR Finnish family-card reconstruction from Kuusamo records\n3 PAGE Household of Gustaf Adolf Hentilä and Ulla Susanna Törmänen; Anna Hilja matches both dates. The primary 1901 entry was not inspected; retain the already recorded F1284 without changes. https://magetsu.kapsi.fi/PHP/Sukuverkko/search_individual.php?familycard=F8669"]]},
  {"id": "F988", "changes": [["1 CHIL @I350002089607@", "1 NOTE Removed unsupported child link to Anna Hilja Hentilä only; see her archival secondary family entry and the original Paavola death register. https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/paavola/kuolleet_1872-1879_mko9/9.htm"]]},
  {"id": "I79005193333", "changes": [["1 DEAT\n2 DATE 18 Oct 1877\n2 PLAC Paavola, Ita-Suomen Laani, Finland", "1 DEAT\n2 DATE 18 Oct 1877\n2 PLAC Paavola, Ita-Suomen Laani, Finland\n2 SOUR @S_LAA_PAAVOLA_DEATHS_1872_1879@\n3 PAGE October 1877, left, fourth row: Johan, son of Henrik Hentilä, household p. 250, age 10 years 11 months 14 days; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/paavola/kuolleet_1872-1879_mko9/9.htm"]]},
  {"id": "I352507691870", "changes": [["1 BIRT\n2 DATE 24 Dec 1896", "1 BIRT\n2 DATE 24 Dec 1896\n2 PLAC Karstula, Finland\n2 SOUR @S_LAA_KELA_DECEASED_1939_1945@\n3 PAGE Image index, item 537: Mäkelä Alvar Johannes, 24 December 1896, Karstula; https://digihakemisto.net/aineisto/1045695837\n2 SOUR Järviradio, Järviseutu emigrant compilation\n3 PAGE Mäkelä Alvar Johannes Heikinpoika, same date and Karstula, Vahanka; https://www.jarviradio.fi/amerikan-siirtolaisia-jarviseudulta-k-m/\n2 NOTE Birthplace is corroborated; the original baptism and the name of the mother remain unverified. No change to recorded parentage."]]},
  {"id": "I40538615441", "changes": [["1 FAMC @F733@", "1 FAMC @F733@\n1 FAMS @F_LAA_ELIAS_ELSILA_LANGILA@"]]},
  {"id": "I40538616024", "changes": [["1 FAMS @F158@", "1 FAMS @F_LAA_ELIAS_ELSILA_LANGILA@\n1 FAMS @F158@"]]},
  {"id": "I40538615583", "changes": [["1 BIRT\n2 DATE 14 AUG 1850\n2 PLAC Paavola, Oulu, Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::6954770", "1 BIRT\n2 DATE 14 AUG 1850\n2 PLAC Paavola, Oulu, Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::6954770\n2 SOUR @S_LAA_PAAVOLA_BAPTISMS_IC4_F93@\n3 PAGE Folio 93, August 1850, right page: child of crofter Simon Hellman and wife Greta; https://astia.narc.fi/uusiastia/viewer/?fileId=5812818414&aineistoId=1857680730\n2 SOUR @S_LAA_PAAVOLA_COMMUNION_IAA15_P36@\n3 PAGE Manuscript p. 36: Simon Simonis dated 14 August 1850 in the same household; https://astia.narc.fi/uusiastia/viewer/?fileId=6104217428&aineistoId=1857635276"], ["1 BAPM\n2 DATE 18 Aug 1850\n2 PLAC Paavola, Oulu,Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::6954770", "1 BAPM\n2 DATE 18 Aug 1850\n2 PLAC Paavola, Oulu,Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::6954770\n2 SOUR @S_LAA_PAAVOLA_BAPTISMS_IC4_F93@\n3 PAGE Folio 93, August 1850; https://astia.narc.fi/uusiastia/viewer/?fileId=5812818414&aineistoId=1857680730"], ["1 FAMS @F366@", "1 FAMS @F366@\n1 PROP Black Hills Meridian homestead claim\n2 DATE 15 JUN 1888\n2 PLAC Near Fort Meade, Dakota Territory\n2 NOTE Deadwood land-office notice, homestead entry 839, schedules final proof for 28 July 1888. It identifies SE¼ NE¼ and NE¼ SE¼ of section 24, township 6 north, range 5 east, and lots 2 and 3 of section 19, township 6 north, range 6 east. The notice does not establish patent approval or acreage.\n2 SOUR @S_LAA_STURGIS_ADVERTISER_HOMESTEAD_1888@\n3 PAGE Sturgis Advertiser, 4 July 1888, p. 2; https://www.loc.gov/resource/sn97065761/1888-07-04/ed-1/?sp=2\n2 SOUR @S_LAA_STURGIS_ADVERTISER_HOMESTEAD_1888@\n3 PAGE Sturgis Advertiser, 18 July 1888, p. 2; https://www.loc.gov/resource/sn97065761/1888-07-18/ed-1/?sp=2"]]},
  {"id": "I40538616650", "changes": [["1 FAMC @F633@", "1 FAMC @F633@\n1 FAMS @F_LAA_HENRIK_RANTA_EILOLA@"], ["2 DATE 12 JUN 1809\n2 PLAC Merijarvi, Oulu, Finland", "2 DATE 12 JUN 1809\n2 PLAC Merijarvi, Oulu, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Death register, right page second June entry, Henrik Johansson aged 54; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/171.htm"]]},
  {"id": "I40538615579", "changes": [["1 BURI\n2 PLAC Bear Butte Cemetery; Section 11, Lot: 107\n2 SOUR @S_434672719@\n3 _APID 1,60525::66460875", "1 BURI\n2 DATE 26 MAR 1983\n2 PLAC Bear Butte Cemetery; Section 11, Lot: 107\n2 SOUR @S_434672719@\n3 _APID 1,60525::66460875\n2 SOUR @S_LAA_STURGIS_BURIALS_2019@\n3 PAGE Ida Sophia Lehto, section 11 lot 107, p. 64; https://www.sturgis-sd.gov/media/Departments/Public%20Works/Cemetery/Burial%20Report%20-%20Sept%202019.pdf#page=64"]]},
  {"id": "I40538615983", "changes": [["1 BURI\n2 PLAC Sturgis, Meade County, South Dakota, USA\n2 SOUR @S_434672719@\n3 _APID 1,60525::66460874", "1 BURI\n2 DATE 8 JUL 1948\n2 PLAC Bear Butte Cemetery, Sturgis, Meade County, South Dakota, USA\n2 SOUR @S_434672719@\n3 _APID 1,60525::66460874\n2 SOUR @S_LAA_STURGIS_BURIALS_2019@\n3 PAGE Arvid Lehto, section 11 lot 108, p. 64; https://www.sturgis-sd.gov/media/Departments/Public%20Works/Cemetery/Burial%20Report%20-%20Sept%202019.pdf#page=64"]]},
  {
    "id": "I40538615662",
    "changes": [
      [
        "1 BIRT\n2 DATE 23 JUL 1967\n2 PLAC Pontiac, MI",
        "1 NOTE Archival export also labels 23 Jul 1967, Pontiac, Michigan as a birth. This cannot be her birth: marriage to Michael Mateo Bucco is documented on 25 May 1937 (F2429, Michigan marriage record) and the 1940 census records her as his wife. Event type for the 1967 date is unknown; retain the original value here pending evidence."
      ],
      [
        "1 BIRT\n2 DATE abt 1919\n2 PLAC Ishpeming, Marquette, Michigan, USA\n1 SOUR @S_440194833@\n2 PAGE Ancestry Family Tree\n2 _APID 36177422402:1030:67849553",
        "1 NOTE Archival duplicate I352542179017 estimates birth about 1919 in Ishpeming, Marquette, Michigan. Retain that claim as a comparison; the kept record reports 29 Sep 1918.\n2 SOUR @S_440194833@\n3 PAGE Ancestry Family Tree\n3 _APID 36177422402:1030:67849553"
      ]
    ]
  },
  {
    "id": "I40538615583",
    "changes": [
      [
        "1 EMIG\n2 DATE 1877\n2 PLAC Lead, Lawrence, South Dakota, USA",
        "1 RESI\n2 DATE ABT 1877\n2 PLAC Lead, Lawrence, South Dakota, USA"
      ],
      [
        "1 EMIG\n2 DATE 1884\n2 PLAC Bear Butte, Meade, South Dakota, USA",
        "1 RESI\n2 DATE ABT 1884\n2 PLAC Bear Butte, Meade, South Dakota, USA\n2 NOTE At the time this location was in Lawrence County, Dakota Territory; Meade County was created in 1889. Modern place label retained for mapping."
      ],
      [
        "2 DATE 13 NOV 1888\n2 PLAC Sturgis, Meade, South Dakota, USA",
        "2 DATE 14 NOV 1888\n2 PLAC Sturgis, Meade, South Dakota, USA\n2 NOTE Best-supported date, not certain. The contemporaneous Sturgis Advertiser places his death on Spring Creek on the preceding Wednesday evening (14 November), discovery on Thursday the 15th, and burial on Saturday the 17th. Daughter Ida also gave the 14th. The municipal cemetery register gives 13 November and is retained as conflicting evidence. The newspaper's claimed Prussian origin contradicts the original Paavola baptism record; its birth information is not adopted. No cause of death is established.\n2 SOUR @S_LAA_STURGIS_ADVERTISER_DEATH_1888@\n3 PAGE 22 November 1888, p. 4, Sudden Death; clipping supplied by Deadwood History\n2 SOUR City of Sturgis, Bear Butte Cemetery Burial Activity Report through 20 May 2017\n3 PAGE p. 46, section 2, lot 12; 13 November death date; https://www.sturgis-sd.gov/media/Uploads/pages%20images/8009/70059.pdf"
      ],
      [
        "1 BURI\n2 PLAC Bear Butte Cemetery, Sturgis, Meade County, South Dakota, USA",
        "1 BURI\n2 DATE 17 NOV 1888\n2 PLAC Bear Butte Cemetery, Sturgis, Meade County, South Dakota, USA\n2 NOTE City of Sturgis burial activity report, page 46, section 2, lot 12.\n2 SOUR City of Sturgis, Bear Butte Cemetery Burial Activity Report through 20 May 2017\n3 PAGE https://www.sturgis-sd.gov/media/Uploads/pages%20images/8009/70059.pdf"
      ]
    ]
  },
  {
    "id": "I350048194056",
    "changes": [
      [
        "1 BURI\n2 PLAC Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S1343924937@\n3 DATA\n4 WWW https://www.findagrave.com/memorial/221005258/matti-kauppila\n3 _APID 1,60525::190599887",
        "1 BURI\n2 PLAC Ishpeming Cemetery, Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S1343924937@\n3 DATA\n4 WWW https://www.findagrave.com/memorial/221005258/matti-kauppila\n3 _APID 1,60525::190599887\n2 SOUR @S_LAA_ISHPEMING_CEMETERY_2025@\n3 PAGE Matti (Matt), 1881–1945; lot-block-space 151-81-2; https://ishpemingcity.org/wp-content/uploads/2025/07/K-Ishpeming-Burials-2025.pdf"
      ],
      [
        "1 FAMC @F1685@\n1 FAMS @F1476@",
        "1 FAMC @F1685@\n1 NOTE Parentage unverified: recorded father Eskil Johansson was 13 at Matti's recorded birth, and F1685 marriage is dated 26 Aug 1887, six years afterward. Mother and possible stepfather relationship require original birth or marriage records. No parental or descendant link removed without proof.\n1 FAMS @F1476@"
      ]
    ]
  },
  {
    "id": "I350048194202",
    "changes": [
      [
        "1 BURI\n2 PLAC Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S1343924937@\n3 _APID 1,60525::190600672",
        "1 BURI\n2 PLAC Ishpeming Cemetery, Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S1343924937@\n3 _APID 1,60525::190600672\n2 SOUR @S_LAA_ISHPEMING_CEMETERY_2025@\n3 PAGE Impi, 1907–1942; lot-block-space 151-81-1; https://ishpemingcity.org/wp-content/uploads/2025/07/K-Ishpeming-Burials-2025.pdf"
      ],
      [
        "1 BIRT\n2 DATE 8 Jun 1907\n2 PLAC Ishpeming, Marquette, Michigan, USA\n2 SOUR @S_434703170@\n3 _APID 1,1265::375245157\n2 SOUR @S_440124814@\n3 PAGE Year: 1940; Census Place: Negaunee, Marquette, Michigan; Roll: T627_1787; Page: 1B; Enumeration District: 52-42\n3 _APID 1,2442::83403173\n2 SOUR @S_438005793@\n3 PAGE Year: 1930; Census Place: Ishpeming, Marquette, Michigan; Roll: 1010; Page: 1B; Enumeration District: 0017; Image: 307.0; FHL microfilm: 2340745\n3 _APID 1,6224::11022116\n2 SOUR @S_438005688@\n3 PAGE Year: 1910; Census Place: Ishpeming Ward 2, Marquette, Michigan; Roll: T624_662; Page: 7B; Enumeration District: 0178; FHL microfilm: 1374675\n3 _APID 1,7884::197952726\n2 SOUR @S1343924937@\n3 _APID 1,60525::190600672\n2 SOUR @S_435225273@\n3 _APID 1,60872::1973283\n1 BIRT\n2 DATE 8 Jun 1907\n2 PLAC Ishpeming, Marquette, Michigan, USA\n2 SOUR @S_435225273@\n3 _APID 1,60872::1973283\n1 RESI",
        "1 BIRT\n2 DATE 8 Jun 1907\n2 PLAC Ishpeming, Marquette, Michigan, USA\n2 SOUR @S_434703170@\n3 _APID 1,1265::375245157\n2 SOUR @S_440124814@\n3 PAGE Year: 1940; Census Place: Negaunee, Marquette, Michigan; Roll: T627_1787; Page: 1B; Enumeration District: 52-42\n3 _APID 1,2442::83403173\n2 SOUR @S_438005793@\n3 PAGE Year: 1930; Census Place: Ishpeming, Marquette, Michigan; Roll: 1010; Page: 1B; Enumeration District: 0017; Image: 307.0; FHL microfilm: 2340745\n3 _APID 1,6224::11022116\n2 SOUR @S_438005688@\n3 PAGE Year: 1910; Census Place: Ishpeming Ward 2, Marquette, Michigan; Roll: T624_662; Page: 7B; Enumeration District: 0178; FHL microfilm: 1374675\n3 _APID 1,7884::197952726\n2 SOUR @S1343924937@\n3 _APID 1,60525::190600672\n2 SOUR @S_435225273@\n3 _APID 1,60872::1973283\n1 RESI"
      ]
    ]
  },
  {
    "id": "I350048194227",
    "changes": [
      [
        "1 BURI\n2 DATE 20 Nov 2004\n2 PLAC Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S_435257547@\n3 PAGE Mining Journal; Publication Date: 19/ Nov/ 2004; Publication Place: Marquette, Michigan, USA; URL: http://www.miningjournal.net/obit/story/1118202004_obt01-o1118.asp\n3 _APID 1,7545::5614399\n2 SOUR @S1343924937@\n3 _APID 1,60525::190599510",
        "1 BURI\n2 DATE 20 Nov 2004\n2 PLAC Ishpeming Cemetery, Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S_435257547@\n3 PAGE Mining Journal; Publication Date: 19/ Nov/ 2004; Publication Place: Marquette, Michigan, USA; URL: http://www.miningjournal.net/obit/story/1118202004_obt01-o1118.asp\n3 _APID 1,7545::5614399\n2 SOUR @S1343924937@\n3 _APID 1,60525::190599510\n2 SOUR @S_LAA_ISHPEMING_CEMETERY_2025@\n3 PAGE Ensio O., 1910–2004; lot-block-space 151-81-4; https://ishpemingcity.org/wp-content/uploads/2025/07/K-Ishpeming-Burials-2025.pdf"
      ]
    ]
  },
  {
    "id": "I350048188020",
    "changes": [
      [
        "1 BURI\n2 PLAC Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S_427827991@\n3 _APID 1,60525::69811132",
        "1 BURI\n2 PLAC Ishpeming Cemetery, Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S_427827991@\n3 _APID 1,60525::69811132\n2 SOUR @S_LAA_ISHPEMING_CEMETERY_2025@\n3 PAGE Lempi Elida Hakala, 1906–1959, age 52; lot-block-space S1/2 78-74(2); https://ishpemingcity.org/wp-content/uploads/2023/09/H-Ishpeming-Burials.pdf"
      ],
      [
        "1 BIRT\n2 DATE 17 Jun 1907\n2 PLAC Ishpeming, Marquette, Michigan, USA",
        "1 BIRT\n2 DATE 17 Jun 1907\n2 PLAC Ishpeming, Marquette, Michigan, USA\n2 NOTE Birth year unresolved: municipal cemetery index lists 1906, but age 52 at death on 11 September 1959 is consistent with June 1907. Sister Impi's recorded birth is 8 June 1907; twin status remains unproven.\n2 SOUR @S_LAA_ISHPEMING_CEMETERY_2025@\n3 PAGE Lempi Elida Hakala; birth year 1906; age 52 at death; conflicting evidence; https://ishpemingcity.org/wp-content/uploads/2023/09/H-Ishpeming-Burials.pdf"
      ]
    ]
  },
  {
    "id": "I350048194135",
    "changes": [
      [
        "1 DEAT\n2 DATE 27 Sep 1973\n2 PLAC Ishpeming, Marquette, Michigan, USA\n2 SOUR @S_427827957@\n3 _APID 1,3171::1688475\n2 SOUR @S_427827933@\n3 PAGE Number: 366-68-3490; Issue State: Michigan; Issue Date: 1973\n3 _APID 1,3693::32401172",
        "1 DEAT\n2 DATE 27 Sep 1973\n2 PLAC Ishpeming, Marquette, Michigan, USA\n2 SOUR @S_427827957@\n3 _APID 1,3171::1688475\n2 SOUR @S_427827933@\n3 PAGE Number: 366-68-3490; Issue State: Michigan; Issue Date: 1973\n3 _APID 1,3693::32401172\n1 BURI\n2 PLAC Ishpeming Cemetery, Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S_LAA_ISHPEMING_CEMETERY_2025@\n3 PAGE Minna, 1883–1973; lot-block-space 151-81-3; https://ishpemingcity.org/wp-content/uploads/2025/07/K-Ishpeming-Burials-2025.pdf"
      ]
    ]
  },
  {
    "id": "I350050326795",
    "changes": [
      [
        "1 DEAT\n2 DATE 27 Oct 2009\n2 PLAC Ishpeming, Marquette, Michigan, USA",
        "1 DEAT\n2 DATE 27 Oct 2009\n2 PLAC Ishpeming, Marquette, Michigan, USA\n1 BURI\n2 PLAC Ishpeming Cemetery, Ishpeming, Marquette County, Michigan, United States of America\n2 SOUR @S_LAA_ISHPEMING_CEMETERY_2025@\n3 PAGE Laura E., 1918–2009; lot-block-space 151-81-5; https://ishpemingcity.org/wp-content/uploads/2025/07/K-Ishpeming-Burials-2025.pdf"
      ]
    ]
  },
  {
    "id": "I40538615771",
    "changes": [
      [
        "1 FAMS @F368@\n1 UID",
        "1 FAMS @F368@\n1 BIRT\n2 DATE 13 JUL 1730\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1781, p. 31; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1781\n1 DEAT\n2 DATE 8 APR 1791\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1781, p. 31; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1781\n1 UID"
      ]
    ]
  },
  {
    "id": "I40538616274",
    "changes": [
      [
        "1 FAMS @F368@\n1 UID",
        "1 FAMS @F368@\n1 BIRT\n2 DATE JAN 1728\n2 SOUR Parish communion register, published transcription\n3 PAGE Pyhäjoki 1756, p. 113; https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1756\n1 DEAT\n2 DATE 2 APR 1773\n2 SOUR Parish communion register, published transcription\n3 PAGE Pyhäjoki 1775, p. 132; https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1775\n1 UID"
      ]
    ]
  },
  {
    "id": "I40538615716",
    "changes": [
      [
        "1 BIRT\n2 DATE 27 MAY 1754\n1 DEAT",
        "1 BIRT\n2 DATE 27 MAY 1754\n2 PLAC Pyhäjoki, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Pyhäjoki 1756, p. 113; birth register data (SL); https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1756\n1 DEAT"
      ]
    ]
  },
  {
    "id": "F368",
    "changes": [
      [
        "1 CHIL @I40538615716@",
        "1 CHIL @I40538615716@\n1 MARR\n2 DATE 8 DEC 1751\n2 PLAC Pyhäjoki, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Pyhäjoki 1756, p. 113; marriage register data (VL); https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1756"
      ]
    ]
  },
  {
    "id": "I352480509807",
    "changes": [
      [
        "1 BIRT\n2 DATE abt 1929\n2 PLAC Michigan\n2 SOUR @S_438005793@\n3 _APID 1,6224::11022014",
        "1 BIRT\n2 DATE 11 NOV 1928\n2 PLAC Ishpeming, Marquette, Michigan, USA\n2 SOUR Bjork and Zhulkie Funeral Home, Matt Korpi Jr. obituary\n3 PAGE https://www.bjorkandzhulkie.com/obituaries/matt-jr\n2 SOUR @S_438005793@\n3 _APID 1,6224::11022014\n2 NOTE 1930 census formerly used for approximate birth year. Obituary confirms exact date and parents."
      ]
    ]
  },
  {
    "id": "I352049443923",
    "changes": [
      [
        "0 @I352049443923@ INDI\n1 NAME Matts Joransson /Kauppila I. Rubin/\n2 GIVN Matts Joransson\n2 SURN Kauppila I. Rubin\n2 SOUR @S_436247514@\n3 _APID 1,9863::10857080\n1 NAME Matts Eskilsson /Kauppila I. Rubin/\n2 GIVN Matts Eskilsson\n2 SURN Kauppila I. Rubin\n2 SOUR @S_436247514@\n3 _APID 1,9863::12373737\n1 SEX M\n1 FAMC @F792@\n1 FAMS @F725@\n1 FAMS @F724@\n1 BIRT\n2 DATE 12 SEP 1785\n2 PLAC Merijärvi, Oulun/Uleåborgs ln, Finland\n1 BIRT\n2 DATE 11 Aug 1785\n2 PLAC Merijärvi, Finland\n1 DEAT\n2 DATE 17 Jun 1829\n2 PLAC Merijärvi, Finland\n1 SOUR @S_440194833@\n2 PAGE Ancestry Family Tree\n2 _APID 162016405733:1030:152060416\n2 _APID 182242122115:1030:172190390\n2 _APID 210179463724:1030:119709047\n2 _APID 362239605572:1030:172532312\n2 _APID 382427143720:1030:107627538\n1 SOUR @S_436247514@\n2 _APID 1,9863::10857080\n2 _APID 1,9863::12373737",
        "0 @I352049443923@ INDI\n1 NAME Matts Joransson /Kauppila I. Rubin/\n2 GIVN Matts Joransson\n2 SURN Kauppila I. Rubin\n2 SOUR @S_436247514@\n3 _APID 1,9863::10857080\n1 SEX M\n1 FAMS @F724@\n1 BIRT\n2 DATE 12 SEP 1785\n2 PLAC Merijärvi, Oulun/Uleåborgs ln, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 45, wife Maria Philipsdr Kauppila; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802\n1 NOTE Formerly conflated with Matts Eskilsson Kauppila (born 11 Aug 1785), now separate record @I_LAA_MATTS_ESKILSSON_17850811@. Parents and death of Matts Joransson Rubin not established here; 1829 death belonged to the other household. Legacy record-level source citations below may refer to either man.\n1 SOUR @S_440194833@\n2 PAGE Ancestry Family Tree\n2 _APID 162016405733:1030:152060416\n2 _APID 182242122115:1030:172190390\n2 _APID 210179463724:1030:119709047\n2 _APID 362239605572:1030:172532312\n2 _APID 382427143720:1030:107627538\n1 SOUR @S_436247514@\n2 _APID 1,9863::10857080\n2 _APID 1,9863::12373737"
      ]
    ]
  },
  {
    "id": "F725",
    "changes": [
      [
        "1 HUSB @I352049443923@",
        "1 HUSB @I_LAA_MATTS_ESKILSSON_17850811@"
      ]
    ]
  },
  {
    "id": "F792",
    "changes": [
      [
        "1 CHIL @I352049443923@",
        "1 CHIL @I_LAA_MATTS_ESKILSSON_17850811@\n1 MARR\n2 DATE 12 DEC 1782\n2 PLAC Merijärvi, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 47; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802"
      ]
    ]
  },
  {
    "id": "I352058293354",
    "changes": [
      [
        "1 FAMS @F792@\n1 BIRT\n2 DATE Abt. 1755",
        "1 FAMC @F368@\n1 FAMS @F792@\n1 BIRT\n2 DATE 6 MAR 1760\n2 PLAC Pyhäjoki, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Pyhäjoki 1756 p. 113; https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1756\n1 DEAT\n2 DATE 30 JAN 1807\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 47; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802"
      ]
    ]
  },
  {
    "id": "I352058293343",
    "changes": [
      [
        "1 BIRT\n2 DATE Abt. 1757",
        "1 BIRT\n2 DATE 7 JUL 1757\n2 PLAC Pyhäjoki, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 47; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802"
      ]
    ]
  },
  {
    "id": "F368",
    "changes": [
      [
        "1 CHIL @I40538615716@\n1 MARR",
        "1 CHIL @I40538615716@\n1 CHIL @I352058293354@\n1 MARR"
      ]
    ]
  },
  {
    "id": "I40538615771",
    "changes": [
      [
        "1 FAMC @F2491@",
        "1 FAMC @F_LAA_HOGBERG_LARSDOTTER@"
      ],
      [
        "1 FAMS @F368@\n1 BIRT",
        "1 FAMS @F368@\n1 FAMS @F1982@\n1 BIRT"
      ],
      [
        "2 DATE 13 JUL 1730\n2 SOUR",
        "2 DATE 13 JUL 1730\n2 PLAC Merijärvi, Finland\n2 SOUR"
      ],
      [
        "2 DATE 8 APR 1791\n2 SOUR",
        "2 DATE 8 APR 1791\n2 PLAC Merijärvi, Finland\n2 SOUR"
      ],
      [
        "1 UID 5643FB40AB2067DD3FFFFA2757C2A240",
        "1 NOTE Correct parents: corporal Matts Eskilsson Högberg Kauppila and Malin Larsdotter, Pyhäjoki 1742 p. 115 and 1756 p. 113. Earlier links F2491 and F2955 belonged to the wrong household. Duplicate I352058412570 consolidated here; its dates and second marriage match Merijärvi 1781 p. 31. Archival original preserved.\n1 SOUR @S_440194833@\n2 PAGE Ancestry Family Tree, legacy duplicate I352058412570\n2 _APID 360137354342:1030:108696564\n1 UID 5643FB40AB2067DD3FFFFA2757C2A240"
      ]
    ]
  },
  {
    "id": "F2491",
    "changes": [
      [
        "\n1 CHIL @I40538615771@",
        "\n1 NOTE Former child Eskel Mattsson was assigned to the wrong household. https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1756"
      ]
    ]
  },
  {
    "id": "F2955",
    "changes": [
      [
        "\n1 CHIL @I352058412570@",
        "\n1 NOTE Former child Eskel Mattsson was assigned to the wrong household. https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1756"
      ]
    ]
  },
  {"id": "I352477842760", "changes": [["1 SEX F\n1 FAMS @F1982@", "1 SEX F\n1 FAMC @F_LAA_JOHAN_KALAPUDAS_MARIA_JORANSDOTTER@\n1 FAMS @F1982@"], ["1 BIRT\n2 DATE 14 Jan 1750\n2 PLAC Oulainen, Oulun Laani, Finland", "1 BIRT\n2 DATE 14 Jan 1750\n2 PLAC Oulainen, Oulun Laani, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n3 PAGE p. 141, Anna daughter of Johan Cnutsson and Maria Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/75.htm\n1 BAPM\n2 DATE 18 JAN 1750\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n3 PAGE p. 141, entry dated 14 Jan, baptism 18 Jan; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/75.htm\n1 SOUR Oulainen and Merijärvi parish communion registers\n2 PAGE Oulainen fol. 5 records Anna of Kalapudas born 14 Jan 1750 moving to Merijärvi; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1771-1776_mko9-12/6.htm\n2 PAGE Merijärvi fol. 31 records Anna of Yli-Kalapudas as wife of Eskil Mattsson; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1781-1787_ik335/38.htm"]]},
  {
    "id": "F1982",
    "changes": [
      [
        "1 HUSB @I352058412570@",
        "1 HUSB @I40538615771@"
      ],
      [
        "1 CHIL @I352477841792@",
        "1 CHIL @I352477841792@\n1 MARR\n2 DATE 15 DEC 1773\n2 PLAC Oulainen, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1781 p. 31; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1781\n2 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n3 PAGE Oulainen marriage register, 15 December 1773: widower Eskil Kauppila of Merijärvi and Anna Johansdotter Kalapudas; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/206.htm"
      ]
    ]
  },
  {
    "id": "I40538615796",
    "changes": [
      [
        "1 FAMC @F765@",
        "1 FAMC @F795@\n1 NOTE Biological mother Anna Eriksdotter Suomela Grekula, not the woman in F765. Merijärvi 1802 p. 45. Transcription gives 22 Apr 1807; retain archived 23 Apr pending birth-register comparison. https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802"
      ]
    ]
  },
  {
    "id": "F765",
    "changes": [
      [
        "\n1 CHIL @I40538615796@",
        "\n1 NOTE Philip Johansson belongs to Johan's first marriage, F795; other relationships require verification. https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802"
      ]
    ]
  },
  {
    "id": "F795",
    "changes": [
      [
        "1 CHIL @I79014378163@",
        "1 CHIL @I79014378163@\n1 CHIL @I40538615796@\n1 MARR\n2 DATE 20 NOV 1801\n2 PLAC Merijärvi, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 45; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802"
      ]
    ]
  },
  {
    "id": "I40538616838",
    "changes": [
      [
        "0 @I40538616838@ INDI\n1 NAME Anna /Simonsdotter/\n2 GIVN Anna\n2 SURN Simonsdotter\n1 NAME Anna /Simonsdr/\n2 GIVN Anna\n2 SURN Simonsdr\n2 SOUR @S_436247514@\n3 _APID 1,9863::2927963",
        "0 @I40538616838@ INDI\n1 NAME Anna Eriksdotter /Suomela Grekula/\n2 GIVN Anna Eriksdotter\n2 SURN Suomela Grekula\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 45; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802\n1 NOTE Archived name Anna Simonsdotter conflicts with Johan's first wife in parish register, whose birth and death dates are identical. Original record and citations preserved in archival GEDCOM."
      ],
      [
        "2 DATE 20 JUN 1777\n1 DEAT Y",
        "2 DATE 20 JUN 1777\n2 PLAC Pyhäjoki, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 45; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802\n1 DEAT Y"
      ],
      [
        "2 DATE 18 MAR 1809\n1 UID",
        "2 DATE 18 MAR 1809\n2 PLAC Merijärvi, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 45; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802\n1 UID"
      ]
    ]
  },
  {
    "id": "I40538615594",
    "changes": [
      [
        "1 DEAT\n2 DATE 04 Jun 1809\n2 PLAC Hjälmseryd, Jönköping, Sweden\n1 BURI\n2 DATE 11 Jun 1809\n2 SOUR @S_429339880@\n3 _APID 1,60362::3077572",
        "1 DEAT\n2 DATE 10 APR 1816\n2 PLAC Merijärvi, Finland\n2 SOUR Ilpo Kojola, Salo probate inventory index\n3 PAGE Salo 160, p. 352; inventory 22 Jul 1816; https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_k.pdf#page=29\n2 NOTE Probate index identifies Johan Philipsson by both wives and children Beata, Liisa and Philip; original inventory not inspected.\n1 NOTE Removed misattributed Swedish death and burial: Merijärvi 1802 p. 45 records Johan remarrying 29 Dec 1809, after alleged death 4 Jun 1809. Archived Swedish citations preserved. https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802"
      ]
    ]
  },
  {
    "id": "I40538615795",
    "changes": [
      [
        "1 DEAT\n2 DATE 13 NOV 1808\n2 PLAC Merijarvi, Oulu, Finland\n2 NOTE http://hiski.genealogia.fi/",
        "1 DEAT\n2 DATE 13 OCT 1808\n2 PLAC Merijarvi, Oulu, Finland\n2 NOTE Contemporary burial register and communion-register transcription support 13 October. The later probate index and archive instead give 13 November; retained here as conflicting evidence.\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE October 1808, right page, Philip Kauppila; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/170.htm\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 45; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802\n2 SOUR Ilpo Kojola, Salo probate inventory index\n3 PAGE Salo 161 p. 314 and Ecll:1 p. 369; https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_k.pdf#page=29\n1 BURI\n2 DATE 30 OCT 1808\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE October 1808, right page, burial column; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/170.htm"
      ]
    ]
  },
  {
    "id": "I40538615802",
    "changes": [
      [
        "1 FAMC @F2445@\n1 FAMC @F864@",
        "1 FAMC @F864@\n2 PEDI birth\n1 FAMC @F2445@\n2 PEDI step\n1 NOTE Biological mother Elisabet Henriksdotter Yliojala: her probate inventory dated 14 Jan 1847 names husband Philip Johansson Kauppila and surviving sons Henrik and Johan. Anna Brita was recorded as stepmother; retain both family relationships. https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_merijarvi_ao.pdf#page=7"
      ],
      [
        "2 DATE 16 DEC 1892\n2 PLAC Merijarvi, Oulun lääni, Suomi",
        "2 DATE BET 15 DEC 1892 AND 16 DEC 1892\n2 PLAC Merijarvi, Oulun lääni, Suomi\n2 NOTE Archived date 16 Dec; probate index gives 15 Dec. Original death register needed.\n2 SOUR Ilpo Kojola, Merijärvi probate inventory index\n3 PAGE Salo Ecll:10 no. 354, pp. 360–361; inventory 15 Mar 1893; https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_merijarvi_ao.pdf#page=7"
      ]
    ]
  },
  {
    "id": "I40538616994",
    "changes": [
      [
        "2 DATE 28 March 1846\n2 PLAC Merijärvi, Finlande",
        "2 DATE 28 MAR 1846\n2 PLAC Merijärvi, Finlande\n2 NOTE The original burial register gives 28 March, as in the archive; the probate index reports April without day.\n2 SOUR @S_LAA_MERIJARVI_VITAL_1841_1867@\n3 PAGE Right page, March 1846: Lisa Henriksdotter Kauppila, churchwarden Philip Kauppila’s wife; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1841-1867_ik337/92.htm\n2 SOUR Ilpo Kojola, Merijärvi probate inventory index\n3 PAGE Salo Ecll:6 no. 227; inventory 14 Jan 1847; https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_merijarvi_ao.pdf#page=7"
      ]
    ]
  },
  {
    "id": "F2445",
    "changes": [
      [
        "2 DATE 7 March 1838\n2 PLAC Merijärvi, Oulu, Finland",
        "2 DATE 7 MAR 1848\n2 PLAC Merijärvi, Oulu, Finland\n2 NOTE Original marriage entry gives 1848, not 1838. Groom is identified as widower and bride as Brita Johansdotter Eilola. Keep the established first-family and second-family relationships.\n2 SOUR @S_LAA_MERIJARVI_VITAL_1841_1867@\n3 PAGE Left page, March 1848, widower Philip Johansson Kauppila and Brita Johansdotter Eilola; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1841-1867_ik337/107.htm\n2 SOUR Ilpo Kojola, Merijärvi probate inventory index\n3 PAGE Context of first spouse’s 1847 probate; https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_merijarvi_ao.pdf#page=7"
      ]
    ]
  },
  {
    "id": "I40538614994",
    "changes": [
      [
        "2 DATE 10 MAY 1897\n2 PLAC Merijarvi, Oulu, Finland",
        "2 DATE 10 MAY 1897\n2 PLAC Merijarvi, Oulu, Finland\n2 SOUR Ilpo Kojola, Merijärvi probate inventory index\n3 PAGE Salo Ecll:10 no. 1268 p. 1271; inventory 2 Jul 1897; wife Maria Liisa Johansdotter and son Väinö Johan; https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_merijarvi_ao.pdf#page=8"
      ]
    ]
  },
  {
    "id": "I40538614995",
    "changes": [
      [
        "2 DATE 26 Feb 1914\n2 PLAC Negaunee, Marquette, Michigan, USA",
        "2 DATE 26 Feb 1914\n2 PLAC Negaunee, Marquette, Michigan, USA\n2 SOUR Ilpo Kojola, Merijärvi probate inventory index\n3 PAGE Salo Ecll:12 no. 645; inventory 18 May 1914; names mother Maria Johansdotter Kauppila; https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_merijarvi_ao.pdf#page=8\n2 NOTE Finnish probate locality is Merijärvi, not necessarily place of death; Michigan death certificate citation retained. Both birth dates and birthplaces remain unresolved."
      ]
    ]
  },
  {"id": "I40538615166", "changes": [["\n1 NAME Tony (Antonio) Matteo /Bucco/\n2 GIVN Tony (Antonio) Matteo\n2 SURN Bucco\n2 SOUR @S_427827979@\n3 _APID 1,2469::445268225\n2 SOUR @S_440124999@\n3 PAGE Year: 1920; Census Place: Michigamme, Marquette, Michigan; Roll: T625_784; Page: 1A; Enumeration District: 240; Image: 905\n3 _APID 1,6061::40509676\n2 SOUR @S_438005793@\n3 PAGE Year: 1930; Census Place: Ishpeming, Marquette, Michigan; Roll: 1010; Page: 1A; Enumeration District: 0016; Image: 292.0; FHL microfilm: 2340745\n3 _APID 1,6224::11018487\n2 SOUR @S_440124796@\n3 PAGE Registration State: Michigan; Registration County: Marquette; Roll: 1675813; Draft Board: 2\n3 _APID 1,6482::17721566\n2 SOUR @S_435257547@\n3 PAGE Publication Date: 19/ Nov/ 2006; Publication Place: Marquette, Michigan, USA; URL: http://www.miningjournal.net/stories/sections.asp?section=Obituaries&amp;page=3\n3 _APID 1,7545::156138414\n2 SOUR @S_435255807@\n3 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n3 _APID 1,7602::65767041\n2 SOUR @S_438005688@\n3 PAGE Year: 1910; Census Place: Michigamme, Marquette, Michigan; Roll: T624_662; Page: 7A; Enumeration District: 0195; FHL microfilm: 1374675\n3 _APID 1,7884::12363605\n2 SOUR @S_440124848@\n3 _APID 1,9093::1051776402\n2 SOUR @S_427827484@\n3 _APID 1,9093::1051912541\n3 _APID 1,9093::1354723707\n2 SOUR @S_427827991@\n3 _APID 1,60525::146198227\n2 SOUR @S_435225273@\n3 _APID 1,60872::1972938\n2 SOUR @S_427828968@\n3 _APID 1,60901::5060782\n2 SOUR @S_435479443@\n3 _APID 1,60901::643328172", "\n1 NAME Tony (Antonio) Matteo /Bucco/\n2 GIVN Tony (Antonio) Matteo\n2 SURN Bucco\n2 SOUR @S_427827979@\n3 _APID 1,2469::445268225\n2 SOUR @S_440124999@\n3 PAGE Year: 1920; Census Place: Michigamme, Marquette, Michigan; Roll: T625_784; Page: 1A; Enumeration District: 240; Image: 905\n3 _APID 1,6061::40509676\n2 SOUR @S_438005793@\n3 PAGE Year: 1930; Census Place: Ishpeming, Marquette, Michigan; Roll: 1010; Page: 1A; Enumeration District: 0016; Image: 292.0; FHL microfilm: 2340745\n3 _APID 1,6224::11018487\n2 SOUR @S_440124796@\n3 PAGE Registration State: Michigan; Registration County: Marquette; Roll: 1675813; Draft Board: 2\n3 _APID 1,6482::17721566\n2 SOUR @S_435257547@\n3 PAGE Publication Date: 19/ Nov/ 2006; Publication Place: Marquette, Michigan, USA; URL: http://www.miningjournal.net/stories/sections.asp?section=Obituaries&amp;page=3\n3 _APID 1,7545::156138414\n2 SOUR @S_438005688@\n3 PAGE Year: 1910; Census Place: Michigamme, Marquette, Michigan; Roll: T624_662; Page: 7A; Enumeration District: 0195; FHL microfilm: 1374675\n3 _APID 1,7884::12363605\n2 SOUR @S_440124848@\n3 _APID 1,9093::1051776402\n2 SOUR @S_427827484@\n3 _APID 1,9093::1051912541\n3 _APID 1,9093::1354723707\n2 SOUR @S_427827991@\n3 _APID 1,60525::146198227\n2 SOUR @S_435225273@\n3 _APID 1,60872::1972938\n2 SOUR @S_427828968@\n3 _APID 1,60901::5060782\n2 SOUR @S_435479443@\n3 _APID 1,60901::643328172\n2 NOTE The attached 1900 Hoboken census was misattributed; see the record comparison note."], ["\n1 BIRT\n2 DATE 27 JAN 1882\n2 PLAC Andreis, Pordenone, Friuli-Venezia Giulia, Italy\n2 SOUR @S_440124999@\n3 PAGE Year: 1920; Census Place: Michigamme, Marquette, Michigan; Roll: T625_784; Page: 1A; Enumeration District: 240; Image: 905\n3 _APID 1,6061::40509676\n2 SOUR @S_438005793@\n3 PAGE Year: 1930; Census Place: Ishpeming, Marquette, Michigan; Roll: 1010; Page: 1A; Enumeration District: 0016; Image: 292.0; FHL microfilm: 2340745\n3 _APID 1,6224::11018487\n2 SOUR @S_440124796@\n3 PAGE Registration State: Michigan; Registration County: Marquette; Roll: 1675813; Draft Board: 2\n3 _APID 1,6482::17721566\n2 SOUR @S_435255807@\n3 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n3 _APID 1,7602::65767041\n2 SOUR @S_438005688@\n3 PAGE Year: 1910; Census Place: Michigamme, Marquette, Michigan; Roll: T624_662; Page: 7A; Enumeration District: 0195; FHL microfilm: 1374675\n3 _APID 1,7884::12363605\n2 SOUR @S_427827991@\n3 _APID 1,60525::146198227\n2 SOUR @S_435225273@\n3 _APID 1,60872::1972938\n2 SOUR @S_427828968@\n3 _APID 1,60901::5060782", "\n1 BIRT\n2 DATE 27 JAN 1882\n2 PLAC Andreis, Pordenone, Friuli-Venezia Giulia, Italy\n2 SOUR @S_440124999@\n3 PAGE Year: 1920; Census Place: Michigamme, Marquette, Michigan; Roll: T625_784; Page: 1A; Enumeration District: 240; Image: 905\n3 _APID 1,6061::40509676\n2 SOUR @S_438005793@\n3 PAGE Year: 1930; Census Place: Ishpeming, Marquette, Michigan; Roll: 1010; Page: 1A; Enumeration District: 0016; Image: 292.0; FHL microfilm: 2340745\n3 _APID 1,6224::11018487\n2 SOUR @S_440124796@\n3 PAGE Registration State: Michigan; Registration County: Marquette; Roll: 1675813; Draft Board: 2\n3 _APID 1,6482::17721566\n2 SOUR @S_438005688@\n3 PAGE Year: 1910; Census Place: Michigamme, Marquette, Michigan; Roll: T624_662; Page: 7A; Enumeration District: 0195; FHL microfilm: 1374675\n3 _APID 1,7884::12363605\n2 SOUR @S_427827991@\n3 _APID 1,60525::146198227\n2 SOUR @S_435225273@\n3 _APID 1,60872::1972938\n2 SOUR @S_427828968@\n3 _APID 1,60901::5060782\n2 NOTE The attached 1900 Hoboken census was misattributed; see the record comparison note."], ["\n1 EVEN\n2 TYPE Arrival\n2 DATE 1885\n2 SOUR @S_435255807@\n3 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n3 _APID 1,7602::65767041", "\n1 NOTE The 1885 immigration year attached to this person came from the unrelated Hoboken household; true arrival is not established by that entry."], ["\n1 RESI\n2 DATE 1900\n2 PLAC Hoboken Ward 3, Hudson, New Jersey, USA\n2 SOUR @S_435255807@\n3 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n3 _APID 1,7602::65767041\n2 NOTE Marital Status: Single; Relation to Head of House: Son", "\n1 NOTE Misattributed census removed from effective facts only. The 1900 U.S. census, Hoboken ward 3, Hudson County, New Jersey, ED 36, sheet 24A (p. 199A), line 48, is Anthony Bucco, born August 1883, son of Michael and Catherine Bucco. The attached 1885 arrival, 1900 residence and Ancestry reference 7602::65767041 refer to that household, not this person. Other evidence and the archival GEDCOM are unchanged. https://archive.org/download/12thcensusofpopu973unit/page/n400.jpg"], ["\n1 SOUR @S_435255807@\n2 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n2 _APID 1,7602::65767041", ""]]},
  {"id": "I40538615167", "changes": [["\n1 NAME Jean Baptiste /Bucco/\n2 GIVN Jean Baptiste\n2 SURN Bucco\n2 SOUR @S_435255807@\n3 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n3 _APID 1,7602::65767038", "\n1 NAME Jean Baptiste /Bucco/\n2 GIVN Jean Baptiste\n2 SURN Bucco\n2 NOTE The attached 1900 Hoboken census was misattributed; see the record comparison note."], ["\n1 BIRT\n2 DATE abt 1866\n2 PLAC Andreis, Pordenone, Friuli-Venezia Giulia, Italy\n2 SOUR @S1264433910@\n3 PAGE National Archives and Records Administration (NARA); Washington D.C.; Roll #: 2433; Volume #: Roll 2433 - Certificates: 373850-374349, 26 Feb 1924-28 Feb 1924\n3 _APID 1,1174::601140433\n2 SOUR @S_440194733@\n3 PAGE Year: 1908; Arrival: New York, New York; Microfilm Serial: T715, 1897-1957; Microfilm Roll: Roll 1124; Line: 10; Page Number: 21\n3 _APID 1,7488::4042111384\n2 SOUR @S_435255807@\n3 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n3 _APID 1,7602::65767038", "\n1 BIRT\n2 DATE abt 1866\n2 PLAC Andreis, Pordenone, Friuli-Venezia Giulia, Italy\n2 SOUR @S1264433910@\n3 PAGE National Archives and Records Administration (NARA); Washington D.C.; Roll #: 2433; Volume #: Roll 2433 - Certificates: 373850-374349, 26 Feb 1924-28 Feb 1924\n3 _APID 1,1174::601140433\n2 SOUR @S_440194733@\n3 PAGE Year: 1908; Arrival: New York, New York; Microfilm Serial: T715, 1897-1957; Microfilm Roll: Roll 1124; Line: 10; Page Number: 21\n3 _APID 1,7488::4042111384\n2 NOTE The attached 1900 Hoboken census was misattributed; see the record comparison note."], ["\n1 EVEN\n2 TYPE Arrival\n2 DATE 1885\n2 SOUR @S_435255807@\n3 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n3 _APID 1,7602::65767038", "\n1 NOTE The 1885 immigration year attached to this person came from the unrelated Hoboken household; true arrival is not established by that entry."], ["\n1 RESI\n2 DATE 1900\n2 PLAC Hoboken Ward 3, Hudson, New Jersey, USA\n2 SOUR @S_435255807@\n3 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n3 _APID 1,7602::65767038\n2 NOTE Marital Status: Married; Relation to Head of House: Head", "\n1 NOTE Misattributed census removed from effective facts only. The 1900 U.S. census, Hoboken ward 3, Hudson County, New Jersey, ED 36, sheet 24A (p. 199A), line 45, is Michael Bucco, head of the household that includes Anthony Bucco. The attached 1885 arrival, 1900 residence and Ancestry reference 7602::65767038 refer to that household, not this person. Other evidence and the archival GEDCOM are unchanged. https://archive.org/download/12thcensusofpopu973unit/page/n400.jpg"], ["\n1 SOUR @S_435255807@\n2 PAGE Year: 1900; Census Place: Hoboken Ward 3, Hudson, New Jersey; Roll: 973; Page: 24A; Enumeration District: 0036; FHL microfilm: 1240973\n2 _APID 1,7602::65767038", ""]]},
  {"id": "I40538615554", "changes": [["1 DEAT\n2 DATE 14 JUN 1866\n2 PLAC Finland", "1 DEAT\n2 DATE 14 JUN 1866\n2 PLAC Finland\n2 SOUR @S_LAA_SIIKAJOKI_PROBATE_1866_448@\n3 PAGE Siikajoki EcII:9, manuscript p. 448, 23 July 1866; https://astia.narc.fi/uusiastia/viewer/?fileId=5410454938&aineistoId=1094424313"], ["1 DEAT\n2 DATE 14 Jun 1856\n2 PLAC Finland", "1 NOTE The archive also repeats 14 June 1856 three times as a death date. Those entries are inconsistent with the July 1866 estate inventory, which identifies this recently deceased man, his widow Greeta and their children including five-year-old Sakari. The 1866 year is verified; the exact June day is still subject to comparison with the burial register."]]},
  {"id": "I40538615796", "changes": [["1 BIRT\n2 DATE 23 APR 1807\n2 PLAC Merijarvi, Oulu, Finland", "1 BIRT\n2 DATE 23 APR 1807\n2 PLAC Merijarvi, Oulu, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE April 1807, p. 61 scan, right page: born 23 April, baptized 25 April, parents Johan Philipsson Kauppila and Anna Ericsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/61.htm"], ["Transcription gives 22 Apr 1807; retain archived 23 Apr pending birth-register comparison.", "The original birth register confirms 23 Apr 1807 and his parents; 22 Apr is a transcription error. https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/61.htm"]]},
  {"id": "I40538615594", "changes": [["1 DEAT\n2 DATE 10 APR 1816\n2 PLAC Merijärvi, Finland", "1 DEAT\n2 DATE 10 APR 1816\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE April 1816, scan 174, left page; died 10 April, buried 21 April; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/174.htm"], ["\n1 NOTE Removed misattributed Swedish death and burial:", "\n1 BURI\n2 DATE 21 APR 1816\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE April 1816, scan 174, left page; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/174.htm\n1 NOTE Removed misattributed Swedish death and burial:"]]},
  {"id": "I40538616876", "changes": [["1 DEAT\n2 DATE 11 MAR 1809\n2 PLAC Merijarvi, Oulu, Finland", "1 DEAT\n2 DATE 1800\n2 PLAC Merijarvi, Oulu, Finland\n2 NOTE The household register gives 1800 in Lars's death column; the month is unclear in this scan. The archived 11 March 1809 is his widow Lisa's date on the later household page, not his.\n2 SOUR @S_LAA_MERIJARVI_TAKALO_1788_1810_P39@\n3 PAGE Manuscript p. 39, first spread, Lars Olofsson's death column; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/123.htm\n2 SOUR @S_LAA_MERIJARVI_TAKALO_1788_1810_P39@\n3 PAGE Manuscript p. 39, later spread, widow Lisa's separate death; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/210.htm"]]},
  {"id": "I40538615791", "changes": [["2 DATE 17 Feb 1851\n2 PLAC Merijarvi, Oulu, Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::12099620\n1 BIRT\n2 DATE 23 FEB 1851\n2 PLAC Merijarvi, Oulu, Finland", "2 DATE 17 FEB 1851\n2 PLAC Merijarvi, Oulu, Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::12099620\n2 SOUR @S_LAA_MERIJARVI_VITAL_1841_1867@\n3 PAGE Left page, February 1851, daughter Elisabeth of Philip Kauppila and Anna Brita; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1841-1867_ik337/28.htm\n2 NOTE The archived duplicate birth entries for 23 February repeat the baptism date."], ["2 DATE 23 Feb 1851\n2 PLAC Merijarvi,Oulu,Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::12099620", "2 DATE 23 FEB 1851\n2 PLAC Merijarvi,Oulu,Finland\n2 SOUR @S_436247514@\n3 _APID 1,9863::12099620\n2 SOUR @S_LAA_MERIJARVI_VITAL_1841_1867@\n3 PAGE Left page, February 1851, baptism column; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1841-1867_ik337/28.htm"]]},
  {"id": "I40538615803", "changes": [["2 DATE 4 MAR 1886\n2 PLAC Merijarvi, Oulu, Finland", "2 DATE 4 MAR 1866\n2 PLAC Merijarvi, Oulu, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1841_1867@\n3 PAGE Left page, March 1866, Ida, daughter of Philip Kauppila and wife Anna, born 4 and baptized 11 March; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1841-1867_ik337/85.htm\n2 SOUR @S_438005688@\n3 PAGE 1910 U.S. census, Alger County, Rock River, ED 8, sheet 1A, line 22: wife Ida, age 44, born Finland; https://archive.org/download/13thcensus1910po634unit/page/n285.jpg"], ["1 BIRT\n2 DATE 3 March 1866\n2 PLAC Finland\n1 BIRT\n2 DATE 3 Mar 1866\n2 PLAC Finland", "1 BAPM\n2 DATE 11 MAR 1866\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1841_1867@\n3 PAGE Left page, March 1866, Ida’s baptism column; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1841-1867_ik337/85.htm\n1 NOTE The archive records 4 March 1886 and twice records 3 March 1866. The original birth register gives 4 March 1866. The 1910 census reports age 44, a 23-year first marriage to Matt and arrival in 1897, supporting 1866, not 1886. Parents and descendants unchanged."], ["1 EVEN\n2 TYPE Arrival\n2 DATE 1990\n2 SOUR @S_427828011@", "1 NOTE Archived 1990 arrival attributed to the 1930 census is impossible; retain the original citation as provenance, not an arrival fact. The original 1910 census reports 1897.\n2 SOUR @S_427828011@"]]},
  {"id": "I40538615865", "changes": [["1 FAMS @F124@", "1 FAMC @F_LAA_SUSANNA_KIVINIEMI_MATTI@\n1 FAMS @F124@"], ["1 BIRT\n2 DATE 17 MAR 1861\n2 PLAC Finland", "1 NAME Matti Kristian /Kiviniemi/\n2 GIVN Matti Kristian\n2 SURN Kiviniemi\n2 SOUR @S_LAA_KEMI_BAPTISMS_1853_1877@\n3 PAGE Manuscript p. 172, March 1861: Matts Christian, son of Susanna Mattsdotter Kiviniemi; named mother only; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/syntyneet_1853-1877_msrk_ik275/94.htm\n1 BIRT\n2 DATE 17 MAR 1861\n2 PLAC Kemi, Finland\n2 SOUR @S_LAA_KEMI_BAPTISMS_1853_1877@\n3 PAGE Manuscript p. 172, March 1861: Matts Christian, son of Susanna Mattsdotter Kiviniemi; named mother only; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/syntyneet_1853-1877_msrk_ik275/94.htm\n2 SOUR @S_LAA_KEMI_HOUSEHOLD_1855_1864_P286@\n3 PAGE Manuscript p. 286, bottom: Susanna Kiviniemi, Matts Christian Susannasson and Johan Adolf Susannasson; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/rippikirja_1855-1864_msrk_mko12-25/252.htm"], ["1 EVEN\n2 TYPE Arrival\n2 DATE 1889", "1 BAPM\n2 DATE 19 MAR 1861\n2 PLAC Kemi, Finland\n2 SOUR @S_LAA_KEMI_BAPTISMS_1853_1877@\n3 PAGE Manuscript p. 172, March 1861: Matts Christian, son of Susanna Mattsdotter Kiviniemi; named mother only; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/syntyneet_1853-1877_msrk_ik275/94.htm\n1 NOTE The Kemi name Matts Christian (Finnish Matti Kristian), exact birth date, and migration research align with the Michigan Matt Kivinami. The published cross-reference matches both exact dates and wife Ida Haro, and points to an April 1895 Kemi-to-Merijärvi move that has not been inspected in the original. Keep the American aliases and do not assume an exact marriage or immigration year.\n2 SOUR Published Kiviniemi family research\n3 PAGE https://magetsu.kapsi.fi/PHP/Sukuverkko/search_individual.php?individualcard=I383 and https://magetsu.kapsi.fi/Sukututkimus/dat1040.htm\n1 EVEN\n2 TYPE Arrival\n2 DATE 1889"]]},
];
const approvedNewRecords = [
  "0 @S_LAA_US_CENSUS_1910_FLUSHING_11A@ SOUR\n1 TITL United States 1910 census, Belmont County, Ohio, Flushing Township, ED 3, sheet 11A\n1 NOTE NARA T624 roll 1156, original population schedule; https://archive.org/download/13thcensus1910po1156unit/page/n600.jpg",
  "0 @S_LAA_PARIKKALA_MARRIAGES_1841_1870_57@ SOUR\n1 TITL Parikkala parish marriage register 1841–1870, scan 57\n1 NOTE Finnish Family History Association public register scans; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/vihityt_1841-1870_tk2125/57.htm",
  "0 @S_LAA_PARIKKALA_DEATHS_1838_1872_139@ SOUR\n1 TITL Parikkala parish death register 1838–1872, scan 139\n1 NOTE Finnish Family History Association public register scans; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/kuolleet_1838-1872_mko1-6/139.htm",
  "0 @S_LAA_PARIKKALA_DEATHS_1873_1879_3@ SOUR\n1 TITL Parikkala parish death register 1873–1879, p. 3\n1 NOTE Finnish Family History Association public register scans; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/kuolleet_1873-1879_mko7-8/3.htm",
  "0 @S_LAA_PARIKKALA_BIRTHS_1858_1872_137@ SOUR\n1 TITL Parikkala parish birth and baptism register 1858–1872, scan 137\n1 NOTE Finnish Family History Association public images, Mko 1–8; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/syntyneet_1858-1872_mko1-8/137.htm",
  "0 @S_LAA_PARIKKALA_CHILDREN_1865_1880_1040@ SOUR\n1 TITL Parikkala parish children’s register 1865–1880, p. 1040\n1 NOTE Finnish Family History Association public images, Mko 17–36; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/lastenkirja_1865-1880_mko17-36/525.htm",
  "0 @I_LAA_MARIA_MATILDA_PAJARI_18661028@ INDI\n1 NAME Maria Matilda /Pajari/\n1 SEX F\n1 FAMC @F370@\n1 BIRT\n2 DATE 28 OCT 1866\n2 PLAC Tyrjä, Parikkala, Finland\n2 SOUR @S_LAA_PARIKKALA_BIRTHS_1858_1872_137@\n3 PAGE October 1866, Tyrjä no. 26: Maria Matilda, daughter of Matti Pajari and Anna Sikiö, born 28 October and baptized 2 December; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/syntyneet_1858-1872_mko1-8/137.htm\n1 BAPM\n2 DATE 2 DEC 1866\n2 PLAC Parikkala, Finland\n2 SOUR @S_LAA_PARIKKALA_BIRTHS_1858_1872_137@\n3 PAGE October 1866, Tyrjä no. 26: Maria Matilda, daughter of Matti Pajari and Anna Sikiö, born 28 October and baptized 2 December; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/syntyneet_1858-1872_mko1-8/137.htm\n2 SOUR @S_436247514@\n3 _APID 1,9863::1217029\n1 DEAT\n2 DATE 1867\n2 SOUR @S_LAA_PARIKKALA_CHILDREN_1865_1880_1040@\n3 PAGE p. 1040, Tyrjä no. 26 B, Maria Matilda in same named household, born 28 October 1866 and recorded deceased in 1867; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/parikkala/lastenkirja_1865-1880_mko17-36/525.htm",
  "0 @S_LAA_PERHO_COMMUNION_1857_1867_112@ SOUR\n1 TITL Perho parish communion register 1857–1867, folio 112\n1 NOTE Finnish Family History Association, parish scans from UK 530, Humalalampi no. 24; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/perho/rippikirja_1857-1867_uk530/229.htm",
  "0 @I_LAA_MATTS_ERIKSSON_MERILAINEN_1834@ INDI\n1 NAME Matts Eriksson /Meriläinen/\n1 SEX M\n1 FAMS @F_LAA_MATTS_MERILAINEN_KAISA_HUMALALAMPI@\n1 BIRT\n2 DATE 1834\n2 PLAC Perho, Finland\n2 SOUR @S_LAA_PERHO_COMMUNION_1857_1867_112@\n3 PAGE folio 112, Humalalampi no. 24, Matts Eriksson Meriläinen and wife Kaisa Abrahamsdotter, followed by sons Erik and Ismael (twins born 27 April 1862) and Apram (born 8 August 1866); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/perho/rippikirja_1857-1867_uk530/229.htm",
  "0 @I_LAA_KAISA_ABRAHAMSDOTTER_HUMALALAMPI_1834@ INDI\n1 NAME Kaisa Abrahamsdotter /Humalalampi/\n1 SEX F\n1 FAMS @F_LAA_MATTS_MERILAINEN_KAISA_HUMALALAMPI@\n1 BIRT\n2 DATE 1834\n2 PLAC Perho, Finland\n2 SOUR @S_LAA_PERHO_COMMUNION_1857_1867_112@\n3 PAGE folio 112, Humalalampi no. 24, Matts Eriksson Meriläinen and wife Kaisa Abrahamsdotter, followed by sons Erik and Ismael (twins born 27 April 1862) and Apram (born 8 August 1866); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/perho/rippikirja_1857-1867_uk530/229.htm",
  "0 @I_LAA_ISMAEL_MATTSSON_MERILAINEN_18620427@ INDI\n1 NAME Ismael Mattsson /Meriläinen/\n1 SEX M\n1 FAMC @F_LAA_MATTS_MERILAINEN_KAISA_HUMALALAMPI@\n1 BIRT\n2 DATE 27 APR 1862\n2 PLAC Humalalampi, Perho, Finland\n2 SOUR @S_LAA_PERHO_COMMUNION_1857_1867_112@\n3 PAGE folio 112, Humalalampi no. 24, Matts Eriksson Meriläinen and wife Kaisa Abrahamsdotter, followed by sons Erik and Ismael (twins born 27 April 1862) and Apram (born 8 August 1866); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/perho/rippikirja_1857-1867_uk530/229.htm",
  "0 @F_LAA_MATTS_MERILAINEN_KAISA_HUMALALAMPI@ FAM\n1 HUSB @I_LAA_MATTS_ERIKSSON_MERILAINEN_1834@\n1 WIFE @I_LAA_KAISA_ABRAHAMSDOTTER_HUMALALAMPI_1834@\n1 CHIL @I352467708202@\n1 CHIL @I_LAA_ISMAEL_MATTSSON_MERILAINEN_18620427@\n1 CHIL @I352467708201@\n1 SOUR @S_LAA_PERHO_COMMUNION_1857_1867_112@\n2 PAGE folio 112, Humalalampi no. 24, Matts Eriksson Meriläinen and wife Kaisa Abrahamsdotter, followed by sons Erik and Ismael (twins born 27 April 1862) and Apram (born 8 August 1866); https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/perho/rippikirja_1857-1867_uk530/229.htm",
  "0 @S_LAA_OULAINEN_VITAL_1764_1793@ SOUR\n1 TITL Oulainen Lutheran parish births, marriages and burials, 1764–1793\n1 AUTH Oulainen parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_OULAINEN_VITAL_1794_1841@ SOUR\n1 TITL Oulainen Lutheran parish births, marriages and burials, 1794–1841\n1 AUTH Oulainen parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_OULAINEN_TAKALO_1848_1854@ SOUR\n1 TITL Oulainen Lutheran parish communion register, 1848–1854, Takalo Kastari\n1 AUTH Oulainen parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_LUCAS_HENRIKSSON_KASTARI_17740203@ INDI\n1 NAME Lucas Henriksson /Kastari/\n1 SEX M\n1 FAMC @F_LAA_HENRIK_KASTARI_MARIA_KALAPUDAS@\n1 FAMS @F_LAA_LUCAS_KASTARI_ELISABET_KALAPUDAS@\n1 BIRT\n2 DATE 3 FEB 1774\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n3 PAGE Scan 57, right foot, Lucas born 3 February; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/57.htm\n2 SOUR @S_LAA_OULAINEN_TAKALO_1848_1854@\n3 PAGE Household p. 11, farmer Lucas Henriksson with matching date; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1848-1854_mko81-89/11.htm\n1 BAPM\n2 DATE 4 FEB 1774\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n3 PAGE Scan 57, right foot; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/57.htm\n1 DEAT\n2 DATE 5 AUG 1854\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 107, manuscript p. 203, August: former farmer Lucas Henriksson Takalo-Kastari, 80 years 6 months 2 days; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/107.htm",
  "0 @I_LAA_ELISABET_JORANSDOTTER_KALAPUDAS_17770723@ INDI\n1 NAME Elisabet Jöransdotter /Kalapudas/\n1 NAME Lisa Jöransdotter /Kastari/\n1 SEX F\n1 FAMC @F_LAA_JORAN_KALAPUDAS_MARGARETA_WAICKO@\n1 FAMS @F_LAA_LUCAS_KASTARI_ELISABET_KALAPUDAS@\n1 BIRT\n2 DATE 23 JUL 1777\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n3 PAGE Scan 78, right page: Elisabet, daughter of Jöran Jöransson Kalapudas and Margareta; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/78.htm\n2 SOUR @S_LAA_OULAINEN_TAKALO_1848_1854@\n3 PAGE Household p. 11, wife Lisa Jöransdotter with matching date; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1848-1854_mko81-89/11.htm\n1 BAPM\n2 DATE 26 JUL 1777\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n3 PAGE Scan 78, right page; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/78.htm\n1 DEAT\n2 DATE 15 FEB 1853\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 105, manuscript p. 199, February: wife Lisa Jöransdotter of Takalo-Kastari; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/105.htm",
  "0 @F_LAA_LUCAS_KASTARI_ELISABET_KALAPUDAS@ FAM\n1 HUSB @I_LAA_LUCAS_HENRIKSSON_KASTARI_17740203@\n1 WIFE @I_LAA_ELISABET_JORANSDOTTER_KALAPUDAS_17770723@\n1 CHIL @I_LAA_LUKAS_LUKASSON_KASTARI_1818@\n1 SOUR @S_LAA_OULAINEN_VITAL_1794_1841@\n2 PAGE Scan 116, left, May 1818: Lukas son of Lucas Henriksson Kastari and wife Lisa Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1794-1841_ik341/116.htm\n1 SOUR @S_LAA_OULAINEN_TAKALO_1848_1854@\n2 PAGE Takalo Kastari pp. 11–12, parents on p. 11 and their son Lukas with wife Maria on continuation p. 12; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1848-1854_mko81-89/11.htm ; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1848-1854_mko81-89/12.htm",
  "0 @S_LAA_OULAINEN_KASTARI_1783_1789@ SOUR\n1 TITL Oulainen Lutheran parish communion register, 1783–1789, folio 13\n1 AUTH Lutheran parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_HENRIK_LUCASSON_KASTARI_1737@ INDI\n1 NAME Henrik Lucasson /Kastari/\n1 SEX M\n1 FAMC @F_LAA_LUCAS_KASTARI_SUSANNA_SIGFRIDSDOTTER@\n1 FAMS @F_LAA_HENRIK_KASTARI_MARIA_KALAPUDAS@\n1 BIRT\n2 DATE 9 AUG 1737\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n3 PAGE p. 81, born 9 August and baptized 14 August 1737, son of Lucas Kastari and his wife Susanna Sigfridsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/45.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_1783_1789@\n3 PAGE Folio 13, Petäjäskoski Kastari household; Henrik and wife Maria of Kalapudas, and Lucas Henriksson born 3 Feb 1774; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1783-1789_mko17-22/15.htm\n1 BAPM\n2 DATE 14 AUG 1737\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n3 PAGE p. 81, born 9 August and baptized 14 August 1737, son of Lucas Kastari and his wife Susanna Sigfridsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/45.htm\n1 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n2 PAGE Scan 57, right foot, 3 February 1774: Lucas, son of Henrik Lucasson Kastari and wife Maria Johansdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/57.htm",
  "0 @I_LAA_LUCAS_KASTARI_HENRIK_FATHER@ INDI\n1 NAME Lucas /Kastari/\n1 SEX M\n1 FAMS @F_LAA_LUCAS_KASTARI_SUSANNA_SIGFRIDSDOTTER@\n1 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n2 PAGE p. 81, born 9 August and baptized 14 August 1737, son of Lucas Kastari and his wife Susanna Sigfridsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/45.htm\n1 SOUR Oulainen parish communion register 1723–1742\n2 PAGE pp. 540–541, Petäjäskoski, Lucas Kastari and his wife Susanna; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1723-1742_ik341/22.htm\n1 SOUR Oulainen parish communion register 1771–1776\n2 PAGE folio 15, mother Susanna and brothers Matts and Henrik Lucasson; Henrik born 9 August 1737; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1771-1776_mko9-12/16.htm",
  "0 @I_LAA_SUSANNA_SIGFRIDSDOTTER_KASTARI_1693@ INDI\n1 NAME Susanna Sigfridsdotter\n1 SEX F\n1 FAMS @F_LAA_LUCAS_KASTARI_SUSANNA_SIGFRIDSDOTTER@\n1 BIRT\n2 DATE 1693\n2 SOUR Oulainen parish communion register 1771–1776\n3 PAGE folio 15, mother Susanna Sigfridsdotter, born 1693; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1771-1776_mko9-12/16.htm\n1 DEAT\n2 DATE 2 FEB 1773\n2 SOUR Oulainen parish communion register 1771–1776\n3 PAGE folio 15, Obiit column, 2 February 1773; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1771-1776_mko9-12/16.htm\n1 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n2 PAGE p. 81, born 9 August and baptized 14 August 1737, son of Lucas Kastari and his wife Susanna Sigfridsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/45.htm\n1 SOUR Oulainen parish communion register 1723–1742\n2 PAGE pp. 540–541, Petäjäskoski, Lucas Kastari and his wife Susanna; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1723-1742_ik341/22.htm\n1 SOUR Oulainen parish communion register 1771–1776\n2 PAGE folio 15, mother Susanna and brothers Matts and Henrik Lucasson; Henrik born 9 August 1737; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1771-1776_mko9-12/16.htm",
  "0 @F_LAA_LUCAS_KASTARI_SUSANNA_SIGFRIDSDOTTER@ FAM\n1 HUSB @I_LAA_LUCAS_KASTARI_HENRIK_FATHER@\n1 WIFE @I_LAA_SUSANNA_SIGFRIDSDOTTER_KASTARI_1693@\n1 CHIL @I_LAA_HENRIK_LUCASSON_KASTARI_1737@\n1 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n2 PAGE p. 81, born 9 August and baptized 14 August 1737, son of Lucas Kastari and his wife Susanna Sigfridsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/45.htm\n1 SOUR Oulainen parish communion register 1723–1742\n2 PAGE pp. 540–541, Petäjäskoski, Lucas Kastari and his wife Susanna; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1723-1742_ik341/22.htm\n1 SOUR Oulainen parish communion register 1771–1776\n2 PAGE folio 15, mother Susanna and brothers Matts and Henrik Lucasson; Henrik born 9 August 1737; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1771-1776_mko9-12/16.htm",
  "0 @I_LAA_MARIA_JOHANSDOTTER_KALAPUDAS_1737@ INDI\n1 NAME Maria Johansdotter /Kalapudas/\n1 SEX F\n1 FAMC @F_LAA_JOHAN_KALAPUDAS_MARIA_JORANSDOTTER@\n1 FAMS @F_LAA_HENRIK_KASTARI_MARIA_KALAPUDAS@\n1 BIRT\n2 DATE 1 APR 1737\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n3 PAGE p. 79, Maria daughter of Johan Calapudas and Maria Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/44.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_1783_1789@\n3 PAGE Folio 13, Petäjäskoski Kastari household; Henrik and wife Maria of Kalapudas, and Lucas Henriksson born 3 Feb 1774; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1783-1789_mko17-22/15.htm\n1 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n2 PAGE Scan 57, right foot, 3 February 1774: Lucas, son of Henrik Lucasson Kastari and wife Maria Johansdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/57.htm",
  "0 @F_LAA_HENRIK_KASTARI_MARIA_KALAPUDAS@ FAM\n1 HUSB @I_LAA_HENRIK_LUCASSON_KASTARI_1737@\n1 WIFE @I_LAA_MARIA_JOHANSDOTTER_KALAPUDAS_1737@\n1 CHIL @I_LAA_LUCAS_HENRIKSSON_KASTARI_17740203@\n1 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n2 PAGE Scan 57, right foot, 3 February 1774: Lucas, son of Henrik Lucasson Kastari and wife Maria Johansdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/57.htm\n1 SOUR @S_LAA_OULAINEN_KASTARI_1783_1789@\n2 PAGE Folio 13, Petäjäskoski Kastari household; Henrik and wife Maria of Kalapudas, and Lucas Henriksson born 3 Feb 1774; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1783-1789_mko17-22/15.htm",
  "0 @S_LAA_MERIJARVI_KALAPUDAS_1781_1787@ SOUR\n1 TITL Merijärvi Lutheran parish communion register, 1781–1787, folio 56\n1 AUTH Lutheran parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_JORAN_JORANSSON_KALAPUDAS_1729@ INDI\n1 NAME Jöran Jöransson /Kalapudas/\n1 SEX M\n1 FAMS @F_LAA_JORAN_KALAPUDAS_MARGARETA_WAICKO@\n1 BIRT\n2 DATE 1729\n2 SOUR @S_LAA_MERIJARVI_KALAPUDAS_1781_1787@\n3 PAGE Folio 56, Petäjäskoski Mäki-Kalapudas household; Jöran and wife Margareta from Waicko, and Lisa Jöransdotter born 23 Jul 1777; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1781-1787_ik335/64.htm\n1 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n2 PAGE Scan 78, right page, 23 July 1777: Elisabet, daughter of Jöran Jöransson Kalapudas and Margareta Simonsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/78.htm",
  "0 @I_LAA_MARGARETA_SIMONSDOTTER_WAICKO_1739@ INDI\n1 NAME Margareta Simonsdotter /Waicko/\n1 SEX F\n1 FAMS @F_LAA_JORAN_KALAPUDAS_MARGARETA_WAICKO@\n1 BIRT\n2 DATE 1739\n2 SOUR @S_LAA_MERIJARVI_KALAPUDAS_1781_1787@\n3 PAGE Folio 56, Petäjäskoski Mäki-Kalapudas household; Jöran and wife Margareta from Waicko, and Lisa Jöransdotter born 23 Jul 1777; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1781-1787_ik335/64.htm\n1 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n2 PAGE Scan 78, right page, 23 July 1777: Elisabet, daughter of Jöran Jöransson Kalapudas and Margareta Simonsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/78.htm",
  "0 @F_LAA_JORAN_KALAPUDAS_MARGARETA_WAICKO@ FAM\n1 HUSB @I_LAA_JORAN_JORANSSON_KALAPUDAS_1729@\n1 WIFE @I_LAA_MARGARETA_SIMONSDOTTER_WAICKO_1739@\n1 CHIL @I_LAA_ELISABET_JORANSDOTTER_KALAPUDAS_17770723@\n1 SOUR @S_LAA_OULAINEN_VITAL_1764_1793@\n2 PAGE Scan 78, right page, 23 July 1777: Elisabet, daughter of Jöran Jöransson Kalapudas and Margareta Simonsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/78.htm\n1 SOUR @S_LAA_MERIJARVI_KALAPUDAS_1781_1787@\n2 PAGE Folio 56, Petäjäskoski Mäki-Kalapudas household; Jöran and wife Margareta from Waicko, and Lisa Jöransdotter born 23 Jul 1777; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1781-1787_ik335/64.htm",
  "0 @S_LAA_OULAINEN_VITAL_1719_1763@ SOUR\n1 TITL Oulainen Lutheran parish births, marriages and burials, 1719–1763\n1 AUTH Oulainen parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_JOHAN_KNUTSSON_KALAPUDAS_1699@ INDI\n1 NAME Johan Knutsson /Kalapudas/\n1 SEX M\n1 FAMS @F_LAA_JOHAN_KALAPUDAS_MARIA_JORANSDOTTER@\n1 BIRT\n2 DATE 1699\n2 SOUR Oulainen parish communion register, 1758–1763\n3 PAGE Folio 6, birth year; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1758-1763_mko1-4/6.htm\n1 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n2 PAGE Birth register p. 79, 1 Apr 1737: Maria, child of Johan Calapudas and his wife Maria Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/44.htm\n2 PAGE Birth register p. 141, 14 Jan 1750: Anna, child of Johan Cnutsson Calapudas and wife Maria Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/75.htm",
  "0 @I_LAA_MARIA_JORANSDOTTER_KALAPUDAS_1710@ INDI\n1 NAME Maria Jöransdotter //\n1 NAME Maria Jöransdotter /Kalapudas/\n1 SEX F\n1 FAMS @F_LAA_JOHAN_KALAPUDAS_MARIA_JORANSDOTTER@\n1 BIRT\n2 DATE 1710\n2 SOUR Oulainen parish communion register, 1758–1763\n3 PAGE Folio 6, birth year; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1758-1763_mko1-4/6.htm\n1 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n2 PAGE Birth register p. 79, 1 Apr 1737: Maria, child of Johan Calapudas and his wife Maria Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/44.htm\n2 PAGE Birth register p. 141, 14 Jan 1750: Anna, child of Johan Cnutsson Calapudas and wife Maria Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/75.htm",
  "0 @F_LAA_JOHAN_KALAPUDAS_MARIA_JORANSDOTTER@ FAM\n1 HUSB @I_LAA_JOHAN_KNUTSSON_KALAPUDAS_1699@\n1 WIFE @I_LAA_MARIA_JORANSDOTTER_KALAPUDAS_1710@\n1 CHIL @I_LAA_MARIA_JOHANSDOTTER_KALAPUDAS_1737@\n1 CHIL @I352477842760@\n1 SOUR @S_LAA_OULAINEN_VITAL_1719_1763@\n2 PAGE Birth register p. 79, 1 Apr 1737: Maria, child of Johan Calapudas and his wife Maria Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/44.htm\n2 PAGE Birth register p. 141, 14 Jan 1750: Anna, child of Johan Cnutsson Calapudas and wife Maria Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1719-1763_ik341/75.htm\n1 SOUR Oulainen parish communion register, 1758–1763\n2 PAGE Folio 6, Johan Cnutsson and wife Maria Jöransdotter; Maria born 1 Apr 1737 is annotated as marrying Henrik Castari, Anna born 14 Jan 1750; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1758-1763_mko1-4/6.htm",
  "0 @S_LAA_OULAINEN_VITAL_1842_1863@ SOUR\n1 TITL Oulainen Lutheran parish births, marriages and burials, 1842–1863, births section\n1 AUTH Oulainen parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_CAISA_LISA_LUKAS_KASTARI_1842@ INDI\n1 NAME Caisa Lisa Lukasdotter /Kastari/\n1 SEX F\n1 FAMC @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 BIRT\n2 DATE 3 NOV 1842\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 12, right, first entry, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/12.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210, Takalo Kastari household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm\n1 BAPM\n2 DATE 6 NOV 1842\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 12, right, first entry, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/12.htm",
  "0 @I_LAA_MARIA_LUKAS_KASTARI_1846@ INDI\n1 NAME Maria Lukasdotter /Kastari/\n1 SEX F\n1 FAMC @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 BIRT\n2 DATE 17 NOV 1846\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 35, right, first entry, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/35.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210, Takalo Kastari household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm",
  "0 @I_LAA_ANNA_GRETA_LUKAS_KASTARI_1848@ INDI\n1 NAME Anna Greta Lukasdotter /Kastari/\n1 SEX F\n1 FAMC @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 BIRT\n2 DATE 10 DEC 1848\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 47, left, December, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/47.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210, Takalo Kastari household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm\n1 BAPM\n2 DATE 17 DEC 1848\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 47, left, December, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/47.htm",
  "0 @I_LAA_JOHANNES_LUKAS_KASTARI_1851@ INDI\n1 NAME Johannes Lukasson /Kastari/\n1 SEX M\n1 FAMC @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 BIRT\n2 DATE 2 NOV 1851\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 67, right, first November entry, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/67.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210, Takalo Kastari household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm\n1 BAPM\n2 DATE 9 NOV 1851\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 67, right, first November entry, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/67.htm",
  "0 @I_LAA_HENRIK_LUKAS_KASTARI_1854@ INDI\n1 NAME Henrik Lukasson /Kastari/\n1 SEX M\n1 FAMC @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 BIRT\n2 DATE 6 JUN 1854\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 87, right, June, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/87.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210, Takalo Kastari household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm\n1 BAPM\n2 DATE 11 JUN 1854\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 87, right, June, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/87.htm",
  "0 @I_LAA_GUSTAF_LUKAS_KASTARI_1860@ INDI\n1 NAME Gustaf Lukasson /Kastari/\n1 SEX M\n1 FAMC @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 BIRT\n2 DATE 4 JUN 1860\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_BIRTHS_IC5@\n3 PAGE Scan 52, right, first June entry, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet_1855-1879_ik341-342/52.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210, Takalo Kastari household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm\n1 BAPM\n2 DATE 8 JUN 1860\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_BIRTHS_IC5@\n3 PAGE Scan 52, right, first June entry, child of Lukas Kastari and Maria; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet_1855-1879_ik341-342/52.htm",
  "0 @S_LAA_OULAINEN_BIRTHS_IC5@ SOUR\n1 TITL Oulainen Lutheran parish births and baptisms, 1855–1879\n1 AUTH Oulainen parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@ SOUR\n1 TITL Oulainen Lutheran parish communion register, 1855–1864, folio 210, Takalo Kastari\n1 AUTH Oulainen parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_LUKAS_LUKASSON_KASTARI_1818@ INDI\n1 NAME Lukas Lukasson /Kastari/\n1 SEX M\n1 FAMC @F_LAA_LUCAS_KASTARI_ELISABET_KALAPUDAS@\n1 FAMS @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 BIRT\n2 DATE 15 MAY 1818\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1794_1841@\n3 PAGE Scan 116, left, birth to Lucas Henriksson Kastari and Lisa Jöransdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1794-1841_ik341/116.htm\n2 SOUR @S_LAA_OULAINEN_TAKALO_1848_1854@\n3 PAGE Manuscript p. 12, same date, wife Maria and children; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1848-1854_mko81-89/12.htm\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210: Lukas and Maria with daughter Helena; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm\n1 BAPM\n2 DATE 18 MAY 1818\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1794_1841@\n3 PAGE Scan 116, left; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1794-1841_ik341/116.htm",
  "0 @I_LAA_MARIA_CHRISTERSSDOTTER_KASTARI_1818@ INDI\n1 NAME Maria Christersdotter //\n1 SEX F\n1 FAMS @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@\n1 BIRT\n2 DATE 23 AUG 1818\n2 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n3 PAGE Folio 210, wife Maria Christersdotter; also stated in the later Kastari household, folio 18; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm ; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1876-1881_mko133-141/18.htm",
  "0 @F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER@ FAM\n1 HUSB @I_LAA_LUKAS_LUKASSON_KASTARI_1818@\n1 WIFE @I_LAA_MARIA_CHRISTERSSDOTTER_KASTARI_1818@\n1 CHIL @I350048194825@\n1 CHIL @I_LAA_CAISA_LISA_LUKAS_KASTARI_1842@\n1 CHIL @I_LAA_MARIA_LUKAS_KASTARI_1846@\n1 CHIL @I_LAA_ANNA_GRETA_LUKAS_KASTARI_1848@\n1 CHIL @I_LAA_JOHANNES_LUKAS_KASTARI_1851@\n1 CHIL @I_LAA_HENRIK_LUKAS_KASTARI_1854@\n1 CHIL @I_LAA_GUSTAF_LUKAS_KASTARI_1860@\n1 SOUR @S_LAA_OULAINEN_KASTARI_HOUSEHOLD_1855_1864@\n2 PAGE Folio 210: farmer Lukas Lukasson, wife Maria Christersdotter, daughter Helena; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1855-1864_mko90-105/208.htm\n1 SOUR @S_LAA_OULAINEN_BIRTHS_IC5@\n2 PAGE Helena’s original 1857 birth gives both parents; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet_1855-1879_ik341-342/23.htm\n1 NOTE This documents Helena’s childhood household only. It does not establish Matti E. Kauppila’s biological father or modify his parentage.\n1 MARR\n2 DATE 7 APR 1842\n2 PLAC Oulainen, Finland\n2 SOUR @S_LAA_OULAINEN_VITAL_1842_1863@\n3 PAGE Scan 125, p. 239, entry 9, Lukas Lukasson Takalo-Kastari and Maria Christersdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1842-1863_ik341/125.htm",
  "0 @S_LAA_PAAVOLA_DEATHS_1872_1879@ SOUR\n1 TITL Paavola Lutheran parish death and burial register, 1872–1879\n1 AUTH Paavola parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_KELA_DECEASED_1939_1945@ SOUR\n1 TITL Kela deceased persons card index, series 63_3, 1939–1945\n1 AUTH National Archives of Finland; index supplied through Digihakemisto",
  "0 @I_LAA_NILS_ABRAHAM_MOLIIS_1765@ INDI\n1 NAME Nils Abraham /Moliis/\n1 SEX M\n1 FAMS @F_LAA_NILS_MOLIIS_LISA_JAMSEN@\n1 BIRT\n2 DATE 1765\n2 SOUR @S_LAA_YLIVIESKA_1800_1806_HEICKILA@\n3 PAGE Manuscript p. 105, Heickilä no. 52, adjunct Nils Abraham Moliis; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/ylivieska/rippikirja_1800-1806_mko32-37/56.htm",
  "0 @I_LAA_LISA_JAMSEN_1771@ INDI\n1 NAME Lisa /Jämsén/\n1 SEX F\n1 FAMS @F_LAA_NILS_MOLIIS_LISA_JAMSEN@\n1 BIRT\n2 DATE 1771\n2 SOUR @S_LAA_YLIVIESKA_1800_1806_HEICKILA@\n3 PAGE Manuscript p. 105, Heickilä no. 52, wife Lisa Jämsén; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/ylivieska/rippikirja_1800-1806_mko32-37/56.htm",
  "0 @F_LAA_NILS_MOLIIS_LISA_JAMSEN@ FAM\n1 HUSB @I_LAA_NILS_ABRAHAM_MOLIIS_1765@\n1 WIFE @I_LAA_LISA_JAMSEN_1771@\n1 CHIL @I_LAA_CARL_ABRAHAM_NILSSON_MOLIIS_17990418@\n1 SOUR @S_LAA_YLIVIESKA_1800_1806_HEICKILA@\n2 PAGE Manuscript p. 105, Heickilä no. 52, adjunct Nils Abraham Moliis, wife Lisa Jämsén and son Carl Abraham; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/ylivieska/rippikirja_1800-1806_mko32-37/56.htm",
  "0 @S_LAA_MERIJARVI_1818_1824_P35@ SOUR\n1 TITL Merijärvi Lutheran parish communion register, 1818–1824 section, p. 35, Ranta-Eilola\n1 AUTH Merijärvi parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_YLIVIESKA_1800_1806_HEICKILA@ SOUR\n1 TITL Ylivieska Lutheran parish communion register, 1800–1806, Heickilä chaplain’s household\n1 AUTH Ylivieska parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_CARL_ABRAHAM_NILSSON_MOLIIS_17990418@ INDI\n1 NAME Carl Abraham Nilsson /Moliis/\n1 SEX M\n1 FAMC @F_LAA_NILS_MOLIIS_LISA_JAMSEN@\n1 FAMS @F_LAA_CARL_MOLIIS_LISA_MIKKOLA@\n1 BIRT\n2 DATE 18 APR 1799\n2 PLAC Ylivieska, Finland\n2 SOUR @S_LAA_YLIVIESKA_1800_1806_HEICKILA@\n3 PAGE Heickilä household no. 52, left page: son Carl Abraham, 18 April 1799; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/ylivieska/rippikirja_1800-1806_mko32-37/56.htm\n2 NOTE Prefer the childhood household register. The later Merijärvi household gives 18 April 1800; its different year is not adopted.\n2 SOUR @S_LAA_MERIJARVI_1818_1824_P35@\n3 PAGE Manuscript p. 35, Carl Nilsson Moliis, birth entered as 1800; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/117.htm",
  "0 @F_LAA_CARL_MOLIIS_LISA_MIKKOLA@ FAM\n1 HUSB @I_LAA_CARL_ABRAHAM_NILSSON_MOLIIS_17990418@\n1 WIFE @I_LAA_LISA_THOMASDOTTER_MIKKOLA_17850522@\n1 MARR\n2 DATE 9 JUL 1817\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Right page, 1817, Carl Abraham Moliis and widow Lisa Thomasdotter Ranta-Eilola; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/154.htm\n1 SOUR @S_LAA_MERIJARVI_1818_1824_P35@\n2 PAGE Manuscript p. 35, Carl Nilsson Moliis and his wife Lisa Thomasdotter with her four daughters; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/117.htm\n1 NOTE The four daughters are listed as the wife's daughters and remain in Lisa's first family with their father Elias Henriksson. No child of this second marriage is established.",
  "0 @S_LAA_KEMI_BAPTISMS_1853_1877@ SOUR\n1 TITL Kemi Lutheran parish births and baptisms, 1853–1877\n1 AUTH Kemi parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_KEMI_HOUSEHOLD_1855_1864_P286@ SOUR\n1 TITL Kemi Lutheran parish communion register 1855–1864, p. 286, Kiviniemi household\n1 AUTH Kemi parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_SUSANNA_MATTSDOTTER_KIVINIEMI_1826@ INDI\n1 NAME Susanna Mattsdotter /Kiviniemi/\n1 SEX F\n1 FAMS @F_LAA_SUSANNA_KIVINIEMI_MATTI@\n1 FAMS @F_LAA_SUSANNA_KIVINIEMI_JOHAN@\n1 BIRT\n2 DATE 1 NOV 1826\n2 SOUR @S_LAA_KEMI_HOUSEHOLD_1855_1864_P286@\n3 PAGE Manuscript p. 286, bottom, and p. 50, line for Susanna Mattsdotter Kiviniemi: 1/11 1826; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/rippikirja_1855-1864_msrk_mko12-25/252.htm and https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/rippikirja_1855-1864_msrk_mko12-25/383.htm\n2 NOTE Date as recorded in the Kemi household book. A published tree reverses day and month and gives a conflicting paternal name; neither claim is adopted. A matching original baptism and her parents remain unverified.\n1 SOUR @S_LAA_KEMI_BAPTISMS_1853_1877@\n2 PAGE Named as mother in the original entries for both children; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/syntyneet_1853-1877_msrk_ik275/94.htm and https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/syntyneet_1853-1877_msrk_ik275/129.htm",
  "0 @I_LAA_JUHAN_ADOLF_KIVINIEMI_18640624@ INDI\n1 NAME Johan Adolf Susannasson /Kiviniemi/\n1 NAME Juho Aadolf /Kiviniemi/\n1 SEX M\n1 FAMC @F_LAA_SUSANNA_KIVINIEMI_JOHAN@\n1 BIRT\n2 DATE 24 JUN 1864\n2 PLAC Kemi, Finland\n2 SOUR @S_LAA_KEMI_BAPTISMS_1853_1877@\n3 PAGE Manuscript p. 244, June 1864: Johan Adolf, son of Susanna of Kiviniemi; the patronymic was corrected to Mattsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/syntyneet_1853-1877_msrk_ik275/129.htm\n2 SOUR @S_LAA_KEMI_HOUSEHOLD_1855_1864_P286@\n3 PAGE Manuscript p. 286, bottom: Susanna Kiviniemi, Matts Christian Susannasson and Johan Adolf Susannasson; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/rippikirja_1855-1864_msrk_mko12-25/252.htm\n1 BAPM\n2 DATE 3 JUL 1864\n2 PLAC Kemi, Finland\n2 SOUR @S_LAA_KEMI_BAPTISMS_1853_1877@\n3 PAGE Manuscript p. 244, June 1864: Johan Adolf, son of Susanna of Kiviniemi; the patronymic was corrected to Mattsdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/syntyneet_1853-1877_msrk_ik275/129.htm",
  "0 @F_LAA_SUSANNA_KIVINIEMI_MATTI@ FAM\n1 WIFE @I_LAA_SUSANNA_MATTSDOTTER_KIVINIEMI_1826@\n1 CHIL @I40538615865@\n1 SOUR @S_LAA_KEMI_HOUSEHOLD_1855_1864_P286@\n2 PAGE Mother and son on manuscript p. 286; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/rippikirja_1855-1864_msrk_mko12-25/252.htm\n1 NOTE The baptism register does not name a father.",
  "0 @F_LAA_SUSANNA_KIVINIEMI_JOHAN@ FAM\n1 WIFE @I_LAA_SUSANNA_MATTSDOTTER_KIVINIEMI_1826@\n1 CHIL @I_LAA_JUHAN_ADOLF_KIVINIEMI_18640624@\n1 SOUR @S_LAA_KEMI_HOUSEHOLD_1855_1864_P286@\n2 PAGE Mother and son on manuscript p. 286; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/kemi/rippikirja_1855-1864_msrk_mko12-25/252.htm\n1 NOTE The baptism register does not name a father. The boys share a verified mother; no shared paternity is implied.",
  "0 @S_LAA_MERIJARVI_VITAL_1841_1867@ SOUR\n1 TITL Merijärvi Lutheran parish births, marriages, and deaths, 1841–1867\n1 AUTH Merijärvi parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_MERIJARVI_MIKKOLA_1788_1810_P52@ SOUR\n1 TITL Merijärvi Lutheran parish communion register, 1788–1810, p. 52, Mikkola\n1 AUTH Merijärvi parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_LISA_THOMASDOTTER_MIKKOLA_17850522@ INDI\n1 NAME Lisa Thomasdotter /Mikkola/\n1 SEX F\n1 FAMS @F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA@\n1 FAMS @F_LAA_CARL_MOLIIS_LISA_MIKKOLA@\n1 BIRT\n2 DATE 22 MAY 1785\n2 SOUR @S_LAA_MERIJARVI_MIKKOLA_1788_1810_P52@\n3 PAGE Manuscript p. 52, daughter Lisa, birth and marriage move to p. 38; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/223.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, wife Lisa Thomasdotter, origin Mikkola; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm",
  "0 @F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA@ FAM\n1 HUSB @I_LAA_ELIAS_RANTA_EILOLA_17840922@\n1 WIFE @I_LAA_LISA_THOMASDOTTER_MIKKOLA_17850522@\n1 CHIL @I_LAA_CARIN_ELIASDOTTER_RANTA_18060914@\n1 CHIL @I_LAA_ELISABETH_ELIASDOTTER_RANTA_18081028@\n1 CHIL @I_LAA_ANNA_CHRISTINA_ELIASDOTTER_RANTA_18110213@\n1 CHIL @I_LAA_MARIA_BRITA_ELIASDOTTER_RANTA_18130414@\n1 MARR\n2 DATE 20 DEC 1805\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Left page, December 1805, continuation under 20 December: Elias Henriksson Ranta-Eilola and Lisa Thomasdotter Mikkola; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/152.htm\n1 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n2 PAGE Manuscript p. 34, Elias Henriksson, wife Lisa and four daughters; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm",
  "0 @I_LAA_CARIN_ELIASDOTTER_RANTA_18060914@ INDI\n1 NAME Carin Eliasdotter /Ranta-Eilola/\n1 SEX F\n1 FAMC @F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA@\n1 BIRT\n2 DATE 14 SEP 1806\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE September 1806, left page, Elias Henriksson and Lisa Thomasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/60.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, named daughter of Elias Henriksson and Lisa Thomasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm",
  "0 @I_LAA_ELISABETH_ELIASDOTTER_RANTA_18081028@ INDI\n1 NAME Elisabeth Eliasdotter /Ranta-Eilola/\n1 NAME Lisa Eliasdotter /Ranta-Eilola/\n1 SEX F\n1 FAMC @F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA@\n1 BIRT\n2 DATE 28 OCT 1808\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE October 1808, bottom left, Elias Henriksson and Lisa Thomasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/64.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, named daughter of Elias Henriksson and Lisa Thomasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm",
  "0 @I_LAA_ANNA_CHRISTINA_ELIASDOTTER_RANTA_18110213@ INDI\n1 NAME Anna Christina Eliasdotter /Ranta-Eilola/\n1 NAME Anna Stina Eliasdotter /Ranta-Eilola/\n1 SEX F\n1 FAMC @F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA@\n1 BIRT\n2 DATE 13 FEB 1811\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE February 1811, right page, Elias Henriksson and Lisa Thomasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/67.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, named daughter of Elias Henriksson and Lisa Thomasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm",
  "0 @I_LAA_MARIA_BRITA_ELIASDOTTER_RANTA_18130414@ INDI\n1 NAME Maria Brita Eliasdotter /Ranta-Eilola/\n1 SEX F\n1 FAMC @F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA@\n1 BIRT\n2 DATE 14 APR 1813\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE April 1813, left page, Elias Henriksson and Lisa Thomasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/71.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, named daughter of Elias Henriksson and Lisa Thomasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm",
  "0 @S_LAA_STURGIS_ADVERTISER_DEATH_1888@ SOUR\n1 TITL Sturgis Advertiser, Sudden Death (Simon Hellman)\n1 PUBL Sturgis, Dakota Territory, 22 November 1888, p. 4",
  "0 @S_LAA_MERIJARVI_TAKALO_1788_1810_P39@ SOUR\n1 TITL Merijärvi Lutheran parish communion register, 1788–1810, p. 39, Takalo-Eilola\n1 AUTH Merijärvi parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_SIIKAJOKI_PROBATE_1866_448@ SOUR\n1 TITL Siikajoki estate inventory for Simon Simonsson Hellman, 23 July 1866, EcII:9 p. 448\n1 AUTH Oulu Judicial District II, National Archives of Finland",
  "0 @S_LAA_STURGIS_ADVERTISER_HOMESTEAD_1888@ SOUR\n1 TITL Sturgis Advertiser, Deadwood land office homestead notice for Simon Hellman\n1 PUBL Sturgis, Dakota Territory, 4 and 18 July 1888, p. 2",
  "0 @I_LAA_LARS_RANTA_EILOLA_17861011@ INDI\n1 NAME Lars Henriksson /Ranta-Eilola/\n1 SEX M\n1 FAMC @F_LAA_HENRIK_RANTA_EILOLA@\n1 BIRT\n2 DATE 11 OCT 1786\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Birth register, right page, October entry names both parents; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/17.htm\n1 DEAT\n2 DATE 29 MAY 1787\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Burial register, right page; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/163.htm\n2 NOTE Date corroborated by Merijärvi 1781–1787 communion register, manuscript p. 26; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1781-1787_ik335/32.htm",
  "0 @F_LAA_ELIAS_ELSILA_LANGILA@ FAM\n1 HUSB @I40538615441@\n1 WIFE @I40538616024@\n1 CHIL @I_LAA_LISA_ELIASDOTTER_17571211@\n1 MARR\n2 DATE 11 JAN 1756\n2 PLAC Pyhäjoki, Finland\n2 SOUR @S_LAA_PYHAJOKI_MARRIAGES_1734_1762@\n3 PAGE Marriage register, top right entry; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/pyhajoki/vihityt_1734-1762_mko2/14.htm\n1 SOUR @S_LAA_PYHAJOKI_ELSILA_1756_1768@\n2 PAGE Household entries in 1756–1763 image 112 and 1763–1768 image 127; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/pyhajoki/rippikirja_1756-1763_mko14-19/112.htm ; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/pyhajoki/rippikirja_1763-1768_mko20-25/127.htm",
  "0 @S_LAA_PYHAJOKI_ELSILA_1756_1768@ SOUR\n1 TITL Pyhäjoki Lutheran parish communion registers, 1756–1768: Elsilä household\n1 AUTH Pyhäjoki parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_PYHAJOKI_MARRIAGES_1734_1762@ SOUR\n1 TITL Pyhäjoki Lutheran parish marriage register, 1734–1762\n1 AUTH Pyhäjoki parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_PAAVOLA_BAPTISMS_IC4_F93@ SOUR\n1 TITL Paavola Lutheran parish baptisms 1841–1872, IC:4, folio 93\n1 AUTH National Archives of Finland",
  "0 @S_LAA_PAAVOLA_COMMUNION_IAA15_P36@ SOUR\n1 TITL Paavola Lutheran parish communion register 1865–1875, IAa:15, p. 36\n1 AUTH National Archives of Finland",
  "0 @S_LAA_MERIJARVI_VITAL_1782_1840@ SOUR\n1 TITL Merijärvi Lutheran parish births, marriages, and deaths, 1782–1840\n1 AUTH Merijärvi parish, digitized by Finland’s Family History Association",
  "0 @I_LAA_LISA_ELIASDOTTER_17571211@ INDI\n1 NAME Lisa Eliasdotter /Takalo Elsilä/\n1 SEX F\n1 BIRT\n2 DATE 11 DEC 1757\n2 PLAC Pyhäjoki, Finland\n2 SOUR @S_LAA_MERIJARVI_1788_1810_P38@\n3 PAGE Manuscript p. 38, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/209.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm\n2 SOUR @S_LAA_PYHAJOKI_ELSILA_1756_1768@\n3 PAGE 1756–1763 register image 112, daughter Lisa Eliasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/pyhajoki/rippikirja_1756-1763_mko14-19/112.htm\n1 FAMC @F_LAA_ELIAS_ELSILA_LANGILA@\n1 FAMS @F_LAA_HENRIK_RANTA_EILOLA@\n1 DEAT\n2 DATE 22 MAR 1817\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Right page, March 1817, widow Lisa of Ranta-Eilola; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/174.htm\n1 BURI\n2 DATE 7 APR 1817\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Right page, March 1817, widow Lisa of Ranta-Eilola; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/174.htm",
  "0 @I_LAA_ELIAS_RANTA_EILOLA_17840922@ INDI\n1 NAME Elias Henriksson /Ranta-Eilola/\n1 SEX M\n1 BIRT\n2 DATE 22 SEP 1784\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_1788_1810_P38@\n3 PAGE Manuscript p. 38, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/209.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Birth register, right page, first entry: Elias, born 22 September 1784; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/13.htm\n1 FAMC @F_LAA_HENRIK_RANTA_EILOLA@\n1 FAMS @F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA@\n1 DEAT\n2 DATE 6 NOV 1813\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Right page, November 1813, Elias Henriksson of Ranta-Eilola; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/173.htm\n1 BURI\n2 DATE 28 NOV 1813\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Right page, November 1813, Elias Henriksson of Ranta-Eilola; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/173.htm",
  "0 @I_LAA_HENRIK_RANTA_EILOLA_17920627@ INDI\n1 NAME Henrik Henriksson /Ranta-Eilola/\n1 SEX M\n1 BIRT\n2 DATE 27 JUN 1792\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_1788_1810_P38@\n3 PAGE Manuscript p. 38, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/209.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm\n1 FAMC @F_LAA_HENRIK_RANTA_EILOLA@",
  "0 @I_LAA_THOMAS_RANTA_EILOLA_17960128@ INDI\n1 NAME Thomas Henriksson /Ranta-Eilola/\n1 SEX M\n1 BIRT\n2 DATE 28 JAN 1796\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_1788_1810_P38@\n3 PAGE Manuscript p. 38, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/209.htm\n2 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n3 PAGE Manuscript p. 34, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm\n1 FAMC @F_LAA_HENRIK_RANTA_EILOLA@",
  "0 @I_LAA_MATTS_RANTA_EILOLA_18011120@ INDI\n1 NAME Matts Henriksson /Ranta-Eilola/\n1 SEX M\n1 BIRT\n2 DATE 20 NOV 1801\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_1788_1810_P38@\n3 PAGE Manuscript p. 38, Ranta Eilola household; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/209.htm\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Birth register, right page, second entry: born 20 November, baptized 27 November 1801; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/50.htm\n1 CHR\n2 DATE 27 NOV 1801\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/50.htm\n1 FAMC @F_LAA_HENRIK_RANTA_EILOLA@\n1 DEAT\n2 DATE 16 MAR 1803\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Death register, left page, third entry: Matts, son of Henrik Johansson; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/167.htm",
  "0 @F_LAA_HENRIK_RANTA_EILOLA@ FAM\n1 HUSB @I40538616650@\n1 WIFE @I_LAA_LISA_ELIASDOTTER_17571211@\n1 CHIL @I_LAA_ELIAS_RANTA_EILOLA_17840922@\n1 CHIL @I_LAA_LARS_RANTA_EILOLA_17861011@\n1 CHIL @I_LAA_HENRIK_RANTA_EILOLA_17920627@\n1 CHIL @I_LAA_THOMAS_RANTA_EILOLA_17960128@\n1 CHIL @I_LAA_MATTS_RANTA_EILOLA_18011120@\n1 MARR\n2 DATE 19 DEC 1783\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@\n3 PAGE Marriage register, left page: Henrik Johansson and Lisa Eliasdotter; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1782-1840_ik337/148.htm\n1 SOUR @S_LAA_MERIJARVI_1788_1810_P38@\n2 PAGE Manuscript p. 38; wife and four sons; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1788-1810_ik335-336/209.htm\n1 SOUR @S_LAA_MERIJARVI_1811_1817_P34@\n2 PAGE Manuscript p. 34; widow Lisa and surviving sons; https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1811-1831_ik336/38.htm\n1 NOTE Distinct from neighboring Henrik Samuelsson and his wife Lisa Henriksdotter, manuscript p. 37.",
  "0 @S_LAA_MERIJARVI_1788_1810_P38@ SOUR\n1 TITL Merijärvi Lutheran parish communion register, 1788–1810, p. 38\n1 AUTH Merijärvi parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_MERIJARVI_1811_1817_P34@ SOUR\n1 TITL Merijärvi Lutheran parish communion register, 1811–1817 section, p. 34\n1 AUTH Merijärvi parish, digitized by Finland’s Family History Association",
  "0 @S_LAA_STURGIS_BURIALS_2019@ SOUR\n1 TITL Bear Butte Cemetery Burial Activity Report, September 2019\n1 AUTH City of Sturgis, South Dakota",
  "0 @I_LAA_MATTS_ESKILSSON_17850811@ INDI\n1 NAME Matts Eskilsson /Kauppila/\n2 GIVN Matts Eskilsson\n2 SURN Kauppila\n2 SOUR @S_436247514@\n3 _APID 1,9863::12373737\n1 SEX M\n1 FAMC @F792@\n1 FAMS @F725@\n1 BIRT\n2 DATE 11 AUG 1785\n2 PLAC Merijärvi, Finland\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1802 p. 47; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1802\n1 DEAT\n2 DATE JUN 1829\n2 PLAC Merijärvi, Finland\n2 NOTE Archived merged record gives 17 Jun 1829. Probate index corroborates month and year, wife and children; exact day still requires death register.\n2 SOUR Ilpo Kojola, Merijärvi probate inventory index\n3 PAGE Salo Ecll:2, no. 323; inventory 14 Dec 1829; https://asiakas.kotisivukone.com/files/ilpo.julkaisee.fi/Perukirjat/pk_merijarvi_ao.pdf\n1 NOTE Separated from archival record I352049443923, which also describes a different man named Matts Joransson Rubin. Family F725 retains the existing children; F792 parents are confirmed by the 1802 register. Legacy family-tree citations remain in the immutable archival record.",
  "0 @I_LAA_MATTS_ESKILSSON_HOGBERG_1692@ INDI\n1 NAME Matts Eskilsson /Högberg Kauppila/\n1 SEX M\n1 BIRT\n2 DATE 20 SEP 1692\n2 SOUR Parish communion register, published transcription\n3 PAGE Pyhäjoki 1742 p. 115; https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1742\n1 DEAT\n2 DATE 21 AUG 1765\n2 SOUR Parish communion register, published transcription\n3 PAGE Merijärvi 1781 p. 31; https://perttuveikko.kapsi.fi/doku.php?id=merijaervi_rk1781\n1 OCCU Corporal\n1 FAMS @F_LAA_HOGBERG_LARSDOTTER@",
  "0 @I_LAA_MALIN_LARSDOTTER_1692@ INDI\n1 NAME Malin /Larsdotter/\n1 SEX F\n1 BIRT\n2 DATE 1692\n2 SOUR Parish communion register, published transcription\n3 PAGE Pyhäjoki 1742 p. 115; https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1742\n1 FAMS @F_LAA_HOGBERG_LARSDOTTER@",
  "0 @F_LAA_HOGBERG_LARSDOTTER@ FAM\n1 HUSB @I_LAA_MATTS_ESKILSSON_HOGBERG_1692@\n1 WIFE @I_LAA_MALIN_LARSDOTTER_1692@\n1 CHIL @I40538615771@\n1 SOUR Parish communion register, published transcription\n2 PAGE Pyhäjoki 1756 p. 113; https://perttuveikko.kapsi.fi/doku.php?id=pyhaejoki_rk1756"
];
function applyRecordCorrections(blocks,newline) {
 for (const {id,changes} of approvedRecordCorrections) {
  const i=blocks.findIndex(block=>block.startsWith('0 @'+id+'@ '+(id.startsWith('F')?'FAM':'INDI')));
  if(i<0) continue;
  let block=blocks[i];
  for(const [before,after] of changes){
   const source=before.replaceAll('\n',newline);
   const replacement=after.replaceAll('\n',newline);
   // Avoid overwriting later source edits or duplicating already applied corrections.
   if(source && (!replacement || !block.includes(replacement)) && block.split(source).length===2)
    block=block.replace(source,replacement);
  }
  blocks[i]=block;
 }
 for (const record of approvedNewRecords) {
  const header=record.split('\n')[0];
  if (!blocks.some(b=>b.startsWith(header))) {
   const trailer=blocks.findIndex(b=>b.startsWith('0 TRLR'));
   if(trailer<0) throw Error('Missing GEDCOM trailer');
   blocks.splice(trailer,0,record.replaceAll('\n',newline));
  }
 }
 const cemeterySource = '0 @S_LAA_ISHPEMING_CEMETERY_2025@ SOUR';
 if (!blocks.some(block => block.startsWith(cemeterySource))) {
  const trailer = blocks.findIndex(block => block.startsWith('0 TRLR'));
  if (trailer < 0) throw Error('Missing GEDCOM trailer');
  blocks.splice(trailer, 0, [cemeterySource, '1 TITL City of Ishpeming cemetery burial index (H and K)', '1 AUTH City of Ishpeming', '1 PUBL Municipal cemetery burial records'].join(newline));
 }
 // Retire the verified duplicate only after all relationship references have been transferred.
 const retired = 'I352058412570';
 const old = blocks.findIndex(b=>b.startsWith('0 @'+retired+'@ INDI'));
 if (old>=0 && !blocks.some((b,i)=>i!==old && b.includes('@'+retired+'@'))) blocks.splice(old,1);
 return blocks;
}
