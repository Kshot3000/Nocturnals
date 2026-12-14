import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game, starter} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=n=>cards[n-1];
const deck=starter(cards,'Abyssal');
for(const n of [49,50,51]) assert.ok(deck.includes(card(n)));

// The server must generate the choices and resolve the selected slot.
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Abyssal'}),b=rooms.join(a.room,{domain:'Abyssal'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
const play=(x,choice=0)=>act(x,'play',{hand:0,choice});
act(a,'start',{mulligan:[]});
const [p,e]=rooms.rooms.get(a.room).duel.s.players;
p.hand=[card(49)];p.moon=9;play(a);
act(a,'end');
e.hand=[card(49),card(49),card(53)];e.moon=9;
play(b);play(b);play(b);
act(b,'end');
p.hand=[card(50)];p.moon=9;
p.board[0].stalk=true;
e.board[0].stalk=true;
const choices=state(a).actions.plays[0];
assert.deepEqual(choices.filter(o=>o.kind==='summon').map(o=>[o.side,o.target]),[[1,1],[0,0]]);
assert.match(choices[0].label,/enemy slot 2/);
assert.ok(choices.some(o=>o.kind==='ascend'));
assert.throws(()=>play(a,99));
assert.equal(p.moon,9);
play(a);
assert.equal(p.moon,9-choices[0].cost);
assert.equal(state(b).hand[0].id,'FN-049');
assert.equal(state(a).players[1].hand,undefined);
assert.equal(e.board[1],null);
assert.ok(e.board[0] && e.board[2]);
assert.equal(e.discard.length,0);
assert.equal(p.board[1].card.id,'FN-050');

function setup(){
  const d=game(cards,'Abyssal',()=>0.5);
  d.start();
  const owner=d.s.players[0];
  owner.moon=9;
  owner.hand=[card(49),card(50)];
  assert.ok(d.play(0));
  return {d,owner};
}
for(const token of [false,true]){
  const {d,owner}=setup();
  owner.board[0].token=token;
  assert.ok(d.play(0));
  assert.equal(owner.board[0],null);
  assert.deepEqual(owner.hand,token?[]:[card(49)]);
}
{
  const {d,owner}=setup();
  d.end();d.end();
  owner.moon=9;
  owner.board[1]={...owner.board[0],id:100};
  const id=owner.board[0].id;
  const ascend=()=>d.play(0,d.options(0).findIndex(o=>o.kind==='ascend'&&o.slot===0));
  assert.ok(ascend());
  assert.equal(owner.board[0].id,id);
  assert.ok(owner.board[1]);
  owner.hand=[card(51)];
  assert.equal(d.options(0).some(o=>o.kind==='ascend'),false);
  d.end();d.end();owner.moon=9;
  assert.ok(ascend());
  assert.equal(owner.board[0].card.id,'FN-051');
}
{
  const {d,owner}=setup();
  owner.board.fill(owner.board[0]);
  assert.deepEqual(d.options(0),[]);
  owner.board.fill(null);
  assert.ok(d.play(0));
  assert.equal(owner.board[0].card.id,'FN-050');
}
{
  const {d,owner}=setup();
  const two=cards.find(c=>c.type==='Monster' && c.cost===2);
  owner.board[0].card=two;
  assert.equal(d.options(0)[0].target,0);
  owner.board[0].card=card(50);
  assert.equal(d.options(0)[0].target,undefined);
}
console.log('Deepcaller targeting, cost cutoff, privacy, token removal and Saint Line ascension passed');
