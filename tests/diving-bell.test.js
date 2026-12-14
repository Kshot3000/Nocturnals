import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,starter,validateDeck} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=n=>cards[n-1];
const deck=starter(cards,'Abyssal').map(c=>c.id);
deck[0]='FN-062';
validateDeck(cards,'Abyssal',deck);

const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Abyssal'}),b=rooms.join(a.room,{domain:'Ironcrypt'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
act(a,'start',{mulligan:[]});
const [p,e]=rooms.rooms.get(a.room).duel.s.players;
function play(x,n,choice=0){
  const owner=x===a?p:e;
  owner.hand=[card(n)];
  owner.moon=9;
  act(x,'play',{hand:0,choice});
}
play(a,49);
play(a,62);
play(a,62);
play(a,49);
play(a,97);
assert.deepEqual(state(b).players[0].board.slice(0,3).map(m=>m.hp),[4,4,card(97).health]);
assert.equal(card(49).health,2);
p.board[0].hp=1;
p.board[1].hp=3;
act(a,'end');
play(b,86);
assert.equal(state(a).players[0].board[0],null);
assert.equal(p.discard.at(-1).id,'FN-049');
assert.equal(p.board[1].hp,2);
assert.equal(p.board[1].bellBonus,1);
act(b,'end');
act(a,'end');
assert.equal(p.relics[0].locked,1);
act(b,'end');
act(a,'end');
assert.equal(p.relics[0].locked,0);
assert.equal(p.board[1].hp,3);
play(b,93);
assert.equal(p.relics.length,1);
assert.equal(p.board[1].hp,2);
play(b,93);
assert.equal(p.board[1].hp,1);
assert.equal(p.board[1].bellBonus,0);

// Wounds, healing limits, ascension and return to hand.
const d=game(cards,'Abyssal',()=>0.5);
d.start();
const owner=d.s.players[0];
function use(n,kind){
  owner.hand=[card(n)];
  owner.moon=9;
  const choice=d.options(0).findIndex(o=>!kind||o.kind===kind);
  assert.ok(d.play(0,choice));
}
use(62);use(49);
const unit=owner.board[0];
unit.hp--;
owner.hand=[card(27)];
owner.moon=9;
assert.equal(d.options(0).length,1);
d.end();d.end();
use(50,'ascend');
assert.equal(unit.hp,4);
use(92);
assert.equal(unit.hp,5);
owner.hand=[card(27)];
assert.equal(d.options(0).length,0);
use(59);
assert.equal(owner.hand[0].health,4);
assert.equal(owner.hand[0].bellBonus,undefined);
use(50);
assert.equal(owner.board[0].hp,5);
console.log('Diving Bell stacking, lock expiry, lethal loss, healing, evolution and multiplayer passed');
