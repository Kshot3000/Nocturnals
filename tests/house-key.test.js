import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,starter,supported,validateDeck} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
assert.ok(supported(card('116')));
const deck=starter(cards,'Abyssal').map(c=>c.id);
assert.ok(!deck.includes('FN-116'));
deck[deck.length-1]='FN-116';validateDeck(cards,'Abyssal',deck);

const spawn=card('049'),stalker=card('050');
assert.equal(spawn.form,'Spawn');assert.notEqual(stalker.form,'Spawn');

// Authoritative multiplayer: the server lists Key uses and resolves them.
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Abyssal'}),b=rooms.join(a.room,{domain:'Umbral'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
act(a,'start',{mulligan:[]});
const [p,e]=rooms.rooms.get(a.room).duel.s.players;
assert.deepEqual(state(a).actions.relicUses,[]);
p.hand=[card('116'),spawn,stalker];p.moon=9;
act(a,'play',{hand:0,choice:0});
act(a,'play',{hand:0,choice:0});
p.board[1]={...p.board[0],id:77,card:stalker};
p.board[0].stalk=true;
const uses=state(a).actions.relicUses;
assert.deepEqual(uses.map(o=>o.slot),[0],'only Spawns, hidden allies included');
assert.match(uses[0].label,/Return Drownling|Return .* slot 1/);
assert.equal(state(b).actions,null);
assert.throws(()=>act(b,'relic',{choice:0}));
assert.throws(()=>act(a,'relic',{choice:5}));
const moon=p.moon;
act(a,'relic',{choice:0});
assert.equal(p.board[0],null);
assert.equal(p.hand.at(-1).id,spawn.id);
assert.equal(p.moon,moon,'activation is free');
assert.equal(p.relics[0].durability,2);
assert.deepEqual(state(a).actions.relicUses,[],'once per turn');
act(a,'end');act(b,'end');
p.hand=[spawn];p.moon=9;act(a,'play',{hand:0,choice:0});
assert.equal(state(a).actions.relicUses.length,1,'ready again next turn');

function setup(){
  const d=game(cards,'Abyssal',()=>.5);d.start();
  const [me]=d.s.players;me.moon=9;me.hand=[card('116'),spawn];
  assert.ok(d.play(0));assert.ok(d.play(0));
  return {d,me};
}
// A token dissolves instead of returning.
{
  const {d,me}=setup();me.board[0].token=true;me.hand=[];
  assert.ok(d.useRelic(0));
  assert.equal(me.board[0],null);assert.deepEqual(me.hand,[]);
}
// A locked Key cannot be used; the last durability breaks it.
{
  const {d,me}=setup();
  me.relics[0].locked=1;assert.deepEqual(d.relicActions(),[]);assert.equal(d.useRelic(0),false);
  me.relics[0].locked=0;me.relics[0].durability=1;
  assert.ok(d.useRelic(0));
  assert.equal(me.relics.length,0);
  assert.equal(me.discard.at(-1).id,'FN-116');
}
// Two Keys give two uses in one turn.
{
  const {d,me}=setup();
  me.hand=[card('116'),spawn];assert.ok(d.play(0));assert.ok(d.play(0));
  assert.equal(d.relicActions().length,4);
  assert.ok(d.useRelic(0));
  assert.deepEqual(d.relicActions().map(o=>o.relic),[1]);
  assert.ok(d.useRelic(0));
  assert.deepEqual(d.relicActions(),[]);
}
console.log('House Key Spawn returns, once per turn per Key, durability, locks, tokens and multiplayer passed');

// The practice AI (seat 1) uses the Key to save a wounded Spawn the enemy can kill.
{
  const fresh=()=>{
    const d=game(cards,'Abyssal',()=>.5);d.start();
    const [human,bot]=d.s.players;
    d.end();
    bot.hand=[card('116'),spawn];bot.moon=9;
    assert.ok(d.play(0));assert.ok(d.play(0));
    const m=bot.board.find(Boolean);m.ready=false;bot.hand=[];bot.moon=0;
    human.board[0]={card:stalker,id:900,hp:stalker.health,atk:stalker.attack,ready:true,attacked:false,born:0,stalk:false,token:false,armour:0};
    return {d,human,bot,m};
  };
  // Wounded and in reach: returned to hand, Key spends durability.
  {
    const {d,bot,m}=fresh();m.hp=1;
    d.ai();
    assert.ok(!bot.board.includes(m),'rescued');
    assert.equal(bot.hand.at(-1).id,spawn.id);
    assert.equal(bot.relics[0].durability,2);
  }
  // Healthy: stays on the board.
  {
    const {d,bot,m}=fresh();
    d.ai();
    assert.ok(bot.board.includes(m));assert.equal(bot.relics[0].durability,3);
  }
  // Wounded but out of reach (enemy board empty): stays.
  {
    const {d,human,bot,m}=fresh();m.hp=1;human.board[0]=null;
    d.ai();
    assert.ok(bot.board.includes(m));
  }
  // A wounded token would dissolve, so it is never chosen.
  {
    const {d,bot,m}=fresh();m.hp=1;m.token=true;
    d.ai();
    assert.ok(bot.board.includes(m));
  }
}
console.log('Practice AI House Key rescue passed');

// The rescue judges next turn's board, not this turn's numbers.
{
  const unit=(c,id)=>({card:c,id,hp:c.health,atk:c.attack,ready:false,attacked:true,born:0,stalk:false,token:false,armour:0});
  const scene=(sp,enemy)=>{
    const d=game(cards,'Abyssal',()=>.5);d.start();
    const [human,bot]=d.s.players;d.end();
    bot.hand=[card('116')];bot.moon=9;assert.ok(d.play(0));
    bot.board[0]=unit(sp,800);bot.hand=[];bot.moon=0;
    human.board[0]={...unit(enemy,900),ready:true,attacked:false};
    return {d,human,bot,m:bot.board[0]};
  };
  const kept=r=>{r.d.ai();assert.ok(r.bot.board.includes(r.m));assert.equal(r.bot.relics[0].durability,3);};
  const saved=r=>{r.d.ai();assert.ok(!r.bot.board.includes(r.m));assert.equal(r.bot.relics[0].durability,2);};
  let r=scene(spawn,stalker);r.m.hp=1;r.m.stalk=true;kept(r); // Stalk cannot be attacked
  r=scene(spawn,stalker);r.m.hp=1;r.human.attackLocked=true;kept(r); // locked enemy cannot attack
  r=scene(card('081'),spawn);r.m.hp=1;kept(r); // Rivetling's spent Armoured 1 refreshes
  r=scene(spawn,stalker);r.m.hp=1;r.bot.board[1]=unit(card('006'),801);kept(r); // behind a Guard
  r=scene(spawn,stalker);r.m.hp=1;r.bot.board[1]=unit(card('006'),801);
  r.human.relics=[{card:card('094'),durability:3,locked:0}];saved(r); // Master Key ignores Guard
  r=scene(spawn,stalker);r.m.bellBonus=1;r.m.hp=2;saved(r); // wounded against Bell maximum
  r=scene(card('004'),card('001'));r.m.hp=2;r.m.armour=1;r.m.extraArmour=1;saved(r); // Shadow element +1
  r=scene(card('004'),stalker);r.m.hp=2;r.bot.board[1]=unit(card('071'),801);saved(r); // Gale Hag ends with the turn
}
console.log('Practice AI House Key next-turn threat passed');
