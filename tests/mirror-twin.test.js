import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,starter,validateDeck,domains,supported} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
assert.ok(supported(card('106')));

// Free starters stay unchanged; Mirror Twin is a Deck Forge choice for any domain.
for(const domain of domains){
  const deck=starter(cards,domain).map(c=>c.id);
  assert.ok(!deck.includes('FN-106'));
  const moonless=deck.findIndex(id=>card(id.slice(3)).domain==='Moonless');
  const swap=[...deck];swap[moonless>=0?moonless:0]='FN-106';
  validateDeck(cards,domain,swap);
}

// The server lists only visible enemy monsters and resolves the chosen copy.
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Umbral'}),b=rooms.join(a.room,{domain:'Bloodmoon'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
act(a,'start',{mulligan:[]});
const duel=rooms.rooms.get(a.room).duel;
const [p,e]=duel.s.players;
const unit=(id,extra={})=>({card:card(id),id:900+Number(id),atk:card(id).attack,hp:card(id).health,armour:0,ready:false,attacked:false,born:0,stalk:false,...extra});
const frenzied=card('019');assert.ok(frenzied.keywords.includes('Frenzy'));
const hidden=cards.find(c=>c.type==='Monster'&&c.keywords.includes('Stalk'));
e.board[0]=unit(frenzied.id.slice(3));
e.board[2]=unit(hidden.id.slice(3),{stalk:true});
e.board[3]={...unit('017'),hp:1};
p.hand=[card('106')];p.moon=9;
const choices=state(a).actions.plays[0].filter(o=>o.kind==='summon');
assert.deepEqual(choices.map(o=>o.target),[0,3]);
assert.match(choices[0].label,new RegExp('Copy '+frenzied.name));
assert.throws(()=>act(a,'play',{hand:0,choice:99}));
act(a,'play',{hand:0,choice:0});
const twin=p.board.find(Boolean);
assert.equal(twin.card.id,frenzied.id);
assert.equal(twin.mirror.id,'FN-106');
assert.equal(twin.atk,frenzied.attack);
assert.equal(twin.hp,frenzied.health);
assert.ok(twin.ready,'a copied Frenzy monster can strike at once');
assert.equal(state(b).players[1].board.find(Boolean).card.id,frenzied.id);
assert.equal(e.board[3].hp,1,'damage on the model is not copied');

// Damage taken while copied carries over when it reverts.
twin.hp-=2;
act(a,'end');
assert.equal(twin.card.id,'FN-106');
assert.equal(twin.mirror,undefined);
assert.equal(twin.atk,card('106').attack);
assert.equal(twin.hp,card('106').health-2);

// No visible enemy: summon as itself.
{
  const d=game(cards,'Umbral',()=>.5);d.start();
  const [me]=d.s.players;me.moon=9;me.hand=[card('106')];
  assert.deepEqual(d.options(0).map(o=>o.label),['Summon · No enemy to copy']);
  assert.ok(d.play(0));
  assert.equal(me.board[0].card.id,'FN-106');
  assert.equal(me.board[0].mirror,undefined);
}

// Bounced or killed while copied, the real card goes to hand or Mulch.
function copied(){
  const d=game(cards,'Abyssal',()=>.5);d.start();
  const [me,foe]=d.s.players;foe.board[0]=unit('017');me.moon=9;me.hand=[card('106')];
  assert.ok(d.play(0,0));
  return {d,me,foe,twin:me.board[0]};
}
{
  const {d,me,twin}=copied();
  me.hand=[card('050')];me.moon=9;
  assert.equal(twin.card.id,'FN-017');
  const back=d.options(0).findIndex(o=>o.side===0&&o.target===0);
  assert.ok(back>=0,'Deepcaller sees the copied cost');
  assert.ok(d.play(0,back));
  assert.equal(me.board[0],null);
  assert.ok(me.hand.some(c=>c.id==='FN-106'));
}
{
  const {d,me,twin}=copied();
  twin.hp=0;d.end();
  assert.equal(me.board[0],null);
  assert.equal(me.discard.at(-1).id,'FN-106');
}
// A copy that ends the turn with more damage than Mirror Twin's health dies on reverting.
{
  const {d,me,twin}=copied();
  twin.card={...twin.card,health:20};twin.hp=20-card('106').health;
  d.end();
  assert.equal(me.board[0],null);
  assert.equal(me.discard.at(-1).id,'FN-106');
}
console.log('Mirror Twin targeting, Frenzy copy, end-of-turn revert, damage carry-over, bounce and death passed');
