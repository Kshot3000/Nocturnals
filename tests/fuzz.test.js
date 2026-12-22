import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,domains,supported,validateDeck,deckWeight} from '../engine.js';

// Randomised legal-action fuzzing. Both seats pick random legal actions from the
// same option lists the UI and the match server use. After every action the
// engine must keep its structural invariants, and every duel must end.
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>load(set+'.json'));
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];

// Random legal deck: supported cards of the domain plus Moonless, copy limits kept, 30 slots.
function randomDeck(domain,rng){
 const pool=cards.filter(c=>supported(c)&&(c.domain===domain||c.domain==='Moonless'));
 const ids=[],counts={};let weight=0,guard=0;
 while(weight<30&&guard++<5000){
  const c=pick(rng,pool),w=c.type==='Nightmare'?2:1;
  if((counts[c.id]||0)>=c.maxCopies||weight+w>30)continue;
  counts[c.id]=(counts[c.id]||0)+1;weight+=w;ids.push(c.id);
 }
 assert.equal(deckWeight(validateDeck(cards,domain,ids)),30,'generated deck must be legal');
 return ids;
}

function check(d,where){
 const {s}=d;
 assert.ok(['mulligan','duel','finished'].includes(s.phase),where+': phase');
 for(const [i,p] of s.players.entries()){
  const tag=where+' seat '+i+' ('+p.domain+')';
  assert.equal(p.board.length,5,tag+': board length');
  assert.ok(Number.isFinite(p.hp)&&p.hp<=30,tag+': hp '+p.hp);
  // Moonlight refills to a maximum of 9; Shards, Heart of the Vault and borrowed Moonlight add temporary extra.
  assert.ok(p.max>=0&&p.max<=9,tag+': max moon '+p.max);
  assert.ok(Number.isInteger(p.moon)&&p.moon>=0&&p.moon<=14,tag+': moon '+p.moon);
  // SPEC-1 defines no hand-size cap, so only guard against runaway growth.
  assert.ok(p.hand.length<=40,tag+': hand size '+p.hand.length);
  for(const m of p.board){
   if(!m)continue;
   assert.ok(Number.isFinite(m.hp)&&Number.isFinite(m.atk)&&m.atk>=0,tag+': monster stats '+m.card.name);
   if(s.phase!=='finished')assert.ok(m.hp>0,tag+': dead monster left on board: '+m.card.name);
   // Healing never lifts a monster above its printed Health plus its Bell bonus.
   assert.ok(m.hp<=m.card.health+(m.bellBonus||0),tag+': '+m.card.name+' overhealed to '+m.hp);
   assert.ok(!(m.armour<0),tag+': negative armour on '+m.card.name);
   assert.ok(!(m.tempAtk<0),tag+': negative temporary Attack on '+m.card.name);
  }
  if(s.phase==='duel')assert.ok(p.hp>0,tag+': duel goes on with a fallen Nightcaller');
  for(const r of p.relics)assert.ok(r.durability>0&&r.durability<=3,tag+': relic durability '+r.durability+' on '+r.card.name);
  for(const c of [...p.hand,...p.deck,...p.discard])assert.ok(c&&typeof c.id==='string',tag+': malformed card');
  assert.ok(p.relics.length<=2,tag+': relic count');
  for(const r of p.relics)assert.ok(r.card&&typeof r.card.id==='string'&&Number.isFinite(r.durability),tag+': malformed relic');
 }
 if(s.phase==='finished')assert.ok(s.winner===0||s.winner===1||s.winner==='draw','winner set');
 // The public state is shipped over the wire by the match server.
 structuredClone(s);
}

// Card conservation: every real card the duel was dealt stays somewhere in
// play (hand, deck, Mulch, relics, frontline, or under Mirror Twin's copy),
// across both seats so control changes are fine. Tokens are not cards.
// Ascend moves the old card to the Mulch, so the opening multiset never changes.
const cardsInPlay=s=>{const bag=new Map(),add=c=>bag.set(c.id,(bag.get(c.id)||0)+1);for(const p of s.players){[...p.hand,...p.deck,...p.discard].forEach(add);p.relics.forEach(r=>add(r.card));for(const m of p.board)if(m&&!m.token)add(m.mirror||m.card);}return bag;};
function conserve(d,expected,where){
 const now=cardsInPlay(d.s);
 for(const id of new Set([...expected.keys(),...now.keys()]))assert.equal(now.get(id)||0,expected.get(id)||0,where+': card '+id+' was created or lost');
}
// What "this turn" and "until end of turn" promise: once a turn has passed,
// no temporary Attack is left on either side, and every Mirror Twin or
// Understudy copy from that turn has reverted. A copy may start again at the
// top of the next turn (a dawn trigger kills the monster the Understudy then
// plays), so a copy is allowed only on a unit the new turn shows taking it.
function turnOver(d,where){
 const {s}=d;if(s.phase!=='duel')return;
 const since=s.events.findLastIndex(e=>e.type==='endTurn');
 const fresh=new Set(s.events.slice(since+1).filter(e=>e.type==='evolve'&&e.copy).map(e=>e.seat+':'+e.unit));
 for(const [i,p] of s.players.entries())for(const m of p.board){
  if(!m)continue;
  assert.ok(!m.tempAtk,where+' seat '+i+': '+m.card.name+' kept '+m.tempAtk+' temporary Attack past the turn');
  assert.ok(!m.mirror||fresh.has(i+':'+m.id),where+' seat '+i+': '+m.card.name+' kept a copied form past the turn');
  // "Until your next turn" grants (Stalk, Armoured) end when that turn starts.
  if(i===s.active){
   assert.ok(!(m.stalkUntil<=p.turn),where+' seat '+i+': '+m.card.name+' kept Stalk past its owner\'s next turn');
   assert.ok(!(m.armourUntil<=p.turn),where+' seat '+i+': '+m.card.name+' kept Armoured past its owner\'s next turn');
  }
 }
}
let ascends=0;
// All 36 ordered domain pairings, several seeds each. Set FUZZ_SEEDS=50 for a deeper local soak.
let duels=0,actions=0,choices=0;
// Pending choices (Split strikes, Rent and similar) block other actions until resolved.
function resolve(d,rng,label){
 let guard=0;
 while(d.s.pending&&d.s.phase==='duel'){
  assert.ok(guard++<100,label+': pending choice never cleared');
  const opts=d.pendingOptions();
  assert.ok(opts.length>0,label+': pending choice with no options');
  assert.equal(d.choose(Math.floor(rng()*opts.length)),true,label+': an offered pending choice was rejected');
  choices++;check(d,label+' choice');conserve(d,d.dealt,label+' choice');
 }
}
// A bad FUZZ_SEEDS must fail loudly, never pass vacuously with zero duels.
const seeds=process.env.FUZZ_SEEDS===undefined?3:Number(process.env.FUZZ_SEEDS);
assert.ok(Number.isInteger(seeds)&&seeds>0,'FUZZ_SEEDS must be a positive integer, got '+process.env.FUZZ_SEEDS);
for(const a of domains)for(const b of domains)for(let seed=1;seed<=seeds;seed++){
 const rng=lcg(seed*7919+domains.indexOf(a)*131+domains.indexOf(b)*17);
 const d=game(cards,a,lcg(seed+1),randomDeck(a,rng),b,randomDeck(b,rng));
 const label=a+' v '+b+' seed '+seed;
 d.start(rng()<.5?[]:[0]);
 check(d,label+' start');
 d.dealt=cardsInPlay(d.s);
 assert.equal([...d.dealt.values()].reduce((a,b)=>a+b,0),d.s.players.reduce((n,p)=>n+p.hand.length+p.deck.length,0),label+': opening cards counted');
 let turns=0;
 while(d.s.phase==='duel'){
  assert.ok(turns++<300,label+': duel did not terminate');
  for(let step=0;step<60&&d.s.phase==='duel';step++){
   resolve(d,rng,label);if(d.s.phase!=='duel')break;
   const p=d.s.players[d.s.active];
   const moves=[];
   p.hand.forEach((_,i)=>d.options(i).forEach((o,j)=>moves.push(()=>{
    const ok=d.play(i,j);
    if(ok&&o.kind==='ascend')ascends++;
    return ok;
   })));
   p.board.forEach((_,i)=>d.targets(i).forEach(t=>moves.push(()=>d.attack(i,t))));
   d.riteOptions().forEach((_o,j)=>moves.push(()=>d.rite(j)));
   d.offeringOptions().forEach(o=>moves.push(()=>d.offer(o.slot)));
   d.relicActions().forEach((_o,j)=>moves.push(()=>d.useRelic(j)));
   if(p.shard)moves.push(()=>d.shard());
   if(!moves.length||rng()<.08)break;
   const ok=pick(rng,moves)();
   assert.equal(ok,true,label+': an offered legal action was rejected');
   actions++;check(d,label);conserve(d,d.dealt,label);
  }
  resolve(d,rng,label);
  if(d.s.phase==='duel'){assert.equal(d.end(),true,label+': end turn');check(d,label+' end');conserve(d,d.dealt,label+' end');turnOver(d,label+' end');}
 }
 assert.equal(d.s.phase,'finished');
 assert.equal(d.end(),false);assert.equal(d.play(0),false);assert.equal(d.attack(0,-1),false);
 duels++;
}
assert.equal(duels,domains.length*domains.length*seeds,'every pairing and seed must have run');
console.log('Fuzz: '+duels+' random-deck duels, '+actions+' random legal actions, '+choices+' pending choices, '+ascends+' ascends; invariants and card conservation held and every duel ended');
