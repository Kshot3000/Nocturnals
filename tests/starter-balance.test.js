// Starter balance pass (docs/PLAYTEST.md, 2026-12-17): the deck-list swaps
// apply as written, every starter stays legal, and the six starters stay
// within 40-60% of each other in a short practice-AI round robin.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {domains,starter,starterSwaps,validateDeck} from '../engine.js';
import {playout} from '../tools/balance.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const count=(deck,id)=>deck.filter(c=>c.id===id).length;
for(const d of domains){
  const deck=starter(cards,d);
  assert.equal(deck.length,30,d);
  validateDeck(cards,d,deck.map(c=>c.id));
  // The campaign replaces these with its champion and Rite.
  assert.equal(count(deck,'FN-097'),2,d+' keeps 2 Doorstep Cats');
  assert.equal(count(deck,'FN-098'),2,d+' keeps 2 Nameless Guests');
  const janitors=(starterSwaps[d]||[]).filter(([,to])=>to==='FN-108').length;
  assert.equal(count(deck,'FN-108'),janitors,d+' Janitor count');
}
assert.equal(count(starter(cards,'Gravebloom'),'FN-045'),2);
assert.equal(count(starter(cards,'Gravebloom'),'FN-043'),0);
assert.equal(starterSwaps.Bloodmoon,undefined);
assert.equal(starterSwaps.Stormhowl,undefined);

const n=12,wins={},games={};
for(const d of domains){wins[d]=0;games[d]=0;}
for(const A of domains)for(const B of domains){if(A===B)continue;
  for(let seed=1;seed<=n;seed++){const r=playout(A,B,seed);games[A]++;games[B]++;if(r.winner===0)wins[A]++;else if(r.winner===1)wins[B]++;}}
const rates=domains.map(d=>[d,100*wins[d]/games[d]]);
for(const [d,r] of rates)assert.ok(r>=40&&r<=60,d+' starter win rate '+r.toFixed(1)+'% is outside 40-60%');
console.log('Starter balance: swaps applied, all starters legal, round robin '+rates.map(([d,r])=>d+' '+r.toFixed(0)+'%').join(', '));
