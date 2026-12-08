import assert from 'node:assert/strict';
import { attachHistoricalDistinctions, recordedRoyalTitle, recordedNobleTitle, recordedServiceRoles, withIndigenousDescent, historicalPortraitCrop, HISTORICAL_PORTRAITS } from '../src/historical-distinction.js';
const individual = raw => ({rawLines:[raw]});
assert.ok(recordedRoyalTitle(individual('1 NAME Philippe /Capet/ I, King')));
assert.ok(recordedRoyalTitle(individual('1 NAME Charlemagne /Carolingian/ Emperor')));
assert.ok(recordedRoyalTitle(individual('1 NAME Eleanor /Ramnulfids/ Duchess of Aquitaine, queen of England, Queen of France')));
assert.equal(recordedRoyalTitle(individual('1 NAME Jane /Prince/')),null);
assert.equal(recordedRoyalTitle(individual('1 NAME Anne /Roy/ fille du roi')),null);
for(const [id,name,arrivalYear,rosterEntry] of [
  ['I48574661187','Anne /Roy/',1670,881],
]){
  const person={id,living:false};
  const input=individual('1 NAME '+name+' fille du roi');
  attachHistoricalDistinctions(person,input);
  assert.deepEqual(person.filleDuRoi,{arrivalYear,rosterEntry,source:'https://www.histoirefillesroy.ca/wp-content/uploads/2023/01/2023-01-15-mise-a-jour-recension.pdf'});
  assert.equal(person.royalTitle,undefined);
  const namesake={id:'different-'+id,living:false};
  attachHistoricalDistinctions(namesake,input);
  assert.equal(namesake.filleDuRoi,undefined);
  for(const protectedPerson of [{id,living:true},{id,privateRelative:true}]){
    attachHistoricalDistinctions(protectedPerson,input);
    assert.equal(protectedPerson.filleDuRoi,undefined);
  }
}
assert.equal(recordedRoyalTitle(individual('1 NAME Abraham /Dugas/ Gunsmith for King Louis XIII')),null);
const p={id:'I350039331543'};
attachHistoricalDistinctions(p,individual('1 NAME Charlemagne /Carolingian/ Emperor'));
assert.equal(p.photo,HISTORICAL_PORTRAITS[p.id].url);assert.ok(p.royalTitle);
assert.equal(p.indigenousIdentity,undefined);
const existing={id:p.id,photo:'existing.jpg'};
attachHistoricalDistinctions(existing,individual('1 NAME Charlemagne /Carolingian/ Emperor'));
assert.equal(existing.photo,'existing.jpg');

const matilda = {id:'I350057339026'};
attachHistoricalDistinctions(matilda,individual('1 NAME Matilda /of Brabant/ Countess of Artois'));
assert.equal(matilda.photo,'https://upload.wikimedia.org/wikipedia/commons/8/88/Matilda_Robert_Artois.jpg');
assert.match(matilda.historicalPortrait.description,/KBR MS IV 684, fol\. 21r/);
const [cx,cy,cw,ch]=historicalPortraitCrop(matilda);
assert.ok(cx>505/1007 && cx+cw<710/1007 && cy<215/768&&cy+ch>215/768);
assert.equal(historicalPortraitCrop({...matilda,photo:'selected.jpg'}),null,'Never crop an existing selected portrait with a historical image region');

assert.deepEqual(recordedServiceRoles({rawLines:['1 OCCU Parish priest','1 EVEN','2 TYPE Military service']}),{clergyRole:'Parish priest',militaryRole:'Military service'});
assert.equal(recordedServiceRoles(individual('1 NAME John /Smith/ Colonel')).militaryRole,'Colonel');
assert.equal(recordedServiceRoles(individual('1 NAME Rev. John /Smith/')).clergyRole,'Rev.');
assert.equal(recordedServiceRoles(individual('1 OCCU Soldat')).militaryRole,'Soldat');
assert.equal(recordedServiceRoles(individual('1 MILI')).militaryRole,'Military service');
for (const line of ['1 NAME John /Bishop/','1 OCCU Ship captain','1 OCCU Minister of finance','1 NOTE Father was a soldier','1 OCCU Merchant','1 OCCU Police officer','1 NAME John /Major/']) {
  assert.deepEqual(recordedServiceRoles(individual(line)),{},line);
}
const service={id:'test-service'};
attachHistoricalDistinctions(service,{rawLines:['1 OCCU Pastor','1 OCCU Army veteran']});
assert.equal(service.clergyRole,'Pastor');
assert.equal(service.militaryRole,'Army veteran');

assert.equal(recordedServiceRoles(individual('1 OCCU Master sergeant, U.S. Army Air Corps, World War II')).militaryRole,'Master sergeant, U.S. Army Air Corps, World War II');
assert.equal(recordedServiceRoles(individual('1 OCCU Airplane mechanic and corporal, U.S. Army Air Forces, World War II')).militaryRole,'Airplane mechanic and corporal, U.S. Army Air Forces, World War II');
assert.deepEqual(recordedServiceRoles(individual('1 OCCU Airplane mechanic')), {});
assert.deepEqual(recordedServiceRoles(individual('1 OCCU Police staff sergeant')), {});
for (const [id, work] of [
  ['I350146034694', /effigy.*Library of Congress/],
  ['I352548097066', /Retrospective.*Becket Leaves/],
  ['I352548097868', /Matthew Paris.*retrospective/],
  ['I352545065634', /Cologne Kings’ Chronicle.*KBR MS 467/],
  ['I352548638654', /Henry I with Reading Abbey.*Royal MS 14 C VII/],
  ['I352548638795', /1851 retrospective illustration of Matilda of Scotland/],
]) {
  const asset = HISTORICAL_PORTRAITS[id];
  assert.match(asset.description, work);
  assert.match(asset.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.match(asset.rights, /Public domain/);
  assert.equal(new URL(asset.url).pathname.split('/').at(-1), new URL(asset.source).pathname.split(':').at(-1));
}

assert.deepEqual(recordedServiceRoles(individual('1 NAME Geoffrey /Plantagenet/ Bishop-Elect of Lincoln, Archbishop of York')), {clergyRole:'Archbishop of York'});
assert.deepEqual(recordedServiceRoles(individual('1 TITL Bishop-Elect of Lincoln')), {});
assert.deepEqual(recordedServiceRoles(individual('1 OCCU Clerk to the Bishop-Elect of Lincoln, Archbishop of York')), {});

const gambara = { id: 'I350158017181' };
const gambaraInput = individual('1 NAME Gambara /Unk./ Queen of the Lombards');
attachHistoricalDistinctions(gambara, gambaraInput);
assert.equal(gambara.royalTitle, undefined);
assert.equal(recordedRoyalTitle(gambaraInput), 'Queen of the Lombards');

assert.equal(recordedNobleTitle(individual('1 TITL 2nd Countess of Devon')), '2nd Countess of Devon');
assert.equal(recordedNobleTitle(individual('1 NAME Louis /Bourbon/ II, Duke of Bourbon, Count of La Marche')), 'Duke of Bourbon');
assert.equal(recordedNobleTitle(individual('1 NAME Michel /Example/ Comte d’Artois')), 'Comte d’Artois');
for (const line of ['1 NAME Sir Thomas /Example/', '1 NAME Thomas /Knight/', '1 TITL Daughter of the Earl of Devon', '1 TITL Duchess of York (unconfirmed)', '1 TITL Count of Devon?', '1 TITL Duke of York, possibly a later claim']) assert.equal(recordedNobleTitle(individual(line)), null, line);
const knight = {id:'test-knight'};
attachHistoricalDistinctions(knight, {rawLines:['1 TITL Knight of the Garter', '1 MILI Knight of the Garter', '1 _MILT Knighthood']});
assert.equal(knight.nobleTitle, 'Knight of the Garter');
assert.equal(knight.militaryRole, undefined);
const knightAndVeteran = {id:'test-knight-service'};
attachHistoricalDistinctions(knightAndVeteran, {rawLines:['1 TITL Knight Bachelor', '1 MILI British Army']});
assert.equal(knightAndVeteran.nobleTitle, 'Knight Bachelor');
assert.equal(knightAndVeteran.militaryRole, 'British Army');
const kingAndDuke = {id:'test-king-duke'};
attachHistoricalDistinctions(kingAndDuke, {rawLines:['1 TITL King of France', '1 TITL Duke of Burgundy']});
assert.equal(kingAndDuke.royalTitle, 'King of France');
assert.equal(kingAndDuke.nobleTitle, undefined);
const artois = {id:'test-count',rawLines:['1 NAME Robert I /of Artois/', '1 TITL Count of Artois', '1 NAME Robert /alternate/ Count of Poitiers']};
assert.equal(recordedNobleTitle(artois), 'Count of Artois');
assert.equal(recordedRoyalTitle(artois), null);

const historicMarie = {id:'I350181028221', living:false};
attachHistoricalDistinctions(historicMarie, individual('1 NAME Marie /Aubois/'));
assert.equal(historicMarie.indigenousIdentity.kind, 'historical-record');
assert.equal(historicMarie.indigenousIdentity.fraction, undefined);
for (const person of [{id:historicMarie.id,living:true},{id:historicMarie.id,privateRelative:true},
  {id:'unverified-claim'},{id:'unrelated-surname'}]) {
  attachHistoricalDistinctions(person, individual('1 NOTE Possible Indigenous ancestry'));
  assert.equal(person.indigenousIdentity,undefined);
}

const testPeople = [
  {id:'root',name:'A root',indigenousIdentity:{kind:'self-identified'}},
  {id:'other',name:'B root',indigenousIdentity:{kind:'historical-record'}},
  {id:'desc',name:'Descendant'},
  {id:'longer',name:'Longer descendant'},
  {id:'mate',name:'Spouse'}, {id:'adopted',name:'Adopted'},
  {id:'alt',name:'Alternate'}, {id:'foster',name:'Foster'},
  {id:'private',name:'Protected descendant',living:true,privateRelative:true},
  {id:'blocked',name:'Below protected endpoint'},
  {id:'speculation',name:'Speculative link',ancestryResearch:{}},
];
const edge=(from,to,pedigree='birth',type='parent')=>({from,to,pedigree,type});
const family = {people:testPeople,relationships:[
  edge('root','desc'),edge('other','desc'),edge('desc','longer'),edge('longer','root'),
  edge('desc','mate',null,'spouse'),edge('root','adopted','adopted'),
  edge('root','alt','birth','alternate-parent'),edge('root','foster','foster'),
  edge('desc','private'),edge('private','blocked'),edge('root','speculation'),
]};
const badge=(graph,id)=>graph.people.find(p=>p.id===id).indigenousIdentity;
const publicTree=withIndigenousDescent(family);
assert.equal(badge(publicTree,'root').kind,'self-identified');
assert.equal(badge(publicTree,'desc').kind,'documented-descent');
assert.equal(badge(publicTree,'desc').ancestorId,'other', 'equal-distance sources resolve consistently by stable ID');
assert.equal(badge(publicTree,'longer').generations,2);
for(const id of ['mate','adopted','alt','foster','private','blocked','speculation'])assert.equal(badge(publicTree,id),undefined);
const approvedTree=withIndigenousDescent({...publicTree,privateFamilyAccess:true});
assert.equal(badge(approvedTree,'private').generations,2);
assert.equal(badge(approvedTree,'blocked').generations,3);
assert.equal(badge(publicTree,'private'),undefined,'public data was not mutated by approved overlay');
assert.equal(badge(family,'desc'),undefined,'inputs do not store derived badges');
assert.equal(badge(withIndigenousDescent({...approvedTree,privateFamilyAccess:false}),'private'),undefined);

const fiveSeries = Array.from({length:8},(_,i)=>({
  id:'depth-'+i,name:'Depth '+i,...([0,4].includes(i)?{indigenousIdentity:{kind:'self-identified'}}:{})
}));
const depthTree = withIndigenousDescent({
  people:fiveSeries,
  relationships:fiveSeries.slice(1).map((person,i)=>edge(fiveSeries[i].id,person.id)),
});
assert.equal(badge(depthTree,'depth-5').generations,5,'1/32 is included');
assert.equal(badge(depthTree,'depth-5').ancestorId,'depth-0','later self-identification does not restart a line');
assert.equal(badge(depthTree,'depth-4').kind,'self-identified','personal identification remains distinct');
assert.equal(badge(depthTree,'depth-6').generations,6,'1/64 is included');
assert.equal(badge(depthTree,'depth-6').ancestorId,'depth-0','an identification later on the line does not reset the count');
assert.equal(badge(depthTree,'depth-7'),undefined,'1/128 is below the badge threshold');
