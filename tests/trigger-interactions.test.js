// Interaction checks for the data-driven abilities of the later waves
// (Witching Hour, Long Procession, Lantern Fair, Before Dawn).
//  - Death: every pair of death-ability monsters dies in one batch (one on
//    each side, then both on the same side) and each ability fires exactly
//    once, or twice beside Grandmother Mulch; no unit is left dead on board.
//  - Dawn: each dawn ability fires once at the start of its owner's turn and
//    never on the opponent's turn.
//  - Strike: each strike ability fires once per attack, also when the
//    attacker dies in the exchange.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

const sets=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'];
const all=sets.flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const byId=id=>all.find(c=>c.id===id);
const later=all.filter(c=>/^(WH|LP|LF|BD)-/.test(c.id)&&c.type==='Monster'&&c.effect);
const on=when=>later.filter(c=>(c.effect.when||'summon')===when);
const deaths=on('death'),dawns=on('dawn'),strikes=on('strike');
assert.ok(deaths.length>=60&&dawns.length>=40&&strikes.length>=40,'later waves carry death, dawn and strike abilities');
assert.ok([...deaths,...dawns,...strikes].every(c=>c.effect.name),'every triggered ability is named, so its firing can be counted');

const bleeds=byId('FN-032'),grandmother=byId('FN-038');
// A tough, text-free, element-free filler: a target for ping, weaken and
// sweep, and a wounded ally for mend.
const filler={...byId('FN-007'),elements:[]};
let serial=60000;
const unit=(c,extra={})=>({card:c,id:++serial,hp:c.health,atk:c.attack,armour:0,ready:false,attacked:false,born:0,...extra});
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const fired=(d,c,from=0)=>d.s.log.slice(from).filter(l=>l.includes(' · '+c.effect.name+'.')&&l.startsWith(c.name)).length;
function table(seed){
  const d=game(all,'Bloodmoon',seeded(seed),null,'Gravebloom',null);d.start([]);
  for(const p of d.s.players){p.board.fill(null);p.relics=[];p.hand=[];p.discard=[];p.hp=20;p.moon=9;p.max=9;p.deck=Array.from({length:10},()=>filler);}
  return d;
}
function sane(d,tag){
  for(const p of d.s.players){
    assert.equal(p.board.length,5,tag);
    for(const m of p.board)if(m)assert.ok(m.hp>0&&Number.isFinite(m.atk),tag+': '+m.card.name+' left on board at '+m.hp);
    assert.ok(Number.isFinite(p.hp),tag+': hp');
  }
  structuredClone(d.s);
}

// ---- Death ----------------------------------------------------------------
let batches=0;
const rng=seeded(4242);
for(const [k,a] of deaths.entries()){
  for(const sameSide of [false,true])for(const mulch of [false,true]){
    const b=deaths[Math.floor(rng()*deaths.length)];
    const d=table(k+1),[p,e]=d.s.players;
    const sideB=sameSide?p:e;
    p.board[0]=unit(a,{hp:1});sideB.board[sameSide?1:0]=unit(b,{hp:1});
    if(!sameSide)p.board[2]=unit(filler,{hp:50});e.board[2]=unit(filler,{hp:50});
    if(mulch)p.board[3]=unit(grandmother,{hp:50});
    p.hand=[bleeds];const mark=d.s.log.length;
    assert.ok(d.play(0,0),a.id+' batch: Everyone Bleeds resolves');
    const tag=a.id+'+'+b.id+(sameSide?' same side':' opposite sides')+(mulch?' with Grandmother':'');
    const ta=mulch?2:1,tb=mulch&&sameSide?2:1;
    if(a===b)assert.equal(fired(d,a,mark),ta+tb,tag+': both copies fire');
    else{
      assert.equal(fired(d,a,mark),ta,tag+': '+a.name+' fires '+ta+'x');
      assert.equal(fired(d,b,mark),tb,tag+': '+b.name+' fires '+tb+'x');
    }
    sane(d,tag);batches++;
  }
}

// ---- Dawn -----------------------------------------------------------------
for(const c of dawns){
  const d=table(7),[p,e]=d.s.players;
  e.board[0]=unit(c);e.board[1]=unit(filler,{hp:2});p.board[0]=unit(filler,{hp:50});
  if(c.effect.do==='heal'||c.effect.do==='drain')e.hp=20;
  let mark=d.s.log.length;
  assert.ok(d.end(),c.id+' pass to its owner');
  assert.equal(fired(d,c,mark),1,c.id+' '+c.name+': fires once at its owner\'s dawn');
  sane(d,c.id+' dawn');
  mark=d.s.log.length;
  assert.ok(d.end());
  assert.equal(fired(d,c,mark),0,c.id+': quiet on the opponent\'s turn');
}

// ---- Strike ---------------------------------------------------------------
for(const c of strikes){
  for(const dies of [false,true]){
    const d=table(9),[p,e]=d.s.players;
    const a=p.board[0]=unit(c,{ready:true,hp:dies?1:50});
    e.board[0]=unit(filler,{hp:50,atk:3});e.board[1]=unit(filler,{hp:50});
    const atk=a.atk,mark=d.s.log.length;
    assert.ok(d.attack(0,0),c.id+' attacks');
    const n=fired(d,c,mark);
    if(c.effect.do==='grow')assert.equal(n,dies?0:1,c.id+': grows only if it survives');
    else assert.equal(n,1,c.id+' '+c.name+': fires once per attack'+(dies?' even when it falls':''));
    if(c.effect.do==='grow'&&!dies)assert.equal(a.atk,atk+c.effect.amount,c.id+': gains Attack');
    sane(d,c.id+' strike');
  }
}
console.log('Trigger interactions: '+batches+' death batches ('+deaths.length+' cards), '+dawns.length+' dawn and '+strikes.length+' strike abilities fire exactly as often as printed');
