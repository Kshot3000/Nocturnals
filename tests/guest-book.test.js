import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,supported} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
assert.ok(supported(card('117')));
const book=()=>({card:card('117'),durability:3,locked:0});

// Online: the guest's first summon discards one random card, once per game.
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Umbral'}),b=rooms.join(a.room,{domain:'Bloodmoon'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
act(a,'start',{mulligan:[]});
const [host,guest]=rooms.rooms.get(a.room).duel.s.players;
host.hand=[card('117'),card('001')];host.moon=9;
act(a,'play',{hand:0,choice:0});
host.board[0]=null;
act(a,'play',{hand:0,choice:0});
assert.equal(guest.discard.length,0,'own summons do not sign');
act(a,'end');
guest.hand=[card('017'),card('017'),card('018')];guest.moon=9;
act(b,'play',{hand:0,choice:0});
assert.equal(guest.hand.length,1);
assert.equal(guest.discard.length,1);
assert.equal(host.relics[0].durability,2);
assert.equal(state(b).handCount??state(b).hand.length,1);
act(b,'play',{hand:0,choice:0});
assert.equal(guest.discard.length,1,'once per game');
assert.equal(host.relics[0].durability,2);

function setup(){
  const d=game(cards,'Umbral',()=>0);d.start();
  const [p,e]=d.s.players;p.relics.push(book());d.end();
  return {d,p,e};
}
// A locked Book, or an empty hand, does not use up the signature.
{
  const {d,p,e}=setup();
  p.relics[0].locked=1;e.hand=[card('017'),card('018')];e.moon=9;
  assert.ok(d.play(0));assert.equal(e.hand.length,1);
  p.relics[0].locked=0;e.hand=[card('017')];
  assert.ok(d.play(0));assert.equal(e.hand.length,0);assert.equal(e.signedGuestBook,undefined);
  e.hand=[card('017'),card('018')];
  assert.ok(d.play(0));assert.equal(e.hand.length,0);assert.equal(e.discard.at(-1).id,'FN-018');
}
// Tokens entering count too; the last durability breaks the Book.
{
  const {d,p,e}=setup();
  p.relics[0].durability=1;e.hand=[card('017')];
  e.board[0]={card:card('034'),id:9,atk:1,hp:0,armour:0,ready:true,attacked:false,born:0,stalk:false};
  d.end();
  assert.ok(e.board.some(m=>m?.token),'Last Scream token enters');
  assert.equal(e.discard.at(-1).id,'FN-017');assert.ok(e.signedGuestBook);
  assert.equal(p.relics.length,0);
  assert.equal(p.discard.at(-1).id,'FN-117');
}
console.log('Guest Book first-entry discard, once per game, locks, empty hands, tokens and durability passed');
