import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chapters,createCampaign} from '../campaign.js';
import {domains,validateDeck} from '../engine.js';

const cards=['first-night','awakening'].flatMap(set=>
  JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);

class MemoryStorage {
  constructor(){this.values=new Map();}
  getItem(key){return this.values.get(key)??null;}
  setItem(key,value){this.values.set(key,String(value));}
}

assert.equal(chapters.length,domains.length);
assert.deepEqual(new Set(chapters.map(chapter=>chapter.domain)),new Set(domains));
assert.equal(new Set(chapters.map(chapter=>chapter.id)).size,chapters.length);

const storage=new MemoryStorage();
const campaign=createCampaign(cards,storage);
assert.equal(campaign.completed(),0);
assert.equal(campaign.savedOnDevice,true);
assert.throws(()=>campaign.start(1,'Gravebloom'),/locked/);
assert.throws(()=>campaign.start(0,'Moonless'),/free starter/);

for(let index=0;index<chapters.length;index++){
  const domain=domains[index];
  const run=campaign.start(index,domain,()=>0.5);
  const enemy=run.duel.s.players[1];
  const enemyCards=[...enemy.deck,...enemy.hand];
  assert.equal(enemy.domain,chapters[index].domain);
  assert.equal(validateDeck(cards,enemy.domain,enemyCards.map(card=>card.id)).length,30);
  assert.equal(enemyCards.filter(card=>card.id===chapters[index].champion).length,2);
  assert.equal(enemyCards.filter(card=>card.id===chapters[index].rite).length,2);
  assert.equal(run.recordVictory(),false);
  run.duel.s.phase='finished';
  run.duel.s.winner=0;
  assert.equal(run.recordVictory(),true);
  assert.equal(run.recordVictory(),false);
  assert.equal(campaign.completed(),index+1);
}

const restored=createCampaign(cards,storage);
assert.equal(restored.completed(),chapters.length);
for(let index=0;index<chapters.length;index++)assert.doesNotThrow(()=>restored.start(index,'Umbral'));

const unavailable=createCampaign(cards,{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}});
assert.equal(unavailable.savedOnDevice,false);
assert.doesNotThrow(()=>unavailable.start(0,'Bloodmoon'));

console.log('Six legal story encounters, sequential unlocks, replay and local progress restoration passed');
