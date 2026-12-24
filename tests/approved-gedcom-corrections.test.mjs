import fs from 'node:fs';
import assert from 'node:assert/strict';
import {reconcileGedcom,approvedMerges,approvedFamilyMerges} from '../src/gedcom-reconciliation.js';
import {parseGedcomFamilies,validateGedcomFamilyGraph,primaryFamilyOfOrigin,savedRecordsForIndividual} from '../src/gedcom-family-parser.js';
import {recordedServiceRoles} from '../src/historical-distinction.js';

const file=fs.readdirSync(new URL('../',import.meta.url)).find(x=>x.endsWith('.ged'));
const raw=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const effective=reconcileGedcom(raw);
const before=parseGedcomFamilies(raw),after=parseGedcomFamilies(effective);
const map=id=>approvedMerges.find(x=>x.remove===id)?.keep||id;
const mapFamily=id=>approvedFamilyMerges.find(x=>x.remove===id)?.keep||id;
const retired='I352058412570';
const split='I_LAA_MATTS_ESKILSSON_17850811';
const father='I_LAA_MATTS_ESKILSSON_HOGBERG_1692';
const mother='I_LAA_MALIN_LARSDOTTER_1692';
const origin='F_LAA_HOGBERG_LARSDOTTER';
const ranta='F_LAA_HENRIK_RANTA_EILOLA';
const elsila='F_LAA_ELIAS_ELSILA_LANGILA';
const rantaWife='I_LAA_LISA_ELIASDOTTER_17571211';
const rantaChildren=new Map([
 ['I_LAA_ELIAS_RANTA_EILOLA_17840922','22 SEP 1784'],
 ['I_LAA_LARS_RANTA_EILOLA_17861011','11 OCT 1786'],
 ['I_LAA_HENRIK_RANTA_EILOLA_17920627','27 JUN 1792'],
 ['I_LAA_THOMAS_RANTA_EILOLA_17960128','28 JAN 1796'],
 ['I_LAA_MATTS_RANTA_EILOLA_18011120','20 NOV 1801'],
]);
const thomasRantaSon='I_LAA_THOMAS_HENRIKSSON_RANTA_18230706';
const rantaOrigins=[{"kid":"I_LAA_ANNA_THOMASDOTTER_SALO_RANTA","dad":"I_LAA_THOMAS_MATTSSON_BENGTILA_SALO_1769","mom":"I_LAA_ANNA_THOMASDOTTER_MIKKOLA_SALO_1773","fam":"F_LAA_THOMAS_BENGTILA_ANNA_MIKKOLA","birth":"8 AUG 1797","bapt":"13 AUG 1797","marr":"15 DEC 1791","vbr":40,"vm":149,"house":98,"page":16,"old":188,"oldpage":17,"houseName":"Salo","father":"Thomas Mattsson /Bengtilä Salo/","mother":"Anna Thomasdotter /Mikkola/","dobFather":"6 AUG 1769","dobMother":"29 APR 1773","variants":[]},{"kid":"I_LAA_WALLBORG_LARSDOTTER_TOPPILA_RANTA","dad":"I40538615718","mom":"I_LAA_MARIA_THOMASDOTTER_MIKKOLA_JUSSILA_1775","fam":"F_LAA_LARS_TAKALO_EILOLA_MARIA_MIKKOLA","birth":"21 APR 1800","bapt":null,"marr":"18 FEB 1795","vbr":46,"vm":150,"house":120,"page":38,"old":211,"oldpage":40,"houseName":"Jussila","father":null,"mother":"Maria Thomasdotter /Mikkola/","dobFather":null,"dobMother":"12 MAR 1775","variants":["Wallborg Larsdotter /Takalo-Eilola/","Wallborg Larsdotter /Jussila/"]}];
const rantaNext=[{"h":"I_LAA_HENRIK_RANTA_EILOLA_17920627","w":"I_LAA_ANNA_THOMASDOTTER_SALO_RANTA","f":"F_LAA_HENRIK_RANTA_ANNA_SALO","c":"I_LAA_ANNA_ELISABETHA_HENRIKSDOTTER_RANTA_18211201","birth":"1 DEC 1821","marriage":"22 OCT 1821","scan":90},{"h":"I_LAA_THOMAS_RANTA_EILOLA_17960128","w":"I_LAA_WALLBORG_LARSDOTTER_TOPPILA_RANTA","f":"F_LAA_THOMAS_RANTA_WALLBORG_TOPPILA","c":"I_LAA_MARIA_THOMASDOTTER_RANTA_18211202","birth":"2 DEC 1821","marriage":"20 FEB 1821","scan":91}];
const ohrAnna = 'I40538616805', ohrLena = 'I40538615582';
const ohrMoved = [ohrAnna, ohrLena];
const firstEliasOrigin='F_LAA_ELIAS_HENRIKSSON_STINA_JOHANSDOTTER', firstEliasFather='I_LAA_ELIAS_HENRIKSSON_OHRAMAKI_1800', firstEliasMother='I_LAA_STINA_JOHANSDOTTER_OHRAMAKI_1796';
const eliasFamily='F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA';
const eliasWife='I_LAA_LISA_THOMASDOTTER_MIKKOLA_17850522';
const eliasChildren=new Map([["I_LAA_CARIN_ELIASDOTTER_RANTA_18060914", "14 SEP 1806", "60"], ["I_LAA_ELISABETH_ELIASDOTTER_RANTA_18081028", "28 OCT 1808", "64"], ["I_LAA_ANNA_CHRISTINA_ELIASDOTTER_RANTA_18110213", "13 FEB 1811", "67"], ["I_LAA_MARIA_BRITA_ELIASDOTTER_RANTA_18130414", "14 APR 1813", "71"]].map(([id,date,scan])=>[id,{date,scan}]));
const kemiMother='I_LAA_SUSANNA_MATTSDOTTER_KIVINIEMI_1826';
const kemiBrother='I_LAA_JUHAN_ADOLF_KIVINIEMI_18640624';
const kemiFamilies=['F_LAA_SUSANNA_KIVINIEMI_MATTI','F_LAA_SUSANNA_KIVINIEMI_JOHAN'];
const moliis='I_LAA_CARL_ABRAHAM_NILSSON_MOLIIS_17990418', moliisFamily='F_LAA_CARL_MOLIIS_LISA_MIKKOLA';
const moliisFather='I_LAA_NILS_ABRAHAM_MOLIIS_1765', moliisMother='I_LAA_LISA_JAMSEN_1771', moliisOrigin='F_LAA_NILS_MOLIIS_LISA_JAMSEN';
const kastariFather='I_LAA_LUKAS_LUKASSON_KASTARI_1818', kastariMother='I_LAA_MARIA_CHRISTERSSDOTTER_KASTARI_1818', kastariOrigin='F_LAA_LUKAS_KASTARI_MARIA_CHRISTERSSDOTTER';
const herralaFather='I_LAA_CHRISTER_PEHRSSON_HERRALA_1794', herralaMother='I_LAA_LISA_THOMASDOTTER_HERRALA_1790', herralaFamily='F_LAA_HERRALA_CHRISTER_LISA';
const deeperHerrala=['I_LAA_PEHR_CHRISTERSSON_HERRALA_1754','I_LAA_MARIA_PEHRS_HERRALA_1761','F_LAA_PEHR_HERRALA_MARIA_PEHRS'], deeperLehtola=['I_LAA_THOMAS_MICHELSSON_LEHTOLA_1758','I_LAA_MARIA_JONASDOTTER_KULJU_1759','F_LAA_THOMAS_LEHTOLA_MARIA_KULJU'];
const kastariChildren=new Map([["I_LAA_CAISA_LISA_LUKAS_KASTARI_1842", "3 NOV 1842", "6 NOV 1842", 12], ["I_LAA_MARIA_LUKAS_KASTARI_1846", "17 NOV 1846", null, 35], ["I_LAA_ANNA_GRETA_LUKAS_KASTARI_1848", "10 DEC 1848", "17 DEC 1848", 47], ["I_LAA_JOHANNES_LUKAS_KASTARI_1851", "2 NOV 1851", "9 NOV 1851", 67], ["I_LAA_HENRIK_LUKAS_KASTARI_1854", "6 JUN 1854", "11 JUN 1854", 87], ["I_LAA_GUSTAF_LUKAS_KASTARI_1860", "4 JUN 1860", "8 JUN 1860", 52], ["I_LAA_MATTHIAS_LUKAS_KASTARI_1844", "10 JUN 1844", "16 JUN 1844", 23]].map(([id,birth,bapt,scan])=>[id,{birth,bapt,scan}]));
const olderKastariFather='I_LAA_LUCAS_HENRIKSSON_KASTARI_17740203', olderKastariMother='I_LAA_ELISABET_JORANSDOTTER_KALAPUDAS_17770723', olderKastariOrigin='F_LAA_LUCAS_KASTARI_ELISABET_KALAPUDAS';
const earlierHouseholds=[{"child": "I_LAA_LUCAS_HENRIKSSON_KASTARI_17740203", "h": "I_LAA_HENRIK_LUCASSON_KASTARI_1737", "w": "I_LAA_MARIA_JOHANSDOTTER_KALAPUDAS_1737", "f": "F_LAA_HENRIK_KASTARI_MARIA_KALAPUDAS", "hy": "9 AUG 1737", "wy": "1 APR 1737", "birth": "https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/57.htm", "house": "https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/rippikirja_1783-1789_mko17-22/15.htm"}, {"child": "I_LAA_ELISABET_JORANSDOTTER_KALAPUDAS_17770723", "h": "I_LAA_JORAN_JORANSSON_KALAPUDAS_1729", "w": "I_LAA_MARGARETA_SIMONSDOTTER_WAICKO_1739", "f": "F_LAA_JORAN_KALAPUDAS_MARGARETA_WAICKO", "hy": "1729", "wy": "1739", "birth": "https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/oulainen/syntyneet-vihityt-kuolleet_1764-1793_ik341/78.htm", "house": "https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/rippikirja_1781-1787_ik335/64.htm"}];
const kalapudasSistersFamily='F_LAA_JOHAN_KALAPUDAS_MARIA_JORANSDOTTER', kalapudasSistersFather='I_LAA_JOHAN_KNUTSSON_KALAPUDAS_1699', kalapudasSistersMother='I_LAA_MARIA_JORANSDOTTER_KALAPUDAS_1710';
const uniqueSorted=xs=>[...new Set(xs)].sort();
const earlierKastariOrigin='F_LAA_LUCAS_KASTARI_SUSANNA_SIGFRIDSDOTTER', earlierKastariFather='I_LAA_LUCAS_KASTARI_HENRIK_FATHER', earlierKastariMother='I_LAA_SUSANNA_SIGFRIDSDOTTER_KASTARI_1693';
const niemiOrigin='F_LAA_MATTS_MERILAINEN_KAISA_HUMALALAMPI', niemiFather='I_LAA_MATTS_ERIKSSON_MERILAINEN_1834', niemiMother='I_LAA_KAISA_ABRAHAMSDOTTER_HUMALALAMPI_1834', niemiTwin='I_LAA_ISMAEL_MATTSSON_MERILAINEN_18620427', niemiReassigned=['I352467708202','I352467708201'];
const niemiWife='I_LAA_MARIA_JUHONTYTAR_SIVULA_1878', niemiMarriage='F_LAA_ANANIAS_NIEMI_MARIA_SIVULA';
const sivulaParents='F_LAA_JUHO_SIVULA_RISTIINA', juhoSivula='I_LAA_JUHO_SIVULA_1842', ristiinaSivula='I_LAA_RISTIINA_SIVULA_1845', mattiSivula='I_LAA_MATTI_JUHONPOIKA_SIVULA_1881';
const britaJusola='I_LAA_BRITA_THOMASDOTTER_JUSOLA_17780427', mislinkedJoranssons=['I352477460279','I352477460281'];
const johnBucco='I352094788944', johnBuccoFamily='F_LAA_LUIGI_BUCCO_ANASTASIA_ROSA', luigiBuccoRosa='I_LAA_LUIGI_BUCCO_ANASTASIA_ROSA', anastasiaRosa='I_LAA_ANASTASIA_ROSA_LUIGI_BUCCO';
const johanDaughters=["I_LAA_BEATA_JOHANSDOTTER_KAUPPILA_18021031", "I_LAA_ELISABETH_JOHANSDOTTER_KAUPPILA_18040304"];
const elsaPajari='I40538616275', parikkalaMaria='I_LAA_MARIA_MATILDA_PAJARI_18661028';
const perhoOrigins=[["I_LAA_MATTS_ERIKSSON_MERILAINEN_1834","F_LAA_ERIC_MERILAINEN_STINA_ELIASDOTTER","I_LAA_ERIC_JOHANSSON_MERILAINEN_1811","I_LAA_STINA_ELIASDOTTER_JYLHA_1808"],["I_LAA_KAISA_ABRAHAMSDOTTER_HUMALALAMPI_1834","F_LAA_ABRAHAM_HUMALALAMPI_LISA_SOPHIA","I_LAA_ABRAHAM_ERICSSON_HUMALALAMPI_1800","I_LAA_LISA_SOPHIA_ESAIASDOTTER_1803"]];
const perhoKids=[["I_LAA_MAJA_LISA_MATTSDOTTER_MERILAINEN_1858","1858","27 MAY 1859"],["I_LAA_CHRISTINA_MATTSDOTTER_MERILAINEN_1860","1860",""],["I_LAA_MATTS_MATTSSON_MERILAINEN_1865","12 JAN 1865","3 MAR 1865"]];
const rouvillePoirier='I40568128020', saintNorbertPoirier='I_LAA_JEAN_BAPTISTE_POIRIER_OLIVE_JOLY';
const donnaNewPeople=['I_LAA_HELENE_PAKULSKA_ZERKOW_1881','I_LAA_ANTONIE_PAKULSKA_ZERKOW_1885','I_LAA_MICHAL_LUCZAK_AGATA_FATHER','I_LAA_KAZIMIERZ_GAUZA_MACIEJ_FATHER'];
const donnaLuczakFamily='F_LAA_MICHAL_LUCZAK_AGATA_ORIGIN';
const donnaGauzaFamily='F_LAA_KAZIMIERZ_GAUZA_MACIEJ_ORIGIN';
const pakulskiHouseholds=['F_LAA_ANTONI_PAKULSKI_JOZEFA_LISIECKA','F_LAA_PIOTR_BACHOR_JOZEFA_LISIECKA'], pakulskiPeople=['I_LAA_JOZEFA_LISIECKA_PAKULSKA','I_LAA_WERONIKA_PAKULSKA_1886','I_LAA_PIOTR_BACHOR_KRETKOW','I_LAA_MARYANNA_BACHOR_1877','I_LAA_JOHANN_BACHOR_1878','I_LAA_BALBINA_BACHOR_1882'];
const ellisPeople=['I_LAA_JACK_ELLIS_ANGELINE','I_LAA_JACK_ELLIS_1946','I_LAA_MARCI_E_BIRK_ELLIS'];
const ellisHouseholds=['F_LAA_ANGELINE_GUZDZIAL_JACK_ELLIS','F_LAA_JACK_ELLIS_1946_CHILD'];
const kapralyPeople=['I_LAA_JOSEPH_J_KAPRALY','I_LAA_SUSAN_MARIE_MCCONNELL'];
const kapralyHousehold='F_LAA_JOSEPH_KAPRALY_SOPHIE_BORON';
const josephCebulskiId='I_LAA_JOSEPH_F_CEBULSKI_1910';
const maryAnnCebulskiId='I_LAA_MARY_ANN_CEBULSKI_19000804', albertLewandowskiId='I_LAA_ALBERT_ANTHONY_LEWANDOWSKI_1965', lewandowskiFamilyId='F_LAA_ALBERT_LEWANDOWSKI_MARY_CEBULSKI';
const erwinLewandowskiId='I_LAA_ERWIN_S_LEWANDOWSKI_19210204';
const robertCebulskiId='I_LAA_ROBERT_D_CEBULSKI_19500203', helenKussyId='I_LAA_HELEN_A_KUSSY_CEBULSKI_HERRON', robertOriginId='F_LAA_JOSEPH_CEBULSKI_HELEN_KUSSY';
const celiaPersonId='I_LAA_CECILIA_JANKOWIAK_CEBULSKI_19560501', cebulskiFamilyId='F_LAA_FRANK_CEBULSKI_CECILIA_JANKOWIAK';
const francesCebulskiId='I_LAA_FRANCES_CEBULSKI_19071013', helenJanegoId='I_LAA_HELEN_A_CEBULSKI_19151201', frankJanegoId='I_LAA_FRANK_R_JANEGO_19160920', janegoFamilyId='F_LAA_FRANK_JANEGO_HELEN_CEBULSKI';
const morellBucheleId='I_LAA_MORELL_O_BUCHELE_1902', bucheleFamilyId='F_LAA_MORELL_BUCHELE_FRANCES_CEBULSKI';
const stefanCebulskiId='I_LAA_STEFAN_CEBULSKI_18980804';
const williamCebulskiId='I_LAA_WILLIAM_CEBULSKI_19570707';
const eduardWroblewskiId='I_LAA_EDUARD_WROBLEWSKI_18980811';
const newParkkalaSiblings=["I_LAA_CATHARINA_PARKKALA_18100205","I_LAA_PEHR_PARKKALA_181307","I_LAA_MAJA_STINA_PARKKALA_18160602"];

// The 1825–1831 communion register and original baptisms document four more children.
const laterRantaChildren = [["I_LAA_ELISABETH_THOMASDOTTER_RANTA_18250619","19 JUN 1825","22 JUN 1825","/101.htm"],["I_LAA_NICODEMUS_THOMASSON_RANTA_18281005","5 OCT 1828","6 OCT 1828","/113.htm"],["I_LAA_JOHANNES_THOMASSON_RANTA_18281005","5 OCT 1828","6 OCT 1828","/113.htm"],["I_LAA_CATHARINA_THOMASDOTTER_RANTA_18311202","2 DEC 1831","4 DEC 1831","/121.htm"],["I_LAA_THOMAS_THOMASSON_RANTA_18350413","13 APR 1835","17 APR 1835","/131.htm"]];
const wysinSiblings = [["I_LAA_JOHANN_DYSARZ_WYSIN_1861", 1861, "0005", 85], ["I_LAA_AUGUSTINA_DYSARZ_WYSIN_1866", 1866, "0028", 57], ["I_LAA_THERESIA_DYSARZ_WYSIN_1869", 1869, "0044", 61], ["I_LAA_CARL_DYSARZ_WYSIN_1871", 1871, "0056", 64], ["I_LAA_THEOPHIL_DYSARZ_WYSIN_1873", 1873, "0068", 56], ["I_LAA_MATHILDE_DYSARZ_WYSIN_1875", 1875, "0081", 72]];
const additional1904GentnerChildren=["I_LAA_KATIE_GENTNER_CHILD_OF_ANTHONY", "I_LAA_ROSA_GENTNER_CHILD_OF_ANTHONY", "I_LAA_DAVID_GENTNER_CHILD_OF_ANTHONY", "I_LAA_ALBERT_GENTNER_CHILD_OF_ANTHONY", "I_LAA_FRANK_GENTNER_CHILD_OF_ANTHONY"];
const johnBoomsHouseholdPeople = [
  'I_LAA_JOHN_BOOMS_HUSBAND_OF_ELIZABETH',
  'I_LAA_ELIZABETH_BISCHER_BOOMS',
  'I_LAA_ROMAN_BOOMS_CHILD_OF_JOHN',
  'I_LAA_CLARA_BOOMS_CHILD_OF_JOHN',
  'I_LAA_ARTHUR_BOOMS_CHILD_OF_JOHN',
  'I_LAA_LORETTA_BOOMS_CHILD_OF_JOHN',
  'I_LAA_WILFRED_BOOMS_CHILD_OF_JOHN',
  'I_LAA_ALMA_BOOMS_CHILD_OF_JOHN',
  'I_LAA_BERNETTA_BOOMS_CHILD_OF_JOHN',
  'I_LAA_ROSALINE_BOOMS_CHILD_OF_JOHN',
  'I_LAA_EMMA_BOOMS_CHILD_OF_JOHN',
  'I_LAA_MARGARET_BOOMS_CHILD_OF_JOHN',
  'I_LAA_BERNARD_BOOMS_CHILD_OF_JOHN',
  'I_LAA_LEONARD_BOOMS_CHILD_OF_JOHN',
];
const mikkolaParents=['I_LAA_THOMAS_JORANSSON_MIKKOLA_1751','I_LAA_CHRISTINA_HENRIKSDOTTER_MIKKOLA_1749'];
const mikkolaBirthFamily='F_LAA_THOMAS_JORANSSON_CHRISTINA_HENRIKSDOTTER_MIKKOLA';
const mikkolaDaughters=['I_LAA_ANNA_THOMASDOTTER_MIKKOLA_SALO_1773','I_LAA_MARIA_THOMASDOTTER_MIKKOLA_JUSSILA_1775','I_LAA_LISA_THOMASDOTTER_MIKKOLA_17850522'];
const mikkolaAdditionalChildren=["I_LAA_THOMAS_THOMASSON_MIKKOLA_1778", "I_LAA_JORAN_THOMASSON_MIKKOLA_1781", "I_LAA_CARIN_THOMASDOTTER_MIKKOLA_1789"];
const mikkolaMarriages=[["I_LAA_THOMAS_THOMASSON_MIKKOLA_1778", "I_LAA_LISA_PEHRSDOTTER_HARO_1777", "F_LAA_THOMAS_MIKKOLA_LISA_HARO", "20 DEC 1799", "151"], ["I_LAA_JORAN_THOMASSON_MIKKOLA_1781", "I_LAA_CARIN_OLOFSDOTTER_DANSKALA_1784", "F_LAA_JORAN_MIKKOLA_CARIN_DANSKALA", "28 JUN 1803", "151"], ["I_LAA_CARIN_THOMASDOTTER_MIKKOLA_1789", "I_LAA_JACOB_THOMASSON_KALAPUDAS_1780", "F_LAA_JACOB_KALAPUDAS_CARIN_MIKKOLA", "3 JAN 1810", "152"]];
const mikkolaHaroChildren=[["I_LAA_JORAN_THOMASSON_MIKKOLA_18000918", "18 SEP 1800", 47], ["I_LAA_THOMAS_THOMASSON_MIKKOLA_18030217", "17 FEB 1803", 52], ["I_LAA_PAHL_THOMASSON_MIKKOLA_18050326", "26 MAR 1805", 57], ["I_LAA_ELISABETH_THOMASDOTTER_MIKKOLA_18071218", "18 DEC 1807", 62], ["I_LAA_JOHAN_THOMASSON_MIKKOLA_18101102", "2 NOV 1810", 67]];
const mikkolaDanskalaChildren=[["I_LAA_MATTHIAS_JORANSSON_MIKKOLA_18030823", "23 AUG 1803", 53], ["I_LAA_JORAN_JORANSSON_MIKKOLA_18070114", "14 JAN 1807", 61], ["I_LAA_ERIK_JORANSSON_MIKKOLA_18100803", "3 AUG 1810", 66]];
const kalapudasMikkolaChildren=[["I_LAA_ANNA_CARIN_JACOBSDOTTER_KALAPUDAS_18100919", "19 SEP 1810", 67], ["I_LAA_MARIA_JACOBSDOTTER_KALAPUDAS_1817", "1817", 63]];
const hannukselaFamily="F_LAA_MATTS_HENRIKSSON_BRITA_SAMUELSDOTTER_HANNUKSELA";
const hannukselaChildren=["I352071133650", "I352071133657", "I352071133659", "I352071133655"];
const juusolaChildren=[["I_LAA_BRITA_PEHRSDOTTER_JUUSOLA_17801216", "16 DEC 1780", "17 DEC 1780", 13], ["I_LAA_MATTHIAS_PEHRSSON_JUUSOLA_17830216", "16 FEB 1783", "18 FEB 1783", 18], ["I_LAA_ANNA_PEHRSDOTTER_JUUSOLA_17880920", "20 SEP 1788", "21 SEP 1788", 32], ["I_LAA_CATHARINA_PEHRSDOTTER_JUUSOLA_17910317", "17 MAR 1791", "19 MAR 1791", 39], ["I_LAA_PETRUS_PEHRSSON_JUUSOLA_17930712", "12 JUL 1793", "13 JUL 1793", 44], ["I_LAA_HENRIC_PEHRSSON_JUUSOLA_17960428", "28 APR 1796", "30 APR 1796", 56], ["I_LAA_SIMON_PEHRSSON_JUUSOLA_18010311", "11 MAR 1801", "12 MAR 1801", 75]];
const paavolaBrita='I_LAA_BRITA_SAMUELSDOTTER_HEILALA_17310211';
const pietilaChildren=["I_LAA_MATTHIAS_MATTSSON_PIETILA_1759", "I_LAA_MARIA_MATTSDOTTER_PIETILA_17620321", "I_LAA_HENRIC_MATTSSON_PIETILA_17650210", "I_LAA_ANDERS_MATTSSON_PIETILA_17760901"];
const holpFamily="F_LAA_MATTHIAS_PIETILA_MARGARETHA_ANSAMAA";
const ansamaaMother="I_LAA_MARGARETHA_JACOBSDOTTER_ANSAMAA_17641030";
const holpChildren=["I_LAA_MATTHIAS_MATTSSON_HOLPANKANGAS_17850326", "I_LAA_JACOB_MATTSSON_HOLPANKANGAS_17860929"];
const ansamaaSibs=["I_LAA_ANDERS_JACOBSSON_ANSAMAA_17540916", "I_LAA_JACOB_JACOBSSON_ANSAMAA_17570818", "I_LAA_ANNA_JACOBSDOTTER_ANSAMAA_17600113", "I_LAA_CARIN_JACOBSDOTTER_ANSAMAA_17680612", "I_LAA_HENRIK_JACOBSSON_ANSAMAA_17710109"];
const isopaloHusband="I_LAA_JOHAN_ERIKSSON_ISOPALO_1765";
const isopaloFamily="F_LAA_JOHAN_ERIKSSON_ISOPALO_MARGARETHA_ANSAMAA";
const paavola1780 = [["I_LAA_JOHAN_JOHANSSON_SYRJAPALO_17601207", "I_LAA_ANNA_JACOBSDOTTER_ANSAMAA_17600113", "F_LAA_JOHAN_SYRJAPALO_ANNA_ANSAMAA", "M", "7 DEC 1760", "10 DEC 1760", "syntyneet_1755-1786_mko3-7/24.htm"], ["I_LAA_MARIA_NILSDOTTER_SAKKO_17520911", "I_LAA_ANDERS_JACOBSSON_ANSAMAA_17540916", "F_LAA_ANDERS_ANSAMAA_MARIA_SAKKO", "F", "11 SEP 1752", "14 SEP 1752", "syntyneet_1733-1755_mko1-2/53.htm"]];
const paavola1780Children = [["I_LAA_BRITA_JOHANSDOTTER_SYRJAPALO_17830306", "F_LAA_JOHAN_SYRJAPALO_ANNA_ANSAMAA", "6 MAR 1783", "7 MAR 1783", "syntyneet_1755-1786_mko3-7/119.htm", null, null, null], ["I_LAA_JACOB_JOHANSSON_SYRJAPALO_17860317", "F_LAA_JOHAN_SYRJAPALO_ANNA_ANSAMAA", "17 MAR 1786", "20 MAR 1786", "syntyneet_1755-1786_mko3-7/132.htm", null, null, null], ["I_LAA_MARGARETHA_ANDERSDOTTER_ANSAMAA_17800214", "F_LAA_ANDERS_ANSAMAA_MARIA_SAKKO", "14 FEB 1780", "14 FEB 1780", "syntyneet_1755-1786_mko3-7/106.htm", "14 FEB 1780", "20 FEB 1780", "kuolleet_1756-1786_mko2-3/29.htm"], ["I_LAA_JACOB_ANDERSSON_ANSAMAA_17800214", "F_LAA_ANDERS_ANSAMAA_MARIA_SAKKO", "14 FEB 1780", "14 FEB 1780", "syntyneet_1755-1786_mko3-7/106.htm", "14 FEB 1780", "20 FEB 1780", "kuolleet_1756-1786_mko2-3/29.htm"], ["I_LAA_CATHARINA_ANDERSDOTTER_ANSAMAA_17810611", "F_LAA_ANDERS_ANSAMAA_MARIA_SAKKO", "11 JUN 1781", "11 JUN 1781", "syntyneet_1755-1786_mko3-7/111.htm", "9 JAN 1782", "13 JAN 1782", "kuolleet_1756-1786_mko2-3/31.htm"], ["I_LAA_NILS_ANDERSSON_WIITALA_17830118", "F_LAA_ANDERS_ANSAMAA_MARIA_SAKKO", "18 JAN 1783", "22 JAN 1783", "syntyneet_1755-1786_mko3-7/118.htm", null, null, null], ["I_LAA_MARIA_ANDERSDOTTER_WIITALA_17850610", "F_LAA_ANDERS_ANSAMAA_MARIA_SAKKO", "10 JUN 1785", "12 JUN 1785", "syntyneet_1755-1786_mko3-7/130.htm", null, null, null]];
const expectedPeople=uniqueSorted([...before.individuals.keys()].filter(id=>id!==retired).map(map).concat('I_LAA_JOHANNES_SIHTALA_18181224','I_LAA_JOHAN_SIHTALA_18270904','I_LAA_SUSANNA_ANTTILA_18320112','I_LAA_UNNAMED_ANTTILA_TWIN_18320112','I_LAA_ERIK_CHRISTOFFERSSON_SIHTALA_ANTTILA','I_LAA_MAJA_THOMASDOTTER_ANTTILA','I_LAA_MARIA_ULRIKA_ERIKSDOTTER_ANTTILA',paavola1780Children.map(x=>x[0]),paavola1780.map(x=>x[0]),ansamaaSibs,isopaloHusband,ansamaaMother,holpChildren,paavolaBrita,pietilaChildren,juusolaChildren.map(([id])=>id),'I_LAA_ANDERS_ANDERSSON_ETELA_JUUSOLA_1722','I_LAA_BRITHA_THOMASDOTTER_JUUSOLA_17780427','I_LAA_MARIA_THOMASDOTTER_TERVALUOTO_17810119','I_LAA_THOMAS_THOMASSON_OLLILA_17860223','I_LAA_CARIN_THOMASDOTTER_OLLILA_17900917',mikkolaParents,mikkolaAdditionalChildren,mikkolaHaroChildren.map(x=>x[0]),mikkolaDanskalaChildren.map(x=>x[0]),kalapudasMikkolaChildren.map(x=>x[0]),mikkolaMarriages.map(x=>x[1]),'I_LAA_JACOB_MICHELSSON_HAUTALA_17821012','I_LAA_JACOB_MICHELSSON_PIUCKA_17871020','I_LAA_CARL_ISAKSSON_HOMMONEN_MARIA_SPOUSE','I_LAA_MICHEL_JACOBSSON_PIUCKA_17411007','I_LAA_OLOF_CARLSSON_HOMMONEN_17640417','I_LAA_MARIA_CARLSDOTTER_HOMMONEN_17690226','I_LAA_EVA_CHRISTINA_CARLSDOTTER_HOMMONEN_17701211','I_LAA_MICHEL_MICHELSSON_HAUTALA_17760325','I_LAA_HENRIK_MICHELSSON_HAUTALA_17770722','I_LAA_OLOF_MICHELSSON_HAUTALA_17791127','I_LAA_ERIK_MICHELSSON_HAUTALA_17860520','I_LAA_JOHAN_JOHANSSON_PIKFELDT_HELENA_SPOUSE','I_LAA_MARIA_JOHANSDOTTER_PIKFELDT_17660821','I_LAA_JOHAN_JOHANSSON_PIKFELDT_17690505','I_LAA_HELENA_JOHANSDOTTER_PIKFELDT_17721011',johnBoomsHouseholdPeople,'I_LAA_BERNARD_MESSING_19100130','I_LAA_RICHARD_ARTHUR_MESSING_19380411','I_LAA_FREDERICK_MESSING_SON_OF_BERNARD','I_LAA_CECILIA_GENTNER_DROST_ABT1915','I_LAA_IDA_JOHANNA_HUHTONEN_PALO_ABT1893','I_LAA_LEO_GENTNER_1913','I_LAA_HERBERT_GENTNER_ABT1921','I_LAA_VIOLA_SCHOCK_PAGANINI_19190203','I_LAA_GENEVIEVE_SCHOCK_BROERMANN','I_LAA_DOLORES_SCHOCK_KUCHARCZYK_19220313','I_LAA_ELMER_KUCHARCZYK_HUSBAND_OF_DOLORES','I_LAA_JOSEPH_KUCHARCZYK_FATHER_OF_ELMER','I_LAA_FRANCES_KOZFKA_KUCHARCZYK','I_LAA_ELIZABETH_KUCHARCZYK_SUSALLA_19250817','I_LAA_JACK_KUCHARCZYK_BROTHER_OF_ELMER','I_LAA_HAROLD_LEO_SUSALLA_19240522','I_LAA_MICHAEL_JOSEPH_SUSALLA_19520907','I_LAA_RONALD_SUSALLA_SON_OF_HAROLD','I_LAA_DAVID_SUSALLA_SON_OF_MICHAEL','I_LAA_IDA_KOSAL_SCHOCK_18851127','I_LAA_JOSEPH_SCHOCK_HUSBAND_OF_IDA','I_LAA_LILLIAN_SCHOCK_CLELAND_19170620','I_LAA_GORDON_CLELAND_D20050424','I_LAA_RICHARD_CLELAND_SON_OF_LILLIAN','I_LAA_ELI_KOSAL_D19181015','I_LAA_THEODORE_KOSAL_18900920','I_LAA_LENA_KOSAL_WIFE_OF_THEODORE','I_LAA_SYLVIA_KOSAL_TERBRACK_ABT1921','I_LAA_VIOLET_KOSAL_HESSLING_19231212','I_LAA_VALENTINE_KOSAL_RUTH','I_LAA_MINNIE_BRAUCK_KOSAL','I_LAA_IRENE_CECELIA_GENTNER_1911', 'I_LAA_WERONIKA_DANILOWSKA_DYSARZ','I_LAA_ANTONI_MYSZKER_DETROIT','I_LAA_AUGUSTIN_GRUCZA_BAP1856','I_LAA_JOHANNA_GRUCZA_BAP1858','I_LAA_FRANZ_GRUCZA_BAP1865','I_LAA_JOHANN_GRUCZA_HUSBAND_DOROTHEA','I_LAA_DOROTHEA_MYKOWSKA_GRUCZA','I_LAA_MARIANNA_GRUCZA_BAP1847','I_LAA_PAULINA_GRUCZA_BAP1849','I_LAA_THEOPHIL_GRUCZA_BAP1851','I_LAA_JOHANN_GRUCZA_BAP1853','I_LAA_JOSEPH_ALEXANDER_GRUCZA_BAP1863','I_LAA_JAN_DYSARZ_18850911','I_LAA_BERNARD_DYSARZ_18870513','I_LAA_EMELIA_DYSARZ_D19160122','I_LAA_ALPHONSE_A_DYSARZ_ABT1903','I_LAA_CHARLES_EDWARD_DYSARZ_19051101','I_LAA_EMILIA_DZIADOSZ_1906','I_LAA_EMELIA_GRUCZA_DYSARZ','I_LAA_AUGUST_JAN_DYSARZ_18840204','I_LAA_CLARA_WYGOCKI_18990127','I_LAA_RICHARD_WYGOCKI_19111019','I_LAA_JOHN_WYGOCKI_D19140613','I_LAA_JAN_WYGOCKI_DETROIT','I_LAA_WILHELM_WYGOCKI_18891113','I_LAA_MATHILDA_GENTNER_WIFE_OF_STEPHEN','I_LAA_WILFRED_GENTNER_1918','I_LAA_LOUISE_GENTNER_WIFE_OF_SEBASTIAN','I_LAA_GLADYS_GENTNER_DAUGHTER_OF_SEBASTIAN','I_LAA_GUY_GENTNER_1910','I_LAA_GERALD_JEROME_OMARA_1941','I_LAA_LAWRENCE_OMARA_RITA','I_LAA_MATTHIAS_KIISKILA_18451025',wysinSiblings.map(([id])=>id),additional1904GentnerChildren,'I_LAA_LORRAINE_THERESA_GENTNER_1931','I_LAA_GEORGE_COSTELLO_SPOUSE_LORRAINE','I_LAA_SEBASTIAN_GENTNER_1876','I_LAA_STEPHEN_GENTNER_1879','I_LAA_HELEN_DYSARZ_18910208','I_LAA_TEOFIL_DYSARZ_18880903','I_LAA_EDWARD_FRANCIS_DYSARZ_18931010','I_LAA_JOSEPH_DYSARZ_1864','I_LAA_ANTONINA_MALEWSKA_1869','I_LAA_CARL_DYSARZ_WYSIN','I_LAA_FRANCISCA_ASZYK_WYSIN','I_LAA_CARL_JOHANSSON_ALATALO_18520612','I_LAA_JEMINA_ALATALO_18540206','I_LAA_RITA_OMARA_GENTNER','I_LAA_LANNY_GENTNER_JOSEPH_JOYCE','I_LAA_THEODORE_GENTNER_1914','I_LAA_LAVERNE_GENTNER_1924','I_LAA_SHIRLEY_M_KANABY','I_LAA_DAVID_A_GENTNER_1958','I_LAA_RUTH_MARIE_GENTNER_1952','I_LAA_CAROLINE_HUNSINGER_GENTNER','I_LAA_AGNES_MATILDA_GENTNER_KOSAL','I_LAA_ARMEAN_KOSAL','I_LAA_JOSEPH_A_GENTNER_1926','I_LAA_JOYCE_E_DROPIEWSKI_GENTNER','I_LAA_JAMES_B_GENTNER','I_LAA_EMMA_C_GEIGER_GENTNER','I_LAA_DUANE_GENTNER_SON_OF_LELAND','I_LAA_MELVIN_J_GENTNER','I_LAA_CHARLES_L_GENTNER','I_LAA_MARTHA_C_GENTNER','I_LAA_LELAND_C_GENTNER','I_LAA_LENORA_G_GENTNER','I_LAA_BERNARD_GEORGE_GENTNER','I_LAA_MARY_J_VOLMERING_GENTNER','I_LAA_JOSEPH_B_GENTNER','I_LAA_AUGUST_GENTNER_SON_OF_ANTHONY','I_LAA_VIRGINIA_WRUBEL_BOOMS','I_LAA_GREGORY_JAMES_BOOMS_1961','I_LAA_MARCUS_EPPENBROCK_1902','I_LAA_ROMANUS_EPPENBROCK_1907','I_LAA_HELEN_EPPENBROCK_BOOMS','I_LAA_LEROY_BOOMS_1910','I_LAA_MARVIN_BOOMS_1936','I_LAA_FRANZ_ANTON_GENTNER','I_LAA_MARIA_JOSEPHA_HORMUTH','I_LAA_LOUISA_GENTNER_EPPENBROCK','I_LAA_JOSEPH_EPPENBROCK_1872','I_LAA_JEANNE_SAVONNET',laterRantaChildren.map(x=>x[0]),'I_LAA_MARY_ROSE_COOK_1896','I_LAA_BEATRICE_A_GENTNER_1924','I_LAA_MARVIN_A_GENTNER_1926',newParkkalaSiblings,firstEliasFather,firstEliasMother,donnaNewPeople,pakulskiPeople,ellisPeople,kapralyPeople,'I_LAA_JACOB_GENTNER_1867','I_LAA_MAGDALENA_ESSENMACHER_1870','I_LAA_AUGUST_GENTNER_1891','I_LAA_ORRIN_GENTNER_1893','I_LAA_ARTHUR_GENTNER_1896','I_LAA_EDNA_IRENE_GENTNER_1900','I_LAA_GENEVIEVE_M_GENTNER_1903','I_LAA_HARRY_PARKER_ZICKEL','I_LAA_NORMAN_L_GENTNER_1905','I_LAA_BERNETTA_ROSE_GENTNER_1907','I_LAA_GERALD_W_HIGGINS_1906','I_LAA_BLAIR_W_HIGGINS_1929','I_LAA_JAMES_A_HIGGINS_1932','I_LAA_ALOYSIUS_BARNOFF_1901','I_LAA_HELEN_R_BILLYK',celiaPersonId,josephCebulskiId,robertCebulskiId,helenKussyId,maryAnnCebulskiId,albertLewandowskiId,erwinLewandowskiId,francesCebulskiId,helenJanegoId,frankJanegoId,morellBucheleId,stefanCebulskiId,williamCebulskiId,eduardWroblewskiId,split,father,mother,rantaWife,eliasWife,kemiMother,kemiBrother,moliis,moliisFather,moliisMother,kastariFather,kastariMother,olderKastariFather,olderKastariMother,kalapudasSistersFather,kalapudasSistersMother,earlierKastariFather,earlierKastariMother,niemiFather,niemiMother,niemiTwin,niemiWife,juhoSivula,ristiinaSivula,mattiSivula,britaJusola,luigiBuccoRosa,anastasiaRosa,...johanDaughters,parikkalaMaria,herralaFather,herralaMother,...deeperHerrala.slice(0,2),...deeperLehtola.slice(0,2),earlierHouseholds.flatMap(x=>[x.h,x.w]),[...kastariChildren.keys()],[...rantaChildren.keys()],[...eliasChildren.keys()],rantaNext.flatMap(x=>[x.w,x.c]),thomasRantaSon,rantaOrigins.flatMap(x=>[x.dad,x.mom]),perhoOrigins.flatMap(x=>x.slice(2)),perhoKids.map(x=>x[0]),saintNorbertPoirier,'I_LAA_ERIC_ERIKSSON_EKOLUOMA_1794','I_LAA_LISA_JACOBSDOTTER_NAARASLUOMA_1790','I_LAA_CAISA_LISA_ERICSDOTTER_EKOLUOMA_1816','I_LAA_JACOB_ERICSSON_EKOLUOMA_1823','I_LAA_HERMAN_ERICSSON_EKOLUOMA_1828','I_LAA_SUSANNA_ERICSDOTTER_EKOLUOMA_1832','I_LAA_MARGUERITE_DUGAS_ARSENAULT','I_LAA_ABRAHAM_ARSENAULT_1678','I_LAA_JEANNE_GODET_ARSENAULT','I_LAA_PAUL_ARSENEAU_GODET','I_LAA_MAGDELAINE_HEBERT_ARSENEAU','I_LAA_MARIA_GABRIELSDOTTER_PERAMAKI_1820','I_LAA_JOHAN_JOHANSSON_HARONEN_1851','I_LAA_JOHAN_JAKOB_MATTSSON_HOSIASLUOMA_1843','I_LAA_MARIA_LOVISA_SAMUELSDOTTER_HOSIASLUOMA_1843','I_LAA_HEDVIG_SOFIA_HOSIASLUOMA_18651118','I_LAA_MATTIAS_HOSIASLUOMA_18680708','I_LAA_SAMUEL_JOHANSSON_ARO_1819','I_LAA_SERAPHIA_JOHANSDOTTER_ARO_1820','I_LAA_JOHAN_SIMONSSON_PERNU_1785','I_LAA_MARIA_CARLSDOTTER_KAYRA_1785','I_LAA_MARGARETA_JOHANSDOTTER_PUITTI_18110117','I_LAA_GILBERT_BEAUGRAND_CHAMPAGNE_SOREL','I_LAA_ANGELIQUE_ST_MARTIN_SOREL','I_LAA_LEOCADIE_AUBUCHON_SOREL','I_LAA_ALBINA_AURORE_CHAMPAGNE_18860221', 'I_LAA_KATARZYNA_OWCZARCZAK_18920123', 'I_LAA_EDMUND_OWCZARZAK_19030613'));
assert.deepEqual([...after.individuals.keys()].sort(),expectedPeople,'Only approved people may be added or retired');
assert.deepEqual([...after.families.keys()].sort(),uniqueSorted([...before.families.keys()].map(mapFamily).concat('F_LAA_ERIK_SIHTALA_MAJA_THOMASDOTTER','F_LAA_MARIA_ULRIKA_ANTTILA_SUSANNA',paavola1780.map(x=>x[2]),isopaloFamily,holpFamily,hannukselaFamily,'F_LAA_ANDERS_ANDERSSON_ETELA_JUUSOLA_CHILDREN',mikkolaBirthFamily,mikkolaMarriages.map(x=>x[2]),'F_LAA_CARL_HOMMONEN_MARIA_EILOLA','F_LAA_MICHEL_PIUCKA_MARIA_EILOLA','F_LAA_JOHAN_PIKFELDT_HELENA_EILOLA','F_LAA_ANDERS_LATTUNEN_HELENA_EILOLA','F_LAA_JOHN_BOOMS_ELIZABETH_BISCHER','F_LAA_BERNARD_MESSING_ROSALINE_BOOMS','F_LAA_BENJAMIN_PALO_IDA_HUHTONEN','F_LAA_JOSEPH_SCHOCK_IDA_KOSAL','F_LAA_HAROLD_SUSALLA_ELIZABETH_KUCHARCZYK','F_LAA_MICHAEL_SUSALLA_PARENT_OF_DAVID','F_LAA_JOSEPH_KUCHARCZYK_FRANCES_KOZFKA','F_LAA_ELMER_KUCHARCZYK_DOLORES_SCHOCK','F_LAA_GORDON_CLELAND_LILLIAN_SCHOCK','F_LAA_VALENTINE_KOSAL_MINNIE_BRAUCK','F_LAA_THEODORE_KOSAL_LENA','F_LAA_TEOFIL_DYSARZ_WERONIKA_DANILOWSKA','F_LAA_ANTONI_MYSZKER_AUGUSTINA_DYSARZ','F_LAA_JOHANN_GRUCZA_DOROTHEA_MYKOWSKA','F_LAA_CHARLES_DYSARZ_EMILIA_DZIADOSZ','F_LAA_JOHANN_DYSARZ_EMELIA_GRUCZA','F_LAA_JAN_WYGOCKI_THERESIA_DYSARSZ','F_LAA_STEPHEN_GENTNER_MATHILDA','F_LAA_SEBASTIAN_GENTNER_LOUISE','F_LAA_LAWRENCE_OMARA_RITA_GENTNER','F_LAA_JOSEPH_DYSARZ_ANTONINA_MALEWSKA','F_LAA_CARL_DYSARZ_FRANCISCA_ASZYK','F_LAA_LAVERNE_GENTNER_SHIRLEY_KANABY','F_LAA_AUGUST_GENTNER_CAROLINE_HUNSINGER','F_LAA_ARMEAN_KOSAL_AGNES_GENTNER','F_LAA_JOSEPH_A_GENTNER_JOYCE_DROPIEWSKI','F_LAA_LELAND_GENTNER_EMMA_GEIGER','F_LAA_JOSEPH_B_GENTNER_MARTHA_C','F_LAA_BERNARD_GENTNER_MARY_VOLMERING','F_LAA_MARVIN_BOOMS_VIRGINIA_WRUBEL','F_LAA_LEROY_BOOMS_HELEN_EPPENBROCK','F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH','F_LAA_JOSEPH_EPPENBROCK_LOUISA_GENTNER','F_LAA_MIVILLE_SAVONNET','F_LAA_ORRIN_GENTNER_MARY_ROSE_COOK','F_LAA_GEORGE_COSTELLO_LORRAINE_GENTNER',firstEliasOrigin,donnaLuczakFamily,donnaGauzaFamily,pakulskiHouseholds,ellisHouseholds,kapralyHousehold,'F_LAA_JACOB_GENTNER_MAGDALENA_ESSENMACHER','F_LAA_GERALD_HIGGINS_BERNETTA_GENTNER','F_LAA_ALOYSIUS_BARNOFF_EDNA_GENTNER','F_LAA_HARRY_ZICKEL_GENEVIEVE_GENTNER','F_LAA_JOSEPH_M_BORON_HELEN_BILLYK',cebulskiFamilyId,lewandowskiFamilyId,robertOriginId,janegoFamilyId,bucheleFamilyId,origin,ranta,elsila,eliasFamily,kemiFamilies,moliisFamily,moliisOrigin,kastariOrigin,olderKastariOrigin,kalapudasSistersFamily,earlierKastariOrigin,niemiOrigin,johnBuccoFamily,niemiMarriage,sivulaParents,herralaFamily,deeperHerrala[2],deeperLehtola[2],earlierHouseholds.map(x=>x.f),rantaNext.map(x=>x.f),rantaOrigins.map(x=>x.fam),perhoOrigins.map(x=>x[1]),'F_LAA_ERIC_EKOLUOMA_LISA_NAARASLUOMA','F_LAA_PIERRE_ARSENAULT_MARGUERITE_DUGAS','F_LAA_ABRAHAM_ARSENAULT_JEANNE_GODET','F_LAA_PAUL_ARSENEAU_MAGDELAINE_HEBERT','F_LAA_JOHAN_HARONEN_BEATA_HELLMAN','F_LAA_JOHAN_HOSIASLUOMA_MARIA_SAMUELSDOTTER','F_LAA_SAMUEL_ARO_SERAPHIA_JOHANSDOTTER','F_LAA_JOHAN_SIMONSSON_MARIA_CARLSDOTTER_PERNU','F_LAA_GILBERT_BEAUGRAND_ANGELIQUE_ST_MARTIN','F_LAA_SIMON_CHAMPAGNE_LEOCADIE_AUBUCHON')),'Only approved households may be added or consolidated');
assert.deepEqual(validateGedcomFamilyGraph(after),[]);
const josephSchock1940=after.individuals.get("I_LAA_JOSEPH_SCHOCK_HUSBAND_OF_IDA");
assert.ok(savedRecordsForIndividual(josephSchock1940,after.sources).some(record=>record.title.includes("1940 U.S. census") && record.title.includes("Joseph Schock")));

const zickel = 'I_LAA_HARRY_PARKER_ZICKEL';
const zickelFamily = 'F_LAA_HARRY_ZICKEL_GENEVIEVE_GENTNER';
const zickelBlock = effective.split(/(?=^0 @)/m).find(b=>b.startsWith(`0 @${zickel}@ INDI`));
const zickelFamilyBlock = effective.split(/(?=^0 @)/m).find(b=>b.startsWith(`0 @${zickelFamily}@ FAM`));
assert.match(zickelBlock, /1 BIRT\n2 DATE 23 AUG 1902\n2 PLAC Detroit/);
assert.match(zickelBlock, /1 DEAT\n2 DATE 15 AUG 1965\n2 SOUR/);
assert.match(zickelBlock, /1 MILI U\.S\. Coast Guard Reserve, World War II/);
assert.match(zickelBlock, /1 BURI\n2 PLAC Holy Sepulchre Catholic Cemetery/);
assert.match(zickelFamilyBlock, /1 MARR\n2 DATE 26 NOV 1931\n2 NOTE/);
assert.doesNotMatch(zickelFamilyBlock, /^1 CHIL /m, 'Do not publish potentially living descendants from a historical obituary');
const zickelRecord = savedRecordsForIndividual(after.individuals.get(zickel), after.sources).find(r=>r.title.includes('Zickel obituary'));
assert.match(zickelRecord.url, /7a91b5ed-b1ce-459c-970c-3437f53a013e/);
const edwinRecords = savedRecordsForIndividual(after.individuals.get('I352464435563'), after.sources);
const epitomeRecord = edwinRecords.find(record => record.title === 'Lehigh University Epitome, 1948: Edwin McMichael elected to Phi Beta Kappa');
assert.ok(epitomeRecord, 'The original yearbook should appear in Edwin’s Saved records');
assert.equal(epitomeRecord.url, 'https://archive.org/details/epitomeyearbook172lehi/page/n311/mode/1up');
assert.match(epitomeRecord.detail, /December 1947/);

const josephCebulskiBlock=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+josephCebulskiId+'@ INDI'));
assert.equal(primaryFamilyOfOrigin(after.individuals.get(josephCebulskiId)),cebulskiFamilyId);
const frankCebulskiHousehold=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+cebulskiFamilyId+'@ FAM'));
assert.ok(frankCebulskiHousehold.includes('1 HUSB @I352464381960@\n1 WIFE @'+celiaPersonId+'@\n1 CHIL @'+maryAnnCebulskiId+'@\n1 CHIL @'+josephCebulskiId+'@'));
assert.match(josephCebulskiBlock,/1 BIRT\n2 DATE ABT 1910/);
assert.match(josephCebulskiBlock,/1 DEAT\n2 DATE 1962/);
for(const citation of ['S_LAA_OWOSSO_1930_CEBULSKI_HOUSEHOLD','S_LAA_OWOSSO_JOSEPH_F_CEBULSKI_1962_INDEX']){assert.ok(after.sources.has(citation));assert.ok(josephCebulskiBlock.includes(' SOUR @'+citation+'@'));}


// Original Merijärvi and Salo sources document the existing split profile
// without changing family membership or assigning the heir list to a different man.
const oldMattiBlock=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+split+'@ INDI'));
assert.match(oldMattiBlock,/1 BIRT\n2 DATE 11 AUG 1785/);
assert.match(oldMattiBlock,/1 BAPM\n2 DATE 14 AUG 1785/);
assert.match(oldMattiBlock,/1 DEAT\n2 DATE 17 JUN 1829/);
assert.match(oldMattiBlock,/1 BURI\n2 DATE 24 JUN 1829/);
for(const source of ['S_LAA_MERIJARVI_MATTS_KAUPPILA_BAPTISM_1785','S_LAA_MERIJARVI_MATTS_KAUPPILA_BURIAL_1829','S_LAA_SALO_MATTS_KAUPPILA_ESTATE_1829']){
 assert.ok(oldMattiBlock.includes(' SOUR @'+source+'@'));
 assert.ok(after.sources.has(source));
}

const helenaRecord=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @I352049443924@ INDI'));
assert.match(helenaRecord,/1 BAPM\n2 DATE 22 SEP 1782/);
assert.match(helenaRecord,/1 BURI\n2 DATE 19 AUG 1834/);
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352049443924')),'F2321');
for(const id of ['F724','F725']){
 const record=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+id+'@ FAM'));
 assert.match(record,/2 SOUR @S_LAA_MERIJARVI_KAUPPILA_RUBIN_MARRIAGES_1809@/);
}

const thomasRantaRecord=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+thomasRantaSon+'@ INDI'));
assert.equal(primaryFamilyOfOrigin(after.individuals.get(thomasRantaSon)),'F_LAA_HENRIK_RANTA_ANNA_SALO');
assert.match(thomasRantaRecord,/1 BIRT\n2 DATE 6 JUL 1823/);
assert.match(thomasRantaRecord,/1 CHR\n2 DATE 20 JUL 1823/);
assert.ok(thomasRantaRecord.includes('/95.htm'));

const replaceChild=(children,oldId,newId)=>children.flatMap(id=>id===oldId?(newId?[newId]:[]):[id]);
const shape=f=>({husb:f.husb,wife:f.wife,children:uniqueSorted(f.children)});
assert.deepEqual(shape(after.families.get(mikkolaBirthFamily)),shape({husb:mikkolaParents[0],wife:mikkolaParents[1],children:[...mikkolaDaughters,...mikkolaAdditionalChildren]}));
assert.equal(after.families.get(mikkolaBirthFamily).marriage.date,'5 JAN 1773');
for(const [id,spouseFamilies] of mikkolaDaughters.map((id,index)=>[id,[
 ['F_LAA_THOMAS_BENGTILA_ANNA_MIKKOLA'],
 ['F_LAA_LARS_TAKALO_EILOLA_MARIA_MIKKOLA'],
 ['F_LAA_ELIAS_RANTA_EILOLA_MIKKOLA','F_LAA_CARL_MOLIIS_LISA_MIKKOLA'],
][index]])){
 const daughter=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(daughter),mikkolaBirthFamily);
 assert.deepEqual([...daughter.fams].sort(),spouseFamilies.sort());
}
assert.ok(!after.families.has('F364'));
assert.deepEqual(shape(after.families.get('F1882')),shape({husb:'I352459908350',wife:'I352459908362',children:['I40538616291','I40538616293','I_LAA_BRITHA_THOMASDOTTER_JUUSOLA_17780427','I_LAA_MARIA_THOMASDOTTER_TERVALUOTO_17810119','I_LAA_THOMAS_THOMASSON_OLLILA_17860223','I_LAA_CARIN_THOMASDOTTER_OLLILA_17900917']}));
assert.ok(!after.individuals.has('I40538616270'));
assert.ok(!after.individuals.has('I40538615744'));
assert.deepEqual(shape(after.families.get('F383')),shape(before.families.get('F383')));
for(const [id,date,scan] of [['I40538616293','15 JAN 1788',20],['I_LAA_THOMAS_THOMASSON_OLLILA_17860223','23 FEB 1786',16],['I_LAA_CARIN_THOMASDOTTER_OLLILA_17900917','17 SEP 1790',25]]){
 const profile=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(profile),'F1882');
 assert.equal(profile.birth.date,date);
 assert.ok(savedRecordsForIndividual(profile,after.sources).some(x=>x.url?.endsWith('/'+scan+'.htm')));
}
assert.ok(savedRecordsForIndividual(after.individuals.get('I352459908362'),after.sources).some(x=>x.url?.endsWith('/183.htm')));
for(const [id,birth,baptism,scan] of [
 ['I_LAA_BRITHA_THOMASDOTTER_JUUSOLA_17780427','27 APR 1778','28 APR 1778','ik547/8.htm'],
 ['I_LAA_MARIA_THOMASDOTTER_TERVALUOTO_17810119','19 JAN 1781','20 JAN 1781','ik57/114.htm'],
]){
 const p=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(p),'F1882');
 assert.equal(p.birth.date,birth);
 assert.ok(p.rawLines.join('\n').includes('1 BAPM\n2 DATE '+baptism));
 assert.ok(savedRecordsForIndividual(p,after.sources).some(x=>x.url?.endsWith(scan)));
 assert.deepEqual(p.fams,[]);
}

for(const [index,date] of ['21 JAN 1778','9 MAR 1781','2 APR 1789'].entries()){
 const child=after.individuals.get(mikkolaAdditionalChildren[index]);
 assert.equal(primaryFamilyOfOrigin(child),mikkolaBirthFamily);
 assert.equal(child.birth.date,date);
}
for (const [id,partner,family,date,scan] of mikkolaMarriages) {
 const household=after.families.get(family);
 const person=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(person),mikkolaBirthFamily);
 assert.deepEqual(person.fams,[family]);
 assert.deepEqual(after.individuals.get(partner).fams,[family]);
 assert.deepEqual([household.husb,household.wife].sort(),[id,partner].sort());
 assert.equal(household.marriage.date,date);
 const children=family==='F_LAA_THOMAS_MIKKOLA_LISA_HARO'?mikkolaHaroChildren:family==='F_LAA_JORAN_MIKKOLA_CARIN_DANSKALA'?mikkolaDanskalaChildren:kalapudasMikkolaChildren;
 assert.deepEqual(household.children,children.map(x=>x[0]));
 for (const [childId,birth,scan] of children) {
  const child=after.individuals.get(childId);
  assert.equal(primaryFamilyOfOrigin(child),family);
  assert.equal(child.birth.date,birth);
  assert.ok(savedRecordsForIndividual(child,after.sources).some(r=>r.url.endsWith('/'+scan+'.htm')));
 }
 assert.ok(savedRecordsForIndividual(person,after.sources).some(x=>x.url.endsWith('/'+scan+'.htm')));
}
const carinRecord=savedRecordsForIndividual(after.individuals.get(mikkolaAdditionalChildren[2]),after.sources);
assert.ok(carinRecord.some(x=>x.url.endsWith('/syntyneet-vihityt-kuolleet_1782-1840_ik337/22.htm')));


// Donna: indexed civil register evidence adds only documented relatives.
assert.deepEqual(shape(after.families.get('F47')),shape({...before.families.get('F47'),children:[...before.families.get('F47').children,...donnaNewPeople.slice(0,2)]}));
for (const [id,year] of donnaNewPeople.slice(0,2).map((id,i)=>[id,['1881','1885'][i]])) {
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F47');
 assert.equal(after.individuals.get(id).birth.date,year);
}
assert.equal(after.individuals.get('I352464242888').birth.date,'ABT 1878');
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352464242888')),'F47');
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352548405293')),donnaLuczakFamily);
assert.deepEqual(shape(after.families.get(donnaLuczakFamily)),shape({husb:donnaNewPeople[2],wife:null,children:['I352548405293']}));
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352548405292')),donnaGauzaFamily);
assert.deepEqual(shape(after.families.get(donnaGauzaFamily)),shape({husb:donnaNewPeople[3],wife:null,children:['I352548405292']}));
assert.deepEqual(shape(after.families.get('F1974')),shape(before.families.get('F1974')));
const twinsSource='S_LAA_PA_BIRTH_INDEX_TWINS_1911';
assert.ok(after.sources.has(twinsSource));
for (const [id,cert] of [['I352464242903','176279'],['I352464242908','176280']]) {
  assert.equal(after.individuals.get(id).birth.date,'9 Nov 1911');
  assert.equal(after.individuals.get(id).birth.place,'Union Township, Lawrence County, Pennsylvania, USA');
  assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),primaryFamilyOfOrigin(before.individuals.get(id)));
  const block=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+id+'@ INDI'));
  assert.ok(block.includes('SOUR @'+twinsSource+'@')&&block.includes(cert));
}
assert.deepEqual(shape(after.families.get('F2094')),shape(before.families.get('F2094')));

assert.ok(after.sources.has('S_LAA_DRAUGAS_1939_LIEPINAITIS_FUNERAL'));
assert.ok(effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @I352464221724@ INDI')).includes('S_LAA_DRAUGAS_1939_LIEPINAITIS_FUNERAL'));
assert.deepEqual(shape(after.families.get('F2400')),shape(before.families.get('F2400')));
assert.equal(after.families.get('F2400').marriage.date,'28 September 1800');
assert.equal(after.families.get('F336').marriage.date,'1837');

const donnaEvidenceBlock = id => effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+id+'@ '));
for (const id of ['F804','F805','F336']) {
 assert.deepEqual(shape(after.families.get(id)),shape(before.families.get(id)));
}
assert.equal(after.families.get('F804').marriage.date,'1830');
assert.match(donnaEvidenceBlock('F804'),/marriage entry 6\/1830: Norbertus Pakulski, 29, and Catharina Kałużnianka, 23/);
assert.match(donnaEvidenceBlock('I352548405292'),/parallel entries, not separate identity evidence/);
assert.ok(!after.families.get(donnaGauzaFamily).wife);
assert.deepEqual(shape(after.families.get(pakulskiHouseholds[0])),shape({husb:'I352503207640',wife:pakulskiPeople[0],children:[pakulskiPeople[1]]}));
assert.deepEqual(shape(after.families.get(pakulskiHouseholds[1])),shape({husb:pakulskiPeople[2],wife:pakulskiPeople[0],children:pakulskiPeople.slice(3)}));
assert.equal(after.families.get(pakulskiHouseholds[0]).marriage.date,'1872');
assert.equal(after.families.get(pakulskiHouseholds[1]).marriage.date,'1875');
assert.equal(primaryFamilyOfOrigin(after.individuals.get(pakulskiPeople[1])),pakulskiHouseholds[0]);
assert.equal(after.individuals.get(pakulskiPeople[1]).death.date,'1886');
assert.deepEqual(shape(after.families.get('F336')),shape(before.families.get('F336')));
assert.deepEqual(after.individuals.get('I352503207639').birth,before.individuals.get('I352503207639').birth);
assert.match(donnaEvidenceBlock('I352503207639'),/index gives age 87/);


assert.ok(after.sources.has('S_LAA_BASIA_ZERKOW_PAKULSKI_GAUZA'));
// The 1940 namesake is too young to be Joseph’s father; correct only the two copied residences.
const donnaFatherId='I352475391979';
const donnaFatherAfter=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+donnaFatherId+'@ INDI'));
assert.doesNotMatch(donnaFatherAfter,/1 RESI\n2 DATE (?:1935|1940)\n/);
assert.match(donnaFatherAfter,/1 DEAT\n2 DATE 15 Jun 1913/);
assert.match(donnaFatherAfter,/sheet 18B, line 69/);
assert.deepEqual(shape(after.families.get('F2007')),shape(before.families.get('F2007')));
assert.ok(after.sources.has('S_LAA_CT_WATERTOWN_1940_LIEPONAITIS'));


for (const [child,fam,h,w] of perhoOrigins) {
 assert.deepEqual(shape(after.families.get(fam)),shape({husb:h,wife:w,children:[child]}));
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(child)),fam);
 assert.ok(after.individuals.get(child).fams.includes(niemiOrigin));
}
assert.equal(after.individuals.get(niemiFather).birth.date,'23 FEB 1834');
assert.equal(after.individuals.get(niemiMother).birth.date,'1834');
for (const [id,birth,death] of perhoKids) {
 const child=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(child),niemiOrigin);
 assert.equal(child.birth.date,birth);
 if(death)assert.equal(child.death.date,death);
}
for (const x of rantaOrigins) {
 assert.deepEqual(shape(after.families.get(x.fam)),shape({husb:x.dad,wife:x.mom,children:[x.kid]}));
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(x.kid)),x.fam);
 assert.equal(after.individuals.get(x.kid).birth.date,x.birth);
 const family=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+x.fam+'@ FAM'));
 assert.ok(family.includes('1 MARR\n2 DATE '+x.marr));
 assert.ok(family.includes('/'+x.vm+'.htm'));
 assert.ok(family.includes('/'+x.house+'.htm'));
 const kid=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+x.kid+'@ INDI'));
 assert.ok(kid.includes('/'+x.vbr+'.htm'));
 if(x.bapt)assert.ok(kid.includes('1 CHR\n2 DATE '+x.bapt));
 assert.ok(after.individuals.get(x.dad).fams.includes(x.fam));
}
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I40538615718')),'F158');
for(const x of rantaNext){
 assert.deepEqual(shape(after.families.get(x.f)),shape({husb:x.h,wife:x.w,children:x.f==='F_LAA_HENRIK_RANTA_ANNA_SALO'?[x.c,thomasRantaSon]:[x.c,...laterRantaChildren.map(kid=>kid[0])]}));
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(x.h)),ranta);
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(x.c)),x.f);
 assert.equal(after.individuals.get(x.c).birth.date,x.birth);
 assert.ok(after.individuals.get(x.h).fams.includes(x.f));
 const family=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+x.f+'@ FAM'));
 assert.ok(family.includes('1 MARR\n2 DATE '+x.marriage));
 assert.ok(family.includes('/156.htm'));
 const child=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+x.c+'@ INDI'));
 assert.ok(child.includes('1 CHR\n2 DATE 9 DEC 1821'));
 assert.ok(child.includes('/'+x.scan+'.htm'));
}
for(const [id,f] of before.families){
 if(mapFamily(id)!==id) continue;
 const expected={husb:map(f.husb),wife:map(f.wife),children:f.children.map(map)};
 switch(id){
  case 'F31': expected.children=replaceChild(expected.children,'I40539171385',null); break;
  case 'F1172': expected.children.push('I79006781078','I79006781081'); break; // state birth file 236970 and 1941 Newell notice
  case 'F2892': expected.children=expected.children.filter(id=>!['I79006781078','I79006781081','I352123196723','I352123196721'].includes(id)); break;
  case 'F1452': expected.children=replaceChild(expected.children,'I40538616866',null); break;
  case 'F276': expected.children=expected.children.filter(id=>!ohrMoved.includes(id)); break;
  case 'F277': expected.children.push(...ohrMoved); break;
  case 'F105': expected.children.push('I_LAA_MATTHIAS_KIISKILA_18451025'); break;
  case 'F1501': expected.children.push('I_LAA_JEMINA_ALATALO_18540206','I_LAA_CARL_JOHANSSON_ALATALO_18520612'); break;
  case 'F2034': expected.children=replaceChild(expected.children,'I40538616806','I352470357795'); break;
  case 'F371': expected.children=replaceChild(expected.children,'I40538616282',null); break;
  case 'F370': expected.children=replaceChild(expected.children,elsaPajari,parikkalaMaria); break;
  case 'F39': expected.children=expected.children.filter(child=>!niemiReassigned.includes(child)).concat(before.families.get('F40').children,before.families.get('F41').children); break;
  case 'F1886': expected.children.push(ansamaaMother,...ansamaaSibs); break;
  case 'F1700': expected.wife=paavolaBrita; expected.children=[...expected.children,...pietilaChildren]; break;
  case 'F1456': expected.children=expected.children.filter(id=>!hannukselaChildren.includes(id)); break;
  case 'F831': expected.children.push(...juusolaChildren.map(([id])=>id)); break;
  case 'F1882': expected.children.push(...before.families.get('F364').children,'I_LAA_BRITHA_THOMASDOTTER_JUUSOLA_17780427','I_LAA_MARIA_THOMASDOTTER_TERVALUOTO_17810119','I_LAA_THOMAS_THOMASSON_OLLILA_17860223','I_LAA_CARIN_THOMASDOTTER_OLLILA_17900917'); break;
  case 'F375': expected.children.push(...before.families.get('F2666').children,...newParkkalaSiblings); break;
  case 'F988': expected.children=replaceChild(expected.children,'I350002089607',null); break;
  case 'F725': expected.husb=split; break;
  case 'F792': expected.children=replaceChild(expected.children,'I352049443923',split); break;
  case 'F368': expected.children.push('I352058293354'); break;
  case 'F2491': expected.children=replaceChild(expected.children,'I40538615771',null); break;
  case 'F2955': expected.children=replaceChild(expected.children,retired,null); break;
  case 'F1982': expected.husb='I40538615771'; break;
  case 'F587': expected.children=replaceChild(expected.children,rouvillePoirier,null); break;
  case 'F47': expected.children.push(...donnaNewPeople.slice(0,2)); break;
  case 'F1559': expected.children.push(eduardWroblewskiId); break;
  case 'F1020': expected.children.push('I352435524214'); break; // documented secondary stepfamily, not a birth-family reassignment
  case 'F1617': expected.husb=saintNorbertPoirier; break;
  case 'F1673': expected.husb='I48588906722'; break;
  case 'F715': expected.children=replaceChild(replaceChild(expected.children,johnBucco,null),'I352094788860',null); break;
  case 'F2269': expected.children.push('I_LAA_KATARZYNA_OWCZARCZAK_18920123','I_LAA_EDMUND_OWCZARZAK_19030613'); break;
  case 'F537': expected.children.push('I_LAA_ALBINA_AURORE_CHAMPAGNE_18860221'); break;
  case 'F798': expected.children=replaceChild(expected.children,'I350041064177',null); break;
  case 'F1253': expected.children=replaceChild(expected.children,'I352058969978',null).concat(before.families.get('F1081').children.map(map)); break;
  case 'F1967': expected.children.push(...before.families.get('F1080').children.map(map)); break;
  case 'F395': expected.children=replaceChild(expected.children,'I79003190525',null); break;
  case 'F2342': expected.children=expected.children.filter(child=>!['I48588906705','I48588906722'].includes(child)); break;
  case 'F2345': expected.children.push('I_LAA_MARIA_GABRIELSDOTTER_PERAMAKI_1820'); break;
  case 'F765': expected.wife=britaJusola; expected.children=expected.children.filter(id=>id!=='I40538615796'&&!mislinkedJoranssons.includes(id)); break;
  case 'F795': expected.children=replaceChild(expected.children,'I79014378163',null).concat('I40538615796',johanDaughters); break;
  case 'F2383': expected.children=replaceChild(expected.children,'I350181028221',null); break; // the 1706 marriage documents a different Marie Aubois
 }
 assert.deepEqual(shape(after.families.get(id)),shape(expected),id+' family membership');
}
assert.deepEqual(shape(after.families.get(origin)),shape({husb:father,wife:mother,children:['I40538615771']}));
for(const [person,family] of [[split,'F792'],['I352058293354','F368'],['I40538615771',origin],['I40538615796','F795'],['I40538615802','F864']]){
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(person)),family,person+' biological family');
}
assert.deepEqual(after.relationships.filter(r=>r.type==='parent'&&r.to==='I79006781078').map(r=>r.from).sort(),['I352123196717','I79005865805']);
assert.equal(after.individuals.get('I40538615802').famc.find(f=>f.familyId==='F2445')?.pedigree,'step');
const changedFamilies=new Set(['F715','F725','F792','F368','F2491','F2955','F1982','F765','F795','F864','F2445']);
const changedChildren=new Set([split,'I352049443923','I352058293354','I40538615771','I40538615796','I40538615802','I40538615865',retired]);
const key=r=>[r.from,r.to,r.type,r.familyId].join('|');
const afterKeys=new Set(after.relationships.map(key));
for(const r of before.relationships){
 if(r.familyId==='F2892'&&r.type!=='spouse'&&['I79006781078','I79006781081','I79006781083','I79006781079'].includes(r.to)) continue;
 if(r.familyId==='F31'&&r.type!=='spouse'&&r.to==='I40539171385') continue;
 if(r.familyId==='F1700'&&r.type==='spouse'&&[r.from,r.to].includes('I350197971021')) continue;
 if(r.familyId==='F1456'&&r.type!=='spouse'&&hannukselaChildren.includes(r.to)) continue;
 if(r.familyId==='F1452'&&r.type!=='spouse'&&r.to==='I40538616866') continue;
 if(r.familyId==='F276'&&r.type!=='spouse'&&ohrMoved.includes(r.to)) continue;
 if(r.familyId==='F2034'&&r.type!=='spouse'&&r.to==='I40538616806') continue;
 if(r.familyId==='F371'&&r.type!=='spouse'&&r.to==='I40538616282') continue;
 if(r.familyId==='F370'&&r.type!=='spouse'&&r.to===elsaPajari) continue;
 if(r.familyId==='F798'&&r.type!=='spouse'&&r.to==='I40538616851') continue;
 if(r.familyId==='F1253'&&r.type!=='spouse'&&r.to==='I352058970749') continue;
 if(r.familyId==='F395'&&r.type!=='spouse'&&r.to==='I79003190525') continue;
 if(r.familyId==='F39'&&r.type!=='spouse'&&niemiReassigned.includes(r.to)) continue;
 if(r.familyId==='F587'&&r.type!=='spouse'&&r.to===rouvillePoirier) continue;
 if(r.familyId==='F1617'&&r.type==='spouse'&&[r.from,r.to].includes(rouvillePoirier)) continue;
 if(r.familyId==='F1673'&&r.type==='spouse'&&[r.from,r.to].includes('I40538615019')) continue;
 if(r.familyId==='F988'&&r.type!=='spouse'&&r.to==='I350002089607') continue;
 if(r.familyId==='F2342'&&r.type!=='spouse'&&['I48588906705','I48588906722'].includes(r.to)) continue;
 if(r.familyId==='F2383'&&r.type==='parent'&&r.to==='I350181028221') continue;
 if(changedFamilies.has(r.familyId)||(r.type!=='spouse'&&changedChildren.has(r.to))) continue;
 const mapped={...r,from:map(r.from),to:map(r.to),familyId:mapFamily(r.familyId)};
 // Preserve the documented Seppä household without claiming Gustaf as the biological father.
 if(r.familyId==='F2965'&&r.from==='I352133967182'&&r.to==='I350114266116'&&r.type==='parent') mapped.type='alternate-parent';
 // The two duplicate Pölkki families are consolidated; an alternate copy becomes the same primary parent link.
 if(r.type==='alternate-parent'&&['F1253','F1081','F1967','F1080'].includes(r.familyId)&&primaryFamilyOfOrigin(after.individuals.get(mapped.to))===mapped.familyId) mapped.type='parent';
 assert.ok(afterKeys.has(key(mapped)),JSON.stringify(r));
}
const husby=after.individuals.get('I40538615662');
assert.equal(husby.birth.date,'29 SEP 1918');
assert.ok(husby.rawLines.some(l=>l.includes('Archival export also labels 23 Jul 1967')));
assert.ok(husby.fams.includes('F2429')&&husby.fams.includes('F102'));
// The duplicate household is a single marriage, not a second union or a lost child.
assert.ok(!after.families.has('F891'));
const marriage=after.families.get('F2429');
assert.deepEqual(shape(marriage),{husb:'I40538615173',wife:'I40538615662',children:['I40538615165']});
assert.equal(marriage.marriage.date,'25 May 1937');
assert.equal(marriage.rawLines.filter(line=>line==='1 MARR').length,1);
assert.ok(marriage.rawLines.join('\n').includes('1 DIV Y\n2 DATE BEF 1968'));
assert.deepEqual(marriage.citations,before.families.get('F2429').citations);
for(const id of ['F102','F2428']) assert.deepEqual(after.families.get(id).rawLines,before.families.get(id).rawLines);
const bucco=after.individuals.get('I40538615173');
assert.deepEqual(uniqueSorted(bucco.fams),['F2428','F2429']);
assert.deepEqual(uniqueSorted(husby.fams),['F102','F2429']);
assert.deepEqual(bucco.famc.map(({familyId})=>familyId),['F718']);
assert.equal(bucco.birth.date,'21 Oct 1902');
assert.equal(bucco.death.date,'12 Feb 1992');
assert.ok(husby.rawLines.some(line=>line.includes('estimates birth about 1919')));
assert.ok(!husby.rawLines.some(line=>line==='2 DATE abt 1919'));
for(const [kept,duplicate] of [[bucco,'I352330952184'],[husby,'I352542179017']]){
 const citations=new Set(kept.citations.map(c=>JSON.stringify(c)));
 for(const id of [kept.id,duplicate]) {
  for(const citation of before.individuals.get(id).citations) {
   const expectedCitation=id==='I352542179017' && citation.apids.includes('36177422402:1030:67849553')
     ? {...citation,context:'note'} : citation;
   assert.ok(citations.has(JSON.stringify(expectedCitation)),id+' lost an archival citation');
  }
 }
}
const rantaHouse=after.families.get(ranta);
assert.deepEqual(shape(rantaHouse), {husb:'I40538616650',wife:rantaWife,children:[...rantaChildren.keys()].sort()});
assert.equal(rantaHouse.marriage.date,'19 DEC 1783');
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I40538616650')),'F633');
assert.ok(after.individuals.get('I40538616650').fams.includes(ranta));
assert.ok(after.individuals.get(rantaWife).fams.includes(ranta));
for (const [id,date] of rantaChildren) {
 const child=after.individuals.get(id);
 assert.equal(child.birth.date,date);
 assert.equal(primaryFamilyOfOrigin(child),ranta);
 assert.ok(child.citations.some(c=>c.sourceId===(id==='I_LAA_LARS_RANTA_EILOLA_17861011'?'S_LAA_MERIJARVI_VITAL_1782_1840':'S_LAA_MERIJARVI_1788_1810_P38')));
}
assert.equal(after.individuals.get('I_LAA_MATTS_RANTA_EILOLA_18011120').death.date,'16 MAR 1803');
assert.equal(after.individuals.get('I_LAA_LARS_RANTA_EILOLA_17861011').death.date,'29 MAY 1787');
for (const [id,burial] of [['I40538615579','26 MAR 1983'],['I40538615983','8 JUL 1948']]) {
 const p=after.individuals.get(id);
 assert.ok(p.rawLines.join('\n').includes('1 BURI\n2 DATE '+burial+'\n'));
 assert.ok(p.citations.some(c=>c.sourceId==='S_LAA_STURGIS_BURIALS_2019'&&c.context==='buri'));
}
assert.equal(after.individuals.get('I352480509807').birth.date,'11 NOV 1928','Previously corrected Korpi birth must remain intact');
const lisaOrigin=after.families.get(elsila);
assert.deepEqual(shape(lisaOrigin), {husb:'I40538615441',wife:'I40538616024',children:[rantaWife]});
assert.equal(lisaOrigin.marriage.date,'11 JAN 1756');
assert.equal(primaryFamilyOfOrigin(after.individuals.get(rantaWife)),elsila);
assert.ok(after.individuals.get('I40538615441').fams.includes(elsila));
assert.deepEqual(uniqueSorted(after.individuals.get('I40538616024').fams),['F158',elsila].sort());
const originalTakaloMarriageFamily = before.families.get('F158').rawLines;
const sourcedTakaloMarriageFamily = after.families.get('F158').rawLines;
assert.deepEqual(sourcedTakaloMarriageFamily.slice(0, -2), originalTakaloMarriageFamily);
assert.equal(sourcedTakaloMarriageFamily.at(-2), '2 SOUR @S_LAA_PYHAJOKI_TAKALO_LANGILA_MARR_1765@');
assert.match(sourcedTakaloMarriageFamily.at(-1), /^3 PAGE Scan 2, right page, 11 December:/);
const simon=after.individuals.get('I40538615583');
assert.equal(simon.birth.date,'14 AUG 1850');
assert.equal(primaryFamilyOfOrigin(simon),'F2337');
assert.ok(simon.rawLines.join('\n').includes('1 BAPM\n2 DATE 18 Aug 1850\n'));
assert.ok(simon.citations.some(c=>c.sourceId==='S_LAA_PAAVOLA_BAPTISMS_IC4_F93'&&c.context==='birt'));
assert.ok(simon.citations.some(c=>c.sourceId==='S_LAA_PAAVOLA_BAPTISMS_IC4_F93'&&c.context==='bapm'));
assert.equal(simon.rawLines.filter(x=>x==='1 BAPM').length,1);
assert.ok(simon.rawLines.includes('1 PROP Black Hills Meridian homestead claim'));
assert.equal(simon.citations.filter(c=>c.sourceId==='S_LAA_STURGIS_ADVERTISER_HOMESTEAD_1888'&&c.context==='prop').length,2);
assert.deepEqual(after.warnings,[]);
// The same unrelated Hoboken household was attached to two different relatives.
for (const [id,apid] of [['I40538615166','1,7602::65767041'],['I40538615167','1,7602::65767038']]) {
 const prior=before.individuals.get(id), current=after.individuals.get(id);
 assert.ok(prior.citations.some(c=>c.apids.includes(apid)));
 const newlyReviewed=id==='I40538615166';
 const independentlyAdded=['S_LAA_LA_TOURAINE_19080704_BUCCO','S_LAA_US_CENSUS_1920_MICHIGAMME_1A','S_LAA_MICHIGAN_DEATH_BUCCO_1927_1940','S_LAA_UDINE_MANIAGO_LEVA_1882_ANTONIO_BUCCO'];
 assert.deepEqual(current.citations.filter(c=>!newlyReviewed||(!independentlyAdded.includes(c.sourceId)&&!(c.sourceId==='S_438005688'&&c.page.includes('/page/n716.jpg')))),
   prior.citations.filter(c=>!c.apids.includes(apid)&&(!newlyReviewed||!c.apids.includes('1,6061::40509676'))));
 assert.deepEqual(current.names,prior.names);
 assert.deepEqual(current.birth,newlyReviewed ? {...prior.birth,date:'27 JAN 1882'} : prior.birth);
 assert.deepEqual(current.famc,prior.famc);
 assert.deepEqual(current.fams,prior.fams);
 const lines=current.rawLines.join('\n');
 assert.ok(!lines.includes('1 RESI\n2 DATE 1900\n2 PLAC Hoboken'));
 assert.ok(!lines.includes('1 EVEN\n2 TYPE Arrival\n2 DATE 1885'));
 assert.ok(lines.includes('1 NOTE Misattributed census removed'));
}
const simonFather=after.individuals.get('I40538615554');
assert.equal(simonFather.death.date,'14 JUN 1866');
assert.equal(simonFather.rawLines.filter(x=>x==='1 DEAT').length,1);
assert.ok(simonFather.citations.some(c=>c.sourceId==='S_LAA_SIIKAJOKI_PROBATE_1866_448'&&c.context==='deat'));
const philip=after.individuals.get('I40538615796');
assert.equal(philip.birth.date,'23 APR 1807');
assert.equal(primaryFamilyOfOrigin(philip),'F795');
assert.ok(philip.citations.some(c=>c.context==='birt'&&c.page.includes('/61.htm')));
assert.ok(!philip.rawLines.some(l=>l.includes('pending birth-register comparison')));
const johan=after.individuals.get('I40538615594');
assert.equal(johan.death.date,'10 APR 1816');
assert.ok(johan.rawLines.join('\n').includes('1 BURI\n2 DATE 21 APR 1816\n'));
assert.ok(johan.citations.some(c=>c.context==='deat'&&c.page.includes('/174.htm')));
assert.equal(simon.death.date,'14 NOV 1888');
assert.ok(simon.rawLines.some(x=>x.includes('register gives 13 November')));
assert.ok(simon.citations.some(c=>c.sourceId==='S_LAA_STURGIS_ADVERTISER_DEATH_1888'&&c.context==='deat'));
const larsTakalo=after.individuals.get('I40538616876');
assert.equal(larsTakalo.death.date,'1800');
assert.deepEqual(larsTakalo.fams,before.individuals.get(larsTakalo.id).fams);
assert.ok(larsTakalo.citations.some(c=>c.context==='deat'&&c.page.includes('/123.htm')));
for (const [id,death,burial,page] of [
 [rantaWife,'22 MAR 1817','7 APR 1817','174'],
 ['I_LAA_ELIAS_RANTA_EILOLA_17840922','6 NOV 1813','28 NOV 1813','173']
]) {
 const person=after.individuals.get(id);
 assert.equal(person.death.date,death);
 assert.ok(person.rawLines.join('\n').includes('1 BURI\n2 DATE '+burial+'\n'));
 for (const context of ['deat','buri']) assert.ok(person.citations.some(c=>c.context===context&&c.page.includes('/'+page+'.htm')));
}
const eliasHouse=after.families.get(eliasFamily);
assert.deepEqual(shape(eliasHouse),shape({husb:'I_LAA_ELIAS_RANTA_EILOLA_17840922',wife:eliasWife,children:[...eliasChildren.keys()]}));
assert.equal(eliasHouse.marriage.date,'20 DEC 1805');
assert.equal(primaryFamilyOfOrigin(after.individuals.get(eliasHouse.husb)),ranta);
assert.ok(after.individuals.get(eliasHouse.husb).fams.includes(eliasFamily));
assert.ok(after.individuals.get(eliasWife).fams.includes(eliasFamily));
assert.equal(after.individuals.get(eliasWife).birth.date,'22 MAY 1785');
for(const [id,{date,scan}] of eliasChildren){
 const child=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(child),eliasFamily);
 assert.equal(child.birth.date,date);
 assert.ok(child.citations.some(c=>c.context==='birt'&&c.page.includes('/'+scan+'.htm')));
}
const secondMarriage=after.families.get('F2445');
assert.equal(secondMarriage.marriage.date,'7 MAR 1848');
for(const [id,kind,date,scan] of [
 ['I40538615795','deat','13 OCT 1808','170'],
 ['I40538616994','deat','28 MAR 1846','92'],
 ['I40538615791','birt','17 FEB 1851','28'],
 ['I40538615803','birt','4 MAR 1866','85']
]){
 const person=after.individuals.get(id);
 assert.equal(kind==='deat'?person.death.date:person.birth.date,date);
 assert.ok(person.citations.some(c=>c.context===kind&&c.page.includes('/'+scan+'.htm')));
 assert.deepEqual(person.famc,before.individuals.get(id).famc);
 assert.deepEqual(person.fams,before.individuals.get(id).fams);
}
const ida=after.individuals.get('I40538615803');
assert.ok(ida.rawLines.join('\n').includes('1 BAPM\n2 DATE 11 MAR 1866'));
assert.ok(!ida.rawLines.join('\n').includes('2 TYPE Arrival\n2 DATE 1990'));
assert.equal(ida.rawLines.filter(x=>x==='1 BIRT').length,1);
const elisabeth=after.individuals.get('I40538615791');
assert.ok(elisabeth.rawLines.join('\n').includes('1 BAPM\n2 DATE 23 FEB 1851'));
assert.equal(elisabeth.rawLines.filter(x=>x==='1 BIRT').length,1);
const mattKiv=after.individuals.get('I40538615865');
assert.equal(mattKiv.birth.date,'17 MAR 1861');
assert.ok(mattKiv.birth.place.includes('Kemi'));
assert.ok(mattKiv.fams.includes('F124'));
assert.equal(primaryFamilyOfOrigin(mattKiv),kemiFamilies[0]);
assert.equal(primaryFamilyOfOrigin(after.individuals.get(kemiBrother)),kemiFamilies[1]);
assert.deepEqual(shape(after.families.get(kemiFamilies[0])),shape({husb:null,wife:kemiMother,children:['I40538615865']}));
assert.deepEqual(shape(after.families.get(kemiFamilies[1])),shape({husb:null,wife:kemiMother,children:[kemiBrother]}));
assert.ok(mattKiv.rawLines.join('\n').includes('1 BAPM\n2 DATE 19 MAR 1861'));
assert.equal(after.individuals.get(kemiBrother).birth.date,'24 JUN 1864');
assert.ok(after.individuals.get(kemiBrother).rawLines.join('\n').includes('1 BAPM\n2 DATE 3 JUL 1864'));
assert.equal(after.individuals.get(kemiMother).birth.date,'1 NOV 1826');
assert.ok(after.individuals.get(kemiMother).fams.every(id=>kemiFamilies.includes(id)));
const laterLisa=after.families.get(moliisFamily);
assert.deepEqual(shape(laterLisa),shape({husb:moliis,wife:eliasWife,children:[]}));
assert.equal(laterLisa.marriage.date,'9 JUL 1817');
assert.deepEqual(uniqueSorted(after.individuals.get(eliasWife).fams),[eliasFamily,moliisFamily].sort());
assert.equal(after.individuals.get(moliis).birth.date,'18 APR 1799');
assert.ok(after.individuals.get(moliis).rawLines.some(l=>l.includes('18 April 1800')));
assert.deepEqual(shape(after.families.get(moliisOrigin)),shape({husb:moliisFather,wife:moliisMother,children:[moliis]}));
assert.equal(primaryFamilyOfOrigin(after.individuals.get(moliis)),moliisOrigin);
const alvar=after.individuals.get('I352507691870');
assert.equal(alvar.birth.place,'Karstula, Finland');
assert.equal(primaryFamilyOfOrigin(alvar),'F1616');
assert.ok(alvar.rawLines.join('\n').includes('item 537: Mäkelä Alvar Johannes'));
const annaHilja=after.individuals.get('I350002089607');
assert.deepEqual(annaHilja.famc.map(x=>x.familyId),['F1284']);
assert.equal(primaryFamilyOfOrigin(annaHilja),'F1284');
assert.deepEqual(after.families.get('F1284').rawLines,before.families.get('F1284').rawLines);
assert.deepEqual(after.individuals.get('I79005193333').fams,before.individuals.get('I79005193333').fams);
assert.ok(after.individuals.get('I79005193333').rawLines.includes('2 SOUR @S_LAA_PAAVOLA_DEATHS_1872_1879@'));
const heleena=after.individuals.get('I350048194825');
assert.equal(primaryFamilyOfOrigin(heleena),kastariOrigin);
assert.ok(heleena.fams.includes('F1685'));
assert.equal(heleena.birth.date,'30 May 1857');
assert.deepEqual(shape(after.families.get(kastariOrigin)),shape({husb:kastariFather,wife:kastariMother,children:[heleena.id,...kastariChildren.keys()]}));
for(const [id,{birth,bapt,scan}] of kastariChildren){
 const child=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(child),kastariOrigin);
 assert.equal(child.birth.date,birth);
 assert.ok(child.rawLines.some(line=>line.includes("/"+scan+".htm")));
 if(bapt) assert.ok(child.rawLines.join("\n").includes("1 BAPM\n2 DATE "+bapt));
}
assert.deepEqual(after.families.get('F1685').rawLines,before.families.get('F1685').rawLines);
assert.deepEqual(after.individuals.get('I350048194056').famc,before.individuals.get('I350048194056').famc);
assert.equal(after.individuals.get(kastariFather).birth.date,'15 MAY 1818');
assert.equal(primaryFamilyOfOrigin(after.individuals.get(kastariFather)),olderKastariOrigin);
assert.deepEqual(shape(after.families.get(olderKastariOrigin)),shape({husb:olderKastariFather,wife:olderKastariMother,children:[kastariFather]}));
assert.equal(after.individuals.get(olderKastariFather).birth.date,'3 FEB 1774');
assert.equal(after.individuals.get(olderKastariMother).birth.date,'23 JUL 1777');
assert.equal(after.individuals.get(olderKastariFather).death.date,'5 AUG 1854');
assert.equal(after.individuals.get(olderKastariMother).death.date,'15 FEB 1853');
assert.equal(after.families.get(kastariOrigin).marriage.date,'7 APR 1842');
console.log('APPROVED_CORRECTIONS_VALIDATED',after.individuals.size,after.families.size);

for(const x of earlierHouseholds){
 const f=after.families.get(x.f);
 assert.deepEqual(shape(f),shape({husb:x.h,wife:x.w,children:[x.child]}));
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(x.child)),x.f);
 assert.equal(after.individuals.get(x.h).birth.date,x.hy);
 assert.equal(after.individuals.get(x.w).birth.date,x.wy);
 assert.ok(f.rawLines.some(l=>l.includes(x.birth)));
 assert.ok(f.rawLines.some(l=>l.includes(x.house)));
}

assert.deepEqual(shape(after.families.get(kalapudasSistersFamily)),shape({husb:kalapudasSistersFather,wife:kalapudasSistersMother,children:['I_LAA_MARIA_JOHANSDOTTER_KALAPUDAS_1737','I352477842760']}));
for (const id of ['I_LAA_MARIA_JOHANSDOTTER_KALAPUDAS_1737','I352477842760']) assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),kalapudasSistersFamily);
assert.equal(after.individuals.get('I_LAA_MARIA_JOHANSDOTTER_KALAPUDAS_1737').birth.date,'1 APR 1737');
assert.ok(after.individuals.get('I352477842760').fams.includes('F1982'));
assert.ok(after.individuals.get('I352477842760').rawLines.some(line=>line.includes('2 DATE 18 JAN 1750')));

const preciseHenrik=after.individuals.get('I_LAA_HENRIK_LUCASSON_KASTARI_1737');
assert.equal(preciseHenrik.birth.date,'9 AUG 1737');
assert.equal(primaryFamilyOfOrigin(preciseHenrik),earlierKastariOrigin);
assert.ok(preciseHenrik.rawLines.join('\n').includes('1 BAPM\n2 DATE 14 AUG 1737'));
assert.ok(preciseHenrik.citations.some(c=>c.context==='birt'&&c.page.includes('/45.htm')));
assert.ok(preciseHenrik.fams.includes('F_LAA_HENRIK_KASTARI_MARIA_KALAPUDAS'));
assert.deepEqual(shape(after.families.get(earlierKastariOrigin)),shape({husb:earlierKastariFather,wife:earlierKastariMother,children:[preciseHenrik.id]}));
for (const id of [earlierKastariFather,earlierKastariMother]) assert.ok(after.individuals.get(id).fams.includes(earlierKastariOrigin));
assert.equal(after.individuals.get(earlierKastariMother).death.date,'2 FEB 1773');
assert.ok(after.families.get('F1982').rawLines.some(l=>l.includes('/206.htm')));

assert.deepEqual(shape(after.families.get(niemiOrigin)),shape({husb:niemiFather,wife:niemiMother,children:[...niemiReassigned,niemiTwin,...perhoKids.map(x=>x[0])]}));
for (const id of [...niemiReassigned,niemiTwin]) {
 const child=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(child),niemiOrigin);
 assert.ok(child.citations.some(c=>c.sourceId==='S_LAA_PERHO_COMMUNION_1857_1867_112'&&c.context==='birt'));
 if(niemiReassigned.includes(id)){
  assert.deepEqual(child.birth,before.individuals.get(id).birth);
  assert.deepEqual(child.death,before.individuals.get(id).death);
  assert.deepEqual(child.fams,before.individuals.get(id).fams);
 }
}
assert.equal(after.individuals.get(niemiTwin).birth.date,after.individuals.get('I352467708202').birth.date);
for (const id of ['I352467708203','I352467708205','I352467708207']) assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F39');

const elsa=after.individuals.get(elsaPajari);
assert.deepEqual(elsa.famc,[]);
assert.deepEqual(elsa.birth,before.individuals.get(elsaPajari).birth);
assert.deepEqual(elsa.death,before.individuals.get(elsaPajari).death);
assert.deepEqual(elsa.fams,before.individuals.get(elsaPajari).fams);
assert.ok(elsa.fams.includes('F366')&&elsa.fams.includes('F367'));
assert.deepEqual(after.families.get('F366').rawLines,before.families.get('F366').rawLines);
assert.deepEqual(after.families.get('F367').rawLines,before.families.get('F367').rawLines);
assert.ok(!elsa.rawLines.join('\n').includes('1 BAPM'));
assert.ok(!elsa.rawLines.join('\n').includes('1,9863::1217029'));
const mariaPajari=after.individuals.get(parikkalaMaria);
assert.equal(primaryFamilyOfOrigin(mariaPajari),'F370');
assert.equal(mariaPajari.birth.date,'28 OCT 1866');
assert.equal(mariaPajari.death.date,'1867');
assert.ok(mariaPajari.rawLines.join('\n').includes('1 BAPM\n2 DATE 2 DEC 1866'));
assert.ok(mariaPajari.citations.some(c=>c.apids.includes('1,9863::1217029')));

assert.ok(after.families.get('F370').rawLines.some(l=>l.includes('parikkala/vihityt_1841-1870_tk2125/57.htm')));
for (const [id,death,burial,src] of [['I40538616277','8 MAR 1869','14 MAR 1869','S_LAA_PARIKKALA_DEATHS_1838_1872_139'],['I40538616279','17 MAR 1873','23 MAR 1873','S_LAA_PARIKKALA_DEATHS_1873_1879_3']]) {
 const x=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(x),'F370');
 assert.deepEqual(x.birth,before.individuals.get(id).birth);
 assert.equal(x.death.date,death);
 assert.ok(x.rawLines.join('\n').includes('1 BURI\n2 DATE '+burial));
 assert.ok(x.citations.some(c=>c.sourceId===src&&c.context==='deat'));
}
for (const [id,name] of [['I40538616276','Mårten Mattsson'],['I40538616784','Anna Johansdotter']]) {
 const x=after.individuals.get(id);
 assert.ok(x.rawLines.some(l=>l.startsWith('1 NAME '+name)));
 assert.deepEqual(x.famc,before.individuals.get(id).famc);
 assert.deepEqual(x.fams,before.individuals.get(id).fams);
}

const ohioMerico=after.individuals.get('I352093461331');
assert.equal(ohioMerico.birth.date,'4 Nov 1907');
assert.equal(ohioMerico.birth.place,'Flushing, Ohio');
assert.equal(ohioMerico.rawLines.filter(line=>line==='1 BIRT').length,1);
assert.ok(ohioMerico.citations.some(c=>c.context==='birt'&&c.sourceId==='S_LAA_US_CENSUS_1910_FLUSHING_11A'));
assert.ok(ohioMerico.citations.some(c=>c.context==='birt'&&c.apids.includes('1,2238::193791367')));
assert.equal(primaryFamilyOfOrigin(ohioMerico),'F345');
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352096265212')),'F715');
assert.deepEqual(ohioMerico.fams,before.individuals.get(ohioMerico.id).fams);
assert.ok(after.individuals.get('I352093458973').rawLines.some(l=>l.includes('line 42: Peter Bucco, 35')));

const unionCensus1920='S_LAA_US_CENSUS_1920_UNION_12A';
assert.ok(ohioMerico.citations.some(c=>c.context==='birt'&&c.sourceId===unionCensus1920));
for (const [id,date,place] of [
 ['I352093461334','19 Mar 1909','Ohio, USA'],
 ['I352093461327','15 Feb 1915','Flushing, Belmont County, Ohio, United States of America']
]) {
 const x=after.individuals.get(id), raw=before.individuals.get(id);
 assert.deepEqual(x.birth,{...x.birth,date,place});
 assert.equal(x.rawLines.filter(l=>l==='1 BIRT').length,1);
 assert.ok(x.citations.some(c=>c.context==='birt'&&c.sourceId===unionCensus1920&&c.page.includes('/n624.jpg')));
 assert.deepEqual(x.famc,raw.famc);
 assert.deepEqual(x.fams,raw.fams);
 assert.deepEqual(x.death,raw.death);
 assert.deepEqual(x.rawLines.filter(l=>l.startsWith('1 OBJE')),raw.rawLines.filter(l=>l.startsWith('1 OBJE')));
}
assert.ok(after.individuals.get('I352093461334').citations.some(c=>c.context==='birt'&&c.sourceId==='S_LAA_US_CENSUS_1910_FLUSHING_11A'));
assert.deepEqual(after.families.get('F345').rawLines,before.families.get('F345').rawLines);

const ishMatt=after.individuals.get('I350048194056'), archiveMatt=before.individuals.get(ishMatt.id);
const auttajaMatti='S_LAA_AUTTAJA_19450419_MATTI_KAUPPILA';
assert.deepEqual(ishMatt.birth,archiveMatt.birth);
assert.deepEqual(ishMatt.death,archiveMatt.death);
assert.deepEqual(ishMatt.famc,archiveMatt.famc);
assert.deepEqual(ishMatt.fams,archiveMatt.fams);
assert.ok(ishMatt.citations.some(c=>c.context==='birt'&&c.sourceId===auttajaMatti&&c.page.includes('birthplace Merijärvi')));
assert.ok(ishMatt.citations.some(c=>c.context==='deat'&&c.sourceId===auttajaMatti&&c.page.includes('son Ensio')));
assert.ok(ishMatt.rawLines.join('\n').includes('1 EVEN\n2 TYPE Arrival\n2 DATE 1902\n2 SOUR @'+auttajaMatti+'@'));
assert.ok(ishMatt.rawLines.join('\n').includes('1 OCCU Oliver Mine Co. employee\n2 NOTE Obituary reports 40 years'));

const mary1950=after.individuals.get('I40538615819'), rawMary1950=before.individuals.get(mary1950.id);
assert.deepEqual(mary1950.birth,rawMary1950.birth);
assert.deepEqual(mary1950.death,rawMary1950.death);
assert.deepEqual(mary1950.famc,rawMary1950.famc);
assert.deepEqual(mary1950.fams,rawMary1950.fams);
assert.ok(mary1950.rawLines.join('\n').includes('1 BURI\n2 DATE 25 APR 1950'));
assert.ok(mary1950.rawLines.some(l=>l.includes('Mrs. Heikki Kauppila of Republic')));
assert.ok(mary1950.citations.some(c=>c.context==='birt'&&c.sourceId==='S_LAA_AUTTAJA_19500504_MARY_KAUPPILA'));
assert.ok(after.individuals.get('I40538615583').citations.some(c=>c.context==='deat'&&c.page.includes('1888112201:0379/')));
assert.ok(mary1950.citations.some(c=>c.context==='deat'&&c.sourceId==='S_LAA_AUTTAJA_19500427_MARY_KAUPPILA'));

const einoM=after.individuals.get('I352175334228');
assert.equal(einoM.death.date,'3 Jan 1913');
assert.equal(einoM.rawLines.filter(l=>l==='1 DEAT').length,1);
assert.ok(einoM.citations.some(c=>c.context==='deat'&&c.apids.includes('1,1561::1612577')));
assert.ok(einoM.citations.some(c=>c.context==='deat'&&c.apids.includes('1,60872::3591957')));
for (const id of ['I352175334228','I40538615805','I40538615814']) {
 const x=after.individuals.get(id), prev=before.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(x),'F75');
 assert.deepEqual(x.birth,prev.birth);
 assert.deepEqual(x.fams,prev.fams);
 assert.deepEqual(x.rawLines.filter(l=>l.startsWith('1 OBJE')),prev.rawLines.filter(l=>l.startsWith('1 OBJE')));
 assert.ok(x.rawLines.join('\n').includes((id==='I40538615814'?'1 BURI\n2 DATE 13 AUG 1932':'1 BURI')+'\n2 PLAC Ishpeming Cemetery'));
 assert.ok(x.citations.some(c=>c.context==='buri'&&c.sourceId==='S_LAA_ISHPEMING_CEMETERY_2025'&&c.page.includes('36-52')));
}
assert.deepEqual(after.families.get('F75').rawLines,before.families.get('F75').rawLines);

const gascogne='S_LAA_LA_GASCOGNE_19061121_PIAZZA';
for(const [id,alias,lineNo] of [
 ['I352093461326','Agostina',13],['I352093461342','Luigi',14],['I352093461328','Beniamino',15],['I352093461329','Gottardo',16]
]){
 const a=after.individuals.get(id),b=before.individuals.get(id),lines=a.rawLines.join('\n');
 if(id==='I352093461329'){assert.equal(b.birth.date,'abt 1910');assert.equal(a.birth.date,'11 JUL 1904');} else assert.deepEqual(a.birth,b.birth);
 assert.deepEqual(a.death,b.death);
 assert.deepEqual(a.famc,b.famc);
 assert.deepEqual(a.fams,b.fams);
 assert.deepEqual(a.rawLines.filter(l=>l.startsWith('1 OBJE')),b.rawLines.filter(l=>l.startsWith('1 OBJE')));
 assert.ok(lines.includes('1 NAME '+alias+' /Piazza/'));
 assert.ok(lines.includes('1 EVEN\n2 TYPE Arrival\n2 DATE 21 NOV 1906\n2 PLAC New York, New York, USA'));
 assert.ok(lines.includes('2 SOUR @'+gascogne+'@')&&lines.includes('line '+lineNo+': '+alias+' Piazza'));
}
assert.deepEqual(after.families.get('F345').rawLines,before.families.get('F345').rawLines);
const pietro1903=after.individuals.get('I352093458973'), rawPietro1903=before.individuals.get(pietro1903.id);
assert.ok(pietro1903.rawLines.join('\n').includes('1 EVEN\n2 TYPE Arrival\n2 DATE 13 DEC 1903'));
assert.ok(pietro1903.rawLines.some(l=>l.includes('n486.jpg')));
assert.ok(pietro1903.rawLines.some(l=>l.includes('line 42: Peter Bucco, 35')));
assert.deepEqual(pietro1903.famc,rawPietro1903.famc);
assert.deepEqual(pietro1903.fams,rawPietro1903.fams);
assert.equal(after.individuals.get('I352093461329').rawLines.filter(l=>l==='1 BIRT').length,1);

const paola1908=after.individuals.get('I40538616824'), matteo1908=after.individuals.get('I40538615173'), antonio1908=after.individuals.get('I40538615166');
for(const [x,alias,listLine] of [[paola1908,'Paola /Stella/',14],[matteo1908,'Matteo /Bucco/',15]]){
 assert.ok(x.rawLines.some(l=>l==='1 NAME '+alias));
 assert.ok(x.rawLines.some(l=>l.includes('list 3, p. 18, line '+listLine+':')));
 assert.deepEqual(x.famc,before.individuals.get(x.id).famc);
}
assert.deepEqual(paola1908.fams,before.individuals.get(paola1908.id).fams);
assert.ok(matteo1908.fams.includes('F2429')&&matteo1908.fams.includes('F2428'));
assert.ok(paola1908.rawLines.some(l=>l.includes('Gaetano Stella in Andreis as brother-in-law')));
assert.ok(!antonio1908.rawLines.join('\n').includes('1 RESI\n2 DATE 1920\n2 PLAC Michigamme'));
assert.ok(!antonio1908.rawLines.join('\n').includes('1 EVEN\n2 TYPE Arrival\n2 DATE 1908'));
assert.ok(!antonio1908.citations.some(c=>c.apids.includes('1,6061::40509676')));
assert.ok(antonio1908.rawLines.some(l=>l.includes('his own arrival date remains unresolved')));
assert.deepEqual(antonio1908.famc,before.individuals.get(antonio1908.id).famc);
for(const id of ['I352093461907','I40538615166','I352094453641','I352094453642']) {
 const a=after.individuals.get(id), b=before.individuals.get(id);
 assert.deepEqual(a.famc,b.famc);
 assert.deepEqual(a.fams,b.fams);
 assert.deepEqual(a.birth,id==='I40538615166' ? {...b.birth,date:'27 JAN 1882'} : b.birth);
 assert.deepEqual(a.death,b.death);
 assert.deepEqual(a.rawLines.filter(l=>l.startsWith('1 OBJE')),b.rawLines.filter(l=>l.startsWith('1 OBJE')));
 if(id==='I352093461907') {
  assert.ok(a.rawLines.some(l=>l.includes('father Domenico Bucco at Andreis and brother Antonio Bucco at Princeton')));
  assert.ok(a.rawLines.some(l=>l.includes('passengercrewlis1385unit/page/n293.jpg')));
  assert.ok(a.rawLines.some(l=>l==='1 NAME Emilio /Bucco/'));
  assert.ok(a.rawLines.some(l=>l.includes('born in Civo')&&l.includes('page/n65.jpg')));
  assert.ok(!a.rawLines.some(l=>l.includes('4015439940')||l==='2 DATE 7 Apr 1915'||l==='2 PLAC Genova,ita'));
  assert.ok(a.rawLines.some(l=>l==='2 DATE 7 Dec 1909'));
  assert.deepEqual(a.citations.filter(c=>!c.page.includes('passengercrewlis1385unit')),
    b.citations.filter(c=>!c.apids.includes('1,7488::4015439940')));
 } else {
  assert.ok(a.rawLines.some(l=>l.includes('stamped p. 98')&&l.includes('/page/n716.jpg')));
 }
}
for(const id of ['F715','F718','F934']) {
 assert.deepEqual(after.families.get(id).rawLines,before.families.get(id).rawLines.filter(l=>
  (id!=='F718'||l!=='1 CHIL @I352330952184@') && (id!=='F715'||(l!=='1 CHIL @'+johnBucco+'@'&&l!=='1 CHIL @I352094788860@'))));
}

assert.deepEqual(shape(after.families.get(herralaFamily)),shape({husb:herralaFather,wife:herralaMother,children:[kastariMother]}));
const mariaHerrala=after.individuals.get(kastariMother);
assert.equal(primaryFamilyOfOrigin(mariaHerrala),herralaFamily);
assert.equal(mariaHerrala.birth.date,'23 AUG 1818');
assert.ok(mariaHerrala.fams.includes(kastariOrigin));
assert.ok(mariaHerrala.rawLines.some(l=>l.includes('Herranen farm no. 13')&&l.includes('/202.htm')));
assert.equal(after.individuals.get(herralaFather).birth.date,'29 JAN 1794');
assert.equal(after.individuals.get(herralaMother).birth.date,'8 OCT 1790');
assert.equal(after.individuals.get('I_LAA_MATTHIAS_LUKAS_KASTARI_1844').death.date,'25 SEP 1845');
const deceasedLukas=after.individuals.get(kastariFather);
assert.equal(deceasedLukas.death.date,'29 JAN 1866');
assert.equal(deceasedLukas.death.place,'Oulainen, Finland');
assert.ok(deceasedLukas.rawLines.join('\n').includes('1 BURI\n2 DATE 11 MAR 1866'));
assert.ok(deceasedLukas.citations.some(c=>c.context==='deat'&&c.page.includes('kuolleet_1863-1879_mko720/5.htm')));
assert.ok(deceasedLukas.citations.some(c=>c.context==='buri'&&c.sourceId==='S_LAA_OULAINEN_DEATHS_1863_1879'));
const gustaf1871=after.individuals.get('I_LAA_GUSTAF_LUKAS_KASTARI_1860');
assert.equal(gustaf1871.death.date,'13 FEB 1871');
assert.ok(gustaf1871.rawLines.join('\n').includes('1 BURI\n2 DATE 26 FEB 1871'));

for (const [[h,w,f],child,date] of [[deeperHerrala,herralaFather,'31 JAN 1794'],[deeperLehtola,herralaMother,'10 OCT 1790']]) {
 assert.deepEqual(shape(after.families.get(f)),shape({husb:h,wife:w,children:[child]}));
 const x=after.individuals.get(child);
 assert.equal(primaryFamilyOfOrigin(x),f);
 assert.ok(x.fams.includes(herralaFamily));
 assert.ok(x.rawLines.join('\n').includes('1 BAPM\n2 DATE '+date));
}
assert.ok(after.individuals.get(herralaMother).rawLines.some(l=>l.includes('was not her biological father')));
assert.equal(after.individuals.get(deeperLehtola[0]).death.date,'JUN 1793');

const sofia=after.individuals.get('I352256222307');
assert.deepEqual(sofia.fams,['F39']);
assert.equal(sofia.rawLines.filter(line=>line==='1 BIRT').length,1);
assert.equal(sofia.rawLines.filter(line=>line==='1 DEAT').length,1);
assert.equal(primaryFamilyOfOrigin(sofia),'F2056');
assert.match(sofia.rawLines.join('\n'),/1850-1857_uk530\/171\.htm/);
assert.match(sofia.rawLines.join('\n'),/6575471372/);
for(const [id,source] of [['I352467708081','86.htm'],['I352467708082','103.htm']]){
  assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F39');
  assert.ok(after.individuals.get(id).rawLines.some(line=>line.includes('1784-1825_uk530/'+source)));
}

assert.match(sofia.rawLines.join('\n'),/1 BAPM\n2 DATE 22 DEC 1781/);
assert.match(sofia.rawLines.join('\n'),/syntyneet_1737-1814_uk607\/70\.htm/);
assert.match(after.individuals.get('I352467708082').rawLines.join('\n'),/1 BAPM\n2 DATE 5 MAY 1822/);

for (const id of ['I350048194824','I350048194825']) {
  const person=after.individuals.get(id);
  assert.ok(person.fams.includes('F1685'));
  assert.match(person.rawLines.join('\n'),/1 RESI\n2 DATE 1888\n2 PLAC Ylipää, Merijärvi, Finland/);
  assert.match(person.rawLines.join('\n'),/fileId=5272528024&aineistoId=1641525456/);
}
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I350048194056')),'F1685');
assert.ok(after.families.get('F1685').children.includes('I350048194056'));

for (const id of [niemiFather, niemiMother]) {
  const person=after.individuals.get(id);
  assert.ok(person.fams.includes(niemiOrigin));
  assert.match(person.rawLines.join('\n'),/1 RESI\n2 DATE 1877\n2 PLAC Perho, Finland/);
  assert.match(person.rawLines.join('\n'),/1 RESI\n2 DATE 1885\n2 PLAC Perho, Finland/);
  assert.match(person.rawLines.join('\n'),/fileId=5246036160&aineistoId=1759701015/);
  assert.match(person.rawLines.join('\n'),/fileId=5982201730&aineistoId=1760396050/);
}
const ananias1872=after.individuals.get('I352467708203');
assert.match(ananias1872.rawLines.join('\n'),/1 RESI\n2 DATE 1899\n2 PLAC Risumäki, Heinolahti, Kivijärvi, Finland/);
assert.match(ananias1872.rawLines.join('\n'),/fileId=5249754922&aineistoId=1761442146/);
assert.match(ananias1872.rawLines.join('\n'),/1 NAME Ananias Matinpoika \/Niemi\/\n2 GIVN Ananias Matinpoika\n2 SURN Niemi/);
assert.match(ananias1872.rawLines.join('\n'),/1 RESI\n2 DATE 1920\n2 PLAC Mathias Township, Alger County, Michigan, USA/);
assert.ok(ananias1872.citations.some(c=>c.sourceId==='S_LAA_US_CENSUS_1920_ALGER_MATHIAS'&&c.page.endsWith('/n176.jpg')));
assert.deepEqual(ananias1872.fams,[...before.individuals.get(ananias1872.id).fams,niemiMarriage]);

for (const id of ['I352467708203','I352467708205','I352467708207']) {
  assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),primaryFamilyOfOrigin(before.individuals.get(id)));
}

for(const [id,birth,bapt,scan] of [
 [johanDaughters[0],'31 OCT 1802','7 NOV 1802','52'],
 [johanDaughters[1],'4 MAR 1804','7 MAR 1804','54'],
]) {
 const p=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(p),'F795');
 assert.equal(p.birth.date,birth);
 assert.ok(p.rawLines.join('\n').includes('1 BAPM\n2 DATE '+bapt));
 assert.ok(p.citations.some(c=>c.context==='birt'&&c.page.endsWith('/'+scan+'.htm')));
}
const elisabethSakyla=after.individuals.get('I79014378163');
assert.equal(primaryFamilyOfOrigin(elisabethSakyla),null);
assert.deepEqual(elisabethSakyla.fams,before.individuals.get(elisabethSakyla.id).fams);
assert.deepEqual(elisabethSakyla.birth,before.individuals.get(elisabethSakyla.id).birth);
assert.ok(elisabethSakyla.rawLines.some(line=>line.includes('Johan Henricsson and Anna Simonsdotter')));
assert.ok(after.families.get('F795').rawLines.some(line=>line.includes('/151.htm')));
assert.ok(after.individuals.get('I40538616838').citations.some(c=>c.context==='deat'&&c.page.endsWith('/171.htm')));

const secondKauppila=after.families.get('F765');
assert.deepEqual(secondKauppila.marriage,{date:'29 DEC 1809',place:'Merijärvi, Finland'});
assert.ok(secondKauppila.rawLines.some(line=>line.includes('/152.htm')));
assert.ok(secondKauppila.rawLines.some(line=>line.includes('Johan Henricsson Kauppila and Brita Andersdotter')));
const documentedBride=after.individuals.get(britaJusola);
assert.equal(documentedBride.birth.date,'27 APR 1778');
assert.deepEqual(documentedBride.fams,['F765']);
assert.ok(documentedBride.rawLines.join('\n').includes('1 BAPM\n2 DATE 28 APR 1778'));
assert.ok(documentedBride.citations.some(c=>c.context==='birt'&&c.page.includes('saloinen/syntyneet_1777-1838_ik547/8.htm')));
const archivalBride=after.individuals.get('I40538616923');
assert.deepEqual(archivalBride.fams,['F766']);
assert.deepEqual(archivalBride.citations,before.individuals.get(archivalBride.id).citations);
assert.ok(archivalBride.rawLines.includes('1 OBJE @O1319@'));
assert.deepEqual(after.families.get('F766').rawLines,before.families.get('F766').rawLines);
for(const id of mislinkedJoranssons) {
 const old=before.individuals.get(id), corrected=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(corrected),null);
 assert.deepEqual(corrected.fams,old.fams);
 assert.deepEqual(corrected.birth,old.birth);
 assert.deepEqual(corrected.death,old.death);
 assert.deepEqual(corrected.citations,old.citations);
}

const documentedJohn=after.individuals.get(johnBucco);
assert.equal(primaryFamilyOfOrigin(documentedJohn),johnBuccoFamily);
assert.deepEqual(shape(after.families.get(johnBuccoFamily)),shape({husb:luigiBuccoRosa,wife:anastasiaRosa,children:['I352094788860',johnBucco]}));
assert.deepEqual(documentedJohn.fams,before.individuals.get(johnBucco).fams);
assert.deepEqual(documentedJohn.birth,before.individuals.get(johnBucco).birth);
assert.deepEqual(documentedJohn.death,before.individuals.get(johnBucco).death);
assert.ok(documentedJohn.rawLines.some(l=>l.includes('2 February 1884')));
assert.ok(documentedJohn.citations.some(c=>c.sourceId==='S_LAA_UDINE_MANIAGO_LEVA_1884_GIOVANNI_BUCCO'));
assert.ok(documentedJohn.citations.some(c=>c.sourceId==='S_LAA_WV_DEATH_1953_JOHN_BUCCO'&&c.context==='deat'));
assert.deepEqual(after.families.get('F1070').rawLines,before.families.get('F1070').rawLines);
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352094788860')),johnBuccoFamily);
assert.deepEqual(documentedJohn.rawLines.filter(l=>l.startsWith('1 OBJE')),before.individuals.get(johnBucco).rawLines.filter(l=>l.startsWith('1 OBJE')));

const louieBuccoId='I352094789063', louieBucco=after.individuals.get(louieBuccoId);
assert.equal(primaryFamilyOfOrigin(louieBucco),'F837');
assert.deepEqual(louieBucco.famc,[{familyId:'F837',pedigree:'adopted'}]);
assert.deepEqual(louieBucco.fams,before.individuals.get(louieBuccoId).fams);
assert.deepEqual(louieBucco.birth,before.individuals.get(louieBuccoId).birth);
assert.deepEqual(louieBucco.death,before.individuals.get(louieBuccoId).death);
for(const family of ['F837','F1102']) {
  assert.deepEqual(after.families.get(family).rawLines,before.families.get(family).rawLines);
}
const louieParentEdges=after.relationships.filter(r=>r.to===louieBuccoId&&r.type==='parent');
assert.deepEqual(louieParentEdges.map(r=>[r.from,r.familyId,r.pedigree]).sort(),
  [['I352094788860','F837','adopted'],['I352094789274','F837','adopted']]);
assert.ok(louieBucco.citations.some(c=>c.sourceId==='S_438005688'&&c.page.includes('/n596.jpg')));
assert.ok(louieBucco.citations.some(c=>c.sourceId==='S1257640006'&&c.page.includes('/n177.jpg')));

const maryNiemi=after.individuals.get(niemiWife);
assert.equal(maryNiemi.birth.date,'1878');
assert.deepEqual(maryNiemi.fams,[niemiMarriage]);
assert.deepEqual(maryNiemi.famc,[{familyId:sivulaParents,pedigree:null}]);
assert.deepEqual(shape(after.families.get(niemiMarriage)),{husb:'I352467708203',wife:niemiWife,children:[]});
assert.deepEqual(ananias1872.fams,[niemiMarriage]);
assert.equal(primaryFamilyOfOrigin(ananias1872),'F39');
assert.ok(maryNiemi.citations.some(c=>c.sourceId==='S_LAA_KIVIJARVI_POPULATION_1899_P220'&&c.page.includes('5249754922')));
assert.ok(maryNiemi.citations.some(c=>c.sourceId==='S_LAA_US_CENSUS_1920_ALGER_MATHIAS'&&c.page.includes('/n176.jpg')));

assert.equal(primaryFamilyOfOrigin(maryNiemi),sivulaParents);
assert.deepEqual(shape(after.families.get(sivulaParents)),shape({husb:juhoSivula,wife:ristiinaSivula,children:[niemiWife,mattiSivula]}));
assert.equal(primaryFamilyOfOrigin(after.individuals.get(mattiSivula)),sivulaParents);
assert.equal(after.individuals.get(juhoSivula).birth.date,'1842');
assert.equal(after.individuals.get(ristiinaSivula).birth.date,'1845');
assert.equal(after.individuals.get(mattiSivula).birth.date,'1881');
assert.ok(maryNiemi.citations.some(c=>c.sourceId==='S_LAA_KIVIJARVI_POPULATION_1895_P218'&&c.page.includes('5983175624')));
assert.ok(after.individuals.get(mattiSivula).citations.some(c=>c.sourceId==='S_LAA_KIVIJARVI_POPULATION_1915_P338'));
assert.deepEqual(ananias1872.famc,before.individuals.get(ananias1872.id).famc);


const rouville=after.individuals.get(rouvillePoirier), saintNorbert=after.individuals.get(saintNorbertPoirier);
assert.deepEqual(rouville.fams,['F1618']);
assert.equal(primaryFamilyOfOrigin(rouville),null);
assert.deepEqual(rouville.birth,before.individuals.get(rouvillePoirier).birth);
assert.deepEqual(rouville.death,before.individuals.get(rouvillePoirier).death);
assert.deepEqual(rouville.rawLines.filter(l=>l.startsWith('1 OBJE')),['1 OBJE @O1630@','1 OBJE @O678@']);
assert.ok(rouville.rawLines.includes('2 _PRIM Y'));
assert.ok(rouville.citations.some(c=>c.sourceId==='S_LAA_CA_EAST_CENSUS_1861_POIRIER'&&c.page.endsWith('/4108824_00052.jpg')));
assert.deepEqual(after.families.get('F1618').rawLines,before.families.get('F1618').rawLines);
for (const descendant of ['I350129617934','I350129617931']) {
 assert.deepEqual(after.individuals.get(descendant).rawLines,before.individuals.get(descendant).rawLines);
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(descendant)),'F1618');
}
assert.deepEqual(saintNorbert.fams,['F1617']);
assert.equal(primaryFamilyOfOrigin(saintNorbert),null);
assert.ok(!saintNorbert.rawLines.some(l=>/^1 (OBJE|BIRT|DEAT)/.test(l)));
assert.ok(saintNorbert.citations.some(c=>c.sourceId==='S_LAA_CA_EAST_CENSUS_1861_POIRIER'&&c.page.endsWith('/4108674_00181.jpg')));
assert.ok(saintNorbert.citations.some(c=>c.sourceId==='S_LAA_CA_CENSUS_1871_ST_NORBERT_POIRIER'&&c.page.endsWith('/4395438_00339.jpg')));
assert.deepEqual(shape(after.families.get('F1617')),shape({husb:saintNorbertPoirier,wife:'I350129617932',children:[]}));
assert.deepEqual(after.families.get('F1617').marriage,before.families.get('F1617').marriage);
assert.deepEqual(after.individuals.get('I350129617932').rawLines,before.individuals.get('I350129617932').rawLines);

const tonyBucco=after.individuals.get('I40538615166'), paolaBucco=after.individuals.get('I40538616824');
const michBuccoSource='S_LAA_MICHIGAN_DEATH_BUCCO_1927_1940';
assert.equal(tonyBucco.birth.date,'27 JAN 1882');
assert.equal(tonyBucco.rawLines.filter(l=>l==='1 BIRT').length,1);
assert.ok(tonyBucco.rawLines.some(l=>l.includes('archival secondary birth entry gives 29 January')));
assert.ok(tonyBucco.citations.some(c=>c.sourceId==='S_LAA_UDINE_MANIAGO_LEVA_1882_ANTONIO_BUCCO'&&c.context==='birt'&&c.page.includes('Giovanni Battista Bucco and Caterina Stella')));
assert.ok(tonyBucco.citations.some(c=>c.sourceId===michBuccoSource&&c.context==='deat'&&c.page.includes('father Batista Bucco, mother Catherine Stella')));
assert.match(tonyBucco.rawLines.join('\n'),/1 BURI\n2 DATE 6 MAR 1940\n2 PLAC St\. John's Cemetery, Ishpeming/);
assert.equal(paolaBucco.rawLines.filter(l=>/^1 DEAT(?: |$)/.test(l)).length,1);
assert.ok(paolaBucco.citations.some(c=>c.sourceId===michBuccoSource&&c.context==='deat'&&c.page.includes('mother not known')));
assert.match(paolaBucco.rawLines.join('\n'),/1 BURI\n2 DATE 31 DEC 1927/);
for(const p of [tonyBucco,paolaBucco]){
 const original=before.individuals.get(p.id);
 assert.deepEqual(p.famc,original.famc);
 assert.deepEqual(p.fams,original.fams);
 assert.deepEqual(p.rawLines.filter(l=>l.startsWith('1 OBJE')),original.rawLines.filter(l=>l.startsWith('1 OBJE')));
}
assert.deepEqual(after.families.get('F832').rawLines,before.families.get('F832').rawLines);

const kauppilaDeathSource='S_LAA_MICHIGAN_KAUPPILA_DEATHS_1932_1945';
assert.ok(after.sources.has(kauppilaDeathSource));
for(const [pid,family,date,sourceId] of [
 ['I350048194056','F1685','13 APR 1945','ac86978f-b735-4176-b7af-5369aa10bf5e'],
 ['I40538615814','F75','13 AUG 1932','38cd1d2e-2394-40ae-b7ad-33dd1dfc1ad1'],
 ['I350048194202','F1476','14 SEP 1942','5e28e779-043b-4631-b7ce-69a28bd56d38']
]){
 const p=after.individuals.get(pid), a=before.individuals.get(pid);
 assert.equal(primaryFamilyOfOrigin(p),family);
 assert.deepEqual(p.famc,a.famc);
 assert.deepEqual(p.fams,a.fams);
 assert.deepEqual(p.birth,a.birth);
 assert.deepEqual(p.death,a.death);
 assert.deepEqual(p.rawLines.filter(l=>l.startsWith('1 OBJE')),a.rawLines.filter(l=>l.startsWith('1 OBJE')));
 assert.ok(p.rawLines.join('\n').includes('1 BURI\n2 DATE '+date+'\n2 PLAC Ishpeming Cemetery'));
 for(const context of ['birt','deat','buri']){
  assert.ok(p.citations.some(c=>c.context===context&&c.sourceId===kauppilaDeathSource&&c.page.includes(sourceId)));
 }
}
assert.ok(after.individuals.get('I350048194056').rawLines.some(l=>l.includes('Michigan death certificate, based on son Ensio’s information, gives 9 June 1881')));
assert.ok(after.individuals.get('I350048194056').rawLines.some(l=>l.includes('competing informant statement, not proof of biological parentage')));
assert.ok(after.individuals.get('I350048194202').citations.some(c=>c.sourceId===kauppilaDeathSource&&c.page.includes('cataloged under Kanppila')));

for(const [fid,date,page] of [['F2180','22 MAR 1877','/117.htm'],['F1937','27 DEC 1843','/64.htm']]){
 const old=before.families.get(fid), corrected=after.families.get(fid);
 assert.deepEqual(shape(corrected),shape(old));
 assert.deepEqual(corrected.marriage,{date,place:'Alahärmä, Finland'});
 assert.ok(corrected.citations.some(c=>c.sourceId==='S_LAA_ALAHARMA_MARRIAGES_1843_1877'&&c.page.endsWith(page)));
}
const miinaFi=after.individuals.get('I350048194135'), sannaFi=after.individuals.get('I350048197045'), johanFi=after.individuals.get('I350048197044'), jaakkoFi=after.individuals.get('I350048197049');
assert.ok(miinaFi.rawLines.join('\n').includes('1 CHR\n2 DATE 18 FEB 1883'));
assert.ok(miinaFi.citations.some(c=>c.context==='birt'&&c.sourceId==='S_LAA_ALAHARMA_WILHELMINA_BAPTISM_1883'));
assert.ok(sannaFi.rawLines.join('\n').includes('1 CHR\n2 DATE 30 NOV 1851'));
assert.equal(sannaFi.death.date,'10 Mar 1908');
assert.equal(sannaFi.rawLines.filter(l=>l==='1 DEAT').length,1);
assert.ok(sannaFi.rawLines.some(l=>l.includes('archived 21 April 1876')));
assert.equal(johanFi.birth.place,'Perämäki, Hakola, Alahärmä, Finland');
assert.equal(johanFi.rawLines.filter(l=>l==='1 BIRT').length,1);
assert.ok(johanFi.rawLines.some(l=>l.includes('archival Montserrat birthplace')));
assert.equal(jaakkoFi.birth.date,'3 JUN 1885');
assert.equal(jaakkoFi.death.date,'7 Apr 1886');
assert.ok(jaakkoFi.citations.some(c=>c.context==='deat'&&c.sourceId==='S_LAA_ALAHARMA_COMMUNION_1880_1886_P123'));
for(const p of [miinaFi,sannaFi,johanFi,jaakkoFi]){
 const a=before.individuals.get(p.id);
 assert.deepEqual(p.famc,a.famc);
 assert.deepEqual(p.fams,a.fams);
 assert.deepEqual(p.rawLines.filter(l=>l.startsWith('1 OBJE')),a.rawLines.filter(l=>l.startsWith('1 OBJE')));
}

const ekoFamily='F_LAA_ERIC_EKOLUOMA_LISA_NAARASLUOMA', ekoMaria='I350048581043', ekoDad='I_LAA_ERIC_ERIKSSON_EKOLUOMA_1794', ekoMom='I_LAA_LISA_JACOBSDOTTER_NAARASLUOMA_1790';
const ekoKids=[ekoMaria,'I_LAA_CAISA_LISA_ERICSDOTTER_EKOLUOMA_1816','I_LAA_JACOB_ERICSSON_EKOLUOMA_1823','I_LAA_HERMAN_ERICSSON_EKOLUOMA_1828','I_LAA_SUSANNA_ERICSDOTTER_EKOLUOMA_1832'];
assert.deepEqual(shape(after.families.get(ekoFamily)),shape({husb:ekoDad,wife:ekoMom,children:ekoKids}));
assert.deepEqual(after.families.get(ekoFamily).marriage,{date:'4 AUG 1816',place:'Alahärmä, Finland'});
assert.ok(after.families.get(ekoFamily).citations.some(c=>c.sourceId==='S_LAA_ALAHARMA_EKOLUOMA_MARRIAGE_1816'&&c.page.endsWith('/19.htm')));
for(const id of ekoKids)assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),ekoFamily);
const eko=after.individuals.get(ekoMaria);
assert.deepEqual(eko.birth,{date:'12 JAN 1820',place:'Ekoluoma, Vuoskoski, Alahärmä, Finland'});
assert.ok(eko.rawLines.join('\n').includes('1 CHR\n2 DATE 16 JAN 1820'));
assert.ok(eko.rawLines.some(l=>l.includes('Montserrat place in the archived export')));
assert.deepEqual(eko.fams,before.individuals.get(ekoMaria).fams);
assert.deepEqual(eko.rawLines.filter(l=>l.startsWith('1 OBJE')),before.individuals.get(ekoMaria).rawLines.filter(l=>l.startsWith('1 OBJE')));
assert.equal(after.individuals.get(ekoDad).birth.date,'21 NOV 1794');
assert.equal(after.individuals.get(ekoMom).birth.date,'1790');
assert.equal(after.individuals.get('I_LAA_CAISA_LISA_ERICSDOTTER_EKOLUOMA_1816').birth.date,'27 SEP 1816');
assert.equal(after.individuals.get('I_LAA_JACOB_ERICSSON_EKOLUOMA_1823').birth.date,'16 NOV 1823');
assert.equal(after.individuals.get('I_LAA_HERMAN_ERICSSON_EKOLUOMA_1828').birth.date,'29 APR 1828');

const alaharmaVitals='S_LAA_ALAHARMA_VITALS_1822_1842_EKOLUOMA_PERAMAKI';
for(const [id,christening,scan] of [
 ['I_LAA_JACOB_ERICSSON_EKOLUOMA_1823','23 NOV 1823',43],
 ['I_LAA_HERMAN_ERICSSON_EKOLUOMA_1828','4 MAY 1828',85],
 ['I_LAA_SUSANNA_ERICSDOTTER_EKOLUOMA_1832','31 JUL 1832',173],
 ['I350048581040','25 MAR 1822',30]
]){
 const p=after.individuals.get(id);
 assert.ok(p.rawLines.join('\n').includes('1 CHR\n2 DATE '+christening));
 assert.ok(p.citations.some(c=>c.sourceId===alaharmaVitals&&c.context==='birt'&&c.page.endsWith('/'+scan+'.htm')));
}
const susannaEkoluoma=after.individuals.get('I_LAA_SUSANNA_ERICSDOTTER_EKOLUOMA_1832');
assert.equal(susannaEkoluoma.birth.date,'29 JUL 1832');
assert.equal(susannaEkoluoma.death.date,'31 JUL 1832');
assert.ok(susannaEkoluoma.citations.some(c=>c.context==='deat'&&c.sourceId===alaharmaVitals&&c.page.endsWith('/260.htm')));
const gabrielPeramaki=after.individuals.get('I350048581040');
assert.deepEqual(gabrielPeramaki.birth,{date:'24 MAR 1822',place:'Perämäki, Hakola, Alahärmä, Finland'});
assert.ok(gabrielPeramaki.rawLines.some(l=>l.includes('24 April 1822')));
assert.equal(primaryFamilyOfOrigin(gabrielPeramaki),'F2345');
assert.deepEqual(gabrielPeramaki.fams,before.individuals.get(gabrielPeramaki.id).fams);
assert.deepEqual(gabrielPeramaki.rawLines.filter(l=>l.startsWith('1 OBJE')),before.individuals.get(gabrielPeramaki.id).rawLines.filter(l=>l.startsWith('1 OBJE')));
const parentsPeramaki=after.families.get('F2345');
assert.deepEqual(shape(parentsPeramaki),shape({...before.families.get('F2345'),children:[...before.families.get('F2345').children,'I_LAA_MARIA_GABRIELSDOTTER_PERAMAKI_1820']}));
assert.deepEqual(parentsPeramaki.marriage,{date:'7 JUN 1817',place:'Alahärmä, Finland'});
assert.ok(parentsPeramaki.citations.some(c=>c.sourceId==='S_LAA_ALAHARMA_PERAMAKI_MARRIAGE_1817'&&c.page.endsWith('/20.htm')));

const firstArsenaultFamily=after.families.get('F_LAA_PIERRE_ARSENAULT_MARGUERITE_DUGAS');
assert.deepEqual(shape(firstArsenaultFamily),shape({husb:'I40538615019',wife:'I_LAA_MARGUERITE_DUGAS_ARSENAULT',children:['I48588906722','I_LAA_ABRAHAM_ARSENAULT_1678']}));
assert.deepEqual(firstArsenaultFamily.marriage,{date:'ABT 1675'});
const secondArsenaultFamily=after.families.get('F2342');
assert.deepEqual(shape(secondArsenaultFamily),shape({...before.families.get('F2342'),children:before.families.get('F2342').children.filter(id=>!['I48588906705','I48588906722'].includes(id))}));
assert.deepEqual(secondArsenaultFamily.marriage,{date:'ABT 1685'});
const archivedAbraham=after.individuals.get('I48588906705');
assert.equal(primaryFamilyOfOrigin(archivedAbraham),null);
assert.equal(archivedAbraham.birth.date,'1625');
assert.deepEqual(archivedAbraham.fams,before.individuals.get('I48588906705').fams);
assert.deepEqual(after.families.get('F1666').rawLines,before.families.get('F1666').rawLines);
assert.deepEqual(shape(after.families.get('F1673')),shape({...before.families.get('F1673'),husb:'I48588906722'}));
for(const id of ['I48588906722','I_LAA_ABRAHAM_ARSENAULT_1678'])
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F_LAA_PIERRE_ARSENAULT_MARGUERITE_DUGAS');
const youngerAbraham=after.individuals.get('I_LAA_ABRAHAM_ARSENAULT_1678');
assert.equal(youngerAbraham.birth.date,'ABT 1678');
for(const bits of ['/24','/102','/140']) assert.ok(youngerAbraham.citations.some(c=>c.sourceId==='S_LAA_ACADIA_CENSUS_1686_1693_1698_ARSENAULT'&&c.page.includes(bits)));
for(const id of ['I48588906705','I40538615019','I48588906722']){
 const q=after.individuals.get(id), prior=before.individuals.get(id);
 assert.deepEqual(q.rawLines.filter(l=>l.startsWith('1 OBJE')),prior.rawLines.filter(l=>l.startsWith('1 OBJE')));
}
const mariaPeramaki=after.individuals.get('I_LAA_MARIA_GABRIELSDOTTER_PERAMAKI_1820');
assert.equal(mariaPeramaki.birth.date,'10 MAY 1820');
assert.equal(mariaPeramaki.death.date,'13 JUN 1820');
assert.ok(mariaPeramaki.rawLines.join('\n').includes('1 CHR\n2 DATE 11 MAY 1820'));
assert.equal(primaryFamilyOfOrigin(mariaPeramaki),'F2345');
assert.ok(mariaPeramaki.citations.some(c=>c.context==='deat'&&c.sourceId==='S_LAA_ALAHARMA_MARIA_PERAMAKI_1820'&&c.page.endsWith('/261.htm')));

const documentedAnneUnion=after.families.get('F1673');
assert.equal(documentedAnneUnion.marriage.date,'BEF 1699');
assert.ok(documentedAnneUnion.citations.some(c=>c.context==='marr'&&c.sourceId==='S_LAA_ACADIA_CENSUS_1686_1693_1698_ARSENAULT'&&c.page.includes('/143')));
assert.ok(documentedAnneUnion.citations.some(c=>c.sourceId==='S_LAA_BEAUBASSIN_NOMINAL_CENSUS_1714'&&c.page.endsWith('/258')));
assert.ok(after.individuals.get('I48588906722').fams.includes('F1673'));
assert.ok(after.individuals.get('I48588906724').fams.includes('F1673'));
assert.ok(!after.individuals.get('I40538615019').fams.includes('F1673'));
assert.ok(after.individuals.get('I40538615019').fams.includes('F2342'));
assert.deepEqual(after.individuals.get('I48588906724').birth,before.individuals.get('I48588906724').birth);
assert.deepEqual(after.individuals.get('I48588906724').death,before.individuals.get('I48588906724').death);
assert.deepEqual(after.individuals.get('I48588906724').rawLines.filter(l=>l.startsWith('1 OBJE')),before.individuals.get('I48588906724').rawLines.filter(l=>l.startsWith('1 OBJE')));
const documentedJeanneUnion=after.families.get('F_LAA_ABRAHAM_ARSENAULT_JEANNE_GODET');
assert.deepEqual(shape(documentedJeanneUnion),shape({husb:'I_LAA_ABRAHAM_ARSENAULT_1678',wife:'I_LAA_JEANNE_GODET_ARSENAULT',children:['I_LAA_PAUL_ARSENEAU_GODET']}));
assert.equal(documentedJeanneUnion.marriage.date,'BEF 1715');
assert.ok(documentedJeanneUnion.citations.some(c=>c.sourceId==='S_LAA_BEAUBASSIN_NOMINAL_CENSUS_1714'&&c.page.includes('household 34')&&c.page.endsWith('/259')));
assert.ok(after.individuals.get('I_LAA_JEANNE_GODET_ARSENAULT').fams.includes('F_LAA_ABRAHAM_ARSENAULT_JEANNE_GODET'));
assert.ok(youngerAbraham.fams.includes('F_LAA_ABRAHAM_ARSENAULT_JEANNE_GODET'));
assert.equal(after.individuals.get('I_LAA_JEANNE_GODET_ARSENAULT').birth.date,undefined);

const paulArseneau=after.individuals.get('I_LAA_PAUL_ARSENEAU_GODET');
assert.equal(primaryFamilyOfOrigin(paulArseneau),'F_LAA_ABRAHAM_ARSENAULT_JEANNE_GODET');
assert.deepEqual(paulArseneau.fams,['F_LAA_PAUL_ARSENEAU_MAGDELAINE_HEBERT']);
assert.equal(after.individuals.get('I_LAA_JEANNE_GODET_ARSENAULT').death.date,'BEF 28 JUL 1732');
assert.deepEqual(shape(after.families.get('F_LAA_PAUL_ARSENEAU_MAGDELAINE_HEBERT')),shape({husb:'I_LAA_PAUL_ARSENEAU_GODET',wife:'I_LAA_MAGDELAINE_HEBERT_ARSENEAU',children:[]}));
assert.deepEqual(after.families.get('F_LAA_PAUL_ARSENEAU_MAGDELAINE_HEBERT').marriage,{date:'28 JUL 1732',place:'Beaubassin, Acadia'});
assert.ok(after.families.get('F_LAA_PAUL_ARSENEAU_MAGDELAINE_HEBERT').citations.some(c=>c.sourceId==='S_LAA_BEAUBASSIN_PARISH_PAUL_ARSENEAU_MARRIAGE_1732'&&c.page.endsWith('/32')));

const mariaSofiaHellman=after.individuals.get('I40538615574'), oldMariaSofia=before.individuals.get('I40538615574');
assert.equal(primaryFamilyOfOrigin(mariaSofiaHellman),'F2337');
assert.deepEqual(mariaSofiaHellman.birth,{date:'4 JUN 1847',place:'Paavola, Finland'});
assert.deepEqual(mariaSofiaHellman.death,{});
assert.ok(mariaSofiaHellman.rawLines.join('\n').includes('1 BAPM\n2 DATE 06 Jun 1847'));
assert.ok(mariaSofiaHellman.rawLines.join('\n').includes('1 EVEN\n2 TYPE Parish departure recorded\n2 DATE 22 JAN 1869\n2 PLAC Paavola, Finland'));
assert.ok(mariaSofiaHellman.rawLines.some(l=>l.includes('archival export used 22 January 1869')));
assert.ok(mariaSofiaHellman.citations.some(c=>c.context==='birt'&&c.sourceId==='S_LAA_PAAVOLA_MARIA_SOFIA_HELLMAN_1847'&&c.page.endsWith('/56.htm')));
assert.ok(mariaSofiaHellman.citations.some(c=>c.sourceId==='S_LAA_PAAVOLA_MARIA_SOFIA_HELLMAN_MOVE_1869'&&c.page.endsWith('/34.htm')));
assert.deepEqual(mariaSofiaHellman.fams,oldMariaSofia.fams);
assert.deepEqual(mariaSofiaHellman.rawLines.filter(l=>l.startsWith('1 OBJE')),oldMariaSofia.rawLines.filter(l=>l.startsWith('1 OBJE')));
assert.deepEqual(after.families.get('F2337').rawLines,before.families.get('F2337').rawLines);

const johannesHellman=after.individuals.get('I350053026151'), oldJohannes=before.individuals.get('I350053026151');
assert.equal(primaryFamilyOfOrigin(johannesHellman),'F2337');
assert.deepEqual(johannesHellman.birth,{date:'31 JAN 1845',place:'Paavola, Finland'});
assert.deepEqual(johannesHellman.death,oldJohannes.death);
assert.deepEqual(johannesHellman.rawLines.filter(l=>l.startsWith('1 OBJE')),oldJohannes.rawLines.filter(l=>l.startsWith('1 OBJE')));
assert.ok(johannesHellman.rawLines.join('\n').includes('1 BAPM\n2 DATE 4 FEB 1845'));
assert.ok(johannesHellman.rawLines.includes('1 NAME Johannes /Hellman/'));
assert.ok(johannesHellman.citations.some(c=>c.context==='birt'&&c.sourceId==='S_LAA_PAAVOLA_JOHANNES_HELLMAN_1845'&&c.page.endsWith('/34.htm')));

for(const [id,born,bapt,scan] of [
 ['I40538615536','9 DEC 1853','10 DEC 1853',122],
 ['I40538615557','9 DEC 1853','10 DEC 1853',122],
 ['I40538615585','6 MAY 1861','9 MAY 1861',190]
]){
 const person=after.individuals.get(id), archival=before.individuals.get(id);
 assert.deepEqual(person.birth,{date:born,place:'Paavola, Finland'});
 assert.ok(person.rawLines.join('\n').includes('1 BAPM\n2 DATE '+bapt));
 assert.equal(person.rawLines.filter(x=>x==='1 BIRT').length,1);
 assert.equal(primaryFamilyOfOrigin(person),'F2337');
 const documentedFams=id==='I40538615557'?['F_LAA_JOHAN_HARONEN_BEATA_HELLMAN']:archival.fams;
 assert.deepEqual(person.fams,documentedFams);
 assert.deepEqual(person.rawLines.filter(x=>x.startsWith('1 OBJE')),archival.rawLines.filter(x=>x.startsWith('1 OBJE')));
 assert.ok(person.citations.some(c=>c.context==='birt'&&c.sourceId==='S_LAA_PAAVOLA_HELLMAN_TWINS_1853_ZACHARIAS_1861'&&c.page.endsWith('/'+scan+'.htm')));
}
const beataHellman=after.individuals.get('I40538615557');
assert.deepEqual(beataHellman.death,{});
for(const [event,date] of [['departure recorded','7 MAR 1875'],['arrival registered','13 APR 1875']])
 assert.ok(beataHellman.rawLines.join('\n').includes('1 EVEN\n2 TYPE Parish '+event+'\n2 DATE '+date));
for(const scan of [51,37])assert.ok(beataHellman.citations.some(c=>c.sourceId==='S_LAA_BEATA_HELLMAN_PAAVOLA_LIMINKA_1875'&&c.page.endsWith('/'+scan+'.htm')));
assert.ok(after.individuals.get('I40538615536').rawLines.some(x=>x.includes('uncited December 1859')));
{
 const source='S_LAA_1920_ISHPEMING_SIMON_ALBERT_HILLMAN';
 const father=after.individuals.get('I40538615585'),son=after.individuals.get('I40538615602');
 for(const p of [father,son]){
   const record=p.rawLines.join('\n');
   assert.match(record,/1 RESI\n2 DATE 1920\n2 PLAC Ishpeming Ward 8, Marquette, Michigan, USA/);
   assert.ok(savedRecordsForIndividual(p,after.sources).some(v=>v.url?.endsWith('/page/n550/mode/1up')));
   assert.ok(p.rawLines.includes('2 SOUR @'+source+'@'));
 }
 assert.match(father.rawLines.join('\n'),/1 OCCU Lumberyard delivery worker\n2 DATE 1920/);
 assert.equal(father.birth.date,'6 MAY 1861');
 assert.equal(son.birth.date,'10 FEB 1909');
 assert.deepEqual(shape(after.families.get('F2529')),shape(before.families.get('F2529')));
}
assert.ok(after.individuals.get('I40538615585').rawLines.some(x=>x.includes('1866 from a marriage record')));

const haronen=after.individuals.get('I_LAA_JOHAN_JOHANSSON_HARONEN_1851');
const haronenUnion=after.families.get('F_LAA_JOHAN_HARONEN_BEATA_HELLMAN');
assert.deepEqual(shape(haronenUnion),shape({husb:haronen.id,wife:beataHellman.id,children:[]}));
assert.deepEqual(haronenUnion.marriage,{date:'31 OCT 1875',place:'Liminka, Finland'});
assert.ok(haronenUnion.citations.some(c=>c.context==='marr'&&c.page.endsWith('/307.htm')));
assert.ok(haronenUnion.citations.some(c=>c.sourceId==='S_LAA_LIMINKA_BANNS_BEATA_HELLMAN_1875'&&c.page.endsWith('/120.htm')));
assert.ok(haronenUnion.citations.some(c=>c.sourceId==='S_LAA_LIMINKA_COMMUNION_BEATA_HELLMAN_HARONEN'&&c.page.endsWith('/294.htm')));
assert.deepEqual(haronen.birth,{date:'JUL 1851',place:'Liminka, Finland'});
assert.ok(haronen.rawLines.join('\n').includes('1 BAPM\n2 DATE 27 JUL 1851'));
assert.ok(haronen.citations.some(c=>c.context==='birt'&&c.page.endsWith('/13.htm')));
assert.deepEqual(haronen.fams,[haronenUnion.id]);
assert.equal(primaryFamilyOfOrigin(beataHellman),'F2337');

const jamesR=after.individuals.get('I350054159750'),jamesF=after.individuals.get('I40538615807');
const renate=after.individuals.get('I352074657794'),angela=after.individuals.get('I352074658019');
const germanyUnion=after.families.get('F1157');
assert.equal(primaryFamilyOfOrigin(jamesR),'F1509');
assert.equal(primaryFamilyOfOrigin(jamesF),'F174');
assert.equal(jamesR.birth.date,'24 JAN 1940');
assert.equal(jamesR.death.date,'19 DEC 2021');
assert.equal(jamesF.death.date,before.individuals.get(jamesF.id).death.date);
assert.ok(!jamesR.rawLines.join('\n').includes('1 RESI\n2 DATE 1935'));
assert.ok(jamesR.citations.some(c=>c.sourceId==='S_LAA_1940_ISHPEMING_ENSIO_JAMES_KAUPPILA'&&c.page.endsWith('00431.jpg')));
assert.ok(jamesR.citations.some(c=>c.context==='deat'&&c.page.includes('5349003')));
assert.deepEqual(shape(germanyUnion),shape(before.families.get('F1157')));
assert.deepEqual(germanyUnion.marriage,{date:'19 SEP 1961',place:'Germany'});
assert.equal(renate.death.date,'14 OCT 2019');
assert.equal(angela.death.date,'5 JUL 2021');
assert.equal(angela.birth.place,before.individuals.get(angela.id).birth.place);
for(const person of [jamesR,renate,angela]){
 const archived=before.individuals.get(person.id);
 assert.deepEqual(person.rawLines.filter(l=>l.startsWith('1 OBJE')),archived.rawLines.filter(l=>l.startsWith('1 OBJE')));
 assert.deepEqual(person.fams,archived.fams);
}

const hosKeep='I40538615650', hosOld='I40538615649', hosOrigin='F_LAA_JOHAN_HOSIASLUOMA_MARIA_SAMUELSDOTTER';
assert.equal(map(hosOld),hosKeep);
assert.ok(!after.individuals.has(hosOld));
const hos=after.individuals.get(hosKeep), hosFamily=after.families.get(hosOrigin);
assert.equal(hos.birth.date,'22 MAY 1870');
assert.equal(hos.rawLines.filter(l=>l==='1 BIRT').length,1);
assert.equal(hos.rawLines.filter(l=>l==='1 DEAT').length,1);
assert.ok(hos.rawLines.join('\n').includes('1 BAPM\n2 DATE 29 MAY 1870'));
assert.deepEqual(hos.fams,['F185']);
assert.equal(primaryFamilyOfOrigin(hos),hosOrigin);
assert.deepEqual(shape(after.families.get('F185')),shape(before.families.get('F185')));
assert.deepEqual(shape(hosFamily),shape({husb:'I_LAA_JOHAN_JAKOB_MATTSSON_HOSIASLUOMA_1843',wife:'I_LAA_MARIA_LOVISA_SAMUELSDOTTER_HOSIASLUOMA_1843',children:[hosKeep,'I_LAA_HEDVIG_SOFIA_HOSIASLUOMA_18651118','I_LAA_MATTIAS_HOSIASLUOMA_18680708']}));
assert.equal(after.individuals.get(hosFamily.husb).death.date,'29 MAY 1892');
assert.ok(hosFamily.citations.some(c=>c.sourceId==='S_LAA_ILMAJOKI_JUHO_HOSIASLUOMA_PROBATE_1892'&&c.page.includes('5422088601')));
assert.ok(after.families.get('F185').citations.some(c=>c.sourceId==='S_LAA_VAASA_1895_IKKELA_HOSIASLUOMA'&&c.page.includes('5989766930')));
for(const src of [...before.individuals.get(hosOld).citations,...before.individuals.get(hosKeep).citations]){
 assert.ok(hos.citations.some(c=>c.sourceId===src.sourceId&&c.page===src.page));
}

assert.deepEqual(hosFamily.marriage,{date:'7 NOV 1865',place:'Kauhajoki, Finland'});
assert.ok(hosFamily.citations.some(c=>c.context==='marr'&&c.page.includes('/62.htm')));
assert.equal(after.individuals.get(hosFamily.husb).birth.date,'15 JUN 1843');
assert.equal(after.individuals.get(hosFamily.wife).birth.date,'12 AUG 1843');
for(const [id,b,db,bapt] of [['I_LAA_HEDVIG_SOFIA_HOSIASLUOMA_18651118','18 NOV 1865',null,'19 NOV 1865'],['I_LAA_MATTIAS_HOSIASLUOMA_18680708','8 JUL 1868','24 OCT 1868','12 JUL 1868']]){
 const p=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(p),hosOrigin);
 assert.equal(p.birth.date,b);
 assert.ok(p.rawLines.join('\n').includes('1 BAPM\n2 DATE '+bapt));
 if(db)assert.equal(p.death.date,db);
}
assert.equal(hos.birth.date,'22 MAY 1870');

const aroOrigin=after.families.get('F_LAA_SAMUEL_ARO_SERAPHIA_JOHANSDOTTER');
const aroKid=after.individuals.get('I_LAA_MARIA_LOVISA_SAMUELSDOTTER_HOSIASLUOMA_1843');
const aroSamuel=after.individuals.get('I_LAA_SAMUEL_JOHANSSON_ARO_1819'), aroSeraphia=after.individuals.get('I_LAA_SERAPHIA_JOHANSDOTTER_ARO_1820');
assert.deepEqual(shape(aroOrigin),shape({husb:aroSamuel.id,wife:aroSeraphia.id,children:[aroKid.id]}));
assert.equal(primaryFamilyOfOrigin(aroKid),aroOrigin.id);
assert.deepEqual(aroKid.fams,[hosOrigin]);
assert.equal(aroKid.birth.date,'12 AUG 1843');
assert.equal(aroSamuel.birth.date,'28 MAR 1819');
assert.ok(aroSamuel.citations.some(c=>c.context==='birt'&&c.page.endsWith('/45.htm')));
assert.equal(aroSeraphia.birth.date,'21 JUL 1820');
assert.ok(aroSeraphia.rawLines.join('\n').includes('1 BAPM\n2 DATE 24 JUL 1820'));
assert.ok(aroSeraphia.citations.some(c=>c.context==='birt'&&c.page.endsWith('/161.htm')));

const oswoldBucco=after.individuals.get('I352094788860'), oldOswold=before.individuals.get(oswoldBucco.id);
assert.equal(primaryFamilyOfOrigin(oswoldBucco),johnBuccoFamily);
assert.deepEqual(oswoldBucco.fams,oldOswold.fams);
assert.deepEqual(oswoldBucco.birth,oldOswold.birth);
assert.deepEqual(oswoldBucco.death,oldOswold.death);
assert.deepEqual(oswoldBucco.rawLines.filter(l=>l.startsWith('1 OBJE')),oldOswold.rawLines.filter(l=>l.startsWith('1 OBJE')));
assert.ok(oswoldBucco.citations.some(c=>c.sourceId==='S_LAA_UDINE_MANIAGO_LEVA_1877_OSVALDO_BUCCO'&&c.context==='birt'&&c.page.endsWith('/198691')));
assert.ok(louieBucco.citations.some(c=>c.sourceId==='S_LAA_US_CENSUS_1940_FLUSHING_BUCCO'&&c.page.endsWith('00145.jpg')));
const pietroBucco=after.individuals.get('I352093458973');
assert.equal(primaryFamilyOfOrigin(pietroBucco),'F715');
assert.deepEqual(pietroBucco.death,before.individuals.get(pietroBucco.id).death);
assert.ok(pietroBucco.citations.some(c=>c.sourceId==='S_LAA_NYC_DEATH_INDEX_1948_PETER_BUCCO'&&c.page.includes('7639')));

const simonPernu=after.individuals.get('I79003190525');
const pernuFamily=after.families.get('F_LAA_JOHAN_SIMONSSON_MARIA_CARLSDOTTER_PERNU');
assert.equal(primaryFamilyOfOrigin(simonPernu),pernuFamily.id);
assert.deepEqual(pernuFamily.children,["I_LAA_MARGARETA_JOHANSDOTTER_PUITTI_18110117",simonPernu.id]);
assert.equal(pernuFamily.husb,'I_LAA_JOHAN_SIMONSSON_PERNU_1785');
assert.equal(pernuFamily.wife,'I_LAA_MARIA_CARLSDOTTER_KAYRA_1785');
assert.equal(pernuFamily.marriage.date,'14 SEP 1806');
assert.equal(simonPernu.birth.date,'03 OCT 1825');
assert.equal((effective.split('0 @I79003190525@ INDI')[1].split(/\r?\n0 @/)[0].match(/^1 BIRT$/gm)||[]).length,1);
assert.equal(after.families.get('F395').husb,before.families.get('F395').husb);
assert.equal(after.families.get('F395').wife,before.families.get('F395').wife);
assert.deepEqual(after.families.get('F395').children,before.families.get('F395').children.filter(id=>id!==simonPernu.id));
assert.deepEqual(simonPernu.fams,before.individuals.get(simonPernu.id).fams);

const johanLinna1883=after.individuals.get('I350132409265');
const olderJohanLinna=after.individuals.get('I350132409259');
assert.equal(johanLinna1883.birth.date,'16 Apr 1883');
assert.equal(johanLinna1883.death.date,undefined);
assert.equal(primaryFamilyOfOrigin(johanLinna1883),'F2001');
assert.equal(olderJohanLinna.birth.date,'23 Aug 1877');
assert.equal(olderJohanLinna.death.date,'10 NOV 1879');
assert.equal(primaryFamilyOfOrigin(olderJohanLinna),'F2001');
assert.ok(olderJohanLinna.rawLines.includes('2 DATE 16 NOV 1879'));
assert.ok(olderJohanLinna.citations.some(c=>c.sourceId==='S_LAA_ALAHARMA_LINNA_BURIAL_1879'));
assert.ok(johanLinna1883.rawLines.includes('2 DATE 22 APR 1883'));
const margaretaPuitti=after.individuals.get('I_LAA_MARGARETA_JOHANSDOTTER_PUITTI_18110117');
assert.equal(margaretaPuitti.birth.date,'17 JAN 1811');
assert.equal(primaryFamilyOfOrigin(margaretaPuitti),pernuFamily.id);
assert.ok(margaretaPuitti.rawLines.includes('2 DATE 20 JAN 1811'));

for(const [id,date,source] of [['F537','24 MAY 1880','S_LAA_LAC_SOREL_CHAMPAGNE_POIRIER_1880'],['F2269','1882','S_LAA_POZNAN_PROJECT_OWCZARZAK_CEBULSKA_1882']]){
 const corrected=after.families.get(id), archived=before.families.get(id);
 assert.equal(corrected.marriage.date,date);
 assert.deepEqual(shape(corrected),shape({...archived,children:[...archived.children,...(id==='F537'?['I_LAA_ALBINA_AURORE_CHAMPAGNE_18860221']:['I_LAA_KATARZYNA_OWCZARCZAK_18920123','I_LAA_EDMUND_OWCZARZAK_19030613'])]}));
 assert.equal(corrected.rawLines.filter(l=>l==='1 MARR').length,1);
 assert.ok(corrected.citations.some(c=>c.sourceId===source));
}
for(const id of ['I352464243688','I352464243831','I40538616379']){
 const a=after.individuals.get(id), b=before.individuals.get(id);
 assert.deepEqual(a.famc,b.famc);
 assert.deepEqual(a.fams,b.fams);
 assert.deepEqual(a.birth,b.birth);
 assert.deepEqual(a.death,b.death);
 assert.deepEqual(a.rawLines.filter(l=>l.startsWith('1 OBJE')),b.rawLines.filter(l=>l.startsWith('1 OBJE')));
}

const simonChampagne=after.individuals.get('I352147984249');
assert.equal(simonChampagne.birth.date,'24 NOV 1846');
assert.equal(primaryFamilyOfOrigin(simonChampagne),'F_LAA_GILBERT_BEAUGRAND_ANGELIQUE_ST_MARTIN');
assert.ok(simonChampagne.fams.includes('F537')&&simonChampagne.fams.includes('F_LAA_SIMON_CHAMPAGNE_LEOCADIE_AUBUCHON'));
assert.equal(after.families.get('F_LAA_GILBERT_BEAUGRAND_ANGELIQUE_ST_MARTIN').marriage.date,'24 AUG 1841');
assert.equal(after.families.get('F_LAA_SIMON_CHAMPAGNE_LEOCADIE_AUBUCHON').marriage.date,'22 NOV 1869');
assert.equal(after.individuals.get('I_LAA_LEOCADIE_AUBUCHON_SOREL').death.date,undefined);
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I_LAA_ALBINA_AURORE_CHAMPAGNE_18860221')),'F537');
assert.equal(after.individuals.get('I_LAA_ALBINA_AURORE_CHAMPAGNE_18860221').birth.date,'21 FEB 1886');

for(const [id,date,bapt] of [["I350132409252","29 Oct 1879","02 NOV 1879"],["I350132409267","15 May 1881","22 MAY 1881"],["I350132409261","11 Dec 1884","14 DEC 1884"]]){
 const a=after.individuals.get(id), b=before.individuals.get(id);
 assert.equal(a.birth.date,date);
 assert.ok(a.rawLines.includes('2 DATE '+bapt));
 assert.deepEqual(a.death,b.death);
 assert.equal(primaryFamilyOfOrigin(a),'F2001');
 assert.ok(a.citations.some(c=>c.sourceId==='S_LAA_ALAHARMA_LINNA_SIBLINGS_1879_1884'));
}
assert.ok(after.individuals.get('I350132409261').citations.some(c=>c.sourceId==='S_LAA_ALAHARMA_LINNA_HOUSEHOLD_1880_1886'));
for(const id of ['I350132409266','I350132409254','I350132409258']){
 assert.deepEqual(after.individuals.get(id).rawLines,before.individuals.get(id).rawLines);
}

const esaias1816=after.individuals.get('I352058969978');
assert.ok(!after.individuals.has('I352058970749'));
assert.equal(primaryFamilyOfOrigin(esaias1816),'F1967');
assert.equal(esaias1816.birth.date,'22 OCT 1816');
assert.ok(esaias1816.rawLines.includes('2 DATE 27 OCT 1816'));
assert.ok(esaias1816.rawLines.includes('2 _APID 100089329282:1030:108325904'));
assert.equal(esaias1816.rawLines.filter(x=>x==='1 BIRT').length,1);
assert.equal(after.families.get('F1967').wife,'I350038264402');
assert.ok(!after.families.get('F1253').children.includes(esaias1816.id));
assert.ok(after.individuals.get('I352058970747').rawLines.includes('2 DATE 05 FEB 1809'));
assert.deepEqual(after.individuals.get('I352058969977').famc,before.individuals.get('I352058969977').famc);

const esaiasSenior=after.individuals.get('I352058969962'), annaStinaNopola=after.individuals.get('I350038264402');
assert.ok(!after.individuals.has('I350034352236')&&!after.individuals.has('I350034390534'));
assert.ok(!after.families.has('F1080')&&!after.families.has('F1081'));
assert.equal(esaiasSenior.death.date,'25 AUG 1841');
assert.equal(annaStinaNopola.death.date,'25 JUL 1852');
assert.ok(esaiasSenior.rawLines.includes('2 DATE 29 AUG 1841'));
assert.ok(annaStinaNopola.rawLines.includes('2 DATE 01 AUG 1852'));
assert.equal(after.families.get('F1253').marriage.date,'28 MAR 1797');
assert.equal(after.families.get('F1967').marriage.date,'01 November 1809');
assert.equal(after.families.get('F1253').rawLines.filter(l=>l==='1 MARR').length,1);
assert.equal(after.families.get('F1967').rawLines.filter(l=>l==='1 MARR').length,1);
assert.ok(esaiasSenior.fams.includes('F1227'));
assert.equal(after.families.get('F1227').wife,before.families.get('F1227').wife);

for(const [id,alias,dob,bapt] of [['I352058969970','I350034390538','02 JAN 1815','06 JAN 1815'],['I352058969969','I350034390537','03 SEP 1819','19 SEP 1819'],['I352058969967','I350034390536','04 MAR 1826','18 MAR 1826']]){
 const p=after.individuals.get(id);
 assert.ok(!after.individuals.has(alias));
 assert.equal(primaryFamilyOfOrigin(p),'F1967');
 assert.equal(p.birth.date,dob);
 assert.ok(p.rawLines.includes('2 DATE '+bapt));
 assert.equal(p.rawLines.filter(l=>l==='1 BIRT').length,1);
 assert.ok(after.families.get('F1967').children.includes(id));
}
assert.equal(after.individuals.get('I352058969969').death.date,'05 MAY 1820');
assert.ok(after.individuals.get('I352058969969').rawLines.includes('2 DATE 21 MAY 1820'));

// Karstula p. 282 distinguishes the two identically named fathers in Ohramäki.
const ohrPhotos = person => person.rawLines.filter(line => line.startsWith('1 OBJE '));
assert.equal(after.families.get('F276').husb, 'I40538616806');
assert.equal(after.families.get('F277').husb, 'I352470357795');
assert.equal(after.families.get('F276').wife, 'I40538616163');
assert.equal(after.families.get('F277').wife, 'I40538616163');
assert.deepEqual(after.families.get('F276').children, before.families.get('F276').children.filter(id => !ohrMoved.includes(id)));
assert.deepEqual(after.families.get('F277').children, ohrMoved);
for (const [id, descendantFamily, source] of [[ohrAnna, 'F659', 'S_LAA_KARSTULA_ANNA_KAISA_1862'], [ohrLena, 'F2529', 'S_LAA_KARSTULA_LENA_1868']]) {
 const p = after.individuals.get(id);
 const old = before.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(old), 'F276');
 assert.equal(primaryFamilyOfOrigin(p), 'F277');
 assert.deepEqual(p.fams, old.fams);
 assert.deepEqual(ohrPhotos(p), ohrPhotos(old));
 assert.equal(p.birth.date,old.birth.date);
 assert.deepEqual(after.families.get(descendantFamily).children, before.families.get(descendantFamily).children);
 assert.ok(after.sources.has(source));
 assert.ok(p.rawLines.includes('2 SOUR @'+source+'@'));
 assert.ok(p.rawLines.includes('1 SOUR @S_LAA_KARSTULA_OHRAMAKI_CHILDREN_282@'));
}
for (const id of ['I352256223206','I352226176922']) assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)), 'F276', 'ambiguous Johanna IDs are not reassigned');
assert.match(after.families.get('F276').rawLines.join('\n'),/Unverified legacy event/);
assert.equal(after.families.get('F277').marriage.date, before.families.get('F277').marriage.date);
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352470357795')), 'F2034');
assert.ok(!after.individuals.get('I40538616806').famc.some(f => f.familyId==='F2034'));
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I40538616806')),firstEliasOrigin);
assert.deepEqual(shape(after.families.get(firstEliasOrigin)),shape({husb:firstEliasFather,wife:firstEliasMother,children:['I40538616806']}));
assert.ok(after.families.get('F276').rawLines.includes('2 SOUR @S_LAA_KARSTULA_OHRAMAKI_MARRIAGE_1850@'));
for(const source of ['S_LAA_KARSTULA_OHRAMAKI_ELIAS_BAPTISM_1826','S_LAA_KARSTULA_OHRAMAKI_CHILDREN_1832_1845','S_LAA_KARSTULA_OHRAMAKI_MARRIAGE_1850']) assert.ok(after.sources.has(source));
assert.equal(after.families.get('F276').marriage.date,before.families.get('F276').marriage.date);
assert.equal(after.individuals.get('I40538616806').death.date,before.individuals.get('I40538616806').death.date);
for (const [id, familyId] of [['I40538616806','F276'],['I352470357795','F277']]) {
 const p=after.individuals.get(id), old=before.individuals.get(id);
 assert.deepEqual(ohrPhotos(p),ohrPhotos(old));
 assert.deepEqual(p.fams,old.fams);
 assert.equal(p.birth.date,old.birth.date);
 assert.ok(p.fams.includes(familyId));
}
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352052734520')), 'F2034');
assert.ok(after.sources.has('S_LAA_KARSTULA_AHOLA_CONFIRMATION_1849'));
assert.ok(after.individuals.get('I352470357795').rawLines.includes('1 SOUR @S_LAA_KARSTULA_AHOLA_CHILDREN_220@'));
assert.deepEqual(validateGedcomFamilyGraph(after), []);

assert.ok(after.sources.has('S_LAA_NJ_MARRIAGE_INDEX_SEMPLE_MCMICHAEL_1948'));
assert.ok(after.families.get('F1205').rawLines.includes('2 SOUR @S_LAA_NJ_MARRIAGE_INDEX_SEMPLE_MCMICHAEL_1948@'));
assert.equal(after.families.get('F1205').marriage.date,'31 JAN 1948');

const poirierBerthier = after.families.get('F596');
assert.deepEqual(shape(poirierBerthier),shape(before.families.get('F596')));
assert.equal(poirierBerthier.marriage.date,'25 Jan 1796');
assert.equal(poirierBerthier.rawLines.filter(line=>line==='1 MARR').length,1);
assert.ok(poirierBerthier.rawLines.some(line=>line.startsWith('1 NOTE The archival export gives a second marriage in 1826')));
assert.equal(after.families.get('F2346').marriage.date,'17 OCT 1826');
assert.ok(after.sources.has('S_LAA_BERTHIER_BACON_MARRIAGE_1826'));
assert.ok(after.sources.has('S_LAA_BERTHIER_POIRIER_REPERTOIRE_1807'));
assert.equal(before.individuals.get('I40538615031').death.date,'13 August 1826');
assert.equal(after.individuals.get('I40538615031').death.date,undefined);
const lauretta = after.individuals.get('I352466056882');
assert.equal(lauretta.death.date,before.individuals.get(lauretta.id).death.date);
assert.ok(lauretta.rawLines.some(line=>line.startsWith('3 PAGE Janice Badder died on 13 April 2024')));
assert.ok(after.sources.has('S_LAA_BADDER_FUNERAL_NOTICE_2024'));

const takaJohan=after.individuals.get('I40538616866');
assert.equal(primaryFamilyOfOrigin(takaJohan),'F816');
const takaJohanFather=after.individuals.get('I40538615716');
assert.equal(takaJohanFather.death.date,'19 APR 1825');
assert.ok(takaJohanFather.rawLines.includes('2 SOUR @S_LAA_MERIJARVI_JOHAN_ESKILSSON_DEATH_1825@'));
assert.ok(takaJohanFather.rawLines.join('\n').includes('1 BURI\n2 DATE 1 MAY 1825'));
assert.ok(after.sources.has('S_LAA_MERIJARVI_JOHAN_ESKILSSON_DEATH_1825'));

assert.deepEqual(takaJohan.famc,[{familyId:'F816',pedigree:'birth'}]);
assert.equal(takaJohan.birth.date,'23 NOV 1797');
assert.ok(takaJohan.rawLines.join('\n').includes('1 BAPM\n2 DATE 26 NOV 1797\n2 PLAC Merijärvi, Finland\n2 SOUR @S_LAA_MERIJARVI_JOHANNES_JOHANSSON_BAPTISM_1797@'));
assert.ok(takaJohan.rawLines.join('\n').includes('1 RESI\n2 DATE BET 1832 AND 1838\n2 PLAC Takalo-Eilola No. 14, Merijärvi, Finland'));
assert.ok(savedRecordsForIndividual(takaJohan,after.sources).some(r=>r.url?.endsWith('1782-1840_ik337/41.htm')));
assert.ok(savedRecordsForIndividual(takaJohan,after.sources).some(r=>r.url?.endsWith('1832-1854_ik336/27.htm')));

assert.ok(takaJohan.rawLines.includes('2 SOUR @S_LAA_MERIJARVI_TAKA_EILOLA_TRANSITION@'));
assert.ok(after.sources.has('S_LAA_MERIJARVI_TAKA_EILOLA_TRANSITION'));
assert.equal(takaJohan.death.date,'1 OCT 1856');
assert.equal(takaJohan.rawLines.filter(line=>line==='1 BIRT').length,1);
assert.equal(takaJohan.rawLines.filter(line=>line==='1 DEAT').length,1);
assert.ok(takaJohan.rawLines.includes('1 OBJE @O1235@')&&takaJohan.rawLines.includes('1 OBJE @O876@'));
assert.ok(takaJohan.rawLines.some(l=>l.includes('24 September 1856')));
assert.ok(!after.individuals.has('I352249822068'));
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I352049312856')),'F721');
assert.deepEqual(after.families.get('F385').children,before.families.get('F385').children);
assert.deepEqual(after.families.get('F1928').rawLines,before.families.get('F1928').rawLines);
assert.equal(after.families.get('F385').marriage.date,'30 DEC 1828');
assert.equal(after.families.get('F385').rawLines.filter(line=>line==='1 MARR').length,1);
assert.ok(after.families.get('F385').rawLines.some(line=>line.includes('20 April 1837')));

// Conflicting historical transcriptions do not transfer dates or identity.
const baconRecord=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @I40538615031@ INDI'));
const baconFamily=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @F2346@ FAM'));
assert.doesNotMatch(baconRecord,/^1 (?:DEAT|BURI)(?: |$)/m);
assert.match(baconRecord,/13 August 1826.*1,70699::4078741/);
assert.match(baconFamily,/1 MARR\n2 DATE 17 OCT 1826/);
assert.ok(after.sources.has('S_LAA_BACON_BURIAL_CONFLICT_1826_1832'));
const wroFamily=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @F1559@ FAM'));
assert.match(wroFamily,/1 MARR\n2 DATE 1888/);
assert.match(wroFamily,/1 MARR\n2 DATE 19 Oct 1891[\s\S]*Laurent Wróblewski[\s\S]*Walenty Woblowski/);
assert.ok(after.sources.has('S_LAA_ST_ALBERTUS_MARRIAGE_1891_CEBULSKA'));

const wroBaptisms=[['I352503217671','13 OCT 1895'],['I352503217664','7 JUN 1897']];
for (const [person,date] of wroBaptisms) {
 const r=after.individuals.get(person);
 assert.ok(r.rawLines.includes('1 BAPM'));
 assert.ok(r.rawLines.includes('2 DATE '+date));
 assert.deepEqual(r.famc,before.individuals.get(person).famc);
 assert.equal(r.birth.date,before.individuals.get(person).birth.date);
}
assert.deepEqual(shape(after.families.get('F1559')),shape({...before.families.get('F1559'),children:[...before.families.get('F1559').children,eduardWroblewskiId]}));
assert.deepEqual(shape(after.families.get('F712')),shape(before.families.get('F712')));
assert.ok(after.families.get('F712').rawLines.some(l=>l.includes('S_LAA_BC_MARRIAGE_HILMA_MACKIE_1913')));
assert.ok(after.sources.has('S_LAA_BC_MARRIAGE_HILMA_MACKIE_1913'));
const hannahBefore1911=before.individuals.get('I352256223206').rawLines;
const hannahAfter1911=after.individuals.get('I352256223206').rawLines.filter(line=>![
  '2 SOUR @S_LAA_BC_DEATH_INDEX_HANNAH_MACKIE_1944@',
  '3 PAGE Exact provincial index entry 1944-09-643950; the certificate has not been inspected.',
].includes(line));
const hannah1911Index=hannahAfter1911.indexOf('1 FAMS @F59@')+1;
assert.deepEqual(hannahAfter1911.slice(hannah1911Index,hannah1911Index+7),[
  '1 RESI','2 DATE 1911','2 PLAC Chase River, Nanaimo District, British Columbia, Canada',
  '2 SOUR @S_LAA_CANADA_CENSUS_MAKI_1911@','3 PAGE Household 41, original Schedule 1, microfilm T-20335, frames 665–666.',
  '1 SOUR @S_LAA_CANADA_CENSUS_MAKI_1911@','2 PAGE Page 5, line 50: Hannah Maki, wife of Victor, 47, Finnish-born. The record does not resolve her conflicting full dates of birth.',
]);
assert.deepEqual(hannahAfter1911.slice(0,hannah1911Index).concat(hannahAfter1911.slice(hannah1911Index+7)),hannahBefore1911);
const hilmaMarriageSource='S_LAA_BC_MARRIAGE_HILMA_MACKIE_1913';
assert.deepEqual(after.individuals.get('I352256223207').famc,before.individuals.get('I352256223207').famc);
assert.deepEqual(after.individuals.get('I352256223207').birth,before.individuals.get('I352256223207').birth);
assert.ok(after.individuals.get('I352256223207').rawLines.includes('1 SOUR @'+hilmaMarriageSource+'@'));
assert.match(after.sources.get(hilmaMarriageSource).publisher,/^https:\/\/search-collections\.royalbcmuseum\.bc\.ca\/Image\/Genealogy\//);
assert.deepEqual(after.individuals.get('I352503217665').rawLines,before.individuals.get('I352503217665').rawLines);
assert.deepEqual(after.individuals.get('I352503217667').rawLines,before.individuals.get('I352503217667').rawLines);
assert.ok(after.sources.has('S_LAA_ST_ALBERTUS_WROBLEWSKI_BAPTISMS'));

const henrySkogmanId='I352256231557';
const henrySkogman=after.individuals.get(henrySkogmanId);
const henryArchived=before.individuals.get(henrySkogmanId);
const henryDeathSource='S_LAA_BC_DEATH_HENRY_SKOGMAN_1956';
for(const key of ['birth','death','famc','fams']) assert.deepEqual(henrySkogman[key],henryArchived[key],key);
assert.deepEqual(ohrPhotos(henrySkogman),ohrPhotos(henryArchived));
assert.ok(henrySkogman.rawLines.includes('2 DATE 18 JUN 1956'));
assert.ok(henrySkogman.rawLines.includes('2 PLAC Ocean View Cemetery, Burnaby, British Columbia, Canada'));
assert.ok(henrySkogman.rawLines.includes('1 OCCU Miner'));
assert.ok(henrySkogman.rawLines.includes('1 OCCU Self-employed fisherman'));
assert.equal(henrySkogman.rawLines.filter(l=>l==='2 SOUR @'+henryDeathSource+'@').length,3);
assert.match(after.sources.get(henryDeathSource).publisher,/3ae3b3c4-732d-46cd-81c8-5e4d36be6853$/);

const makieCensusSource='S_LAA_CANADA_CENSUS_MAKIE_1901';
assert.deepEqual(shape(after.families.get('F59')),shape(before.families.get('F59')));
assert.ok(after.families.get('F59').rawLines.includes('1 SOUR @'+makieCensusSource+'@'));
assert.ok(after.individuals.get('I352256223207').rawLines.includes('1 SOUR @'+makieCensusSource+'@'));
assert.match(after.sources.get(makieCensusSource).publisher,/oocihm\.lac_reel_t6429\/773$/);
for(const id of ['I352256222323','I352226176922']) {
  for(const key of ['name','birth','death','famc','fams']) assert.deepEqual(after.individuals.get(id)[key],before.individuals.get(id)[key],id+' '+key);
  assert.deepEqual(ohrPhotos(after.individuals.get(id)),ohrPhotos(before.individuals.get(id)));
}

const frankCebulski=after.individuals.get('I352464381960'), archivedFrankCebulski=before.individuals.get('I352464381960');
const celiaCebulski=after.individuals.get('I_LAA_CECILIA_JANKOWIAK_CEBULSKI_19560501');
const cebulskiMarriage=after.families.get('F_LAA_FRANK_CEBULSKI_CECILIA_JANKOWIAK');
for(const key of ['name','birth','death','famc']) assert.deepEqual(frankCebulski[key],archivedFrankCebulski[key],key);
assert.deepEqual(ohrPhotos(frankCebulski),ohrPhotos(archivedFrankCebulski));
assert.deepEqual(shape(after.families.get('F2374')),shape(before.families.get('F2374')));
assert.ok(frankCebulski.fams.includes('F_LAA_FRANK_CEBULSKI_CECILIA_JANKOWIAK'));
assert.ok(frankCebulski.rawLines.includes('2 SOUR @S_LAA_OWOSSO_FRANK_CEBULSKI_1931@'));
assert.ok(celiaCebulski.fams.includes('F_LAA_FRANK_CEBULSKI_CECILIA_JANKOWIAK'));
assert.equal(celiaCebulski.death.date,'1 MAY 1956');
assert.deepEqual([cebulskiMarriage.husb,cebulskiMarriage.wife,cebulskiMarriage.children],['I352464381960',celiaPersonId,[maryAnnCebulskiId,josephCebulskiId,francesCebulskiId,helenJanegoId,stefanCebulskiId,williamCebulskiId]]);
assert.equal(cebulskiMarriage.marriage.date,'18 OCT 1897');
assert.ok(cebulskiMarriage.rawLines.includes('2 SOUR @S_LAA_ST_ALBERTUS_CEBULSKI_JANKOWIAK_1897@'));
assert.match(after.sources.get('S_LAA_OWOSSO_CELIA_CEBULSKI_1956').publisher,/AlYvAAAAIBAJ/);

const maryAnnCebulski=after.individuals.get(maryAnnCebulskiId);
assert.equal(primaryFamilyOfOrigin(maryAnnCebulski),cebulskiFamilyId);
assert.equal(maryAnnCebulski.birth.date,'4 AUG 1900');
assert.equal(maryAnnCebulski.death.date,'1 MAY 1987');
assert.ok(maryAnnCebulski.rawLines.includes('2 DATE 5 AUG 1900'));
assert.equal(after.individuals.get(albertLewandowskiId).death.date,'1965');
const lewandowskiHousehold=after.families.get(lewandowskiFamilyId);
assert.deepEqual([lewandowskiHousehold.husb,lewandowskiHousehold.wife,lewandowskiHousehold.children,lewandowskiHousehold.marriage.date],[albertLewandowskiId,maryAnnCebulskiId,[erwinLewandowskiId],'27 FEB 1916']);
for(const citation of ['S_LAA_OWOSSO_MARY_ANN_CEBULSKI_LEWANDOWSKI_1987','S_LAA_ST_ALBERTUS_MARIANNA_CEBULSKA_1900']) assert.ok(after.sources.has(citation));

const robertCebulski=after.individuals.get(robertCebulskiId);
assert.equal(primaryFamilyOfOrigin(robertCebulski),robertOriginId);
assert.equal(robertCebulski.birth.date,'3 FEB 1950');
assert.equal(robertCebulski.death.date,'24 AUG 2000');
assert.equal(after.individuals.get(helenKussyId).death.date,'2003');
const robertHousehold=after.families.get(robertOriginId);
assert.deepEqual([robertHousehold.husb,robertHousehold.wife,robertHousehold.children],[josephCebulskiId,helenKussyId,[robertCebulskiId]]);
assert.ok(robertCebulski.rawLines.includes('1 SOUR @S_LAA_CLINTON_COUNTY_ROBERT_CEBULSKI_PORTRAIT_1971@'));
assert.match(after.sources.get('S_LAA_CLINTON_COUNTY_ROBERT_CEBULSKI_PORTRAIT_1971').url,/Item\/902#page=40/);

for(const [id,birth,death,source] of [
  [francesCebulskiId,'13 OCT 1907','12 OCT 2003','S_LAA_OWOSSO_FRANCES_CEBULSKI_BUCHELE_2003'],
  [helenJanegoId,'1 DEC 1915','16 FEB 2006','S_LAA_OWOSSO_HELEN_CEBULSKI_JANEGO_2006'],
]) {
  const sister=after.individuals.get(id);
  assert.equal(primaryFamilyOfOrigin(sister),cebulskiFamilyId);
  assert.equal(sister.birth.date,birth);
  assert.equal(sister.death.date,death);
  assert.ok(sister.rawLines.includes('1 SOUR @'+source+'@'));
  assert.ok(!after.sources.get(source).url,'Do not expose survivor details through a public direct link');
}
const janegoHousehold=after.families.get(janegoFamilyId);
assert.deepEqual([janegoHousehold.husb,janegoHousehold.wife,janegoHousehold.children],[frankJanegoId,helenJanegoId,[]]);
assert.equal(after.individuals.get(frankJanegoId).death.date,'12 MAR 1993');
assert.match(after.sources.get('S_LAA_ST_PAUL_FRANK_JANEGO_SERVICE_MARKER').url,/janego240530nph\.jpg$/);
assert.equal(janegoHousehold.marriage.date,'24 MAY 1941');
assert.ok(after.individuals.get(frankJanegoId).rawLines.includes('1 SOUR @S_LAA_OWOSSO_FRANK_R_JANEGO_1993@'));
assert.ok(!after.sources.get('S_LAA_OWOSSO_FRANK_R_JANEGO_1993').url);

const bucheleHousehold=after.families.get(bucheleFamilyId);
assert.deepEqual([bucheleHousehold.husb,bucheleHousehold.wife,bucheleHousehold.children],[morellBucheleId,francesCebulskiId,[]]);
assert.equal(bucheleHousehold.marriage.date,'NOV 1927');
assert.ok(after.individuals.get(francesCebulskiId).fams.includes(bucheleFamilyId));
assert.equal(after.individuals.get(morellBucheleId).birth.date,'1902');
assert.equal(after.individuals.get(morellBucheleId).death.date,'26 DEC 1984');
assert.ok(bucheleHousehold.rawLines.includes('2 SOUR @S_LAA_OWOSSO_MORELL_O_BUCHELE_1984@'));
assert.ok(bucheleHousehold.rawLines.includes('2 SOUR @S_LAA_OWOSSO_FRANCES_CEBULSKI_BUCHELE_2003@'));
assert.ok(!after.sources.get('S_LAA_OWOSSO_MORELL_O_BUCHELE_1984').url);

const chaseRiver1911='S_LAA_CANADA_CENSUS_MAKI_1911';
assert.match(after.sources.get(chaseRiver1911).url,/reel_t20335\/665$/);
assert.ok(after.families.get('F59').rawLines.includes('1 SOUR @'+chaseRiver1911+'@'));
for(const id of ['I352256223206','I352256222323','I352256223207']) {
  const person=after.individuals.get(id);
  assert.ok(person.rawLines.some(line=>line.endsWith(' SOUR @'+chaseRiver1911+'@')));
  for(const key of ['birth','death','famc','fams']) assert.deepEqual(person[key],before.individuals.get(id)[key]);
}
assert.ok(after.individuals.get('I352256222323').rawLines.includes('1 OCCU Carpenter, house construction'));

const ilmiMarriageSource='S_LAA_BC_MARRIAGE_ILMI_MAKI_VERNER_MAKI_1912';
const ilmiFamilyBefore=before.families.get('F1359'),ilmiFamilyAfter=after.families.get('F1359');
assert.deepEqual([ilmiFamilyAfter.husb,ilmiFamilyAfter.wife,ilmiFamilyAfter.children],[ilmiFamilyBefore.husb,ilmiFamilyBefore.wife,ilmiFamilyBefore.children]);
assert.equal(ilmiFamilyAfter.marriage.date,'26 OCT 1912');
assert.ok(ilmiFamilyAfter.rawLines.includes('2 SOUR @'+ilmiMarriageSource+'@'));
assert.match(after.sources.get(ilmiMarriageSource).url,/a2967447-59a8-4bd2-948c-fffb06cdc620$/);
for(const id of ['I352256231549','I352469525513']) {
  for(const k of ['birth','death','famc','fams']) assert.deepEqual(after.individuals.get(id)[k],before.individuals.get(id)[k]);
  assert.deepEqual(ohrPhotos(after.individuals.get(id)),ohrPhotos(before.individuals.get(id)));
}
assert.ok(after.individuals.get('I352469525513').rawLines.includes('1 OCCU Miner'));
assert.ok(after.individuals.has('I352470358678'),'Do not merge possible short-profile duplicate from name alone');

const stefan=after.individuals.get(stefanCebulskiId);
assert.equal(primaryFamilyOfOrigin(stefan),cebulskiFamilyId);
assert.equal(stefan.birth.date,'4 AUG 1898');
assert.equal(stefan.death.date,'BEF 4 MAY 1987');
assert.ok(stefan.rawLines.includes('2 DATE 7 AUG 1898'));
assert.match(after.sources.get('S_LAA_ST_ALBERTUS_STEFAN_CEBULSKI_1898').url,/#page=339$/);
assert.ok(celiaCebulski.rawLines.includes('2 DATE FROM 1920'));

for(const [id,source,num] of [
 ['I352256223206','S_LAA_BC_DEATH_INDEX_HANNAH_MACKIE_1944','1944-09-643950'],
 ['I352256222323','S_LAA_BC_DEATH_INDEX_VICTOR_MACKIE_1930','1930-09-442681'],
]) {
 const person=after.individuals.get(id);
 assert.ok(person.rawLines.includes('2 SOUR @'+source+'@'));
 assert.equal(new URL(after.sources.get(source).url).searchParams.get('as.registration_num'),num);
 for(const k of ['name','birth','death','famc','fams']) assert.deepEqual(person[k],before.individuals.get(id)[k]);
 assert.deepEqual(ohrPhotos(person),ohrPhotos(before.individuals.get(id)));
}

const william=after.individuals.get(williamCebulskiId);
assert.equal(primaryFamilyOfOrigin(william),cebulskiFamilyId);
assert.equal(william.birth.date,'ABT 1903');
assert.equal(william.death.date,'7 JUL 1957');
assert.ok(!william.death.place);
assert.match(after.sources.get('S_LAA_UTICA_WILLIAM_CEBULSKI_1957_INDEX').publisher,/10 July 1957, printed page 18/);


// Original BC returns enrich the existing F59 and F709 households without new memberships.
const alfredMackie = after.individuals.get('I352256223215');
const violaJunttila = after.individuals.get('I352469526289');
assert(alfredMackie.alternateNames.includes('Alfred Victor Mackie'));
assert(violaJunttila.alternateNames.includes('Viola May Junttila'));
assert.match(alfredMackie.rawLines.join('\n'), /North Shore Crematorium|North Vancouver/);
assert.match(alfredMackie.rawLines.join('\n'), /Tanner, leather goods/);
const mackieJunttila = after.families.get('F709');
assert.equal(mackieJunttila.marriage.date, '24 AUG 1929');
assert.equal(mackieJunttila.marriage.place, 'Burnaby, British Columbia, Canada');
assert.deepEqual(shape(mackieJunttila), shape(before.families.get('F709')));
assert.deepEqual(shape(after.families.get('F59')), shape(before.families.get('F59')));
assert.match(after.families.get('F59').rawLines.join('\n'), /Hanna Orhamaki/);
assert(after.sources.has('S_LAA_BC_MACKIE_JUNTTILA_MARR_1929'));
assert(after.sources.has('S_LAA_BC_ALFRED_VICTOR_MACKIE_DEATH_1984'));

const parkChildren=['I40538616292','I352250924506','I352250924055'];
const parkFamily=effective.split(/(?=^0 @)/m).find(x=>x.startsWith('0 @F375@ FAM'));
assert.ok(!after.families.has('F2666'));
assert.match(parkFamily,/1 HUSB @I40538616291@\n1 WIFE @I40538616296@/);
assert.deepEqual([...parkFamily.matchAll(/^1 CHIL @(\w+)@/gm)].map(x=>x[1]).sort(),[...parkChildren,...newParkkalaSiblings].sort());
for(const id of parkChildren) assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F375');
assert.equal(after.families.get('F375').marriage.date,'22 JAN 1807');
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I40538616291')),'F1882');
assert.equal(after.families.get('F1882').marriage.date,'20 DEC 1774');
const saloinenAnders=after.individuals.get('I40538616291'), saloinenCarin=after.individuals.get('I352459908362');
assert.equal(saloinenAnders.birth.place,'Saloinen parish, Finland');
assert.ok(saloinenAnders.rawLines.join('\n').includes('1 BAPM\n2 DATE 18 AUG 1776'));
assert.ok(saloinenCarin.rawLines.join('\n').includes('1 BAPM\n2 DATE 8 AUG 1751'));
assert.equal(primaryFamilyOfOrigin(saloinenCarin),'F_LAA_ANDERS_ANDERSSON_ETELA_JUUSOLA_CHILDREN');
const juusolaPehr=after.individuals.get('I352144202161');
assert.equal(primaryFamilyOfOrigin(juusolaPehr),'F_LAA_ANDERS_ANDERSSON_ETELA_JUUSOLA_CHILDREN');
assert.deepEqual(juusolaPehr.fams,before.individuals.get('I352144202161').fams);
assert.deepEqual(saloinenCarin.fams,before.individuals.get('I352459908362').fams);
assert.deepEqual(shape(after.families.get('F_LAA_ANDERS_ANDERSSON_ETELA_JUUSOLA_CHILDREN')),shape({husb:'I_LAA_ANDERS_ANDERSSON_ETELA_JUUSOLA_1722',wife:null,children:['I352459908362','I352144202161']}));
assert.match(juusolaPehr.rawLines.join('\n'),/1 BAPM\n2 DATE 23 OCT 1756/);
assert.match(after.individuals.get('I_LAA_ANDERS_ANDERSSON_ETELA_JUUSOLA_1722').rawLines.join('\n'),/1 BIRT\n2 DATE 1722\n/);
assert.doesNotMatch(effective.split(/(?=^0 @)/m).find(record=>record.startsWith('0 @F_LAA_ANDERS_ANDERSSON_ETELA_JUUSOLA_CHILDREN@ FAM')),/^1 (WIFE|MARR)/m);
assert.ok(savedRecordsForIndividual(juusolaPehr,after.sources).some(x=>x.url?.endsWith('ik548/40.htm')));
const juusolaLisa=after.individuals.get('I352071133650');
const juusolaMarriage=effective.split(/(?=^0 @)/m).find(record=>record.startsWith('0 @F831@ FAM'));
assert.match(juusolaMarriage,/1 MARR\n2 DATE 28 MAR 1780\n2 PLAC Saloinen parish, Finland/);
assert.deepEqual(shape(after.families.get('F831')),shape({...before.families.get('F831'),children:juusolaChildren.map(([id])=>id)}));
for(const [id,birth,baptism,scan] of juusolaChildren){
  const person=after.individuals.get(id);
  assert.equal(primaryFamilyOfOrigin(person),'F831');
  assert.equal(person.birth.date,birth);
  assert.ok(person.rawLines.join('\n').includes('1 BAPM\n2 DATE '+baptism));
  assert.ok(savedRecordsForIndividual(person,after.sources).some(record=>record.url?.endsWith('ik547/'+scan+'.htm')));
}
assert.equal(primaryFamilyOfOrigin(juusolaLisa),hannukselaFamily);
assert.deepEqual(shape(after.families.get(hannukselaFamily)),shape({husb:'I350190118262',wife:'I350197971021',children:hannukselaChildren}));
assert.deepEqual(shape(after.families.get('F1700')),shape({...before.families.get('F1700'),wife:paavolaBrita,children:[...before.families.get('F1700').children,...pietilaChildren]}));
assert.equal(after.families.get('F1700').marriage.date,'8 DEC 1756');
assert.deepEqual(shape(after.families.get(holpFamily)),shape({husb:"I_LAA_MATTHIAS_MATTSSON_PIETILA_1759",wife:ansamaaMother,children:holpChildren}));
assert.equal(after.families.get(holpFamily).marriage.date,'27 NOV 1783');
assert.equal(after.families.get('F1886').marriage.date,'9 SEP 1750');
assert.deepEqual(shape(after.families.get(isopaloFamily)),shape({husb:isopaloHusband,wife:ansamaaMother,children:[]}));
assert.equal(after.families.get(isopaloFamily).marriage.date,'27 DEC 1811');
assert.deepEqual(after.individuals.get(ansamaaMother).fams,[holpFamily,isopaloFamily]);
assert.equal(after.individuals.get(isopaloHusband).birth.date,'1765');
for(const [id,birth,baptism,sourceEnding] of [["I_LAA_ANDERS_JACOBSSON_ANSAMAA_17540916", "16 SEP 1754", "18 SEP 1754", "syntyneet_1733-1755_mko1-2/59.htm"], ["I_LAA_JACOB_JACOBSSON_ANSAMAA_17570818", "18 AUG 1757", "21 AUG 1757", "syntyneet_1755-1786_mko3-7/12.htm"], ["I_LAA_ANNA_JACOBSDOTTER_ANSAMAA_17600113", "13 JAN 1760", "20 JAN 1760", "syntyneet_1755-1786_mko3-7/21.htm"], ["I_LAA_CARIN_JACOBSDOTTER_ANSAMAA_17680612", "12 JUN 1768", "17 JUN 1768", "syntyneet_1755-1786_mko3-7/59.htm"], ["I_LAA_HENRIK_JACOBSSON_ANSAMAA_17710109", "9 JAN 1771", "14 JAN 1771", "syntyneet_1755-1786_mko3-7/71.htm"]]) {
 const person=after.individuals.get(id);
 assert.equal(person.birth.date,birth);
 assert.equal(primaryFamilyOfOrigin(person),'F1886');
 assert.ok(person.rawLines.join('\n').includes('1 BAPM\n2 DATE '+baptism));
 assert.ok(savedRecordsForIndividual(person,after.sources).some(r=>r.url?.endsWith(sourceEnding)));
}

for (const [spouse, sibling, family, sex, birth, baptism, scan] of paavola1780) {
 const person=after.individuals.get(spouse);
 assert.equal(person.birth.date,birth);
 assert.ok(person.rawLines.join('\n').includes('1 BAPM\n2 DATE '+baptism));
 assert.ok(savedRecordsForIndividual(person,after.sources).some(r=>r.url?.endsWith(scan)));
 assert.deepEqual(person.fams,[family]);
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(sibling)),'F1886');
 assert.deepEqual(after.individuals.get(sibling).fams,[family]);
 assert.deepEqual(shape(after.families.get(family)),shape({husb:sex==='M'?spouse:sibling,wife:sex==='F'?spouse:sibling,children:paavola1780Children.filter(x=>x[1]===family).map(x=>x[0])}));
 assert.equal(after.families.get(family).marriage.date,'6 APR 1780');
 assert.ok(after.families.get(family).rawLines.join('\n').includes('2 SOUR @S_LAA_PAAVOLA_LUOHUA_MARRIAGES_17800406@'));
}
for (const [id,family,birth,baptism,scan,death,burial,deathScan] of paavola1780Children) {
 const person=after.individuals.get(id), fam=after.families.get(family);
 assert.equal(person.birth.date,birth);
 assert.equal(primaryFamilyOfOrigin(person),family);
 assert.ok(person.rawLines.join('\n').includes('1 BAPM\n2 DATE '+baptism));
 const sources=savedRecordsForIndividual(person,after.sources);
 assert.ok(sources.some(r=>r.url?.endsWith(scan)));
 for(const parent of [fam.husb,fam.wife]) assert.ok(after.relationships.some(r=>r.familyId===family&&r.type==='parent'&&r.from===parent&&r.to===id));
 if(death) {
   assert.equal(person.death.date,death);
   assert.ok(person.rawLines.join('\n').includes('1 BURI\n2 DATE '+burial));
   assert.ok(sources.some(r=>r.url?.endsWith(deathScan)));
 }
}
assert.equal(primaryFamilyOfOrigin(after.individuals.get(ansamaaMother)),'F1886');
assert.equal(after.individuals.get(ansamaaMother).birth.date,'30 OCT 1764');
assert.deepEqual(after.individuals.get("I_LAA_MATTHIAS_MATTSSON_PIETILA_1759").fams,[holpFamily]);
for (const kid of holpChildren) assert.equal(primaryFamilyOfOrigin(after.individuals.get(kid)),holpFamily);
assert.equal(after.individuals.get(holpChildren[0]).death.date,'20 SEP 1785');
assert.equal(after.individuals.get(holpChildren[1]).birth.date,'29 SEP 1786');
 
for (const [id,birth,baptism,scan] of [["I_LAA_MATTHIAS_MATTSSON_PIETILA_1759", "JUL 1759", "28 JUL 1759", 109], ["I_LAA_MARIA_MATTSDOTTER_PIETILA_17620321", "21 MAR 1762", "22 MAR 1762", 124], ["I_LAA_HENRIC_MATTSSON_PIETILA_17650210", "10 FEB 1765", "12 FEB 1765", 30], ["I_LAA_ANDERS_MATTSSON_PIETILA_17760901", "1 SEP 1776", "1 SEP 1776", 88]]) {
 const person=after.individuals.get(id);
 assert.equal(person.birth.date,birth);
 assert.equal(primaryFamilyOfOrigin(person),'F1700');
 assert.ok(person.rawLines.join('\n').includes('1 BAPM\n2 DATE '+baptism));
 assert.ok(savedRecordsForIndividual(person,after.sources).some(r=>r.url?.endsWith('/'+scan+'.htm')));
 for(const parent of ['I350197971495',paavolaBrita]) assert.ok(after.relationships.some(r=>r.familyId==='F1700'&&r.type==='parent'&&r.from===parent&&r.to===id));
}
const ona=after.individuals.get('I352563669611');
assert.equal(primaryFamilyOfOrigin(ona),null);
assert.deepEqual(ona.fams,['F2313']);
assert.match(ona.rawLines.join('\n'),/Ona \/Jakubynaitė\//);
assert.match(ona.rawLines.join('\n'),/Būdviečiai/);
assert.match(ona.rawLines.join('\n'),/Dressmaker/);

assert.deepEqual(after.individuals.get('I350197971021').fams,[hannukselaFamily]);
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I350197971021')),'F1087');
assert.deepEqual(after.individuals.get(paavolaBrita).fams,['F1700']);
assert.equal(after.individuals.get(paavolaBrita).birth.date,'11 FEB 1731');
assert.equal(after.individuals.get(paavolaBrita).death?.date,undefined);
assert.equal(primaryFamilyOfOrigin(after.individuals.get(paavolaBrita)),null);
assert.ok(after.relationships.some(r=>r.familyId==='F1700'&&r.type==='spouse'&&[r.from,r.to].includes(paavolaBrita)));
assert.ok(!after.relationships.some(r=>r.familyId==='F1700'&&[r.from,r.to].includes('I350197971021')));
for(const path of ['mko15-24/117.htm','mko15-24/253.htm','mko2-3/1.htm']) assert.ok(savedRecordsForIndividual(after.individuals.get(paavolaBrita),after.sources).some(r=>r.url?.endsWith(path)));
assert.equal(after.individuals.get('I350197971495').birth.date,'JUN 1736');
assert.equal(after.individuals.get('I350190118262').birth.date,'APR 1720');
assert.equal(after.individuals.get('I350190118262').death.date,'23 AUG 1803');
assert.ok(savedRecordsForIndividual(after.individuals.get('I350190118262'),after.sources).some(r=>r.url?.endsWith('ik548/101.htm')));
assert.doesNotMatch(effective.split(/(?=^0 @)/m).find(record=>record.startsWith('0 @'+hannukselaFamily+'@ FAM')),/^1 MARR/m);
for(const kid of hannukselaChildren) {
 const person=after.individuals.get(kid);
 assert.equal(primaryFamilyOfOrigin(person),hannukselaFamily);
 for(const parent of ['I350190118262','I350197971021']) assert.ok(after.relationships.some(r=>r.familyId===hannukselaFamily&&r.type==='parent'&&r.from===parent&&r.to===kid));
 assert.ok(!after.relationships.some(r=>r.familyId==='F1456'&&r.type==='parent'&&r.to===kid));
 assert.deepEqual(person.fams,before.individuals.get(kid).fams);
}
assert.equal(after.individuals.get('I352071133657').birth.date,'29 JAN 1761');
assert.doesNotMatch(after.individuals.get('I352071133657').rawLines.join('\n'),/^1 BAPM/m);
assert.ok(savedRecordsForIndividual(after.individuals.get('I352071133657'),after.sources).some(x=>x.url?.endsWith('ik548/47.htm')));
assert.equal(after.individuals.get('I352071133655').death.date,'9 JUL 1766');
assert.ok(savedRecordsForIndividual(after.individuals.get('I352071133655'),after.sources).some(x=>x.url?.endsWith('ik548/83.htm')));
assert.match(after.individuals.get('I352071133659').rawLines.join('\n'),/1 BAPM\n2 DATE 13 MAR 1764/);
for(const [id,death,scan] of [['I352071133650','5 JAN 1809',108],['I352144202161','12 FEB 1809',109],['I350197971021','23 JAN 1807',104],['I_LAA_BRITA_PEHRSDOTTER_JUUSOLA_17801216','6 NOV 1808',107]]) {
 const person=after.individuals.get(id);
 assert.equal(person.death.date,death);
 assert.ok(savedRecordsForIndividual(person,after.sources).some(record=>record.url?.endsWith('ik548/'+scan+'.htm')));
}
assert.equal(after.individuals.get('I350190893186').death?.date,undefined);
assert.match(after.individuals.get('I350190893186').rawLines.join('\n'),/archival 23 January 1807 death belongs to Brita Samuelsdotter/);
assert.match(juusolaLisa.rawLines.join('\n'),/1 BAPM\n2 DATE 27 DEC 1758/);
assert.match(juusolaLisa.rawLines.join('\n'),/1 NAME Elisabeth Mattsdotter \/Hannuksela\//);
for(const scan of [23,43]) assert.ok(savedRecordsForIndividual(juusolaLisa,after.sources).some(x=>x.url?.endsWith('ik548/'+scan+'.htm')));
assert.ok(savedRecordsForIndividual(juusolaPehr,after.sources).some(x=>x.url?.endsWith('ik548/23.htm')));

assert.ok(savedRecordsForIndividual(saloinenCarin,after.sources).some(x=>x.url?.endsWith('va3-7/61.htm')));
for(const [individual, scan] of [[saloinenAnders,75],[saloinenCarin,35]]) assert.ok(savedRecordsForIndividual(individual,after.sources).some(x=>x.url?.endsWith('ik548/'+scan+'.htm')));

assert.ok(savedRecordsForIndividual(after.individuals.get('I352459908362'),after.sources).some(x=>x.url?.endsWith('/222.htm')));
assert.ok(savedRecordsForIndividual(after.individuals.get('I40538616296'),after.sources).some(x=>x.url?.endsWith('/152.htm')));

for(const id of parkChildren.slice(1)){
 const rec=effective.split(/(?=^0 @)/m).find(x=>x.startsWith('0 @'+id+'@ INDI'));
 assert.match(rec,/2 SOUR @S_LAA_MERIJARVI_PARKKALA_BAPTISMS_1819_1825@/);
 assert.match(rec,/2 SOUR @S_LAA_MERIJARVI_PARKKALA_HOUSEHOLD_1811_1831@/);
}
const parkMerge=approvedFamilyMerges.find(x=>x.remove==='F2666');
const parkHeader=/(0 @F2666@ FAM\r?\n1 HUSB @I40538616291@)/;
assert.throws(()=>reconcileGedcom(raw.replace(parkHeader,'$1\n1 WIFE @I40538616292@'),[],[parkMerge]),/spouses no longer match/);
assert.throws(()=>reconcileGedcom(raw.replace(parkHeader,'$1\n1 CHIL @I40538616292@'),[],[parkMerge]),/spouses no longer match/);
const parkForNew=effective.split(/(?=^0 @)/m);
for(const [i,p] of newParkkalaSiblings.entries()){
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(p)),'F375');
 const b=parkForNew.find(x=>x.startsWith('0 @'+p+'@ INDI'));
 assert.ok(b.includes('2 DATE '+['5 FEB 1810','JUL 1813','2 JUN 1816'][i]));
 assert.ok(b.includes('2 DATE '+['11 FEB 1810','5 JUL 1813','5 JUN 1816'][i]));
 assert.match(b,/2 SOUR @S_LAA_MERIJARVI_PARKKALA_BAPTISMS_1810_1816@/);
 assert.match(b,/2 SOUR @S_LAA_MERIJARVI_PARKKALA_HOUSEHOLD_1811_1831@/);
 if(i===1){
   assert.match(b,/1 DEAT\n2 DATE 19 JUN 1820\n2 SOUR @S_LAA_MERIJARVI_PEHR_PARKKALA_BURIAL_1820@/);
   assert.match(b,/1 BURI\n2 DATE 24 JUN 1820\n2 PLAC Merijärvi parish, Finland\n2 SOUR @S_LAA_MERIJARVI_PEHR_PARKKALA_BURIAL_1820@/);
   assert.ok(after.sources.has('S_LAA_MERIJARVI_PEHR_PARKKALA_BURIAL_1820'));
 }
 if(i===0) assert.match(b,/1 NAME Carin \/Parkkala\//);
}

// Henry’s original 1910 census: preserve the archive and separate the inference.
{
 const ishRaw = before.individuals.get('I40538616850');
 const ishEffective = after.individuals.get('I40538616850');
 const history = ishEffective.rawLines.join('\n');
 assert.match(history,/1 OCCU Saloon keeper\n2 DATE APR 1910/);
 assert.match(history,/2 ADDR 110 Division Street/);
 assert.match(history,/The map does not identify the operator; Henry’s saloon address remains unproved/);
 assert.match(history,/1 OCCU Farmer, draft card/);
 assert(ishEffective.rawLines.includes('1 NAME Henry /Hauppila/'));
 for (const key of ['famc','fams','birth','death','media']) assert.deepEqual(ishEffective[key],ishRaw[key]);
 assert(!ishRaw.rawLines.includes('1 OCCU Saloon keeper'));
}

// The Ranta-Eilola communion book supports Carin's year, not an exact day.
{
 const archivalCarin = before.individuals.get('I40538616646');
 const carin = after.individuals.get('I40538616646');
 assert.match(archivalCarin.rawLines.join('\n'), /1 BIRT\n2 DATE 1 NOV 1718\n1 BIRT\n2 DATE 1708/);
 const record = carin.rawLines.join('\n');
 assert.equal((record.match(/^1 BIRT$/gm) || []).length, 1);
 assert.match(record, /1 BIRT\n2 DATE 1708\n2 SOUR @S_LAA_MERIJARVI_RANTA_EILOLA_1781_1787_P26@/);
 assert.ok(after.sources.has('S_LAA_MERIJARVI_RANTA_EILOLA_1781_1787_P26'));
 assert.equal((record.match(/^1 DEAT$/gm) || []).length, 1);
 assert.match(record, /1 DEAT\n2 DATE 4 DEC 1800\n2 PLAC Merijarvi, Oulu, Finland\n2 SOUR @S_LAA_MERIJARVI_RANTA_EILOLA_1788_1810_P37@/);
 assert.ok(after.sources.has('S_LAA_MERIJARVI_RANTA_EILOLA_1788_1810_P37'));
 assert.ok(!carin.rawLines.includes('1 BURI'));
 for (const key of ['famc', 'fams', 'death', 'media']) assert.deepEqual(carin[key], archivalCarin[key]);
}

// The original Pyhäjoki marriage belongs to the established F633 couple.
{
 const earlier = before.families.get('F633');
 const family = after.families.get('F633');
 assert.ok(!earlier.marriage?.date);
 assert.equal(family.marriage.date, '19 FEB 1738');
 const effectiveFamily = effective.split(/(?=^0 @)/m).find(b => b.startsWith('0 @F633@ FAM'));
 assert.match(effectiveFamily, /1 HUSB @I40538616835@\n1 WIFE @I40538616646@\n1 MARR\n2 DATE 19 FEB 1738/);
 assert.match(effectiveFamily, /2 SOUR @S_LAA_PYHAJOKI_MARRIAGES_1734_1762_P385@/);
 assert.ok(after.sources.has('S_LAA_PYHAJOKI_MARRIAGES_1734_1762_P385'));
 assert.deepEqual(family.children, [...new Set(earlier.children.map(map))]);
}

// The 1928 parish transcription supplies only Kazimieras's own facts.
{
 const archival = before.individuals.get('I352563669424');
 const person = after.individuals.get('I352563669424');
 const record = person.rawLines.join('\n');
 assert.equal(person.birth.date, archival.birth.date);
 assert.equal(person.birth.place, 'Dūmeliai, Lithuania');
 assert.ok(record.includes('1 OCCU Carpenter\n2 DATE 5 AUG 1928\n2 SOUR @S_LAA_KETURVALAKIAI_1928_LIEPINAITIS_JAKUBYNAITE@'));
 assert.ok(record.includes('1 RESI\n2 DATE 5 AUG 1928\n2 PLAC Pagernavė, Lankeliškiai parish, Vilkaviškis, Lithuania'));
 for (const key of ['famc', 'fams', 'death', 'media']) assert.deepEqual(person[key], archival[key]);
}

// Distinguish Johan Storman's death from the following April burial.
{
 const archival = before.individuals.get('I40538616835');
 const person = after.individuals.get('I40538616835');
 assert.match(archival.rawLines.join('\n'), /1 DEAT\n2 DATE 25 MAR 1774/);
 assert.ok(!archival.rawLines.includes('1 BURI'));
 const record = person.rawLines.join('\n');
 assert.equal((record.match(/^1 DEAT$/gm) || []).length, 1);
 assert.match(record, /1 DEAT\n2 DATE 25 MAR 1774/);
 assert.match(record, /1 BURI\n2 DATE 4 APR 1774\n2 SOUR @S_LAA_PYHAJOKI_DEATHS_1763_1793_P517@/);
 for (const source of ['S_LAA_PYHAJOKI_DEATHS_1763_1793_P517', 'S_LAA_PYHAJOKI_NEVANPERA_1769_1774_SCAN141']) assert.ok(after.sources.has(source));
 for (const key of ['famc', 'fams', 'birth', 'media']) assert.deepEqual(person[key], archival[key]);
}

// Two original Michigan death certificates provide the couple's burial dates.
{
 const cases = [
  ['I352464243688', 'S_LAA_MI_FRANK_OWCZARZAK_DEATH_1935', '26 OCT 1935', '125245398'],
  ['I352464243831', 'S_LAA_MI_MAGDALENA_OWCZARZAK_DEATH_1931', '13 FEB 1931', '125245331'],
 ];
 for (const [id, source, burial, oldCitation] of cases) {
  const archival = before.individuals.get(id);
  const person = after.individuals.get(id);
  const record = person.rawLines.join('\n');
  assert.ok(record.includes('1 BURI\n2 DATE '+burial+'\n2 PLAC Mount Olivet Cemetery'));
  assert.equal((record.match(/^1 BURI$/gm) || []).length, 1);
  assert.ok(record.includes('3 _APID 1,60525::'+oldCitation+'\n2 SOUR @'+source+'@'));
  assert.ok(after.sources.has(source));
  for (const key of ['famc','fams','birth','death','media']) assert.deepEqual(person[key], archival[key]);
 }
 assert.ok(after.individuals.get(cases[0][0]).rawLines.includes('1 OCCU Sewer Department foreman, Department of Public Works'));
}

// Detroit certificates add two exact burials without altering either household.
{
 const checks = [
  ['I352464252093', 'S_LAA_MI_AMELIA_OWCZARZAK_DEATH_1923', '6 JUL 1923', 'Housekeeper'],
  ['I352503389851', 'S_LAA_MI_JACOB_OWCZARZAK_DEATH_1930', '13 MAY 1930', 'Day laborer'],
 ];
 for (const [id, source, date, occupation] of checks) {
  const archival = before.individuals.get(id);
  const person = after.individuals.get(id);
  const record = person.rawLines.join('\n');
  assert.ok(record.includes('1 BURI\n2 DATE '+date+'\n2 PLAC Mount Olivet Cemetery'));
  assert.equal((record.match(/^1 BURI$/gm) || []).length, 1);
  assert.ok(record.includes('1 OCCU '+occupation+'\n2 SOUR @'+source+'@'));
  assert.ok(after.sources.has(source));
  for (const key of ['famc','fams','death','media']) assert.deepEqual(person[key], archival[key]);
 }
 const amelia = after.individuals.get(checks[0][0]).rawLines.join('\n');
 assert.match(amelia, /1 BIRT\n2 DATE 8 MAY 1902/);
 assert.match(amelia, /1 BIRT\n2 DATE 28 May 1902/);
 assert.ok(amelia.includes('3 _APID 1,60525::125246351'));
}

// Merijärvi originals distinguish baptism and burial from birth and death.
for (const [id, tag, date, scan] of [
 ['I_LAA_ELIAS_RANTA_EILOLA_17840922', 'CHR', '22 SEP 1784', 13],
 ['I_LAA_HENRIK_RANTA_EILOLA_17920627', 'CHR', '30 JUN 1792', 29],
 ['I_LAA_MATTS_RANTA_EILOLA_18011120', 'BURI', '3 APR 1803', 167],
]) {
 const record = after.individuals.get(id).rawLines.join('\n');
 const event = record.split('\n1 '+tag+'\n')[1].split('\n1 ')[0];
 assert.ok(event.startsWith('2 DATE '+date+'\n2 PLAC Merijärvi, Finland'));
 assert.ok(event.includes('2 SOUR @S_LAA_MERIJARVI_VITAL_1782_1840@'));
 assert.ok(event.includes('/'+scan+'.htm'));
 assert.ok(record.includes('1 FAMC @F_LAA_HENRIK_RANTA_EILOLA@'));
}

for (const [id, birth, baptism, scan] of laterRantaChildren) {
 const person = after.individuals.get(id);
 const record = person.rawLines.join('\n');
 assert.equal(primaryFamilyOfOrigin(person), 'F_LAA_THOMAS_RANTA_WALLBORG_TOPPILA');
 assert.equal(person.birth.date, birth);
 assert.ok(record.includes('1 CHR\n2 DATE '+baptism));
 assert.ok(record.includes(scan));
 assert.ok(record.includes('1 SOUR @'+(id==='I_LAA_THOMAS_THOMASSON_RANTA_18350413'?'S_LAA_MERIJARVI_1832_1838_RANTA_EILOLA_P19':'S_LAA_MERIJARVI_1825_1831_RANTA_EILOLA_P33')+'@'));
 if (id==='I_LAA_CATHARINA_THOMASDOTTER_RANTA_18311202') {
  assert.equal(person.death.date, '1 JUN 1837');
  assert.ok(record.includes('1 BURI\n2 DATE 6 JUN 1837\n2 PLAC Merijärvi, Finland'));
  assert.ok(record.includes('/182.htm'));
  assert.ok(record.includes(' SOUR @S_LAA_MERIJARVI_1832_1838_RANTA_EILOLA_P19@'));
 } else if (id!=='I_LAA_THOMAS_THOMASSON_RANTA_18350413') assert.ok(!record.includes('1 DEAT'));
}

for (const [personId, date] of [['I_LAA_LARS_RANTA_EILOLA_17861011', '12 OCT 1786'], ['I_LAA_THOMAS_RANTA_EILOLA_17960128', '31 JAN 1796']]) {
 const record = after.individuals.get(personId).rawLines.join('\n');
 assert.ok(record.includes('1 CHR\n2 DATE '+date));
 assert.ok(record.includes('1 FAMC @F_LAA_HENRIK_RANTA_EILOLA@'));
}

// Separate death and burial columns for the Ranta-Eilola mother and son.
for (const [id, death, burial, scan] of [["I_LAA_THOMAS_THOMASSON_RANTA_18350413","18 SEP 1849","30 SEP 1849",93],["I_LAA_WALLBORG_LARSDOTTER_TOPPILA_RANTA","24 OCT 1863","1 NOV 1863",101]]) {
 const person = after.individuals.get(id);
 const record = person.rawLines.join('\n');
 assert.equal(person.death.date, death);
 assert.ok(record.includes('1 BURI\n2 DATE '+burial+'\n2 PLAC Merijärvi, Finland'));
 assert.ok(record.includes(' SOUR @S_LAA_MERIJARVI_VITAL_1841_1867@'));
 assert.ok(record.includes('/'+scan+'.htm'));
}
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I_LAA_THOMAS_THOMASSON_RANTA_18350413')), 'F_LAA_THOMAS_RANTA_WALLBORG_TOPPILA');
assert.ok(after.individuals.get('I_LAA_WALLBORG_LARSDOTTER_TOPPILA_RANTA').fams.includes('F_LAA_THOMAS_RANTA_WALLBORG_TOPPILA'));

// Detroit death records corroborate the Wroblewski father and child without modifying links.
for (const [id, burial, place, citation, linkKey] of [["I352503217661","18 DEC 1922","Mount Olivet Cemetery","S_LAA_MI_WALENTY_WROBLEWSKI_DEATH_1922","fams"],["I352503217666","21 OCT 1902","Mount Elliott Cemetery","S_LAA_MI_CATHERINE_WROBLEWSKI_INFANT_1902","famc"]]) {
 const person=after.individuals.get(id);
 const old=before.individuals.get(id);
 const record=person.rawLines.join('\n');
 assert.ok(record.includes('1 BURI\n2 DATE '+burial+'\n2 PLAC '+place));
 assert.ok(record.includes('2 SOUR @'+citation+'@'));
 assert.ok(after.sources.has(citation));
 for (const key of [linkKey,'birth','death','media']) assert.deepEqual(person[key],old[key]);
}
assert.ok(after.individuals.get('I352503217661').rawLines.includes('1 OCCU Laborer'));

// Corroborate the widow’s death and burial without preferring a disputed birth date.
{ const beforePerson=before.individuals.get('I352464381961');
 const person=after.individuals.get('I352464381961');
 const record=person.rawLines.join('\n');
 assert.deepEqual(person.birth,beforePerson.birth);
 assert.deepEqual(person.death,beforePerson.death);
 for (const key of ['famc','fams','media']) assert.deepEqual(person[key],beforePerson[key]);
 assert.ok(record.includes('1 BURI\n2 DATE 21 OCT 1941\n2 PLAC Mount Olivet Cemetery'));
 assert.ok(record.includes('1 OCCU Housewife'));
 assert.ok(record.includes('6 November 1866') && record.includes('16 November 1866'));
 assert.ok(record.includes(' SOUR @S_LAA_MI_CATHERINE_CEBULSKA_WROBLEWSKI_DEATH_1941@'));
}

// The cited St-Paul register distinguishes Rivest's death from her burial.
// Leave both unresolved parent links, the spouse, and the archive portrait intact.
{
 const id='I40538616719';
 const old=before.individuals.get(id);
 const person=after.individuals.get(id);
 assert.equal(old.death.date,'19 Aug 1844');
 assert.equal(person.death.date,'17 AUG 1844');
 assert.ok(old.rawLines.includes('2 PLAC St-Paul, Joliette, Québec, Canada'));
 assert.equal(person.death.place,'St-Paul, Joliette, Québec, Canada');
 assert.deepEqual(person.burials,[{date:'19 AUG 1844',place:person.death.place}]);
 for(const key of ['birth','famc','fams','media','alternateNames']) assert.deepEqual(person[key],old[key]);
 assert.equal(person.citations.filter(c=>c.sourceId==='S_LAA_ST_PAUL_RIVEST_BURIAL_1844').length,2);
 assert.equal(after.sources.get('S_LAA_ST_PAUL_RIVEST_BURIAL_1844').url,'https://www.nosorigines.qc.ca/GenealogieQuebec.aspx?genealogie=Rivet_Therese&pid=112993');
 for(const family of ['F51','F2595','F514']) assert.deepEqual(after.families.get(family),before.families.get(family));
}

assert.equal(after.families.get('F31').marriage.date,'10 AUG 1660');
assert.equal(primaryFamilyOfOrigin(after.individuals.get('I40539171385')),'F_LAA_MIVILLE_SAVONNET');
assert.deepEqual(shape(after.families.get('F_LAA_MIVILLE_SAVONNET')),shape({husb:'I40538616203',wife:'I_LAA_JEANNE_SAVONNET',children:['I40539171385']}));
assert.equal(after.families.get('F_LAA_MIVILLE_SAVONNET').marriage.date,'7 NOV 1692');

// The 1904 Sherman Township biography ties the two Gentner siblings to the same parents.
{
 const f=after.families.get('F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH');
 assert.deepEqual(shape(f),{husb:'I_LAA_FRANZ_ANTON_GENTNER',wife:'I_LAA_MARIA_JOSEPHA_HORMUTH',children:uniqueSorted(['I_LAA_JACOB_GENTNER_1867','I_LAA_LOUISA_GENTNER_EPPENBROCK','I_LAA_AUGUST_GENTNER_SON_OF_ANTHONY','I_LAA_JOSEPH_B_GENTNER','I_LAA_SEBASTIAN_GENTNER_1876','I_LAA_STEPHEN_GENTNER_1879',...additional1904GentnerChildren])});
 for(const id of f.children) assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH');
 for(const [id,date,line] of [["I_LAA_SEBASTIAN_GENTNER_1876", "MAR 1876", 98], ["I_LAA_STEPHEN_GENTNER_1879", "JAN 1879", 99]]){
   const b=effective.split(/(?=^0 @)/m).find(entry=>entry.startsWith("0 @"+id+"@"));
   assert.ok(b.includes('2 DATE '+date+'\n2 PLAC Michigan, USA'));
   assert.ok(b.includes('Sheet 2B, line '+line));
   assert.match(b,/1 OCCU Farmer/);
   assert.doesNotMatch(b,/^1 OBJE\b/m);
   if(line===98){
     assert.deepEqual(after.individuals.get(id).death,{date:'19 JUN 1942',place:'Bad Axe, Huron, Michigan, USA'});
     assert.deepEqual(after.individuals.get(id).burials,[{date:'22 JUN 1942',place:'Saints Peter and Paul Catholic Cemetery, Ruth, Huron, Michigan, USA'}]);
   } else assert.doesNotMatch(b,/^1 (DEAT|BURI)\b/m);
   assert.deepEqual(after.individuals.get(id).fams,line===98?['F_LAA_SEBASTIAN_GENTNER_LOUISE']:['F_LAA_STEPHEN_GENTNER_MATHILDA']);
 }
 for(const id of additional1904GentnerChildren){
   const b=effective.split(/(?=^0 @)/m).find(entry=>entry.startsWith("0 @"+id+"@"));
   assert.match(b,/S_LAA_HURON_PLATBOOK_1904_EPPENBROCK/);
   const source=after.sources.get('S_LAA_HURON_PLATBOOK_1904_EPPENBROCK');
   assert.match(source.url,/^https:\/\/upload\.wikimedia\.org\/.*2933913.*\.pdf#page=94$/);
   assert.doesNotMatch(b,/^1 (FAMS|DEAT|OBJE)\b/m);
   assert.ok(b.includes(id.includes('ALBERT') ? '2 DATE MAR 1875' : '2 DATE BEF 1905'));
 }
 const m=after.families.get('F_LAA_JOSEPH_EPPENBROCK_LOUISA_GENTNER');
 assert.deepEqual(shape(m),{husb:'I_LAA_JOSEPH_EPPENBROCK_1872',wife:'I_LAA_LOUISA_GENTNER_EPPENBROCK',children:uniqueSorted(['I_LAA_MARCUS_EPPENBROCK_1902','I_LAA_ROMANUS_EPPENBROCK_1907','I_LAA_HELEN_EPPENBROCK_BOOMS'])});
 assert.equal(after.families.get('F_LAA_JACOB_GENTNER_MAGDALENA_ESSENMACHER').children.length,8);
}

// Two funeral notices independently link the deceased siblings to Leland and Emma.
{
 const famId='F_LAA_LELAND_GENTNER_EMMA_GEIGER';
 const children=['I_LAA_DUANE_GENTNER_SON_OF_LELAND','I_LAA_MELVIN_J_GENTNER','I_LAA_CHARLES_L_GENTNER'];
 assert.deepEqual(shape(after.families.get(famId)),{husb:'I_LAA_LELAND_C_GENTNER',wife:'I_LAA_EMMA_C_GEIGER_GENTNER',children:uniqueSorted(children)});
 for(const child of children) assert.equal(primaryFamilyOfOrigin(after.individuals.get(child)),famId);
 const get=id=>effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+id+'@'));
 assert.doesNotMatch(get(famId),/1 MARR/);
 assert.match(get(children[0]),/1 DEAT\n2 DATE BEF 3 JUL 2018/);
 assert.match(get(children[1]),/1 DEAT\n2 DATE 31 DEC 2023/);
 assert.match(get(children[2]),/1 DEAT\n2 DATE 3 JUL 2018/);
 assert.match(get('I_LAA_EMMA_C_GEIGER_GENTNER'),/1 DEAT\n2 DATE 20 JUL 1991/);
}

// The 1910 and 1920 Sherman schedules document Joseph's household and distinguish his children.
{
 const fam=after.families.get('F_LAA_JOSEPH_B_GENTNER_MARTHA_C');
 assert.deepEqual(shape(fam),{husb:'I_LAA_JOSEPH_B_GENTNER',wife:'I_LAA_MARTHA_C_GENTNER',children:uniqueSorted(['I_LAA_LELAND_C_GENTNER','I_LAA_LENORA_G_GENTNER','I_LAA_BERNARD_GEORGE_GENTNER'])});
 for(const c of ['I_LAA_LELAND_C_GENTNER','I_LAA_LENORA_G_GENTNER','I_LAA_BERNARD_GEORGE_GENTNER']) assert.equal(primaryFamilyOfOrigin(after.individuals.get(c)),'F_LAA_JOSEPH_B_GENTNER_MARTHA_C');
 assert.equal(primaryFamilyOfOrigin(after.individuals.get('I_LAA_JOSEPH_B_GENTNER')),'F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH');
 assert.deepEqual(shape(after.families.get('F_LAA_BERNARD_GENTNER_MARY_VOLMERING')),{husb:'I_LAA_BERNARD_GEORGE_GENTNER',wife:'I_LAA_MARY_J_VOLMERING_GENTNER',children:['I_LAA_JAMES_B_GENTNER']});
 const blocks=effective.split(/(?=^0 @)/m);
 const get=(id)=>blocks.find(b=>b.startsWith('0 @'+id+'@'));
 for(const id of ['I_LAA_MARTHA_C_GENTNER','I_LAA_LELAND_C_GENTNER','I_LAA_LENORA_G_GENTNER','I_LAA_BERNARD_GEORGE_GENTNER','I_LAA_MARY_J_VOLMERING_GENTNER']) assert.match(get(id),/1 DEAT\n2 DATE/);
 assert.match(get('F_LAA_BERNARD_GENTNER_MARY_VOLMERING'),/1 MARR\n2 DATE 11 FEB 1936/);
 assert.equal(primaryFamilyOfOrigin(after.individuals.get('I_LAA_JAMES_B_GENTNER')),'F_LAA_BERNARD_GENTNER_MARY_VOLMERING');
 assert.match(get('I_LAA_JAMES_B_GENTNER'),/1 BIRT\n2 DATE 18 MAY 1940[\s\S]*?1 DEAT\n2 DATE 22 JUN 1995[\s\S]*?1 OCCU Dairy farmer/);
 assert.match(get('I_LAA_DUANE_GENTNER_SON_OF_LELAND'),/1 BIRT\n2 DATE ABT 1939\n2 PLAC Michigan, USA/);
 for(const id of ['I_LAA_LELAND_C_GENTNER','I_LAA_BERNARD_GEORGE_GENTNER']) assert.match(get(id),/1 OCCU Farmer\n2 DATE 1950/);

 assert.doesNotMatch(get('F_LAA_JOSEPH_B_GENTNER_MARTHA_C'),/1 MARR/);
}

// Census and funeral notices distinguish Joseph A. from his uncle Joseph B.
{
 const ag='I_LAA_AGNES_MATILDA_GENTNER_KOSAL', joseph='I_LAA_JOSEPH_A_GENTNER_1926';
 const f='F_LAA_AUGUST_GENTNER_CAROLINE_HUNSINGER';
 assert.deepEqual(shape(after.families.get(f)),{husb:'I_LAA_AUGUST_GENTNER_SON_OF_ANTHONY',wife:'I_LAA_CAROLINE_HUNSINGER_GENTNER',children:uniqueSorted([ag,joseph,'I_LAA_LAVERNE_GENTNER_1924','I_LAA_THEODORE_GENTNER_1914','I_LAA_RITA_OMARA_GENTNER','I_LAA_WILFRED_GENTNER_1918'])});
 for(const child of [ag,joseph]) assert.equal(primaryFamilyOfOrigin(after.individuals.get(child)),f);
 assert.deepEqual(shape(after.families.get('F_LAA_ARMEAN_KOSAL_AGNES_GENTNER')),{husb:'I_LAA_ARMEAN_KOSAL',wife:ag,children:[]});
 assert.deepEqual(shape(after.families.get('F_LAA_JOSEPH_A_GENTNER_JOYCE_DROPIEWSKI')),{husb:joseph,wife:'I_LAA_JOYCE_E_DROPIEWSKI_GENTNER',children:['I_LAA_LANNY_GENTNER_JOSEPH_JOYCE']});
 const get=id=>effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+id+'@'));
 assert.match(get('I_LAA_ARMEAN_KOSAL'),/1 DEAT\n2 DATE NOV 1976\n/);
 assert.doesNotMatch(get(f),/1 MARR/);
 assert.match(get('F_LAA_ARMEAN_KOSAL_AGNES_GENTNER'),/1 MARR\n2 DATE 6 NOV 1933/);
 assert.match(get('F_LAA_JOSEPH_A_GENTNER_JOYCE_DROPIEWSKI'),/1 MARR\n2 DATE 5 JUN 1948/);
}

// Original 1900 entries prove these additional sons; conflicting birth years stay unset.
{
 const blocks=effective.split(/(?=^0 @)/m);
 for(const [id,year] of [['I_LAA_JOSEPH_B_GENTNER',1958],['I_LAA_AUGUST_GENTNER_SON_OF_ANTHONY',1963]]){
  assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F_LAA_ANTHONY_GENTNER_MARIA_HORMUTH');
  const raw=blocks.find(b=>b.startsWith('0 @'+id+'@'));
  assert.match(raw,/1 BIRT\n2 PLAC Michigan/);
  assert.ok(raw.includes('1 DEAT\n2 DATE '+year));
  assert.match(raw,/1 BURI\n2 PLAC Saints Peter and Paul/);
 }
}

// Marvin's obituary and the reproduced Greg James notice identify his immediate family.
{
 const family=after.families.get('F_LAA_MARVIN_BOOMS_VIRGINIA_WRUBEL');
 assert.deepEqual(shape(family),{husb:'I_LAA_MARVIN_BOOMS_1936',wife:'I_LAA_VIRGINIA_WRUBEL_BOOMS',children:['I_LAA_GREGORY_JAMES_BOOMS_1961']});
 assert.equal(primaryFamilyOfOrigin(after.individuals.get('I_LAA_GREGORY_JAMES_BOOMS_1961')),'F_LAA_MARVIN_BOOMS_VIRGINIA_WRUBEL');
 const blocks=effective.split(/(?=^0 @)/m);
 const find=(id)=>blocks.find(s=>s.startsWith('0 @'+id+'@'));
 for(const id of ['I_LAA_VIRGINIA_WRUBEL_BOOMS','I_LAA_GREGORY_JAMES_BOOMS_1961']) assert.match(find(id),/\n1 DEAT\n2 DATE/);
 for(const id of ['I_LAA_MARVIN_BOOMS_1936','I_LAA_VIRGINIA_WRUBEL_BOOMS']) assert.ok(find(id).includes('1 FAMS @F_LAA_MARVIN_BOOMS_VIRGINIA_WRUBEL@'));
 assert.match(find('F_LAA_MARVIN_BOOMS_VIRGINIA_WRUBEL'),/1 MARR\n2 DATE 3 OCT 1959/);
 assert.match(find('I_LAA_GREGORY_JAMES_BOOMS_1961'),/1 DEAT\n2 DATE 5 JUL 2009/);
 assert.match(find('I_LAA_GREGORY_JAMES_BOOMS_1961'),/2 SOUR @S_LAA_GREG_BOOMS_OBITUARY_2009@/);
}

// The Eppenbrock obituary and later Booms obituary preserve the reciprocal collateral links.
{
 const b=after.families.get('F_LAA_LEROY_BOOMS_HELEN_EPPENBROCK');
 assert.deepEqual(shape(b),{husb:'I_LAA_LEROY_BOOMS_1910',wife:'I_LAA_HELEN_EPPENBROCK_BOOMS',children:['I_LAA_MARVIN_BOOMS_1936']});
 assert.equal(primaryFamilyOfOrigin(after.individuals.get('I_LAA_MARVIN_BOOMS_1936')),'F_LAA_LEROY_BOOMS_HELEN_EPPENBROCK');
 for(const id of ['I_LAA_MARCUS_EPPENBROCK_1902','I_LAA_ROMANUS_EPPENBROCK_1907','I_LAA_HELEN_EPPENBROCK_BOOMS']) assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F_LAA_JOSEPH_EPPENBROCK_LOUISA_GENTNER');
}

// Documented deceased household only; exclude the obituaries' other survivors.
{
 const household='F_LAA_LAVERNE_GENTNER_SHIRLEY_KANABY';
 const laVerne='I_LAA_LAVERNE_GENTNER_1924', shirley='I_LAA_SHIRLEY_M_KANABY', david='I_LAA_DAVID_A_GENTNER_1958', ruth='I_LAA_RUTH_MARIE_GENTNER_1952';
 for (const child of [david,ruth]) {
   assert.equal(primaryFamilyOfOrigin(after.individuals.get(child)),household);
   const profile=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+child+'@ INDI'));
   assert.match(profile,/^1 DEAT$/m);
 }
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(laVerne)),'F_LAA_AUGUST_GENTNER_CAROLINE_HUNSINGER');
 const record=effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+household+'@ FAM'));
 assert.ok(record.includes('1 HUSB @'+laVerne+'@\n1 WIFE @'+shirley+'@'));
 assert.deepEqual([...record.matchAll(/^1 CHIL @(.+)@$/gm)].map(m=>m[1]),[ruth,david]);
 assert.match(record,/2 DATE 6 AUG 1949/);
 assert.equal(savedRecordsForIndividual(after.individuals.get(david),after.sources).find(x=>x.title.includes('Peshek Family Funeral Home'))?.url,'https://www.peshekfamilyfuneralhome.com/obituaries/david-gentner');
}

{
 const matts='I350064542947', anna='I40538616842';
 const block=id=>effective.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+id+'@ '));
 for(const id of [matts,anna]){
  assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),'F809');
  assert.deepEqual([...block(id).matchAll(/^1 OBJE .+$/gm)].map(m=>m[0]),[...raw.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+id+'@ ')).matchAll(/^1 OBJE .+$/gm)].map(m=>m[0]));
 }
 assert.match(block(matts),/1 BURI\n2 DATE 10 MAY 1863/);
 assert.match(block(anna),/1 BIRT\n2 DATE 27 Mar 1864/);
 assert.equal((block(anna).match(/^1 BIRT$/gm)||[]).length,1);
 assert.match(block(anna),/1 FAMS @F642@/);
 assert.match(block(anna),/27 May 1864 conflicts/);
 assert.ok(savedRecordsForIndividual(after.individuals.get(matts),after.sources).some(x=>x.url==='https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1841-1867_ik337/100.htm'));
 assert.ok(savedRecordsForIndividual(after.individuals.get(anna),after.sources).some(x=>x.url==='https://www.sukuhistoria.fi/sshy/kirjat/Kirkonkirjat/merijarvi/syntyneet-vihityt-kuolleet_1841-1867_ik337/77.htm'));
}

{
 const matts='I350064542943', origin='F809';
 const row=(file,id)=>file.split(/(?=^0 @)/m).find(b=>b.startsWith('0 @'+id+'@ '));
 const previous=row(raw,origin), current=row(effective,origin);
 assert.deepEqual([...current.matchAll(/^1 (HUSB|WIFE|CHIL) .*$/gm)].map(m=>m[0]),[...previous.matchAll(/^1 (HUSB|WIFE|CHIL) .*$/gm)].map(m=>m[0]));
 assert.match(current,/1 MARR\n2 DATE 9 JUL 1857\n2 PLAC Eilola farm, Merijärvi, Finland/);
 assert.match(row(effective,'I350059626292'),/^1 FAMS @F1501@$/m);
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(matts)),origin);
 assert.equal(primaryFamilyOfOrigin(after.individuals.get('I350064542947')),origin);
 assert.match(row(effective,matts),/1 BAPM\n2 DATE 7 DEC 1866/);
 assert.match(row(effective,matts),/1 BURI\n2 DATE JAN 1867/);
 assert.match(row(effective,matts),/^1 OBJE @O1379@$/m);
 assert.equal(savedRecordsForIndividual(after.individuals.get(matts),after.sources).filter(x=>x.url?.includes('_ik337/')).length,2);
}

{
 const jemina='I_LAA_JEMINA_ALATALO_18540206', first='F1501', second='F809';
 const block=id=>effective.match(new RegExp('^0 @'+id+'@ [^\\n]+(?:\\n[1-9] [^\\n]*)*','m'))?.[0];
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(jemina)),first);
 assert.match(block(first),/1 HUSB @I350060941156@\n1 WIFE @I350059626292@\n1 CHIL @I_LAA_JEMINA_ALATALO_18540206@/);
 assert.doesNotMatch(block(second),/I_LAA_JEMINA_ALATALO_18540206/);
 assert.match(block(jemina),/1 BIRT\n2 DATE 6 FEB 1854/);
 assert.match(block(jemina),/1 BAPM\n2 DATE 8 FEB 1854/);
 assert.match(block(jemina),/1 DEAT\n2 DATE 9 APR 1855/);
 assert.match(block('I350060941156'),/1 BURI\n2 DATE 18 FEB 1855/);
 assert.equal(savedRecordsForIndividual(after.individuals.get(jemina),after.sources).filter(x=>x.url?.includes('digihakemisto.net/item/')).length,2);
}

{
 const first='F1501', greta='I350059626292';
 const row=id=>effective.match(new RegExp('^0 @'+id+'@ [^\\n]+(?:\\n[1-9] [^\\n]*)*','m'))?.[0];
 assert.match(row(first),/1 MARR\n2 DATE 23 May 1851\n2 PLAC Pyhäjoki, Oulu, Finland\n2 SOUR @S_LAA_PYHAJOKI_ALATALO_KIISKILA_MARRIAGE_1851@/);
 assert.match(row(first),/^2 SOUR @S_429486533@$/m,'Preserve the archived wedding citation');
 assert.match(row(greta),/1 BIRT\n2 DATE 6 Sep 1830\n2 PLAC Pyhajoki, Finland\n2 SOUR @S_LAA_PYHAJOKI_YLI_KIISKILA_HOUSEHOLD_1847_1855@/);
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(greta)),'F105');
 assert.match(row(greta),/^1 FAMS @F1501@\n1 FAMS @F809@$/m);
 assert.match(row('S_LAA_PYHAJOKI_ALATALO_KIISKILA_MARRIAGE_1851'),/5882134322\/7/);
 assert.ok(savedRecordsForIndividual(after.individuals.get(greta),after.sources).some(x=>x.url?.endsWith('_ik79-80/176.htm')));
}

{
 const carl='I_LAA_CARL_JOHANSSON_ALATALO_18520612';
 const block=id=>effective.match(new RegExp('^0 @'+id+'@ [^\\n]+(?:\\n[1-9] [^\\n]*)*','m'))?.[0];
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(carl)),'F1501');
 assert.deepEqual([...after.families.get('F1501').children].sort(),[carl,'I_LAA_JEMINA_ALATALO_18540206'].sort());
 assert.doesNotMatch(block('F809'),new RegExp(carl));
 assert.match(block(carl),/1 BIRT\n2 DATE 12 JUN 1852\n2 PLAC Limingoja/);
 assert.match(block(carl),/1 DEAT\n2 DATE 23 FEB 1853/);
 assert.match(block(carl),/1 BURI\n2 DATE 27 FEB 1853/);
 assert.equal(savedRecordsForIndividual(after.individuals.get(carl),after.sources).filter(x=>x.url?.includes('digihakemisto.net/item/')).length,3);
}

{
 const leonard='I352464591391', helen='I_LAA_HELEN_DYSARZ_18910208', teofil='I_LAA_TEOFIL_DYSARZ_18880903', home='F_LAA_JOSEPH_DYSARZ_ANTONINA_MALEWSKA';
 const block=(text,id)=>text.match(new RegExp('^0 @'+id+'@ [^\\n]+(?:\\n[1-9] [^\\n]*)*','m'))?.[0];
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(leonard)),home);
 assert.deepEqual(shape(after.families.get(home)),shape({husb:'I_LAA_JOSEPH_DYSARZ_1864',wife:'I_LAA_ANTONINA_MALEWSKA_1869',children:[leonard,helen,teofil,'I_LAA_EDWARD_FRANCIS_DYSARZ_18931010','I_LAA_CHARLES_EDWARD_DYSARZ_19051101']}));
 assert.equal(block(effective,'F1274'),block(raw,'F1274'));
 assert.equal([...block(effective,leonard).matchAll(/^1 OBJE .*$/gm)].map(m=>m[0]).join(),[...block(raw,leonard).matchAll(/^1 OBJE .*$/gm)].map(m=>m[0]).join());
 assert.match(block(effective,leonard),/1 BIRT\n2 DATE 27 SEP 1897/);
 assert.match(block(effective,leonard),/1 BAPM\n2 DATE 1 OCT 1897/);
 assert.match(block(effective,leonard),/1 DEAT\n2 DATE 1975\n2 SOUR/);
 assert.match(block(effective,leonard),/Leonardus Josephus.*Leonard A\./);
 assert.match(block(effective,home),/1 MARR\n2 DATE 26 SEP 1887/);
 for (const id of [helen,teofil]) {
   assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)),home);
   assert.match(block(effective,id),/1 DEAT\n2 DATE 197[13]\n2 SOUR/);
   if(id===helen) assert.doesNotMatch(block(effective,id),/1 FAMS/);
   else assert.deepEqual(block(effective,id).match(/^1 FAMS .*$/gm),['1 FAMS @F_LAA_TEOFIL_DYSARZ_WERONIKA_DANILOWSKA@']);
 }
 assert.match(block(effective,helen),/1 BIRT\n2 DATE 8 FEB 1891/);
 assert.match(block(effective,teofil),/1 BIRT\n2 DATE 3 SEP 1888/);
 assert.match(block(effective,teofil),/S_LAA_PGSNYS_TEOFIL_DYSARZ_MARRIAGE_1914/);
 const joseph='I_LAA_JOSEPH_DYSARZ_1864', carl='I_LAA_CARL_DYSARZ_WYSIN', francisca='I_LAA_FRANCISCA_ASZYK_WYSIN', origin='F_LAA_CARL_DYSARZ_FRANCISCA_ASZYK';
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(joseph)),origin);
 const craig1950='S_LAA_NARA_1950_CRAIG_JOSEPH_DYSARZ';
 const josephRaw=block(effective,joseph);
 assert.ok(josephRaw.includes('1 RESI\n2 DATE 1 APR 1950\n2 PLAC Craig, Moffat, Colorado, USA\n2 SOUR @'+craig1950+'@'));
 assert.match(josephRaw,/naturalized status reported, not the date citizenship was acquired/);
 assert.deepEqual(josephRaw.match(/^1 FAMS .*$/gm),['1 FAMS @F_LAA_JOSEPH_DYSARZ_ANTONINA_MALEWSKA@']);
 assert.doesNotMatch(josephRaw,/^1 (?:NATU|DIV|MARR)\b/m);
 assert.match(block(effective,craig1950),/printed sheet 16, line 30, dwelling 176/);
 assert.ok(savedRecordsForIndividual(after.individuals.get(joseph),after.sources).some(record=>record.url==='https://nara-1950-census.s3.us-east-2.amazonaws.com/1950census/43290879-Colorado/43290879-Colorado-009958/43290879-Colorado-009958-0017.jpg'));
 assert.deepEqual(shape(after.families.get(origin)),shape({husb:carl,wife:francisca,children:[joseph,...wysinSiblings.map(([id])=>id)]}));
 for (const [id, year, image, entry] of wysinSiblings) {
  const person=after.individuals.get(id);
  assert.equal(primaryFamilyOfOrigin(person),origin);
  const rawPerson=block(effective,id);
  assert.ok(rawPerson.includes('1 BAPM\n2 DATE '+year+'\n2 PLAC Wysin'));
  assert.ok(rawPerson.includes('ADP/W1726, image '+image+', entry '+entry+';'));
  assert.match(rawPerson,/2 SOUR @S_LAA_PTG_WYSIN_DYSARZ_SIBLINGS_ADP_W1726@/);
  assert.doesNotMatch(rawPerson,["I_LAA_THERESIA_DYSARZ_WYSIN_1869","I_LAA_JOHANN_DYSARZ_WYSIN_1861","I_LAA_AUGUSTINA_DYSARZ_WYSIN_1866"].includes(id) ? /^1 BIRT\b/m : /^1 (BIRT|FAMS)\b/m);
  if (id === 'I_LAA_MATHILDE_DYSARZ_WYSIN_1875') {
   assert.match(rawPerson,/1 NAME Matilda \/Wyzlic\//);
   assert.match(rawPerson,/1 DEAT\n2 DATE 27 APR 1938\n2 PLAC Dearborn, Wayne, Michigan, USA/);
   assert.match(rawPerson,/1 BURI\n2 PLAC Mount Olivet Cemetery/);
   assert.match(rawPerson,/Frances Azak/);
   assert.match(block(effective,'S_LAA_MICHIGAN_MATILDA_WYZLIC_DEATH_1938'),/982 1711; local register 107/);
  } else if (id==='I_LAA_JOHANN_DYSARZ_WYSIN_1861') {
   assert.match(rawPerson,/1 NAME John \/Dysarz\//);
   const detroitFamily='F_LAA_JOHANN_DYSARZ_EMELIA_GRUCZA';
   const emelia='I_LAA_EMELIA_GRUCZA_DYSARZ', august='I_LAA_AUGUST_JAN_DYSARZ_18840204';
   const emeliaDaughter='I_LAA_EMELIA_DYSARZ_D19160122';
   const jan='I_LAA_JAN_DYSARZ_18850911', bernard='I_LAA_BERNARD_DYSARZ_18870513';
   const alphonse='I_LAA_ALPHONSE_A_DYSARZ_ABT1903';
   assert.deepEqual(shape(after.families.get(detroitFamily)),shape({husb:id,wife:emelia,children:[august,jan,bernard,alphonse,emeliaDaughter]}));
   assert.equal(primaryFamilyOfOrigin(after.individuals.get(alphonse)),detroitFamily);
   assert.match(block(effective,alphonse),/1 BIRT\n2 DATE ABT 1903\n2 PLAC Michigan/);
   assert.match(block(effective,alphonse),/1 OCCU Automobile salesman\n2 DATE 1930/);
   assert.doesNotMatch(block(effective,alphonse),/^1 (DEAT|FAMS|OBJE)\b/m);
   for (const person of [id,emelia,alphonse]) {
    assert.match(block(effective,person),/1 RESI\n2 DATE 1 APR 1930\n2 PLAC 4124 Clippert Street,[^\n]*\n2 SOUR @S_LAA_NARA_1930_DYSARZ_CLIPPERT_HOUSEHOLD@/);
   }
   assert.match(block(effective,'S_LAA_NARA_1930_DYSARZ_CLIPPERT_HOUSEHOLD'),/82-627.*roll 1058.*Original schedule inspected/s);
   assert.equal(primaryFamilyOfOrigin(after.individuals.get(august)),detroitFamily);
   assert.equal(primaryFamilyOfOrigin(after.individuals.get(emeliaDaughter)),detroitFamily);
   for (const [child,birth,baptism,page,mother] of [[jan,'11 SEP 1885','13 SEP 1885',126,'Gruca'],[bernard,'13 MAY 1887','22 MAY 1887',153,'Gruta']]) {
    const record=block(effective,child);
    assert.equal(primaryFamilyOfOrigin(after.individuals.get(child)),detroitFamily);
    assert.ok(record.includes(`1 BIRT\n2 DATE ${birth}`));
    assert.ok(record.includes(`1 BAPM\n2 DATE ${baptism}`));
    assert.ok(record.includes(`PDF page ${page}; parents Jan Dysarz and Emilia ${mother}.`));
    assert.doesNotMatch(record,/^1 (DEAT|FAMS|OBJE)\b/m);
   }
   assert.match(block(effective,'S_LAA_ST_ALBERTUS_JAN_BERNARD_DYSARZ_BAPTISMS'),/PDF pages 126 and 153.*original images not viewed/);
   assert.match(block(effective,emelia),/1 DEAT\n2 DATE 10 MAY 1948\n2 PLAC Detroit/);
   assert.match(block(effective,emelia),/1 BURI\n2 DATE 13 MAY 1948/);
   assert.match(block(effective,emelia),/Informant Alphonse A. Dysarz reported birth 18 November 1860/);
   assert.match(block(effective,august),/1 DEAT\n2 DATE 20 APR 1901/);
   assert.match(block(effective,august),/1 OCCU Laborer/);
   assert.match(block(effective,emeliaDaughter),/1 BIRT\n2 PLAC Detroit/);
   assert.match(block(effective,emeliaDaughter),/1 DEAT\n2 DATE 22 JAN 1916/);
   assert.match(block(effective,emeliaDaughter),/2 PLAC 284 Clippert Street/);
   assert.match(block(effective,'S_LAA_MI_CERT_EMELIA_GRUCZA_DYSARZ_1948'),/State file 380074.*6c94738d/s);
   assert.match(block(effective,'S_LAA_MI_CERT_AUGUST_JAN_DYSARZ_1901'),/Registered no. 84072.*533cf10f/s);
   assert.match(block(effective,'S_LAA_MI_CERT_EMELIA_DYSARZ_1916'),/Certificate 711.*ad1b45f3/s);
   assert.match(rawPerson,/1 FAMS @F_LAA_JOHANN_DYSARZ_EMELIA_GRUCZA@/);
   assert.match(block(effective,emelia),/1 FAMS @F_LAA_JOHANN_DYSARZ_EMELIA_GRUCZA@/);
   assert.match(block(effective,august),/1 BAPM\n2 DATE 4 FEB 1884/);
   assert.match(block(effective,detroitFamily),/1 MARR\n2 DATE 7 MAY 1883/);
   assert.match(block(effective,detroitFamily),/Emilia Grusża/);
   assert.doesNotMatch(block(effective,emelia),/^1 BIRT\b/m);
   const gruczaOrigin='F_LAA_JOHANN_GRUCZA_DOROTHEA_MYKOWSKA';
   const gruczaChildren=["I_LAA_MARIANNA_GRUCZA_BAP1847", "I_LAA_PAULINA_GRUCZA_BAP1849", "I_LAA_THEOPHIL_GRUCZA_BAP1851", "I_LAA_JOHANN_GRUCZA_BAP1853", "I_LAA_AUGUSTIN_GRUCZA_BAP1856", "I_LAA_JOHANNA_GRUCZA_BAP1858", "I_LAA_EMELIA_GRUCZA_DYSARZ", "I_LAA_JOSEPH_ALEXANDER_GRUCZA_BAP1863", "I_LAA_FRANZ_GRUCZA_BAP1865"];
   assert.deepEqual(shape(after.families.get(gruczaOrigin)),shape({husb:'I_LAA_JOHANN_GRUCZA_HUSBAND_DOROTHEA',wife:'I_LAA_DOROTHEA_MYKOWSKA_GRUCZA',children:gruczaChildren}));
   for(const child of gruczaChildren) assert.equal(primaryFamilyOfOrigin(after.individuals.get(child)),gruczaOrigin);
   assert.match(block(effective,'I_LAA_AUGUSTIN_GRUCZA_BAP1856'),/1 BAPM\n2 DATE 1856[\s\S]*W1026 image 0046, entry 50/);
   assert.match(block(effective,'I_LAA_JOHANNA_GRUCZA_BAP1858'),/1 BAPM\n2 DATE 1858[\s\S]*W1026 image 0096, entry 100/);
   assert.match(block(effective,'I_LAA_FRANZ_GRUCZA_BAP1865'),/1 BAPM\n2 DATE 1865[\s\S]*W1026 image 0037, entry 45/);
   assert.match(block(effective,emelia),/1 NAME Amalia \/Grucza\//);
   assert.match(block(effective,emelia),/1 BAPM\n2 DATE 1860\n2 PLAC Nowa Cerkiew/);
   assert.match(block(effective,emelia),/W1026 image 0148, entry 152/);
   assert.doesNotMatch(block(effective,gruczaOrigin),/^1 MARR\b/m);
   assert.match(block(effective,'S_LAA_PTG_NOWA_CERKIEW_GRUCZA_BAPTISMS'),/Index entries viewed; original images not viewed/);
   assert.match(rawPerson,/1 RESI\n2 DATE 6 MAY 1943\n2 PLAC 4124 Clippert Street, Detroit/);
   assert.match(rawPerson,/1 OCCU Self-employed real estate operator/);
   assert.match(rawPerson,/1 OCCU Insurance sales\n2 DATE 1940[\s\S]*?Sheet 5A, line 38 records an insurance agent working from home/);
   for (const [person, line] of [[id,38],[emelia,39]]) {
    const personRecord=block(effective,person);
    for (const year of [1935,1940]) {
     assert.ok(personRecord.includes(`1 RESI\n2 DATE 1 APR ${year}\n2 PLAC 4124 Clippert Street, Detroit, Wayne, Michigan, USA\n2 SOUR @S_LAA_NARA_1940_DYSARZ_CLIPPERT_HOUSEHOLD@\n3 PAGE Sheet 5A, line ${line}`));
    }
    assert.doesNotMatch(personRecord,/^1 NATU\b/m);
   }
   assert.match(block(effective,'S_LAA_NARA_1940_DYSARZ_CLIPPERT_HOUSEHOLD'),/84-1153.*00732.*Original schedule inspected/s);
   assert.match(rawPerson,/1 OCCU Blacksmith\n2 SOUR @S_LAA_PGSNYS_DYSARZ_CLIPPERT_MEMOIR@/);
   assert.match(rawPerson,/2 TYPE Funeral service\n2 DATE 1943\n2 PLAC St\. Francis Church/);
   assert.match(block(effective,emelia),/1 RESI\n2 PLAC 4124 Clippert Street/);
   assert.match(block(effective,emelia),/2 TYPE Funeral service\n2 DATE 1948\n2 PLAC St\. Francis Church/);
   assert.match(block(effective,'S_LAA_PGSNYS_DYSARZ_CLIPPERT_MEMOIR'),/Searchers, issue 59.*labeled portrait.*SearchersIssue59_Spring2012\.pdf/s);
   assert.match(rawPerson,/1 DEAT\n2 DATE 6 MAY 1943\n2 PLAC Detroit, Wayne, Michigan, USA/);
   assert.match(rawPerson,/1 BURI\n2 DATE 11 MAY 1943\n2 PLAC Mount Elliott Cemetery/);
   assert.match(block(effective,'S_LAA_MI_CERT_JOHANN_DYSARZ_1943'),/State file 307017.*bcd745ed/s);
  } else if(id==='I_LAA_AUGUSTINA_DYSARZ_WYSIN_1866') {
   assert.match(rawPerson,/1 DEAT\n2 DATE 6 FEB 1953\n2 PLAC Eloise, Wayne, Michigan, USA\n2 SOUR @S_LAA_BURTON_ELOISE_AUGUSTA_MISHKE_1953@/);
   assert.match(rawPerson,/1 FAMS @F_LAA_ANTONI_MYSZKER_AUGUSTINA_DYSARZ@/);
   assert.doesNotMatch(rawPerson,/^1 BURI\b/m);
  } else if (id!=='I_LAA_THERESIA_DYSARZ_WYSIN_1869') assert.doesNotMatch(rawPerson,/^1 (DEAT|BURI)\b/m);
 }
 assert.match(block(effective,origin),/1 MARR\n2 DATE 1852\n2 PLAC Wysin/);
 assert.match(block(effective,carl),/1 DEAT\n2 DATE BEF 31 MAY 1919/);
 assert.match(block(effective,francisca),/1 DEAT\n2 DATE 31 MAY 1919/);
 assert.match(block(effective,francisca),/1 BURI\n2 DATE 4 JUN 1919/);
 assert.doesNotMatch(block(effective,francisca),/1 BIRT/);
 assert.match(block(effective,'S_LAA_PTG_WYSIN_DYSARZ_ASZYK_MARRIAGE_1852'),/ADP\/W1727, image 0038, entry 5/);
 assert.match(block(effective,'S_LAA_MICHIGAN_FRANCES_DYSARZ_DEATH_1919'),/Registered no\. 6322/);
 const joe=block(effective,joseph);
 assert.match(joe,/1 NAME Joe \/Dysarz\//);
 assert.match(joe,/1 BIRT\n2 DATE ABT 1864\n2 PLAC Poland/);
 assert.match(joe,/1 RESI\n2 DATE 1 APR 1935\n2 PLAC Craig, Moffat, Colorado, USA/);
 assert.match(joe,/1 RESI\n2 DATE 1 APR 1940\n2 PLAC Craig, Moffat, Colorado, USA/);
 assert.match(joe,/1 DEAT\n2 DATE 1951\n2 SOUR/);
 assert.doesNotMatch(block(effective,home),/1 DIV/);
 assert.match(block(effective,'S_LAA_NARA_1940_CRAIG_JOE_DYSARZ'),/41-1.*sheet 9A, line 31.*00022/);

}

// The original 1845 baptism and parish household identify Matthias, not the 1862 Matti.
{
 const id='I_LAA_MATTHIAS_KIISKILA_18451025', person=after.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(person),'F105');
 assert.equal(person.birth.date,'25 OCT 1845');
 assert.deepEqual(after.families.get('F105').children.filter(child=>child!==id),before.families.get('F105').children);
 const personBlock=effective.split(/(?=^0 @)/m).find(value=>value.startsWith('0 @'+id+'@ INDI'));
 assert.match(personBlock,/1 BAPM\n2 DATE 30 OCT 1845/);
 for(const family of ['F106','F2787','F2463']) assert.deepEqual(after.families.get(family),before.families.get(family));
}


// Two pre-existing siblings: provenance and the registered farm only.
for (const [id, born, bap, src, image] of [
 ['I350064542941', '2 Apr 1858', '11 Apr 1858', 'S_LAA_MERIJARVI_JOHAN_TAKAEILOLA_1858', '54'],
 ['I40538616848', '30 DEC 1859', '06 Jan 1860', 'S_LAA_MERIJARVI_HENRIK_TAKAEILOLA_1859', '60'],
]) {
 const p=after.individuals.get(id), original=before.individuals.get(id);
 assert.equal(primaryFamilyOfOrigin(p), 'F809');
 assert.deepEqual(p.famc, original.famc);
 assert.deepEqual(p.fams, original.fams);
 assert.deepEqual(p.death, original.death);
 const render=p.rawLines.join('\n');
 assert.ok(render.includes('1 BIRT\n2 DATE '+born+'\n2 PLAC Eilola farm No. 14, Merijärvi, Finland\n2 SOUR @'+src+'@'));
 assert.ok(render.includes('1 BAPM\n2 DATE '+bap+'\n2 PLAC Merijarvi,Oulu,Finland\n2 SOUR @'+src+'@'));
 assert.ok(after.sources.get(src).url.endsWith('/'+image+'.htm'));
 if(id==='I40538616848') assert.ok(render.includes('1 CHR\n2 DATE 6 JAN 1860\n2 PLAC Merijarvi, Oulu, Finland'));
}

// The parish household register confirms the farm residence, not the place of delivery or death.
for (const [id, year] of [['I40538616845','1868'], ['I350041064177','1873']]) {
 const p=after.individuals.get(id), original=before.individuals.get(id);
 const source='S_LAA_MERIJARVI_TAKALO_EILOLA_HOUSEHOLD_1865_1874';
 assert.equal(primaryFamilyOfOrigin(p), 'F809');
 for (const key of ['famc','fams','birth','death']) assert.deepEqual(p[key],original[key]);
 assert(p.rawLines.join('\n').includes(`1 RESI\n2 DATE BET ${year} AND 1874\n2 PLAC Takalo Eilola farm No. 14, Merijärvi, Finland\n2 SOUR @${source}@`));
 assert(p.rawLines.join('\n').includes(`1 SOUR @${source}@`));
 assert(after.sources.get(source).url.endsWith('/181.htm'));
}

// The 1950 wedding announcement adds an event, not a new family or a proved move for the bride.
{
 const citation = 'S_LAA_CLINTON_REPUBLICAN_NEWS_PALO_EILOLA_1950';
 const household = after.families.get('F371');
 assert.equal(household.marriage.date, '27 JAN 1950');
 assert.match(household.rawLines.join('\n'), /1 MARR\n2 DATE 27 JAN 1950\n2 PLAC Wyoming Park Evangelical United Brethren Church, Grand Rapids, Kent, Michigan, USA\n2 SOUR @S_LAA_CLINTON_REPUBLICAN_NEWS_PALO_EILOLA_1950@/);
 const edges = f => f.rawLines.filter(line => /^1 (HUSB|WIFE|CHIL) @/.test(line));
 assert.deepEqual(edges(household), edges(before.families.get('F371')).filter(l=>l!=='1 CHIL @I40538616282@'));
 for (const id of ['I40538616857','I40538616283']) {
  const p = after.individuals.get(id), archived = before.individuals.get(id);
  for (const key of ['famc','birth','death']) assert.deepEqual(p[key], archived[key]);
  assert.deepEqual(p.fams.filter(f=>f!=='F_LAA_BENJAMIN_PALO_IDA_HUHTONEN'), archived.fams);
  assert.ok(p.rawLines.includes(`1 SOUR @${citation}@`));
 }
 assert.match(after.individuals.get('I40538616857').rawLines.join('\n'), /1 OCCU Public-school physical education teacher\n2 DATE BEF 27 JAN 1950/);
 const mary = after.individuals.get('I40538616857').rawLines.join('\n');
 const palo = after.individuals.get('I40538616283').rawLines.join('\n');
 assert.doesNotMatch(mary, /1 RESI\n2 DATE [^\n]*1950\n2 PLAC Astoria,/);
 assert.match(mary, /1 RESI\n2 DATE BET 1953 AND 1954\n2 PLAC Astoria,[^\n]*\n2 SOUR @S_LAA_ASTORIA_POLK_1953_54_PALO@/);
 assert.match(mary, /1 OCCU Teacher, Lewis and Clark School\n2 DATE BET 1953 AND 1954/);
 assert.match(mary, /1 OCCU Teacher, Lewis and Clark Elementary School\n2 DATE 1965/);
 assert.match(mary, /771 Nehalem Avenue as widow of Sigfrid B Palo/);
 assert.match(palo, /1 OCCU Carpenter for Ernest W\. Hendrickson\n2 DATE 1946/);
 assert.match(palo, /retired at 771 Nehalem Avenue with Mary E Palo/);
 for (const [edition, page] of [[1946, 226], [1963, 186], [1965, 189]]) {
   assert.ok(after.sources.get(`S_LAA_ASTORIA_POLK_${edition}_PALO`).url.endsWith(`/page/${page}/mode/1up`));
 }
 assert.match(mary, /2 TYPE Youth dance instructor\n2 DATE NOV 1948/);
 assert.match(palo, /1 OCCU Carpenter\n2 DATE BET 1949 AND 1950/);
 assert.match(palo, /1 OCCU Carpenter\n2 DATE BET 1953 AND 1954/);
 assert.match(palo, /Page 225 lists Sigfred B Palo at 264 Alameda Avenue/);
 assert.match(palo, /Page 160 lists Ben Palo at 265 Alameda Avenue/);
 assert.match(after.sources.get('S_LAA_ASTORIA_POLK_1953_54_PALO').url, /\/page\/n159$/);
 assert.match(after.individuals.get('I40538616283').rawLines.join('\n'), /1 RESI\n2 DATE 27 JAN 1950\n2 PLAC Astoria,/);
 assert.match(after.sources.get(citation).url, /\/3437#page=5$/);
 const fid='F_LAA_BENJAMIN_PALO_IDA_HUHTONEN', child='I40538616282';
 const earlier=after.families.get(fid), gertrude=after.individuals.get(child);
 assert.deepEqual([earlier.husb,earlier.wife,earlier.children],['I40538616283','I_LAA_IDA_JOHANNA_HUHTONEN_PALO_ABT1893',[child]]);
 assert.equal(primaryFamilyOfOrigin(gertrude),fid);
 assert.equal(gertrude.birth.date,'27 APR 1926');
 assert.equal(gertrude.death.date,'13 FEB 2019');
 assert.deepEqual(gertrude.fams,before.individuals.get(child).fams);
 const priorKinnunen = before.families.get('F113'), currentKinnunen = after.families.get('F113');
 const originalEdges = line => /^0 |^1 (HUSB|WIFE|CHIL) /.test(line);
 assert.deepEqual(currentKinnunen.rawLines.filter(originalEdges), priorKinnunen.rawLines.filter(originalEdges));
 assert.deepEqual(currentKinnunen.marriage, { date: '16 NOV 1947', place: 'Clatsop County, Oregon, USA' });
 assert.match(after.sources.get('S_LAA_NARA_1940_ARIEL_PALO_HOUSEHOLD').url,/04337-00079\.jpg$/);

}

// The exact 1930 Hancock schedule names the existing couple without resolving the wedding date.
{
 const src='S_LAA_NARA_1930_HANCOCK_RUPPE_HOUSEHOLD';
 for (const [id, line] of [['I40538616739',28],['I40538616852',29]]) {
  const p=after.individuals.get(id), archived=before.individuals.get(id);
  for(const k of ['famc','fams','birth','death']) assert.deepEqual(p[k],archived[k]);
  const raw=p.rawLines.join('\n');
  assert(raw.includes(`1 RESI\n2 DATE 5 APR 1930\n2 PLAC Hancock, Houghton, Michigan, USA\n2 SOUR @${src}@\n3 PAGE Sheet 6A, household 114, family 126, line ${line}.`));
  assert(raw.includes(`1 SOUR @${src}@`));
 }
 assert.deepEqual(after.families.get('F736'),before.families.get('F736'));
 assert(after.sources.get(src).url.endsWith('/page/n34/mode/1up'));
 const paul = after.individuals.get('I40538616739').rawLines.join('\n');
 const record = id => effective.split(/(?=^0 @)/m).find(part=>part.startsWith(`0 @${id}@ SOUR`));
 assert.match(paul,/TYPE Trustee, Michigan State Elks Association\n2 DATE BET 1933 AND 1935/);
 assert.match(paul,/TYPE Ordered summer cottage kit\n2 DATE 5 JUL 1939/);
 assert.match(record('S_LAA_HABS_RUPPE_ALADDIN_ORDER_1939'),/HABS MI-121.*figure 10/);
 assert.match(paul,/1 EVEN\n2 TYPE President, Hancock Chamber of Commerce\n2 DATE 1922\n2 PLAC Hancock, Houghton, Michigan, USA\n2 SOUR @S_LAA_HABS_HANCOCK_CHAMBER_RUPPE_1922@/);
 assert.match(record('S_LAA_HABS_HANCOCK_CHAMBER_RUPPE_1922'),/Serial 5-C, pp\. 279–280\. HABS inspected; cited hearing pages not inspected/);
 assert.match(record('S_LAA_ELKS_PAUL_RUPPE_TRUSTEE_1933_1935'),/September 1933.*September 1934.*September 1935/);
}

 // The cemetery operator confirms a shared lot, but does not report burial or life event dates.
 for (const [id, source, locator, died] of [
  ['I_LAA_HELEN_DYSARZ_18910208', 'S_LAA_MT_OLIVET_HELEN_TREADON', 'Helen-E-Treadon-21073455', '1971'],
  ['I_LAA_ANTONINA_MALEWSKA_1869', 'S_LAA_MT_OLIVET_ANTOINETTE_DYSARZ', 'Antoinette-Dysarz-21073456', '1967'],
 ]) {
  const person = after.individuals.get(id);
  const raw = person.rawLines.join('\n');
  assert(raw.includes(`1 DEAT\n2 DATE ${died}\n`));
  assert(raw.includes(`1 BURI\n2 PLAC Mount Olivet Cemetery, Detroit, Wayne, Michigan, USA\n2 SOUR @${source}@`));
  assert.equal(after.sources.get(source).url, `https://mtelliott.cemsites.com/grave/${locator}/`);
 }

{
 const p=after.individuals.get('I_LAA_EDWARD_FRANCIS_DYSARZ_18931010');
 const text=p.rawLines.join('\n');
 assert.equal(primaryFamilyOfOrigin(p),'F_LAA_JOSEPH_DYSARZ_ANTONINA_MALEWSKA');
 assert(text.includes('1 BIRT\n2 DATE 10 OCT 1893'));
 assert(text.includes('1 BAPM\n2 DATE 15 OCT 1893'));
 assert(text.includes('1 DEAT\n2 DATE 23 JUL 1980\n2 SOUR'));
 assert(text.includes('1 BURI\n2 PLAC Riverside National Cemetery'));
 assert(text.includes('1 MILI U.S. Army, World War I'));
 assert.doesNotMatch(text,/combat|1 OBJE|1 FAMS/i);
 assert.equal(after.sources.get('S_LAA_VA_NCA_EDWARD_FRANCIS_DYSARZ').url,'https://www.data.va.gov/resource/3u66-fxug.json?decedent_id=3262216');
}

// The original Takalo household puts the 1873 infant beside, not under, Frank.
{
 const kept='I350041064177', duplicate='I40538616851', adult='I40538616852';
 const p=after.individuals.get(kept);
 assert.equal(primaryFamilyOfOrigin(p),'F809');
 assert.ok(before.families.get('F798').children.includes(duplicate));
 assert.deepEqual(after.families.get('F798').children,before.families.get('F798').children.filter(id=>id!==duplicate));
 assert.deepEqual(after.families.get('F809').children,before.families.get('F809').children);
 assert.ok(!after.individuals.has(duplicate));
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(adult)),'F798');
 assert.deepEqual(after.individuals.get(adult).fams,before.individuals.get(adult).fams);
 assert.ok(p.rawLines.includes('1 NAME Ida /TakaEilola/'));
 assert.ok(p.rawLines.includes('1 UID 5644FD2AB716248444AC88B9D0000220'));
 assert.equal(p.rawLines.filter(line=>line==='1 BIRT').length,1);
 assert.equal(p.rawLines.filter(line=>line==='1 DEAT').length,1);
 assert.ok(savedRecordsForIndividual(p,after.sources).some(r=>r.url.endsWith('/181.htm')));
}

// The Hancock business evidence adds an occupation without replacing farming or relatives.
{
 const id='I40538616845';
 const person=after.individuals.get(id), archived=before.individuals.get(id);
 for(const key of ['famc','fams','birth','death']) assert.deepEqual(person[key],archived[key]);
 const rawHousehold=before.families.get('F798');
 assert.deepEqual(after.families.get('F798'),{
  ...rawHousehold,
  children:rawHousehold.children.filter(i=>i!=='I40538616851'),
  rawLines:rawHousehold.rawLines.filter(l=>l!=='1 CHIL @I40538616851@'),
 });
 for(const key of ['husb','wife','children']) assert.deepEqual(after.families.get('F809')[key],before.families.get('F809')[key]);
 assert.deepEqual(person.rawLines.filter(l=>l.startsWith('1 OBJE')),archived.rawLines.filter(l=>l.startsWith('1 OBJE')));
 const text=person.rawLines.join('\n');
 assert.ok(text.includes('1 OCCU Farmer\n2 PLAC Owns'));
 assert.ok(text.includes('1 OCCU Grocer and provisions merchant, Frank Eilola & Co.\n2 DATE 1915\n2 PLAC Hancock, Houghton, Michigan, USA'));
 const saved=savedRecordsForIndividual(person,after.sources);
 assert.ok(saved.some(r=>r.url.includes('185030')&&r.url.endsWith('#page=67')));
 assert.ok(saved.some(r=>r.url.includes('ms-671')&&r.url.endsWith('#page=7')));
 assert.ok(saved.some(r=>r.url.endsWith('/history-assets/docs/14.-Jack-Ruohonen-document1.pdf#page=11')));
 const portraitUrl='https://www.stantontownship.com/history-assets/images/Frank-Klara-Eilola-1-Medium.jpg';
 assert.equal(saved.filter(r=>r.url===portraitUrl).length,1);
 const clara=after.individuals.get('I40538616861');
 assert.equal(savedRecordsForIndividual(clara,after.sources).filter(r=>r.url===portraitUrl).length,1);
 assert.deepEqual(clara.rawLines.filter(l=>l.startsWith('1 OBJE')),before.individuals.get('I40538616861').rawLines.filter(l=>l.startsWith('1 OBJE')));
 assert.ok(text.includes('1 OCCU Fish merchant, Frank Eilola & Co.\n2 DATE 1919\n2 PLAC Corner of Quincy and Lake streets, Hancock, Houghton, Michigan, USA'));
 assert.ok(saved.some(r=>r.url.includes('184466')&&r.url.endsWith('#page=31')));
 assert.ok(text.includes('1 OCCU Co-founder, Frank Eilola & Co.\n2 DATE 1906'));
 assert.ok(text.includes('1 OCCU Director, Citizens National Bank\n2 DATE 1920'));
 assert.ok(text.includes('1 OCCU Township road inspector and school board member\n2 DATE 1920'));
 assert.ok(saved.some(r=>r.url.includes('184774')&&r.url.endsWith('#page=73')));
 assert.ok(saved.some(r=>r.url.includes('rmbd_192001_15_directorsofnational')&&r.url.endsWith('#page=59')));
}

// The 1920 Hancock original records Ida and Eva as sisters in one home.
{
 const id='S_LAA_HANCOCK_EILOLA_SISTERS_1920';
 const pairs=[['I40538616852',7,'Visiting nurse'],['I40538615386',8,'Public school teacher']];
 for (const [pid,line,occupation] of pairs) {
  const p=after.individuals.get(pid), archived=before.individuals.get(pid);
  for (const k of ['famc','fams','birth','death']) assert.deepEqual(p[k],archived[k]);
  assert.ok(p.rawLines.join('\n').includes(`1 OCCU ${occupation}\n2 DATE 1920`));
  assert.ok(savedRecordsForIndividual(p,after.sources).some(r=>r.url.endsWith('/14thcensusofpopu768unit/page/n993/mode/1up')&&r.detail.includes(`line ${line},`)));
 }
 const eva=after.individuals.get('I40538615386').rawLines.join('\n');
 assert.ok(eva.includes('1 RESI\n2 DATE 2 JAN 1920\n2 PLAC 718 Quincy Street, Hancock, Houghton, Michigan, USA'));
 assert.ok(!after.individuals.get('I350041064177').rawLines.some(x=>x.includes(id)));
}

// The viewed Stanton schedule corroborates ten existing deceased household members.
{
 const source='S_LAA_STANTON_EILOLA_CENSUS_1920';
 const ids=["I40538616845", "I40538616861", "I40538615415", "I40538615393", "I40538615436", "I40538616857", "I40538615399", "I40538615374", "I40538615425", "I40538615372"];
 for (const [i,id] of ids.entries()) {
  const p=after.individuals.get(id), archive=before.individuals.get(id);
  for (const key of ['famc','fams','birth','death']) assert.deepEqual(p[key],archive[key]);
  const row=i+5;
  assert.ok(p.rawLines.join('\n').includes(`2 DATE 1920\n2 PLAC Stanton, Houghton, Michigan, USA\n2 SOUR @${source}@\n3 PAGE Sheet 14A, line ${row}, dwelling 217, family 227.`));
  assert.ok(savedRecordsForIndividual(p,after.sources).some(r=>r.url==='https://archive.org/details/14thcensusofpopu769unit/page/n962/mode/1up'&&r.detail.includes(`line ${row},`)));
 }
 const alvar=after.individuals.get('I40538615372');
 const alvarText=alvar.rawLines.join('\n');
 assert.match(alvarText,/1 OCCU Teacher, Redridge School\n2 PLAC Redridge, Stanton Township, Houghton, Michigan, USA/);
 assert.doesNotMatch(alvarText,/1 OCCU Teacher, Redridge School\n2 DATE/);
 assert.ok(savedRecordsForIndividual(alvar,after.sources).some(r=>r.url.endsWith('/history-assets/docs/Rauhala-School.pdf#page=2')&&r.title.includes('Redridge')));
 assert.deepEqual(alvar.rawLines.filter(l=>l.startsWith('1 OBJE')),before.individuals.get(alvar.id).rawLines.filter(l=>l.startsWith('1 OBJE')));
 const son=after.individuals.get('I40538615393');
 assert.ok(son.rawLines.join('\n').includes('1 OCCU Laborer on a general farm\n2 DATE 1920'));
 assert.ok(!after.individuals.get('I40538615387').rawLines.some(x=>x.includes(source)));
}

// Cemetery and individual enlistment citations support service, not combat.
for(const [id, role] of [
 ['I40538615399','Corporal, U.S. Army, World War II'],
 ['I40538615387','Corporal, U.S. Army'],
]) {
 const p=after.individuals.get(id), a=before.individuals.get(id);
 for(const key of ['birth','death','famc','fams']) assert.deepEqual(p[key],a[key]);
 assert.deepEqual(p.rawLines.filter(l=>l.startsWith('1 OBJE')),a.rawLines.filter(l=>l.startsWith('1 OBJE')));
 assert.equal(recordedServiceRoles(p).militaryRole,role);
 assert.equal(p.rawLines.filter(l=>l.startsWith('1 MILI ')).length,1);
 assert.ok(!p.rawLines.some(l=>/^1 MILI .*combat/i.test(l)));
 const records=savedRecordsForIndividual(p,after.sources);
 assert.ok(records.some(r=>r.url.endsWith('Oskar-Cemetery-Listings.pdf#page=2')));
 assert.ok(records.some(r=>r.url.endsWith('/ww2enlistments.html')));
}

// Separate Detroit St. Albertus records document the couple’s marriage and Wilhelm’s baptism.
{
 const mid='I_LAA_THERESIA_DYSARZ_WYSIN_1869', fid='I_LAA_JAN_WYGOCKI_DETROIT';
 const cid='I_LAA_WILHELM_WYGOCKI_18891113', hid='F_LAA_JAN_WYGOCKI_THERESIA_DYSARSZ';
 const origin='F_LAA_CARL_DYSARZ_FRANCISCA_ASZYK';
 const mom=after.individuals.get(mid), dad=after.individuals.get(fid), child=after.individuals.get(cid);
 const household=after.families.get(hid);
 assert.equal(primaryFamilyOfOrigin(mom),origin);
 assert(after.families.get(origin).children.includes(mid));
 assert.deepEqual(mom.fams,[hid]);
 assert.deepEqual(dad.fams,[hid]);
 assert.equal(primaryFamilyOfOrigin(child),hid);
 assert.equal(household.husb,fid);
 assert.equal(household.wife,mid);
 assert.deepEqual(household.children,[cid,'I_LAA_CLARA_WYGOCKI_18990127','I_LAA_JOHN_WYGOCKI_D19140613','I_LAA_RICHARD_WYGOCKI_19111019']);
 assert.equal(household.rawLines.filter(l=>l==='1 MARR').length,1);
 assert.equal(household.marriage.date,'22 OCT 1888');
 assert(household.rawLines.includes('2 SOUR @S_LAA_ST_ALBERTUS_WYGOCKI_DYSARZ_MARRIAGE_1888@'));
 assert(child.rawLines.includes('2 DATE 13 NOV 1889'));
 assert(child.rawLines.includes('2 DATE 17 NOV 1889'));
 assert(!child.rawLines.some(l=>/^1 (DEAT|OBJE)/.test(l)));
 assert(savedRecordsForIndividual(child,after.sources).some(r=>r.url.endsWith('.pdf#page=195')));
 assert(savedRecordsForIndividual(dad,after.sources).some(r=>r.url.endsWith('/dr_src/src001.htm')));
}


// Original Detroit death certificates distinguish three siblings and their mother.
{
 const household='F_LAA_JAN_WYGOCKI_THERESIA_DYSARSZ';
 for (const [id,birth,death,burial,asset] of [
  ['I_LAA_CLARA_WYGOCKI_18990127','27 JAN 1899','1 JAN 1948','5 JAN 1948','e9ca3d91-471e-4ff6-a358-8a4a99f5e871'],
  ['I_LAA_RICHARD_WYGOCKI_19111019','19 OCT 1911','7 FEB 1913','10 FEB 1913','011fc5b8-9b9e-48f2-9b17-58f53935d276'],
  ['I_LAA_JOHN_WYGOCKI_D19140613',null,'13 JUN 1914','16 JUN 1914','8a64cc22-e6de-48e5-8861-c363ba732010'],
  ['I_LAA_THERESIA_DYSARZ_WYSIN_1869',null,'6 MAY 1929','8 MAY 1929','57e4c4d8-500d-46eb-8713-04cbd3e9dca4'],
 ]) {
  const p=after.individuals.get(id);
  const raw=p.rawLines.join('\n');
  assert.equal(primaryFamilyOfOrigin(p),id.includes('THERESIA')?'F_LAA_CARL_DYSARZ_FRANCISCA_ASZYK':household);
  if (birth) assert(raw.includes('1 BIRT\n2 DATE '+birth)); else assert.doesNotMatch(raw,/^1 BIRT\b/m);
  assert(raw.includes('1 DEAT\n2 DATE '+death+'\n2 PLAC Detroit'));
  assert(raw.includes('1 BURI\n2 DATE '+burial+'\n2 PLAC Mount Olivet Cemetery'));
  assert(savedRecordsForIndividual(p,after.sources).some(x=>x.url.endsWith('IO_'+asset+'/')));
  assert.doesNotMatch(raw,/^1 OBJE\b/m);
 }
 assert.equal(after.individuals.get('I_LAA_JAN_WYGOCKI_DETROIT').rawLines.filter(l=>l==='1 DEAT Y').length,1);
}

// The signed 1935 marriage return identifies Charles's parents and both spouses.
{
 const origin='F_LAA_JOSEPH_DYSARZ_ANTONINA_MALEWSKA';
 const marriage='F_LAA_CHARLES_DYSARZ_EMILIA_DZIADOSZ';
 const charles='I_LAA_CHARLES_EDWARD_DYSARZ_19051101';
 const emilia='I_LAA_EMILIA_DZIADOSZ_1906';
 const source='S_LAA_WAYNE_DYSARZ_DZIADOSZ_MARRIAGE_1935';
 const retained=['I352464591391','I_LAA_HELEN_DYSARZ_18910208','I_LAA_TEOFIL_DYSARZ_18880903','I_LAA_EDWARD_FRANCIS_DYSARZ_18931010'];
 assert.deepEqual(after.families.get(origin).children,[...retained,charles]);
 assert.equal(primaryFamilyOfOrigin(after.individuals.get(charles)),origin);
 assert(!primaryFamilyOfOrigin(after.individuals.get(emilia)));
 const wedding=after.families.get(marriage);
 assert.equal(wedding.husb,charles);
 assert.equal(wedding.wife,emilia);
 assert.deepEqual(wedding.children,[]);
 assert.equal(wedding.marriage.date,'21 AUG 1935');
 for(const id of [charles,emilia]) {
  const person=after.individuals.get(id);
  assert.deepEqual(person.fams,[marriage]);
  assert(person.death.date);
  assert(!person.death.place);
  assert(!before.individuals.has(id));
 }
 assert(after.sources.get(source).url.endsWith('/s01_031a.jpg'));
}

// Contemporary records extend Teofil’s biography without guessing his face or an election result.
{
 const teofil=after.individuals.get('I_LAA_TEOFIL_DYSARZ_18880903');
 const raw=teofil.rawLines.join('\n');
 assert.equal(primaryFamilyOfOrigin(teofil),'F_LAA_JOSEPH_DYSARZ_ANTONINA_MALEWSKA');
 assert.equal(teofil.birth.date,'3 SEP 1888');
 assert.equal(teofil.death.date,'1973');
 assert.match(raw,/1 OCCU Physician and municipal health officer\n2 DATE BET 1924 AND 1926/);
 assert.match(raw,/2 TYPE Candidate for mayor\n2 DATE FEB 1930/);
 assert.doesNotMatch(raw,/^1 (OBJE|MILI)\b/m);
 const sources=savedRecordsForIndividual(teofil,after.sources);
 assert(sources.some(record=>record.url?.includes('michmemories.org/records/michigan-cities-hamtramck')));
}

{
 const teofil=after.individuals.get('I_LAA_TEOFIL_DYSARZ_18880903');
 const person=teofil.rawLines.join('\n');
 const building=person.match(/^1 EVEN\n2 TYPE Original builder of the T\. T\. Dysarz Building[\s\S]*?(?=\n1 |(?![\s\S]))/m)?.[0];
 assert(building?.includes('10316–10340 Joseph Campau Avenue at Caniff'));
 assert.doesNotMatch(building,/^2 DATE /m);
 assert.doesNotMatch(person,/^1 (RESI|OBJE)\b/m);
 assert(savedRecordsForIndividual(teofil,after.sources).some(r=>r.url?.includes('f0589e69-0751-4ee1-b893-9e38e2ff68b5#page=21')));
}

{
 const teofil=after.individuals.get('I_LAA_TEOFIL_DYSARZ_18880903');
 const raw=teofil.rawLines.join('\n');
 assert.match(raw,/Deed to Dysarz recorded: Plan 736, Lot 378\n2 DATE 22 OCT 1928/);
 assert.match(raw,/Deed from Dysarz indexed: Plan 736, Lot 378\n2 DATE 12 OCT 1940/);
 assert.doesNotMatch(raw,/^1 (RESI|OBJE)\b/m);
 const urls=savedRecordsForIndividual(teofil,after.sources).map(r=>r.url);
 for(const suffix of ['large-255.html','Malden-Land-Instruments-1900-31.pdf#page=153','Malden-Land-Instruments-1931-55.pdf#page=114']){
   assert(urls.some(url=>url?.endsWith(suffix)),suffix);
 }
 assert(!urls.some(url=>url?.includes('large-64.html')),'unidentified theater image must not be linked');
}

{
 const a='I_LAA_TEOFIL_DYSARZ_18880903', b='I_LAA_WERONIKA_DANILOWSKA_DYSARZ', id='F_LAA_TEOFIL_DYSARZ_WERONIKA_DANILOWSKA';
 const f=after.families.get(id);
 assert.deepEqual([f.husb,f.wife,f.marriage.date,f.children],[a,b,'10 FEB 1914',[]]);
 const bride=after.individuals.get(b);
 assert.equal(bride.name,'Weronika Danilowska');
 assert.match(bride.rawLines.join('\n'),/Urszula Czarnalis/);
 for(const pid of [a,b]) assert(after.individuals.get(pid).rawLines.includes('1 FAMS @'+id+'@'));
 assert.doesNotMatch(bride.rawLines.join('\n'),/^1 (BIRT|DEAT|FAMC|OBJE)\b/m);
 const person=after.individuals.get(a);
 assert.equal(person.death.date,'1973');
 const burial=person.burials.find(v=>v.place.startsWith('Hollywood Memorial Gardens East'));
 assert(burial && !burial.date);
 assert(savedRecordsForIndividual(person,after.sources).some(r=>r.url?.endsWith('/hollyeast27.htm')));
}

{
 const id='S_LAA_HUMBOLDT_TIMES_JOHNSON_EILOLA_1898', family='F1540';
 const a=after.families.get(family), b=before.families.get(family);
 assert.deepEqual(a.children,b.children);
 assert.equal(a.husb,b.husb);
 assert.equal(a.wife,b.wife);
 assert.equal(a.marriage.date,b.marriage.date);
 assert.equal(a.marriage.place,b.marriage.place);
 assert(a.rawLines.includes('2 SOUR @'+id+'@'));
 for(const p of [a.husb,a.wife]) {
  const citation=savedRecordsForIndividual(after.individuals.get(p),after.sources).find(r=>r.url?.includes('HTS18981230.2.16'));
  assert(citation?.detail.includes('Rev. Peter E. Peterson'));
 }
}

{
  const familyId='F_LAA_VALENTINE_KOSAL_MINNIE_BRAUCK';
  const valentine='I_LAA_VALENTINE_KOSAL_RUTH', minnie='I_LAA_MINNIE_BRAUCK_KOSAL';
  const louise='I_LAA_LOUISE_GENTNER_WIFE_OF_SEBASTIAN', eli='I_LAA_ELI_KOSAL_D19181015';
  const family=after.families.get(familyId);
  assert.deepEqual(shape(family),shape({husb:valentine,wife:minnie,children:[louise,eli,'I_LAA_IDA_KOSAL_SCHOCK_18851127','I_LAA_THEODORE_KOSAL_18900920']}));
  const theodore=after.individuals.get('I_LAA_THEODORE_KOSAL_18900920');
  assert.equal(primaryFamilyOfOrigin(theodore),familyId);
  assert.equal(theodore.birth.date,'20 SEP 1890');
  assert.equal(theodore.death.date,'1974');
  const kosalHousehold=after.families.get('F_LAA_THEODORE_KOSAL_LENA');
  assert.deepEqual(shape(kosalHousehold),shape({husb:'I_LAA_THEODORE_KOSAL_18900920',wife:'I_LAA_LENA_KOSAL_WIFE_OF_THEODORE',children:['I_LAA_SYLVIA_KOSAL_TERBRACK_ABT1921','I_LAA_VIOLET_KOSAL_HESSLING_19231212']}));
  for (const childId of ['I_LAA_SYLVIA_KOSAL_TERBRACK_ABT1921','I_LAA_VIOLET_KOSAL_HESSLING_19231212']) {
    const child=after.individuals.get(childId);
    assert.equal(primaryFamilyOfOrigin(child),'F_LAA_THEODORE_KOSAL_LENA');
    assert.ok(savedRecordsForIndividual(child,after.sources).some(record=>record.url==='https://archive.org/details/michigancensus00reel1028/page/n177/mode/1up'));
  }
  assert.ok(savedRecordsForIndividual(theodore,after.sources).some(record=>record.url==='https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/mi/sanilac-county/ed/76-10/m-t0627-01818-00228.jpg'));
  assert.equal(recordedServiceRoles(theodore).militaryRole,'U.S. military service, World War I');
  assert.doesNotMatch(theodore.rawLines.join('\n'),/1 _COMBAT/);
  assert.match(theodore.rawLines.join('\n'),/1 RESI\n2 DATE APR 1910\n2 PLAC Sherman Township/);
  assert.match(after.individuals.get(valentine).rawLines.join('\n'),/1 OCCU Farmer\n2 DATE APR 1910/);
  for (const id of [valentine,minnie,louise,eli]) assert.ok(after.individuals.has(id));
  for (const id of [louise,eli]) assert.equal(primaryFamilyOfOrigin(after.individuals.get(id)), familyId);
  const eliBlock=effective.split('0 @'+eli+'@ INDI\n')[1].split(/\n0 /)[0];
  assert.match(eliBlock,/1 DEAT\n2 DATE 15 OCT 1918/);
  assert.match(eliBlock,/1 MILI Private First Class, Company H, 125th Infantry, U.S. Army, World War I/);
  assert.match(eliBlock,/1 BURI\n2 PLAC Meuse-Argonne American Cemetery/);
  assert.doesNotMatch(eliBlock,/\n1 BIRT\b/);
  assert.equal(recordedServiceRoles(after.individuals.get(eli)).militaryRole,'Private First Class, Company H, 125th Infantry, U.S. Army, World War I');
}

{
 const ida=after.individuals.get('I_LAA_IDA_KOSAL_SCHOCK_18851127'), lillian=after.individuals.get('I_LAA_LILLIAN_SCHOCK_CLELAND_19170620');
 const linked=after.families.get('F_LAA_JOSEPH_SCHOCK_IDA_KOSAL'), cleland=after.families.get('F_LAA_GORDON_CLELAND_LILLIAN_SCHOCK');
 assert.equal(primaryFamilyOfOrigin(ida),'F_LAA_VALENTINE_KOSAL_MINNIE_BRAUCK');
 assert.equal(ida.birth.date,'27 NOV 1885');
 assert.equal(ida.death.date,'27 JAN 1936');
 assert.ok(savedRecordsForIndividual(ida,after.sources).some(s=>s.url?.includes('12b9cc34')));
 assert.deepEqual(shape(linked),shape({husb:'I_LAA_JOSEPH_SCHOCK_HUSBAND_OF_IDA',wife:ida.id,children:[lillian.id,'I_LAA_VIOLA_SCHOCK_PAGANINI_19190203','I_LAA_GENEVIEVE_SCHOCK_BROERMANN','I_LAA_DOLORES_SCHOCK_KUCHARCZYK_19220313']}));
 assert.deepEqual(shape(cleland),shape({husb:'I_LAA_GORDON_CLELAND_D20050424',wife:lillian.id,children:['I_LAA_RICHARD_CLELAND_SON_OF_LILLIAN']}));
 assert.equal(cleland.marriage.date,'7 JAN 1939');
 assert.equal(lillian.birth.date,'20 JUN 1917');
 assert.equal(lillian.death.date,'25 APR 2010');
 const joseph=after.individuals.get(linked.husb);
 assert.equal(joseph.birth.date,'19 JUN 1886');
 assert.equal(joseph.death.date,'4 SEP 1946');
 assert.ok(savedRecordsForIndividual(joseph,after.sources).some(s=>s.url?.includes('9c112103')));
 const richard=after.individuals.get('I_LAA_RICHARD_CLELAND_SON_OF_LILLIAN');
 assert.equal(primaryFamilyOfOrigin(richard),'F_LAA_GORDON_CLELAND_LILLIAN_SCHOCK');
 assert.equal(richard.death.date,'BEF 25 APR 2010');
 assert.ok(!richard.birth?.date);
 assert.ok(savedRecordsForIndividual(richard,after.sources).some(x=>x.url?.includes('7299851')));
 const dolores=after.individuals.get('I_LAA_DOLORES_SCHOCK_KUCHARCZYK_19220313'), elmer=after.individuals.get('I_LAA_ELMER_KUCHARCZYK_HUSBAND_OF_DOLORES');
 assert.equal(primaryFamilyOfOrigin(dolores),'F_LAA_JOSEPH_SCHOCK_IDA_KOSAL');
 assert.equal(dolores.birth.date,'13 MAR 1922');
 assert.equal(dolores.death.date,'25 JUL 2012');
 assert.equal(elmer.death.date,'BEF 25 JUL 2012');
 assert.equal(elmer.birth.date,'ABT 1921');
 const susalla=after.families.get('F_LAA_HAROLD_SUSALLA_ELIZABETH_KUCHARCZYK');
 const harold=after.individuals.get('I_LAA_HAROLD_LEO_SUSALLA_19240522'), mike=after.individuals.get('I_LAA_MICHAEL_JOSEPH_SUSALLA_19520907');
 assert.deepEqual(shape(susalla),shape({husb:harold.id,wife:'I_LAA_ELIZABETH_KUCHARCZYK_SUSALLA_19250817',children:[mike.id,'I_LAA_RONALD_SUSALLA_SON_OF_HAROLD']}));
 assert.equal(susalla.marriage.date,'7 JUN 1947');
 assert.equal(primaryFamilyOfOrigin(mike),'F_LAA_HAROLD_SUSALLA_ELIZABETH_KUCHARCZYK');
 assert.equal(mike.birth.date,'7 SEP 1952');
 assert.equal(mike.death.date,'11 JUN 2016');
 assert.deepEqual(shape(after.families.get('F_LAA_MICHAEL_SUSALLA_PARENT_OF_DAVID')),shape({husb:mike.id,wife:null,children:['I_LAA_DAVID_SUSALLA_SON_OF_MICHAEL']}));
 for(const [id, family] of [['I_LAA_RONALD_SUSALLA_SON_OF_HAROLD',susalla.id],['I_LAA_DAVID_SUSALLA_SON_OF_MICHAEL','F_LAA_MICHAEL_SUSALLA_PARENT_OF_DAVID']]) {
   const person=after.individuals.get(id);
   assert.equal(primaryFamilyOfOrigin(person),family);
   assert.equal(person.death.date,'BEF 11 SEP 2015');
   assert.ok(!person.birth?.date);
   assert.ok(savedRecordsForIndividual(person,after.sources).some(record=>record.url==='https://www.reynolds-jonkhoff.com/obituaries/michael-joseph-susalla'));
 }

 assert.equal(recordedServiceRoles(harold).militaryRole,'U.S. Army, 78th Infantry Division, World War II');
 const joe=after.individuals.get('I_LAA_JOSEPH_KUCHARCZYK_FATHER_OF_ELMER');
 assert.equal(recordedServiceRoles(joe).militaryRole,'U.S. military service, period not established');
 assert.doesNotMatch(joe.rawLines.join('\n'),/\n1 (?:_COMBAT|MILI .*World War)/);
 for(const id of ['I_LAA_JOSEPH_KUCHARCZYK_FATHER_OF_ELMER','I_LAA_FRANCES_KOZFKA_KUCHARCZYK','I_LAA_ELIZABETH_KUCHARCZYK_SUSALLA_19250817','I_LAA_JACK_KUCHARCZYK_BROTHER_OF_ELMER',harold.id]) {
   assert.ok(savedRecordsForIndividual(after.individuals.get(id),after.sources).some(record=>record.url==='https://1950census.archives.gov/iiif/2/1950census%2F43290879-Michigan%2F43290879-Michigan-015635%2F43290879-Michigan-015635-0014.jpg/full/3965,/0/default.jpg'));
 }

 assert.equal(primaryFamilyOfOrigin(elmer),'F_LAA_JOSEPH_KUCHARCZYK_FRANCES_KOZFKA');
 assert.deepEqual(shape(after.families.get('F_LAA_JOSEPH_KUCHARCZYK_FRANCES_KOZFKA')),shape({husb:'I_LAA_JOSEPH_KUCHARCZYK_FATHER_OF_ELMER',wife:'I_LAA_FRANCES_KOZFKA_KUCHARCZYK',children:[elmer.id,'I_LAA_ELIZABETH_KUCHARCZYK_SUSALLA_19250817','I_LAA_JACK_KUCHARCZYK_BROTHER_OF_ELMER']}));
 assert.equal(after.individuals.get('I_LAA_ELIZABETH_KUCHARCZYK_SUSALLA_19250817').birth.date,'17 AUG 1925');
 for(const id of [elmer.id,'I_LAA_JOSEPH_KUCHARCZYK_FATHER_OF_ELMER','I_LAA_FRANCES_KOZFKA_KUCHARCZYK','I_LAA_ELIZABETH_KUCHARCZYK_SUSALLA_19250817','I_LAA_JACK_KUCHARCZYK_BROTHER_OF_ELMER']) {
   assert.ok(savedRecordsForIndividual(after.individuals.get(id),after.sources).some(record=>record.url==='https://nara-1940-census.s3.us-east-2.amazonaws.com/population-schedules/mi/huron-county/ed/32-28/m-t0627-01758-00594.jpg'));
 }
 assert.doesNotMatch(elmer.rawLines.join('\n'),/\n1 MILI\b/);

 const kucharczyk=after.families.get('F_LAA_ELMER_KUCHARCZYK_DOLORES_SCHOCK');
 assert.deepEqual(shape(kucharczyk),shape({husb:elmer.id,wife:dolores.id,children:[]}));
 assert.ok(!kucharczyk.marriage?.date);
 for(const id of [ida.id,joseph.id,lillian.id,'I_LAA_GENEVIEVE_SCHOCK_BROERMANN','I_LAA_VIOLA_SCHOCK_PAGANINI_19190203',dolores.id]) {
   assert.ok(savedRecordsForIndividual(after.individuals.get(id),after.sources).some(record=>record.url==='https://archive.org/details/michigancensus00reel1028/page/n163/mode/1up'));
 }
 assert.ok(savedRecordsForIndividual(dolores,after.sources).some(record=>record.url?.endsWith('dolores-kucharczyk-5184433')));

}

{
 const viola=after.individuals.get('I_LAA_VIOLA_SCHOCK_PAGANINI_19190203'), genevieve=after.individuals.get('I_LAA_GENEVIEVE_SCHOCK_BROERMANN');
 assert.equal(primaryFamilyOfOrigin(viola),'F_LAA_JOSEPH_SCHOCK_IDA_KOSAL');
 assert.equal(primaryFamilyOfOrigin(genevieve),'F_LAA_JOSEPH_SCHOCK_IDA_KOSAL');
 assert.equal(viola.birth.date,'3 FEB 1919');
 assert.equal(viola.death.date,'8 MAY 2004');
 assert.ok(!viola.death.place);
 assert.equal(viola.burials[0].place,'Meadowlawn Memorial Gardens, Pasco, Florida, USA');
 assert.equal(genevieve.death.date,'BEF 25 APR 2010');
 assert.ok(!genevieve.birth?.date && !genevieve.fams.length);
 assert.ok(savedRecordsForIndividual(viola,after.sources).some(s=>s.url?.includes('51154784')));
}

{
 const spouseFamily='F_LAA_JACOB_GENTNER_MAGDALENA_ESSENMACHER';
 const portraits=[
  ['I_LAA_JACOB_GENTNER_1867','S_LAA_DON_GENTNER_JACOB_PORTRAIT','1027','10275'],
  ['I_LAA_MAGDALENA_ESSENMACHER_1870','S_LAA_DON_GENTNER_MAGDALENA_PORTRAIT','1028','10287']
 ];
 for(const [id,source,page,entry] of portraits) {
  const person=after.individuals.get(id);
  assert.ok(person.fams.includes(spouseFamily));
  assert.ok(person.rawLines.includes('1 SOUR @'+source+'@'));
  const record=savedRecordsForIndividual(person,after.sources).find(r=>r.url?.endsWith('/'+page+'.html') && r.detail?.includes('entry '+entry));
  assert.ok(record);
  assert.doesNotMatch(person.rawLines.join('\n'),/\n1 OBJE\b/);
 }
}

{
 const id='I_LAA_CECILIA_GENTNER_DROST_ABT1915', f='F_LAA_SEBASTIAN_GENTNER_LOUISE';
 const p=after.individuals.get(id), family=after.families.get(f);
 assert.equal(primaryFamilyOfOrigin(p),f);
 assert.deepEqual(shape(family),shape({husb:'I_LAA_SEBASTIAN_GENTNER_1876',wife:'I_LAA_LOUISE_GENTNER_WIFE_OF_SEBASTIAN',children:['I_LAA_GLADYS_GENTNER_DAUGHTER_OF_SEBASTIAN','I_LAA_GUY_GENTNER_1910','I_LAA_IRENE_CECELIA_GENTNER_1911',id,'I_LAA_HERBERT_GENTNER_ABT1921']}));
 assert.equal(p.birth.date,'ABT 1915');
 assert.equal(p.death.date,'1983');
 assert.deepEqual(p.fams,[]);
 assert.ok(savedRecordsForIndividual(p,after.sources).some(r=>r.url?.includes('/n102/')));
 assert.ok(savedRecordsForIndividual(p,after.sources).some(r=>r.detail?.includes('Mrs. Edward Drost')));
}

// Helena's first children must not become children of her second husband.
{
 const first = after.families.get('F_LAA_JOHAN_PIKFELDT_HELENA_EILOLA'), second = after.families.get('F_LAA_ANDERS_LATTUNEN_HELENA_EILOLA');
 assert.equal(first.husb, 'I_LAA_JOHAN_JOHANSSON_PIKFELDT_HELENA_SPOUSE');
 assert.equal(second.husb, 'I352459907057');
 assert.equal(first.wife, 'I40538615383');
 assert.equal(second.wife, first.wife);
 assert.deepEqual(first.children, ['I_LAA_MARIA_JOHANSDOTTER_PIKFELDT_17660821', 'I_LAA_JOHAN_JOHANSSON_PIKFELDT_17690505', 'I_LAA_HELENA_JOHANSDOTTER_PIKFELDT_17721011']);
 assert.deepEqual(second.children, []);
 assert.deepEqual(after.families.get('F1575').children, before.families.get('F1575').children);
 for (const id of first.children) assert.deepEqual(after.individuals.get(id).famc, [{familyId:first.id,pedigree:null}]);
 assert.match(second.rawLines.join('\n'), /2 DATE 11 DEC 1779/);
 assert.match(after.individuals.get('I352459907112').rawLines.join('\n'), /2 DATE 22 APR 1779/);
}

{
 const first = after.families.get('F_LAA_CARL_HOMMONEN_MARIA_EILOLA'), second = after.families.get('F_LAA_MICHEL_PIUCKA_MARIA_EILOLA');
 assert.deepEqual(shape(first),shape({husb:'I_LAA_CARL_ISAKSSON_HOMMONEN_MARIA_SPOUSE',wife:'I40538615414',children:['I_LAA_OLOF_CARLSSON_HOMMONEN_17640417', 'I_LAA_MARIA_CARLSDOTTER_HOMMONEN_17690226', 'I_LAA_EVA_CHRISTINA_CARLSDOTTER_HOMMONEN_17701211']}));
 assert.deepEqual(shape(second),shape({husb:'I_LAA_MICHEL_JACOBSSON_PIUCKA_17411007',wife:'I40538615414',children:['I_LAA_MICHEL_MICHELSSON_HAUTALA_17760325', 'I_LAA_HENRIK_MICHELSSON_HAUTALA_17770722', 'I_LAA_OLOF_MICHELSSON_HAUTALA_17791127', 'I_LAA_ERIK_MICHELSSON_HAUTALA_17860520','I_LAA_JACOB_MICHELSSON_HAUTALA_17821012','I_LAA_JACOB_MICHELSSON_PIUCKA_17871020']}));
 for (const family of [first,second]) for (const id of family.children)
  assert.deepEqual(after.individuals.get(id).famc,[{familyId:family.id,pedigree:null}]);
 assert.deepEqual(shape(after.families.get('F824')),shape(before.families.get('F824')));
}

{
 const mom=after.individuals.get('I40538615414');
 const early=after.individuals.get('I_LAA_JACOB_MICHELSSON_HAUTALA_17821012'), late=after.individuals.get('I_LAA_JACOB_MICHELSSON_PIUCKA_17871020');
 assert.equal(mom.death.date,'1 MAR 1790');
 assert.match(mom.rawLines.join('\n'),/1 BURI\n2 DATE 14 MAR 1790/);
 assert.equal(early.birth.date,'12 OCT 1782');
 assert.equal(early.death.date,'10 MAY 1783');
 assert.equal(late.birth.date,'20 OCT 1787');
 assert.equal(Boolean(late.death?.date),false);
 assert.match(late.rawLines.join('\n'),/1 BAPM\n2 DATE 26 OCT 1787/);
}

// The dated Beaubassin act completes the baptismal ceremonies; it does not date the earlier baptism or settle the disputed death.
{
 const id='I40538616453', source='S_LAA_BEAUBASSIN_JEAN_POIRIER_1741';
 const jean=after.individuals.get(id), archived=before.individuals.get(id);
 assert.equal(jean.birth.date,'26 JUL 1741');
 assert.deepEqual(jean.death,archived.death);
 assert.deepEqual(jean.famc,archived.famc);
 assert.deepEqual(jean.fams,archived.fams);
 for(const f of ['F199','F589']) assert.deepEqual(shape(after.families.get(f)),shape(before.families.get(f)));
 assert.match(jean.rawLines.join('\n'),/1 BAPM\n2 DATE 24 AUG 1741\n2 PLAC Beaubassin, Acadia\n2 SOUR @S_LAA_BEAUBASSIN_JEAN_POIRIER_1741@/);
 const citation=savedRecordsForIndividual(jean,after.sources).find(r=>r.url?.includes('066a25bd7668839952c3a20dbbef6b4a'));
 assert.ok(citation?.detail?.includes('baptismal ceremonies completed 24 August 1741'));
}


// The Korpi sisters' records mark exact source-backed facts without changing
// their shared parents, household or existing census citations.
{
 const k=after.individuals.get('I352480509805'), e=after.individuals.get('I352480509806');
 assert.equal(k.birth.date,'27 NOV 1922');
 assert.equal(k.death.date,'3 AUG 2013');
 assert.equal(e.birth.date,'5 NOV 1924');
 assert.equal(e.death.date,'5 OCT 2022');
 assert.match(recordedServiceRoles(k).militaryRole,/Navy WAVES/);
 const kRefs=savedRecordsForIndividual(k,after.sources);
 const eRefs=savedRecordsForIndividual(e,after.sources);
 assert(kRefs.some(r=>r.url?.includes('LUCAS_KAARINA.pdf')));
 assert(kRefs.some(r=>r.url?.endsWith('/kaarina-lucas')&&r.kind==='source'));
 assert(eRefs.some(r=>r.url?.endsWith('/ellen-tippett')&&r.kind==='linked-photo'));
 for(const p of [k,e]){
  const original=before.individuals.get(p.id);
  assert.deepEqual(p.famc,original.famc);
  assert.deepEqual(p.fams,original.fams);
  assert(p.citations.some(c=>c.sourceId==='S_438005793'));
 }
}

// The funeral home's explicitly captioned adult portrait is a source link
// for Junior only; it does not identify the undated school-age scan.
{
 const junior=after.individuals.get('I352480509807');
 const origin='https://www.bjorkandzhulkie.com/obituaries/matt-jr';
 for(const id of ['I352480509807','I352480509808','I352487898554']){
  const p=after.individuals.get(id);
  const links=savedRecordsForIndividual(p,after.sources).filter(r=>r.url===origin&&r.kind==='linked-photo');
  assert.equal(links.length,id===junior.id?1:0);
  assert.deepEqual(p.famc,before.individuals.get(id).famc);
  assert.deepEqual(p.fams,before.individuals.get(id).fams);
 }
 assert.equal(junior.birth.date,'11 NOV 1928');
}

// Each Eilola sister receives exactly her own labeled memorial portrait.
{
 const verified=[['I40538615385','https://www.foxfh.com/obituaries/eunice-savage'],
  ['I40538615429','https://www.dignitymemorial.com/obituaries/lansing-mi/shirley-jones-7253892']];
 for(const [id,url] of verified){
  const original=before.individuals.get(id), p=after.individuals.get(id);
  const relevant=savedRecordsForIndividual(p,after.sources).filter(r=>r.kind==='linked-photo'&&verified.some(([,u])=>r.url===u));
  assert.equal(relevant.length,1);assert.equal(relevant[0].url,url);
  assert.deepEqual(p.famc,original.famc);assert.deepEqual(p.fams,original.fams);
  assert.deepEqual(p.birth,original.birth);
 }
 assert.equal(after.individuals.get('I40538615429').death.date,'16 JAN 2017');
 assert.deepEqual(after.individuals.get('I40538615385').death,before.individuals.get('I40538615385').death);
}

// Enrich the existing Navy event; never replace the original service dates or citations.
{
 const id='I40538615607', archived=before.individuals.get(id), hillman=after.individuals.get(id);
 assert.equal(recordedServiceRoles(hillman).militaryRole,'U.S. Navy, World War II, FC2');
 for(const key of ['birth','death','famc','fams']) assert.deepEqual(hillman[key],archived[key]);
 assert.equal(hillman.rawLines.filter(line=>/^1 _MILT\b/.test(line)).length,2);
 assert.match(hillman.rawLines.join('\n'),/1 _MILT U\.S\. Navy, World War II, FC2\n2 DATE 21 Jun 1944/);
 assert.match(hillman.rawLines.join('\n'),/1 _MILT\n2 DATE 16 Apr 1947\n2 SOUR @S1250871120@/);
 const records=savedRecordsForIndividual(hillman,after.sources);
 assert(records.some(r=>r.url==='https://www.vlm.cem.va.gov/EDWARDDOUGLASHILLMAN/4A7E3'&&r.kind==='source'&&r.detail.includes('FC2')));
 assert(hillman.citations.some(c=>c.sourceId==='S1250871120'&&c.apids.includes('1,2441::3980301')));
}
