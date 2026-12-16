import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,starter,supported} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
const understudy=card('105');
assert.ok(supported(understudy));
const unit=(c,extra={})=>({card:c,id:Math.random(),atk:c.attack,hp:c.health,armour:0,ready:true,attacked:false,born:0,stalk:false,...extra});
const big=card('019');

// An enemy kills an ally; the Understudy takes its role with its own damage.
function setup(){
  const d=game(cards,'Bloodmoon',()=>.5);d.start();
  const [me,foe]=d.s.players;
  me.board[0]=unit(understudy,{hp:understudy.health-1});
  me.board[1]=unit(big,{hp:1});
  foe.board[0]=unit(card('017'));
  return {d,me,foe};
}
{
  const {d,me,foe}=setup();
  d.end();
  assert.equal(d.s.active,1);
  assert.ok(d.attack(0,1));
  assert.equal(me.board[1],null);
  const u=me.board[0];
  assert.equal(u.card.id,big.id);
  assert.equal(u.mirror.id,'FN-105');
  assert.equal(u.hp,big.health-1,'its own damage carries into the role');
  assert.equal(u.atk,big.attack);
  assert.equal(me.discard.at(-1).id,big.id);
  d.end();
  assert.equal(u.card.id,'FN-105');
  assert.equal(u.hp,understudy.health-1);
  assert.equal(u.mirror,undefined);
}
// Enemy deaths and its own death do not trigger it.
{
  const {d,me,foe}=setup();
  foe.board[0].hp=0;me.board[1].hp=5;d.end();
  assert.equal(me.board[0].card.id,'FN-105');
}
{
  const {d,me}=setup();
  me.board[0].hp=0;me.board[1].hp=0;d.end();
  assert.deepEqual(me.board.slice(0,2),[null,null]);
  assert.deepEqual(me.discard.slice(-2).map(c=>c.id).sort(),[big.id,'FN-105'].sort());
}
// A role with less health than its damage kills it; the Understudy goes to the Mulch.
{
  const {d,me}=setup();
  me.board[0].hp=1;me.board[1]=unit(card('017'),{hp:0});
  d.end();
  assert.equal(me.board[0],null);
  assert.equal(me.discard.at(-1).id,'FN-105');
}
// Playing as it is: it keeps being ready, and does not trip Anchor Chain again.
{
  const {d,me,foe}=setup();
  foe.relics.push({card:card('063'),durability:3,locked:0});
  me.board[1].hp=0;d.s.players[0].hp=30;
  // trigger cleanup on our own turn through a harmless end; then check readiness next turn
  d.end();d.end();
  assert.equal(me.board[0].card.id,'FN-105');
  const before=foe.relics[0].durability;
  me.board[2]=unit(big,{hp:1});foe.board[0]=unit(card('019'));
  assert.ok(d.attack(2,0));
  assert.equal(me.board[0].card.id,big.id);
  assert.equal(foe.relics[0].durability,before,'an already-ready role does not trip the Chain');
}
// Multiplayer state shows the role to both players.
{
  const rooms=new MatchRooms(cards);
  const a=rooms.create({domain:'Bloodmoon'}),b=rooms.join(a.room,{domain:'Bloodmoon'});
  const state=x=>rooms.state(x.room,x.token);
  rooms.act(a.room,a.token,{revision:state(a).revision,type:'start',mulligan:[]});
  const [me,foe]=rooms.rooms.get(a.room).duel.s.players;
  me.board[0]=unit(understudy);me.board[1]=unit(big,{hp:1});foe.board[0]=unit(card('017'));
  rooms.act(a.room,a.token,{revision:state(a).revision,type:'end'});
  rooms.act(b.room,b.token,{revision:state(b).revision,type:'attack',slot:0,target:1});
  assert.equal(state(a).players[0].board[0].card.id,big.id);
  assert.equal(state(b).players[0].board[0].mirror.id,'FN-105');
}
// A copy cannot ascend, so no ascension card is lost when it reverts.
{
  const d=game(cards,'Umbral',()=>.5);d.start();d.end();d.end();
  const [me]=d.s.players;
  me.board[0]=unit(understudy);me.board[1]=unit(card('001'),{hp:0});me.board[2]=unit(card('017'));
  assert.ok(d.attack(2,-1));
  assert.equal(me.board[0].card.id,'FN-001');
  me.hand=[card('002')];me.moon=9;
  assert.ok(!d.options(0).some(o=>o.kind==='ascend'&&o.slot===0),'no ascension while copied');
  d.end();assert.equal(me.board[0].card.id,'FN-105');assert.ok(me.hand.some(c=>c.id==='FN-002'));
}
// A role taken from an end-of-turn death still ends with that turn.
{
  const d=game(cards,'Stormhowl',()=>0,null,'Bloodmoon');d.start();
  const [drummerSide,understudySide]=d.s.players;
  drummerSide.board[0]=unit(card('072'));
  understudySide.board[0]=unit(understudy);understudySide.board[1]=unit(card('017'));understudySide.board[0].stalk=true;
  d.end();
  assert.equal(understudySide.board[1],null,'Rain Drummer killed the 1-Health ally');
  assert.equal(understudySide.board[0].card.id,'FN-105','the role ended with the turn');
  assert.equal(understudySide.board[0].mirror,undefined);
}
assert.ok(!starter(cards,'Bloodmoon').some(c=>c.id==='FN-105'));
console.log('Understudy role copies, damage carry-over, revert, lethal roles, Anchor Chain and multiplayer passed');
