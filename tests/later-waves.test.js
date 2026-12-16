import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,starter,validateDeck,supported,domains} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

// The Lantern Fair and Before Dawn reuse the generic keywords and effects
// tested in long-procession.test.js. This checks every card, every line and
// a deck per god against all six free starters, and the 600-card total.
const load=set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards;
const sets=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'];
const all=sets.flatMap(load);
const waves={'lantern-fair':load('lantern-fair'),'before-dawn':load('before-dawn')};
assert.equal(all.length,600);
assert.equal(new Set(all.map(c=>c.id)).size,600);
assert.equal(new Set(all.map(c=>c.name)).size,600);
assert.equal(all.filter(c=>!supported(c)).length,all.filter(c=>/^(FN|AW)-/.test(c.id)&&!supported(c)).length,'every new-wave card is duel-enabled');
for(const domain of domains)
  assert.deepEqual(starter(all,domain).map(c=>c.id),starter(all.filter(c=>/^(FN|AW)-/.test(c.id)),domain).map(c=>c.id));

const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const ref=all.find(c=>c.id==='FN-007'),golem=all.find(c=>c.id==='FN-053'),spawn=all.find(c=>c.id==='FN-001');
const unit=(c,extra={})=>({card:c,id:5000+Math.floor(Math.random()*1e6),hp:c.health,atk:c.attack,armour:0,ready:false,born:0,...extra});
function table(domain,seed=5){const d=game(all,domain,seeded(seed));d.start();const [p,e]=d.s.players;p.board.fill(null);e.board.fill(null);p.moon=9;p.relics=[];e.relics=[];return {d,p,e};}

for(const [name,wave] of Object.entries(waves)){
  // Every card plays from hand in a supportive position.
  for(const c of wave){
    const {d,p,e}=table(c.domain==='Moonless'?'Umbral':c.domain);
    p.board[0]=unit(golem,{hp:2});e.board[0]=unit(ref);p.discard=[spawn];p.hand=[c];
    const i=d.options(0).findIndex(o=>o.kind!=='ascend');assert.ok(i>=0,c.name+' has options');
    assert.ok(d.play(0,i),c.name+' resolves');
    assert.ok(!p.hand.includes(c)||c.effect?.do==='raise',c.name);
    for(const x of d.s.players)assert.ok(x.board.every(m=>!m||m.hp>0));
  }
  // Every line ascends on the same unit.
  const lines=new Map();for(const c of wave)if(c.line)lines.set(c.line,[...(lines.get(c.line)||[]),c]);
  assert.equal(lines.size,6,name);
  for(const [,members] of lines){
    const form=f=>members.find(c=>c.form===f);
    const {d,p}=table(members[0].domain);p.hand=[form('Spawn')];
    assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='summon')));
    const u=p.board.find(Boolean),id=u.id;
    for(const next of ['Stalker','Dreadform']){u.born=0;p.turn=6;p.moon=9;p.hand=[form(next)];assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='ascend')));}
    assert.equal(u.id,id);assert.equal(u.card.id,form('Dreadform').id);
  }
}

// A legal deck per god from each wave, against all six starters from both seats.
function waveDeck(wave,domain){
  const ids=[];let weight=0;
  for(const c of wave.filter(c=>c.domain===domain||c.domain==='Moonless'))
    for(let i=0;i<c.maxCopies;i++){const w=c.type==='Nightmare'?2:1;if(weight+w>30)continue;ids.push(c.id);weight+=w;}
  // Before Dawn has 12 cards per god: fill from the rest of the new waves.
  for(const c of all.filter(c=>/^(WH|LP|LF)-/.test(c.id)&&c.domain===domain&&c.type==='Monster'))
    for(let i=0;i<c.maxCopies&&weight<30;i++){ids.push(c.id);weight++;}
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
    for(const x of d.s.players)assert.ok(x.board.every(m=>!m||m.hp>0));
  }
  assert.equal(d.s.phase,'finished');
}
let duels=0;
for(const wave of Object.values(waves))for(const domain of domains){
  const deck=waveDeck(wave,domain);
  for(const opponent of domains){duel(duels+101,domain,deck,opponent,null);duel(duels+202,opponent,null,domain,deck);duels+=2;}
}

// Online: a Before Dawn Rite resolves through the match server.
const rooms=new MatchRooms(all);
const host=rooms.create({domain:'Stormhowl',deck:waveDeck(waves['before-dawn'],'Stormhowl')}),guest=rooms.join(host.room,{domain:'Abyssal'});
const state=x=>rooms.state(x.room,x.token);
rooms.act(host.room,host.token,{revision:state(host).revision,type:'start',mulligan:[]});
const [hp,ep]=rooms.rooms.get(host.room).duel.s.players;
const before=ep.hp;hp.hand=[all.find(c=>c.name==='Last Lightning')];hp.moon=9;
const choice=rooms.rooms.get(host.room).duel.options(0).findIndex(o=>o.target===-1);
rooms.act(host.room,host.token,{revision:state(host).revision,type:'play',hand:0,choice});
assert.ok(ep.hp<=before-3);assert.ok(state(guest));

console.log('600-card catalog: Lantern Fair and Before Dawn cards, 12 lines and '+duels+' duels against all six starters passed');
