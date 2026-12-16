import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {playout} from '../tools/balance.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
const unit=(c,extra={})=>({card:c,id:Math.floor(Math.random()*1e9),atk:c.attack,hp:c.health,armour:0,ready:true,attacked:false,born:0,stalk:false,...extra});
function setup(){const d=game(cards,'Bloodmoon',()=>.5,null,'Bloodmoon');d.start();d.end();const [human,ai]=d.s.players;ai.hand=[];ai.moon=0;human.hand=[];return {d,human,ai};}
// Kill-and-survive trades beat chip damage to the face.
{
  const {d,human,ai}=setup();ai.board[0]=unit(card('019'));human.board[0]=unit(card('018'));
  d.ai();
  assert.equal(human.board[0],null);assert.equal(human.hp,30);
}
// With lethal in reach, it ignores trades and goes face.
{
  const {d,human,ai}=setup();ai.board[0]=unit(card('019'));human.board[0]=unit(card('018'));human.hp=7;
  d.ai();
  assert.equal(d.s.phase,'finished');assert.equal(d.s.winner,1);
}
// A trade that kills a cheaper monster but loses the attacker is skipped.
{
  const {d,human,ai}=setup();ai.board[0]={...unit(card('024')),hp:1};human.board[0]=unit(card('099'));
  d.ai();
  assert.equal(human.board[0].hp,card('099').health);assert.equal(human.hp,30-card('024').attack);
}
const r=playout('Umbral','Bloodmoon',1);assert.ok(r.winner===0||r.winner===1);
console.log('Practice AI trades, lethal priority, skipped bad trades and balance playouts passed');
