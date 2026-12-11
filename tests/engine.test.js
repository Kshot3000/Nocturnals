import assert from 'node:assert/strict';
import fs from 'node:fs';
import {game,starter,domains} from '../engine.js';
const cards=JSON.parse(fs.readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
for(const domain of domains){
 const deck=starter(cards,domain);assert.equal(deck.length,30);
 for(const c of deck){assert.ok(c.domain===domain||c.domain==='Moonless');assert.ok(deck.filter(x=>x.id===c.id).length<=c.maxCopies);}
}
for(let seed=1;seed<=100;seed++){
 let n=seed; const rng=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const d=game(cards,domains[seed%2],rng);assert.equal(d.s.players[0].hand.length,3);assert.equal(d.s.players[1].hand.length,4);assert.equal(d.play(0),false);assert.ok(d.start([0,0]));assert.equal(d.start(),false);
 let rounds=0;
 while(d.s.phase==='duel'&&rounds++<100){
  const p=d.s.players[0];for(let i=0;i<p.hand.length;i++){if(d.options(i).length){d.play(i);i=-1;if(d.s.phase!=='duel')break;}}
  for(let i=0;i<5;i++){const t=d.targets(i);if(t.length)d.attack(i,t.includes(-1)?-1:t[0]);}
  if(d.s.phase==='duel'){d.end();d.ai();}
  for(const x of d.s.players){assert.equal(x.board.length,5);assert.ok(x.moon>=0);assert.ok(x.hp<=30);}
 }
 assert.equal(d.s.phase,'finished','match must terminate');assert.equal(d.end(),false);assert.equal(d.play(0),false);
}
console.log('100 seeded complete duels, deck legality and terminal-state checks passed');
