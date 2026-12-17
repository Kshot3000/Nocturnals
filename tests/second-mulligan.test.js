import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Umbral'}),b=rooms.join(a.room,{domain:'Bloodmoon'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
assert.equal(state(b).canMulligan,false,'not before the duel begins');
assert.throws(()=>act(b,'mulligan',{mulligan:[0]}));
act(a,'start',{mulligan:[]});
const duel=rooms.rooms.get(a.room).duel,[,second]=duel.s.players;
assert.equal(state(b).canMulligan,true);assert.equal(state(a).canMulligan,false);
assert.throws(()=>act(a,'mulligan',{mulligan:[0]}),'seat 0 has no second mulligan');
assert.throws(()=>act(b,'mulligan',{mulligan:[0,1,2,3,4]}),'no more indexes than cards in hand');
assert.throws(()=>act(b,'mulligan',{mulligan:[99]}));
const before=[...second.hand],deck=second.deck.length;
act(b,'mulligan',{mulligan:[0,2]});
assert.equal(second.hand.length,before.length);
assert.equal(second.deck.length,deck);
assert.ok(second.hand.includes(before[1]));assert.ok(!state(a).hand.some(c=>c===before[0]));assert.equal(state(a).players[1].handCount,before.length);
assert.equal(state(b).canMulligan,false);
assert.throws(()=>act(b,'mulligan',{mulligan:[]}),'only once');
// Unused by the time its first turn begins, the chance is gone.
{
  const r=new MatchRooms(cards);
  const x=r.create({domain:'Umbral'}),y=r.join(x.room,{domain:'Bloodmoon'});
  const st=z=>r.state(z.room,z.token),go=(z,type,args={})=>r.act(z.room,z.token,{revision:st(z).revision,type,...args});
  go(x,'start',{mulligan:[]});go(x,'end');
  assert.equal(st(y).canMulligan,false);
  assert.throws(()=>go(y,'mulligan',{mulligan:[0]}));
}
// SPEC-1 §2: "shuffle any number back and redraw that many". The second
// player may replace all four opening cards; the first player all three.
{
  const r=new MatchRooms(cards);
  const x=r.create({domain:'Umbral'}),y=r.join(x.room,{domain:'Bloodmoon'});
  const st=z=>r.state(z.room,z.token),go=(z,type,args={})=>r.act(z.room,z.token,{revision:st(z).revision,type,...args});
  const d=r.rooms.get(x.room).duel,[first,second]=d.s.players;
  // Replacements come off the top of the deck before the old cards go back.
  assert.equal(first.hand.length,3);const top3=first.deck.slice(-3).reverse();
  go(x,'start',{mulligan:[0,1,2]});
  assert.equal(first.hand.length,4,'three replaced plus the turn draw');
  assert.deepEqual(first.hand.slice(0,3),top3,'all three opening cards were replaced');
  assert.equal(second.hand.length,4);const top4=second.deck.slice(-4).reverse(),deckSize=second.deck.length;
  go(y,'mulligan',{mulligan:[3,2,1,0]});
  assert.equal(second.hand.length,4);assert.equal(second.deck.length,deckSize,'the old four were shuffled back');
  assert.deepEqual(second.hand,top4,'all four opening cards were replaced');
  assert.match(d.s.log.at(-1),/replaces 4 opening cards/);
}
// Duplicate and out-of-range indexes never replace a card twice.
{const d=game(cards,'Umbral',()=>.5);d.start([]);const p=d.s.players[1],deck=p.deck.length;assert.ok(d.mulligan([1,1,1,9,-1]));assert.equal(p.hand.length,4);assert.equal(p.deck.length,deck);assert.match(d.s.log.at(-1),/replaces 1 opening card\./);}
// The online client must not re-impose the old three-card cap: the second
// player opens with four and SPEC-1 section 2 allows replacing all of them.
{const client=readFileSync(new URL('../online.js',import.meta.url),'utf8');assert.match(client,/Select any number of cards to replace/);assert.doesNotMatch(client,/swaps\.size\s*(?:<|>=)\s*3/);}
// Local duels keep the old flow.
{const d=game(cards,'Umbral',()=>.5);assert.ok(d.start([0]));assert.equal(d.s.phase,'duel');assert.equal(d.mulligan([0]),true);assert.equal(d.mulligan([0]),false);}
console.log('Second-player off-turn mulligan: availability window, limits, once only, privacy and local flow passed');
