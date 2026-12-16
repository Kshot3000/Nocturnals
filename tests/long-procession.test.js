import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,starter,validateDeck,supported,domains,relicDurability} from '../engine.js';
import {effectText} from '../effects.js';
import {MatchRooms} from '../server/matches.mjs';

const load=set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards;
const wave=load('long-procession');
const all=[...load('first-night'),...load('awakening'),...load('witching-hour'),...wave,...load('lantern-fair'),...load('before-dawn')];
const byName=new Map(all.map(c=>[c.name,c]));
// Reference monsters get pinned test stats, so First Night balance changes
// don't move these effect checks.
const pinned={'Alley Wraith':[2,2],'Mulch Golem':[4,6],'Murkling':[1,1],'Curtain Creeper':[4,3]};
const cache=new Map();
const card=name=>{
  const c=byName.get(name);assert.ok(c,name);
  if(!pinned[name])return c;
  if(!cache.has(name))cache.set(name,{...c,attack:pinned[name][0],health:pinned[name][1]});
  return cache.get(name);
};

assert.equal(wave.length,120);
assert.equal(all.length,600);
assert.equal(all.filter(supported).length,all.filter(c=>/^(FN|AW)-/.test(c.id)).filter(supported).length+444);
assert.ok(wave.every(supported));
for(const c of wave)if(c.effect)assert.ok(c.text.endsWith(effectText(c)),c.name);

// Free starters stay First Night only.
for(const domain of domains)
  assert.deepEqual(starter(all,domain).map(c=>c.id),starter(all.filter(c=>!/^(WH|LP)-/.test(c.id)),domain).map(c=>c.id));

const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const unit=(c,extra={})=>({card:c,id:900+Math.floor(Math.random()*1e6),hp:c.health,atk:c.attack,armour:0,ready:false,born:0,...extra});
// A fresh duel on turn 1 with an empty board and a known hand for seat 0.
function table(domain='Umbral',seed=3){
  const d=game(all,domain,seeded(seed));d.start();
  const [p,e]=d.s.players;p.board.fill(null);e.board.fill(null);p.moon=9;e.relics=[];p.relics=[];
  return {d,p,e};
}
const playFirst=(d,pred=()=>true)=>{const i=d.options(0).findIndex(pred);assert.ok(i>=0,'option exists');assert.ok(d.play(0,i));};

// Damage, sweep and destroy respect armour and death rules.
{
  const {d,p,e}=table();const foe=card('Alley Wraith');
  e.board[0]=unit(foe);p.hand=[card('Funeral Pyre')];
  assert.deepEqual(d.options(0).map(o=>o.side),[1]);
  playFirst(d);assert.equal(e.board[0],null);assert.ok(e.discard.includes(foe));
}
{
  const {d,e,p}=table();e.board[0]=unit(card('Alley Wraith'));e.board[1]=unit(card('Mulch Golem'),{armour:1});
  p.board[0]=unit(card('Murkling'));const hp=e.hp;
  p.hand=[card('High Water')];playFirst(d);
  assert.equal(e.board[0],null);assert.equal(e.board[1].hp,5);assert.ok(p.board[0],'enemy-only sweep spares friends');
  assert.equal(e.hp,hp);assert.ok(p.nightmareUsed);
}
{
  const {d,e,p}=table();e.board[0]=unit(card('Alley Wraith'));p.board[0]=unit(card('Mulch Golem'));
  p.hand=[card('The Field Turns Over')];playFirst(d);
  assert.equal(e.board[0],null);assert.equal(p.board[0].hp,4);
}
{
  const {d,e,p}=table();e.board[0]=unit(card('Alley Wraith'));e.board[1]=unit(card('Curtain Creeper'));
  p.hand=[card('Snuff the Candle')];
  assert.equal(d.options(0).length,1,'only cost 2 or less');playFirst(d);assert.equal(e.board[0],null);assert.ok(e.board[1]);
}
// Stalk hides enemies from targeted effects.
{
  const {d,e,p}=table();e.board[0]=unit(card('Murkling'),{stalk:true});p.hand=[card('Throw a Stone')];
  assert.equal(d.options(0).length,0);
}
// Damage to the Nightcaller, drain, heal and draw.
{
  const {d,e,p}=table('Stormhowl');const hp=e.hp;p.hand=[card('Call the Bolt')];
  playFirst(d,o=>o.target===-1);assert.equal(e.hp,hp-2);
}
{
  const {d,e,p}=table('Bloodmoon');p.hp=20;const hp=e.hp;p.hand=[card('Toast to the Dead')];
  playFirst(d);assert.equal(e.hp,hp-2);assert.equal(p.hp,22);
}
{
  const {d,p}=table();const hp=p.hp,size=p.deck.length;p.hand=[card('Read the Eulogy')];
  playFirst(d);assert.equal(p.hand.length,2);assert.equal(p.deck.length,size-2);assert.equal(p.hp,hp-2);
}
// Drain restores its printed amount even when a shield absorbs the damage.
{
  const {d,e,p}=table('Bloodmoon');p.hp=20;e.shield=3;const hp=e.hp;p.hand=[card('Toast to the Dead')];
  playFirst(d);assert.equal(e.hp,hp);assert.equal(e.shield,1);assert.equal(p.hp,22);
}
// A smaller armour Rite never downgrades a bigger one.
{
  const {d,p}=table('Ironcrypt');p.board[0]=unit(card('Alley Wraith'));p.hand=[card('Plate the Dead'),card('Bolted Shut')];
  playFirst(d);playFirst(d);assert.equal(p.board[0].armour,3);
  d.end();assert.equal(p.board[0].armour,3,'still Armoured 3 on the enemy turn');
  d.end();assert.equal(p.board[0].armour,0,'expires at your next turn');
}
// Bounce returns to the owner's hand; raise takes from the Mulch.
{
  const {d,e,p}=table('Abyssal');const foe=card('Alley Wraith');e.board[0]=unit(foe);p.hand=[card('Low Tide')];
  playFirst(d);assert.equal(e.board[0],null);assert.ok(e.hand.includes(foe));
}
{
  const {d,p}=table('Gravebloom');const fallen=card('Mulch Golem');p.discard=[fallen];p.hand=[card('What the Earth Returns')];
  playFirst(d);assert.ok(p.hand.includes(fallen));assert.ok(!p.discard.includes(fallen));
}
// Buffs last this turn only; armour and Stalk last until your next turn.
{
  const {d,p}=table('Bloodmoon');p.board[0]=unit(card('Alley Wraith'),{ready:true});p.board[1]=unit(card('Murkling'));
  p.hand=[card('Bite the Lip'),card('Red Hymn')];playFirst(d);
  assert.equal(p.board[0].atk,5);
  const i=d.options(0).findIndex(()=>true);assert.ok(d.play(0,i));
  assert.equal(p.board[0].atk,6);assert.equal(p.board[1].atk,2);
  d.end();assert.equal(p.board[0].atk,2);assert.equal(p.board[1].atk,1);
}
{
  const {d,p}=table('Ironcrypt');p.board[0]=unit(card('Alley Wraith'));p.hand=[card('Plate the Dead')];
  playFirst(d);assert.equal(p.board[0].armour,3);
}
{
  const {d,p}=table();p.board[0]=unit(card('Alley Wraith'));p.hand=[card('Hood Up')];
  playFirst(d);assert.ok(p.board[0].stalk);assert.equal(p.board[0].stalkUntil,p.turn+1);
}
{
  const {d,p}=table('Ironcrypt');p.board[0]=unit(card('Mulch Golem'),{hp:1});p.hand=[card('Forge Prayer')];
  playFirst(d);assert.equal(p.board[0].hp,6);
}
// Summon effects fire on a fresh summon, not on ascension.
{
  const {d,p}=table();const size=p.deck.length;p.hand=[card('Rumour Moth')];
  playFirst(d,o=>o.kind==='summon');assert.equal(p.deck.length,size-1);assert.equal(p.hand.length,1);
}
{
  const {d,e,p}=table('Stormhowl');e.board[0]=unit(card('Alley Wraith'));p.hand=[card('Lightning Psalmist')];
  playFirst(d,o=>o.kind==='summon');assert.equal(e.board[0],null);
}
{
  const {d,e,p}=table('Stormhowl');const hp=e.hp;p.hand=[card('Lancet Bat')];
  playFirst(d,o=>o.kind==='summon');assert.equal(e.hp,hp-1);
}
// Relics fire at the start of their owner's turn and spend durability.
{
  const {d,e,p}=table('Stormhowl');p.hand=[card('Lightning Censer')];playFirst(d);
  const censer=p.relics[0];assert.equal(censer.durability,relicDurability);
  e.board[0]=unit(card('Mulch Golem'));
  d.end();d.end();
  assert.equal(e.board[0].hp,4);assert.equal(censer.durability,relicDurability-1);
  for(let i=0;i<2;i++){d.end();d.end();}
  assert.equal(p.relics.length,0,'Relic breaks after three triggers');
}
// A Relic with nothing to affect keeps its durability.
{
  const {d,p}=table('Stormhowl');p.hand=[card('Lightning Censer'),card('Iron Lantern')];playFirst(d);p.moon=9;playFirst(d);
  p.hp=30;d.end();d.end();
  assert.deepEqual(p.relics.map(r=>r.durability),[relicDurability,relicDurability]);
}
{
  const {d,p}=table('Abyssal');p.hand=[card('Lighthouse Bell')];playFirst(d);p.hp=10;
  p.relics[0].locked=2;d.end();d.end();assert.equal(p.hp,10,'locked Relics do nothing');
}

// Monster ability triggers: death, start of turn, after attacking.
{
  // Death: spawn a token, which vanishes if returned to hand.
  const {d:d2,e:e2,p:p2}=table('Gravebloom');p2.board[0]=unit(card('Shovel Toad'));p2.board[0].hp=1;
  e2.board[0]=unit(card('Alley Wraith'),{ready:true});d2.s.active=1;d2.attack(0,0);
  const toad=p2.board.find(m=>m?.card.name==='Grave Toadlet');assert.ok(toad&&toad.token,'death spawns a token');
  p2.hand=[];e2.hand=[card('Low Tide')];e2.moon=9;
  const i=d2.options(0).findIndex(o=>o.target===p2.board.indexOf(toad));assert.ok(d2.play(0,i));
  assert.ok(!p2.hand.length&&!p2.board.includes(toad),'token dissolves when returned');
}
{
  // Death abilities that kill cause another cleanup pass.
  const {d,e,p}=table('Stormhowl');p.board[0]=unit(card('Rocket Hound'),{hp:1});e.board[0]=unit(card('Alley Wraith'),{hp:2,ready:true});e.board[1]=unit(card('Murkling'),{hp:2});
  d.s.active=1;d.attack(0,0);
  assert.ok(p.board.every(m=>!m||m.hp>0)&&e.board.every(m=>!m||m.hp>0),'no dead units linger');
}
{
  // Start of turn: grow and fortify fire for the active player only.
  const {d,p}=table('Bloodmoon');p.board[0]=unit(card('The Bloodied Champion'));p.board[1]=unit(card('Alley Wraith'));
  const atk=p.board[0].atk;d.end();assert.equal(p.board[0].atk,atk,'not on the enemy turn');d.end();assert.equal(p.board[0].atk,atk+1);
  const {d:d2,p:p2}=table('Ironcrypt');p2.board[0]=unit(card('The Grand Automaton'));p2.board[1]=unit(card('Alley Wraith'));
  d2.end();d2.end();assert.equal(p2.board[1].armour,1);
}
{
  // After attacking: shock, weaken.
  const {d,e,p}=table('Stormhowl');p.board[0]=unit(card('Tightrope Hawk'),{ready:true});const hp=e.hp;
  d.attack(0,-1);assert.equal(e.hp,hp-p.board[0].atk-1);
  const {d:d2,e:e2,p:p2}=table('Abyssal');p2.board[0]=unit(card('Dunk-Tank Siren'),{ready:true});e2.board[0]=unit(card('Mulch Golem'));e2.board[0].hp=20;
  d2.attack(0,0);assert.equal(e2.board[0].atk,3);
}
{
  // A strike ability never targets the monster the attack just killed:
  // the corpse is still on the board until cleanup, so the ping must
  // land on the only living enemy.
  const {d,e,p}=table('Stormhowl');p.board[0]=unit(card('Storm Ringmaster'),{ready:true,hp:10});
  e.board[0]=unit(card('Murkling'),{hp:1,atk:0});e.board[1]=unit(card('Mulch Golem'),{hp:6,atk:0});
  d.attack(0,0);assert.equal(e.board[0],null);assert.equal(e.board[1].hp,5,'ping hits the living enemy, not the corpse');
}
{
  // Summon: reveal strips Stalk, weaken lowers attack.
  const {d,e,p}=table('Gravebloom');e.board[0]=unit(card('Murkling'),{stalk:true});p.hand=[card('Scarecrow Sentry')];
  playFirst(d,o=>o.kind==='summon');assert.equal(e.board[0].stalk,false);
}

// Every card can be played from hand in a supportive position.
for(const c of wave){
  const {d,e,p}=table(c.domain==='Moonless'?'Umbral':c.domain,7);
  p.board[0]=unit(card('Mulch Golem'),{hp:2});e.board[0]=unit(card('Alley Wraith'));p.discard=[card('Murkling')];
  p.hand=[c];assert.ok(d.options(0).length,c.name+' has options');
  const i=d.options(0).findIndex(o=>o.kind!=='ascend');assert.ok(d.play(0,i),c.name+' resolves');
  assert.ok(!p.hand.includes(c)||c.effect?.do==='raise',c.name+' left the hand');
}

// Every new line ascends on the same unit.
const lines=new Map();for(const c of wave)if(c.line)lines.set(c.line,[...(lines.get(c.line)||[]),c]);
assert.equal(lines.size,6);
for(const [,members] of lines){
  const form=f=>members.find(c=>c.form===f);
  const {d,p}=table(members[0].domain);p.hand=[form('Spawn')];playFirst(d,o=>o.kind==='summon');
  const u=p.board.find(Boolean),id=u.id;
  for(const next of ['Stalker','Dreadform']){u.born=0;p.turn=6;p.moon=9;p.hand=[form(next)];playFirst(d,o=>o.kind==='ascend');}
  assert.equal(u.id,id);assert.equal(u.card.id,form('Dreadform').id);
}

// Legal decks per god from the new wave (Nightmares use two slots).
function waveDeck(domain){
  const ids=[];let weight=0;
  for(const c of wave.filter(c=>c.domain===domain||c.domain==='Moonless'))
    for(let i=0;i<c.maxCopies;i++){const w=c.type==='Nightmare'?2:1;if(weight+w>30)continue;ids.push(c.id);weight+=w;}
  return validateDeck(all,domain,ids).map(c=>c.id);
}
function pilot(d){
  const p=d.s.players[0];
  for(let n=0;n<20&&d.s.phase==='duel';n++){
    const plays=p.hand.flatMap((c,i)=>d.options(i).map((o,j)=>({i,j,o,c}))).sort((a,b)=>(b.o.kind==='ascend')-(a.o.kind==='ascend')||b.c.cost-a.c.cost);
    if(!plays.length)break;assert.ok(d.play(plays[0].i,plays[0].j));
  }
  for(let slot=0;slot<5&&d.s.phase==='duel';slot++){const t=d.targets(slot);if(t.length)d.attack(slot,t.includes(-1)?-1:t[0]);}
  if(d.s.phase==='duel')d.end();
}
function duel(seed,domain,deck,opponent,opponentDeck){
  const d=game(all,domain,seeded(seed),deck,opponent,opponentDeck);d.start();
  for(let turn=0;turn<150&&d.s.phase==='duel';turn++){
    if(d.s.active===0)pilot(d);else d.ai();
    for(const x of d.s.players)assert.ok(x.board.every(m=>!m||m.hp>0),'no dead units linger');
  }
  assert.equal(d.s.phase,'finished','duel reaches a result');
}
for(const domain of domains){
  const deck=waveDeck(domain);
  for(const opponent of domains){duel(domains.indexOf(opponent)+51,domain,deck,opponent,null);duel(domains.indexOf(opponent)+71,opponent,null,domain,deck);}
}

// The online rules server resolves a data-driven Rite with a target.
const rooms=new MatchRooms(all);
const host=rooms.create({domain:'Stormhowl',deck:waveDeck('Stormhowl')}),guest=rooms.join(host.room,{domain:'Gravebloom'});
const state=x=>rooms.state(x.room,x.token);
rooms.act(host.room,host.token,{revision:state(host).revision,type:'start',mulligan:[]});
const [hp,ep]=rooms.rooms.get(host.room).duel.s.players;
const before=ep.hp;hp.hand=[card('Call the Bolt')];hp.moon=9;
const choice=rooms.rooms.get(host.room).duel.options(0).findIndex(o=>o.target===-1);
rooms.act(host.room,host.token,{revision:state(host).revision,type:'play',hand:0,choice});
assert.equal(ep.hp,before-2);assert.ok(state(guest));

console.log('The Long Procession: 120 playable cards with data-driven effects, 6 lines, 72 duels against all six starters, online play passed');
