import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,supported} from '../engine.js';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
const crown=card('079');assert.ok(supported(crown));
const pinger=card('068');assert.match(pinger.text,/random/i);
const unit=(c,extra={})=>({card:c,id:Math.floor(Math.random()*1e9),atk:c.attack,hp:c.health,armour:0,ready:true,attacked:false,born:0,stalk:false,...extra});

// Rolls are fed in order; each test sets them for the ping after setup.
function setup(rolls){
  const queue=[];const d=game(cards,'Stormhowl',()=>queue.length?queue.shift():.5);d.start();
  const [me,foe]=d.s.players;me.relics.push({card:crown,durability:3,locked:0});
  foe.board[0]=unit(card('019'));foe.board[1]=unit(card('017'));
  me.hand=[pinger];me.moon=9;queue.push(...rolls);
  return {d,me,foe};
}
// A non-lethal first roll is re-rolled once and the new result stands.
{
  const {d,me,foe}=setup([0,.9]);
  assert.ok(d.play(0));
  assert.equal(foe.board[0].hp,card('019').health,'the big monster was spared');
  assert.equal(foe.board[1],null,'the re-roll found the small one');
  assert.equal(me.relics[0].durability,2);
  assert.ok(d.s.log.some(l=>l.includes('Weathervane Crown turns')));
}
// A lethal first roll is kept.
{
  const {d,me,foe}=setup([.9]);
  assert.ok(d.play(0));
  assert.equal(foe.board[1],null);assert.equal(me.relics[0].durability,3);
}
// Only once per turn; locked or lone targets do not re-roll.
{
  const {d,me,foe}=setup([0,0,0,0]);
  assert.ok(d.play(0));
  me.hand=[pinger];me.board.fill(null);
  assert.ok(d.play(0));
  assert.equal(foe.board[0].hp,card('019').health-2,'second hit is not re-rolled');
  assert.equal(me.relics[0].durability,2);
}
{
  const {d,me,foe}=setup([0,.9]);me.relics[0].locked=1;
  assert.ok(d.play(0));
  assert.equal(foe.board[0].hp,card('019').health-1);
}
{
  const {d,me,foe}=setup([0,.9]);foe.board[1]=null;
  assert.ok(d.play(0));
  assert.equal(foe.board[0].hp,card('019').health-1);assert.equal(me.relics[0].durability,3);
}
console.log('Weathervane Crown non-lethal re-roll, kept lethal rolls, once per turn, locks and single targets passed');
