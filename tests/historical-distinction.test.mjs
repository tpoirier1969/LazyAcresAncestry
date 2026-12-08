import assert from 'node:assert/strict';
import { attachHistoricalDistinctions, recordedRoyalTitle, recordedServiceRoles, HISTORICAL_PORTRAITS } from '../src/historical-distinction.js';
const individual = raw => ({rawLines:[raw]});
assert.ok(recordedRoyalTitle(individual('1 NAME Philippe /Capet/ I, King')));
assert.ok(recordedRoyalTitle(individual('1 NAME Charlemagne /Carolingian/ Emperor')));
assert.ok(recordedRoyalTitle(individual('1 NAME Eleanor /Ramnulfids/ Duchess of Aquitaine, queen of England, Queen of France')));
assert.equal(recordedRoyalTitle(individual('1 NAME Jane /Prince/')),null);
assert.equal(recordedRoyalTitle(individual('1 NAME Anne /Roy/ fille du roi')),null);
assert.equal(recordedRoyalTitle(individual('1 NAME Abraham /Dugas/ Gunsmith for King Louis XIII')),null);
const p={id:'I350039331543'};
attachHistoricalDistinctions(p,individual('1 NAME Charlemagne /Carolingian/ Emperor'));
assert.equal(p.photo,HISTORICAL_PORTRAITS[p.id].url);assert.ok(p.royalTitle);
assert.equal(p.documentedIndigenousAncestry,undefined);
const existing={id:p.id,photo:'existing.jpg'};
attachHistoricalDistinctions(existing,individual('1 NAME Charlemagne /Carolingian/ Emperor'));
assert.equal(existing.photo,'existing.jpg');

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
