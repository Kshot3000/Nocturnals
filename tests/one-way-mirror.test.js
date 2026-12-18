import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,supported} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
assert.ok(supported(card('015')));
const rite=card('113');assert.equal(rite.type,'Rite');

// Online: only the Mirror's owner sees the caster's remaining hand.
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Umbral'}),b=rooms.join(a.room,{domain:'Bloodmoon'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
act(a,'start',{mulligan:[]});
const [owner,caster]=rooms.rooms.get(a.room).duel.s.players;
owner.hand=[card('015')];owner.moon=9;
act(a,'play',{hand:0,choice:0});
act(a,'end');
caster.hand=[rite,rite,card('017')];caster.moon=9;
const cast=()=>act(b,'play',{hand:0,choice:state(b).actions.plays[0].findIndex(o=>o.kind==='rite')});
cast();
assert.deepEqual(state(a).peek.cards,[rite.name,card('017').name]);
assert.equal(state(b).peek,null,'the caster learns nothing');
assert.ok(!JSON.stringify(state(b)).includes('Mirror saw'));
assert.ok(!rooms.rooms.get(a.room).duel.s.log.at(-2)?.includes(card('017').name),'chronicle stays silent');
assert.equal(owner.relics[0].durability,2);
cast();
assert.deepEqual(state(a).peek.cards,[rite.name,card('017').name],'once per turn');
assert.equal(owner.relics[0].durability,2);

// The glimpse lasts until the end of the owner's next turn.
act(b,'end');assert.ok(state(a).peek);act(a,'end');assert.equal(state(a).peek,null);

function setup(){
  const d=game(cards,'Umbral',()=>.5);d.start();
  const [me,foe]=d.s.players;me.relics.push({card:card('015'),durability:3,locked:0});d.end();
  return {d,me,foe};
}
// Locked Mirrors stay dark; Nightmares and own Rites do not count.
{
  const {d,me,foe}=setup();
  me.relics[0].locked=1;foe.hand=[rite,card('017')];foe.moon=9;
  assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='rite')));
  assert.equal(me.peek,undefined);
}
{
  const {d,me,foe}=setup();
  const nightmare=cards.find(c=>c.type==='Nightmare'&&supported(c)&&c.domain==='Moonless');
  foe.hand=[nightmare,card('017')];foe.moon=9;
  const i=d.options(0).findIndex(o=>o.kind==='nightmare');
  if(i>=0){assert.ok(d.play(0,i));d.settle();assert.equal(me.peek,undefined);}
  d.end();me.hand=[rite];me.moon=9;
  assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='rite')));
  assert.equal(me.peek,undefined);
}
console.log('One-Way Mirror private reveal, once per turn, locks, Nightmares and own Rites passed');
