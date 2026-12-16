import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,starter,validateDeck,supported,domains} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const load=set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards;
const wave=load('witching-hour');
const all=[...load('first-night'),...load('awakening'),...wave];
const byId=new Map(all.map(c=>[c.id,c]));

// Catalog size and playability.
assert.equal(wave.length,120);
assert.equal(all.length,276);
// Preview First Night cards may still be disabled; every Witching Hour card is enabled.
assert.equal(all.filter(supported).length,all.filter(c=>!c.id.startsWith('WH-')).filter(supported).length+120);
assert.ok(wave.every(supported));

// Free starters stay First Night only and unchanged by the new wave.
for(const domain of domains){
  assert.deepEqual(starter(all,domain).map(c=>c.id),starter(all.filter(c=>!c.id.startsWith('WH-')),domain).map(c=>c.id));
}

// Seeded RNG so every duel below is reproducible.
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};

// Every card summons from hand with its printed stats and keyword state.
for(const c of wave){
  const d=game(all,c.domain==='Moonless'?'Umbral':c.domain,seeded(1));d.start();
  const p=d.s.players[0];p.hand=[c];p.moon=9;p.board.fill(null);
  const option=d.options(0).findIndex(o=>o.kind==='summon');
  assert.ok(option>=0,c.name+' has a summon option');
  assert.ok(d.play(0,option),c.name+' resolves');
  const unit=p.board.find(m=>m?.card.id===c.id);
  assert.ok(unit,c.name+' is on the board');
  assert.equal(unit.atk,c.attack);assert.equal(unit.hp,c.health);
  assert.equal(unit.stalk,c.keywords.includes('Stalk'),c.name+' Stalk');
  assert.equal(unit.ready,c.keywords.includes('Frenzy'),c.name+' Frenzy');
  const armoured=Number(c.keywords.find(k=>k.startsWith('Armoured '))?.split(' ')[1]||0);
  const fortified=c.effect?.do==='fortify'&&(c.effect.when||'summon')==='summon'?c.effect.amount:0;
  assert.equal(unit.armour,Math.max(armoured,fortified),c.name+' Armoured');
}

// Every new line ascends Spawn -> Stalker -> Dreadform on the same unit.
const lines=new Map();
for(const c of wave)if(c.line)lines.set(c.line,[...(lines.get(c.line)||[]),c]);
assert.equal(lines.size,12);
for(const [line,members] of lines){
  const form=f=>members.find(c=>c.form===f);
  const d=game(all,members[0].domain,seeded(2));d.start();
  const p=d.s.players[0];p.board.fill(null);p.hand=[form('Spawn')];p.moon=9;
  assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='summon')));
  const unit=p.board.find(Boolean),serial=unit.id;
  unit.born=0;p.turn=6;p.hand=[form('Stalker')];p.moon=9;
  const up=d.options(0).findIndex(o=>o.kind==='ascend');
  assert.ok(up>=0,line+' Stalker ascends');
  assert.equal(d.options(0)[up].cost,Math.max(1,form('Stalker').cost-form('Spawn').cost-(d.s.moonPhase.name==='Full Moon'?1:0)));
  assert.ok(d.play(0,up));
  unit.born=0;p.hand=[form('Dreadform')];p.moon=9;
  const dread=d.options(0).findIndex(o=>o.kind==='ascend');
  assert.ok(dread>=0,line+' Dreadform ascends');
  assert.ok(d.play(0,dread));
  assert.equal(unit.id,serial);assert.equal(unit.card.id,form('Dreadform').id);
}

// A legal 30-card deck from each god's new cards plus new Moonless cards.
function waveDeck(domain){
  const ids=[];
  for(const c of wave.filter(c=>c.domain===domain||c.domain==='Moonless'))
    for(let i=0;i<c.maxCopies&&ids.length<30;i++)ids.push(c.id);
  return validateDeck(all,domain,ids).map(c=>c.id);
}

// Simple deterministic pilot for seat 0; the engine AI plays seat 1.
function pilot(d){
  const p=d.s.players[0];
  for(let n=0;n<20&&d.s.phase==='duel';n++){
    const plays=p.hand.flatMap((c,i)=>d.options(i).map((o,j)=>({i,j,o,c})))
      .sort((a,b)=>(b.o.kind==='ascend')-(a.o.kind==='ascend')||b.c.cost-a.c.cost);
    if(!plays.length)break;
    assert.ok(d.play(plays[0].i,plays[0].j));
  }
  for(let slot=0;slot<5&&d.s.phase==='duel';slot++){
    const t=d.targets(slot);if(t.length)d.attack(slot,t.includes(-1)?-1:t[0]);
  }
  if(d.s.phase==='duel')d.end();
}
function duel(seed,domain,deck,opponent,opponentDeck){
  const d=game(all,domain,seeded(seed),deck,opponent,opponentDeck);d.start();
  for(let turn=0;turn<120&&d.s.phase==='duel';turn++){
    if(d.s.active===0)pilot(d);else d.ai();
    for(const x of d.s.players){
      assert.ok(x.board.every(m=>!m||m.hp>0),'no dead units linger');
      assert.ok(x.hand.length+x.deck.length+x.discard.length+x.board.filter(m=>m&&!m.token).length<=30+2);
    }
  }
  assert.equal(d.s.phase,'finished','duel reaches a result');
  return d.s.winner;
}

// Test each wave deck against all six starters, from both seats.
const results={};
for(const domain of domains){
  const deck=waveDeck(domain);
  for(const opponent of domains){
    const a=duel(domains.indexOf(opponent)+11,domain,deck,opponent,null);
    const b=duel(domains.indexOf(opponent)+31,opponent,null,domain,deck);
    results[domain+' vs '+opponent]=[a,b];
  }
}
assert.equal(Object.keys(results).length,36);
if(process.env.WH_REPORT)console.log(results);

// The online rules server accepts and resolves new-wave decks.
const rooms=new MatchRooms(all);
const host=rooms.create({domain:'Stormhowl',deck:waveDeck('Stormhowl')}),guest=rooms.join(host.room,{domain:'Ironcrypt',deck:waveDeck('Ironcrypt')});
const state=x=>rooms.state(x.room,x.token);
rooms.act(host.room,host.token,{revision:state(host).revision,type:'start',mulligan:[]});
const [p]=rooms.rooms.get(host.room).duel.s.players;
p.hand=[byId.get('WH-073')];p.moon=9;
rooms.act(host.room,host.token,{revision:state(host).revision,type:'play',hand:0,choice:0});
assert.equal(state(guest).players[0].board.find(Boolean).card.name,'Squallkit');

console.log('The Witching Hour: 120 playable cards, 12 lines, 72 duels against all six starters, online play passed');
