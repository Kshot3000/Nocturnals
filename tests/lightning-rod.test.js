import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,supported} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
assert.ok(supported(card('078')));
const unit=(c,extra={})=>({card:c,id:Math.floor(Math.random()*1e9),atk:c.attack,hp:c.health,armour:0,ready:true,attacked:false,born:0,stalk:false,...extra});
const halo=card('078'),tank=card('019'),biter=card('018');

// Online: choose a bearer when equipping; the first hit each turn goes to it.
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Stormhowl'}),b=rooms.join(a.room,{domain:'Bloodmoon'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
act(a,'start',{mulligan:[]});
const [p,e]=rooms.rooms.get(a.room).duel.s.players;
p.hand=[halo];p.moon=9;
assert.deepEqual(state(a).actions.plays[0],[],'no bearer, no Halo');
p.board[1]=unit(tank);p.board[3]=unit(card('017'));
const options=state(a).actions.plays[0];
assert.deepEqual(options.map(o=>o.bearer),[1,3]);
assert.match(options[0].label,/Bearer/);
act(a,'play',{hand:0,choice:0});
assert.equal(p.relics[0].bearer,p.board[1].id);
act(a,'end');
e.board[0]=unit(biter);e.board[1]=unit(biter);
const hp=p.hp;
act(b,'attack',{slot:0,target:-1});
assert.equal(p.hp,hp,'first hit redirected');
assert.equal(p.board[1].hp,tank.health-biter.attack);
assert.equal(p.relics[0].durability,2);
act(b,'attack',{slot:1,target:-1});
assert.equal(p.hp,hp-biter.attack,'only the first damage each turn');
act(b,'end');

function setup(){
  const d=game(cards,'Stormhowl',()=>.5);d.start();
  const [me]=d.s.players;me.board[0]=unit(card('017'));me.moon=9;me.hand=[halo];
  assert.ok(d.play(0,0));
  return {d,me};
}
// A lethal redirect kills the bearer; with no bearer the Halo idles.
{
  const {d,me}=setup();
  const hp=me.hp;d.end();
  const [,foe]=d.s.players;foe.board[0]=unit(tank);
  assert.ok(d.attack(0,-1));
  assert.equal(me.board[0],null,'the bearer falls');
  assert.equal(me.hp,hp);
  foe.board[1]=unit(tank);d.end();d.end();
  assert.ok(d.attack(1,-1));
  assert.equal(me.hp,hp-tank.attack);
}
// Locked Halos do nothing; the last durability breaks the Halo.
{
  const {d,me}=setup();
  me.relics[0].locked=2;me.fatigue=0;me.deck=[];const hp=me.hp;
  d.end();d.end();
  assert.equal(me.hp,hp-1,'fatigue hits the Nightcaller');
  me.relics[0].locked=0;me.relics[0].durability=1;me.board[0]=unit(tank,{id:me.board[0]?.id??me.relics[0].bearer});
  d.end();d.end();
  assert.equal(me.hp,hp-1);
  assert.equal(me.board[0].hp,tank.health-2,'fatigue redirected');
  assert.equal(me.relics.length,0);
}
console.log('Lightning Rod Halo bearer choice, first-hit redirect, lethal bearer, fatigue, locks and durability passed');
