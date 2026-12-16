import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

// Grandmother Mulch: "Your Last Scream effects trigger twice." A later-wave
// "When this dies" ability is a Last Scream, so it fires twice with her.
const sets=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'];
const all=sets.flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const byId=id=>all.find(c=>c.id===id);
const mulch=byId('FN-038'),wraith={...byId('FN-007'),elements:[]};
const lily=all.find(c=>c.effect?.when==='death'&&c.effect.do==='heal'&&c.domain==='Gravebloom');
const spawner=all.find(c=>c.effect?.when==='death'&&c.effect.do==='spawn');
assert.ok(lily&&spawner);
let serial=7000;
const unit=(c,extra={})=>({card:c,id:++serial,hp:c.health,atk:c.attack,armour:0,ready:false,attacked:false,born:0,...extra});
function dies(c,withMulch,{mulchDiesToo=false}={}){
  const d=game(all,'Gravebloom',()=>0.3);d.start();const [p,e]=d.s.players;
  p.board.fill(null);e.board.fill(null);p.relics=[];e.relics=[];p.hp=10;
  p.board[0]=unit(c,{hp:1,atk:0});
  if(withMulch)p.board[1]=unit(mulch,{hp:mulchDiesToo?1:mulch.health});
  // Everything at 0 Health falls in one batch when the turn ends.
  p.board[0].hp=0;if(mulchDiesToo)p.board[1].hp=0;
  assert.ok(d.end());
  return {p,e};
}
// Heal 2 once without her, twice with her.
assert.equal(dies(lily,false).p.hp,10+lily.effect.amount);
assert.equal(dies(lily,true).p.hp,10+2*lily.effect.amount);
// Spawn makes two tokens with her.
assert.equal(dies(spawner,false).p.board.filter(m=>m?.token).length,1);
assert.equal(dies(spawner,true).p.board.filter(m=>m?.token).length,2);
// If she falls in the same batch, nothing is doubled.
assert.equal(dies(lily,true,{mulchDiesToo:true}).p.hp,10+lily.effect.amount);
console.log('Grandmother Mulch doubles "When this dies" abilities');
