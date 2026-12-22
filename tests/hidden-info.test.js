// Hidden information: what a seat sees must not depend on the opponent's
// hidden cards (their hand and their deck order). Through random online duels,
// the duel is forked twice with the same random source; in one fork the
// opponent's hand and deck are re-dealt (same counts, cards shuffled between
// the two zones). The seat view of both forks must match, before and after the
// viewer's next action, including the event stream the clients animate.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {domains,supported,validateDeck,deckWeight} from '../engine.js';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];

// Random legal deck from every playable card of the domain plus Moonless, so
// the cards that peek, discard, steal or reveal turn up (starters hold few).
function randomDeck(domain,rng){
  const pool=cards.filter(c=>supported(c)&&(c.domain===domain||c.domain==='Moonless'));
  const ids=[],counts={};let weight=0,guard=0;
  while(weight<30&&guard++<5000){
    const c=pick(rng,pool),w=c.type==='Nightmare'?2:1;
    if((counts[c.id]||0)>=c.maxCopies||weight+w>30)continue;
    counts[c.id]=(counts[c.id]||0)+1;weight+=w;ids.push(c.id);
  }
  assert.equal(deckWeight(validateDeck(cards,domain,ids)),30);
  return ids;
}

let clock=0;
const rooms=new MatchRooms(cards,{now:()=>clock});

function movesOf(v,rng){
  if(v.choices.length)return [{type:'choose',choice:Math.floor(rng()*v.choices.length)}];
  if(!v.actions||v.phase!=='duel')return [];
  const a=v.actions,moves=[];
  a.plays.forEach((opts,i)=>opts.forEach((_o,j)=>moves.push({type:'play',hand:i,choice:j})));
  a.attacks.forEach((ts,i)=>ts.forEach(t=>moves.push({type:'attack',slot:i,target:t})));
  a.rites.forEach((_o,j)=>moves.push({type:'rite',choice:j}));
  a.relicUses.forEach((_o,j)=>moves.push({type:'relic',choice:j}));
  a.offerings.forEach(o=>moves.push({type:'offer',slot:o.slot}));
  if(a.shard)moves.push({type:'shard'});
  if(a.end)moves.push({type:'end'});
  return moves;
}
function apply(d,m){
  switch(m.type){
    case 'choose':return d.choose(m.choice);
    case 'play':return d.play(m.hand,m.choice);
    case 'attack':return d.attack(m.slot,m.target);
    case 'rite':return d.rite(m.choice);
    case 'relic':return d.useRelic(m.choice);
    case 'offer':return d.offer(m.slot);
    case 'shard':return d.shard();
    case 'end':return d.end();
  }
}
// Shuffle the opponent's hidden cards between hand and deck, keeping counts.
function redeal(d,foe,rng){
  const p=d.s.players[foe],all=[...p.hand,...p.deck];
  for(let i=all.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[all[i],all[j]]=[all[j],all[i]];}
  p.hand=all.slice(0,p.hand.length);p.deck=all.slice(p.hand.length);
}
const strip=v=>{const {serverNow,...rest}=v;return rest;};

// Cards that let a seat look at enemy cards (One-Way Mirror's peek, Dustmoth
// and later-wave reveals in seen, It Knows Your Name's discard choice) show
// them only after they resolve, so those fields may differ after an action.
const revealed=v=>{const {peek,seen,...rest}=v;return v.pending?.kind==='look'&&v.choices.length?{...rest,choices:v.choices.length}:rest;};

let compared=0,acted=0,looks=0;
for(let game=0;game<Number(process.env.HIDDEN_SEEDS||24);game++){
  const rng=lcg(1000+game);
  const d0=domains[game%6],d1=domains[(game*5+1)%6];
  const host=rooms.create({domain:d0,deck:randomDeck(d0,rng)}),guest=rooms.join(host.room,{domain:d1,deck:randomDeck(d1,rng)});
  const tokens=[host.token,guest.token],r=rooms.rooms.get(host.room);
  for(const t of tokens){const v=rooms.state(host.room,t);if(v.phase==='mulligan'&&v.actions)rooms.act(host.room,t,{revision:v.revision,type:'start',mulligan:[]});}
  for(let step=0;step<400&&r.duel.s.phase==='duel';step++){
    const views=tokens.map(t=>rooms.state(host.room,t)),chooser=views.findIndex(v=>v.choices.length);
    const seat=chooser>=0?chooser:r.duel.s.active,v=views[seat],moves=movesOf(v,rng);
    if(!moves.length)break;
    const m=pick(rng,moves),real=r.duel,seed=Math.floor(rng()*1e9),label='duel '+game+' step '+step+' seat '+seat+' '+JSON.stringify(m);
    const a=real.fork(lcg(seed)),b=real.fork(lcg(seed));
    redeal(b,1-seat,lcg(seed+1));
    const viewOf=d=>{r.duel=d;try{return strip(rooms.state(host.room,tokens[seat]));}finally{r.duel=real;}};
    assert.deepEqual(revealed(viewOf(b)),revealed(viewOf(a)),label+': seat view depends on the opponent\'s hidden cards');
    compared++;
    assert.equal(apply(b,m),apply(a,m),label+': action legality depends on hidden cards');
    assert.deepEqual(revealed(viewOf(b)),revealed(viewOf(a)),label+': the action revealed the opponent\'s hidden cards');
    if(a.s.pending?.kind==='look')looks++;
    acted++;
    rooms.act(host.room,tokens[seat],{revision:v.revision,...m});
  }
  // Close the finished room so long HIDDEN_SEEDS soaks stay under the
  // server's room limit (500) instead of failing with "Rooms full".
  rooms.rooms.delete(host.room);
}
assert.ok(compared>1000,'enough states compared');

// It Knows Your Name: holding it reveals nothing; casting it opens a choice
// only the caster sees, listing the enemy hand.
{
  const room=rooms.create({domain:'Umbral'}),other=rooms.join(room.room,{domain:'Gravebloom'}),r=rooms.rooms.get(room.room),s=r.duel.s;
  for(const t of [room.token,other.token]){const v=rooms.state(room.room,t);if(v.phase==='mulligan'&&v.actions)rooms.act(room.room,t,{revision:v.revision,type:'start',mulligan:[]});}
  const me=s.players[s.active],seat=s.active,tokens=[room.token,other.token],foe=s.players[1-seat];
  const card=id=>cards.find(c=>c.id===id);
  me.hand=[card('FN-119')];me.moon=9;foe.hand=[card('FN-017'),card('FN-018')];
  const names=foe.hand.map(c=>c.name);
  let v=rooms.state(room.room,tokens[seat]);
  assert.deepEqual(v.actions.plays[0].map(o=>o.label),['Look at the enemy hand']);
  for(const n of names)assert.ok(!JSON.stringify(v).includes(n),'holding It Knows Your Name must not reveal '+n);
  v=rooms.act(room.room,tokens[seat],{revision:v.revision,type:'play',hand:0,choice:0});
  assert.equal(v.pending.kind,'look');assert.deepEqual(v.choices.map(o=>o.label),names.map(n=>'Discard '+n));
  const theirs=rooms.state(room.room,tokens[1-seat]);assert.deepEqual(theirs.choices,[]);assert.equal(theirs.pending.kind,'look');
  v=rooms.act(room.room,tokens[seat],{revision:v.revision,type:'choose',choice:1});
  assert.equal(v.pending,null);assert.deepEqual(foe.hand.map(c=>c.id),['FN-017']);assert.equal(foe.discard.at(-1).id,'FN-018');
}
console.log('Hidden information: seat views identical when the opponent\'s hand and deck are re-dealt, over '+compared+' states and '+acted+' actions in random-deck online duels ('+looks+' It Knows Your Name casts); It Knows Your Name reveals the hand only once cast passed');
