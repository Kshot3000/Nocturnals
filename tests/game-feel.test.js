// Game-feel event stream and the stepwise practice AI.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';
import {planFeel,renderCombatCue,CUE_RATE} from '../feel.js';

const cards=['first-night','awakening'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const seeded=seed=>()=>((seed=(seed*1103515245+12345)%2147483648)/2147483648);
const card=id=>cards.find(c=>c.id===id);
const unit=(c,id)=>({card:c,id,atk:c.attack,hp:c.health,armour:0,ready:true,attacked:false,born:0,stalk:false});

// Seat 0 plays a simple greedy turn: first legal play, then every attack at the face or first target.
function humanTurn(d){
  for(let n=0;n<10&&d.s.phase==='duel'&&d.s.active===0;n++){const i=d.s.players[0].hand.findIndex((_,i)=>d.options(i).length);if(i<0)break;d.play(i,0);d.settle(1);}
  for(let i=0;i<5&&d.s.phase==='duel';i++){const t=d.targets(i);if(t.length)d.attack(i,t.includes(-1)?-1:t[0]);}
  if(d.s.phase==='duel')d.end();
}
function duelOut(drive,seed){
  const d=game(cards,'Bloodmoon',seeded(seed),null,'Gravebloom');d.start([]);
  for(let turn=0;turn<80&&d.s.phase==='duel';turn++){if(d.s.active===0)humanTurn(d);else drive(d);if(d.s.pending)d.settle();}
  return d;
}
const steps=d=>{let n=0;for(const _ of d.aiSteps())n++;return n;};
const view=d=>JSON.stringify({players:d.s.players.map(p=>({hp:p.hp,hand:p.hand.map(c=>c.id),board:p.board.map(m=>m&&[m.card.id,m.hp]),discard:p.discard.length})),winner:d.s.winner,log:d.s.log});

// The stepwise AI makes exactly the same moves as ai().
for(const seed of [1,7,42,99]){
  const whole=duelOut(d=>d.ai(),seed),stepped=duelOut(steps,seed);
  assert.equal(view(stepped),view(whole),'seed '+seed);
  assert.equal(stepped.s.phase,'finished');
}

// A full duel yields ordered, public, serialisable events for every kind of visible change.
{
  const d=duelOut(steps,7),ev=d.s.events;
  assert.ok(ev.length>20&&ev.length<=200);
  ev.forEach((e,i)=>{if(i)assert.equal(e.seq,ev[i-1].seq+1);});
  assert.deepEqual(JSON.parse(JSON.stringify(ev)),ev);
  const kinds=new Set(ev.map(e=>e.type));
  for(const k of ['turn','play','attack','damage','summon','death','endTurn','result'])assert.ok(kinds.has(k),'missing '+k);
  assert.equal(ev.at(-1).type,'result');assert.equal(ev.at(-1).winner,d.s.winner);
  for(const e of ev)assert.ok(!('hand' in e)&&!('deck' in e));
}

// One attack: intent first, then both sides' damage, then the death.
{
  const d=game(cards,'Bloodmoon',()=>.5,null,'Bloodmoon');d.start([]);
  const [me,foe]=d.s.players;me.board[0]=unit(card('FN-019'),901);foe.board[0]=unit(card('FN-018'),902);
  const from=d.s.eventSeq;assert.ok(d.attack(0,0));
  const ev=d.s.events.filter(e=>e.seq>from).map(({seq,...e})=>e);
  assert.deepEqual(ev[0],{type:'attack',unit:901,target:902,targetSeat:1,seat:0});
  assert.ok(ev.some(e=>e.type==='damage'&&e.unit===902));
  assert.deepEqual(ev.find(e=>e.type==='death'),{type:'death',seat:1,unit:902,slot:0,name:card('FN-018').name});
  assert.equal(ev.findIndex(e=>e.type==='death'),ev.length-1);
  // Failed actions record nothing.
  const quiet=d.s.eventSeq;assert.equal(d.attack(4,-1),false);assert.equal(d.s.eventSeq,quiet);
  // Ending the turn announces the next one.
  d.end();assert.equal(d.s.events.at(-1).type,'turn');assert.equal(d.s.events.at(-1).seat,1);
}

// The online view carries the same public events.
{
  const rooms=new MatchRooms(cards);const host=rooms.create({domain:'Umbral'}),guest=rooms.join(host.room,{domain:'Ironcrypt'});
  let view=rooms.state(host.room,host.token);
  view=rooms.act(host.room,host.token,{revision:view.revision,type:'start',mulligan:[]});
  assert.deepEqual(view.events.map(e=>e.type),['turn']);
  const other=rooms.state(guest.room,guest.token);assert.deepEqual(other.events,view.events);
}

// The planner turns events into a timeline the DOM layer plays.
{
  const plan=planFeel([
    {seq:1,type:'attack',seat:1,unit:5,target:null,targetSeat:0},
    {seq:2,type:'damage',seat:0,unit:null,amount:4},
    {seq:3,type:'play',seat:1,kind:'rite',card:{id:'x',name:'Ash Rain',type:'Rite'}},
    {seq:4,type:'death',seat:0,unit:3,slot:1,name:'Gravepup'},
    {seq:5,type:'turn',seat:0,turn:3,round:3},
    {seq:6,type:'result',winner:1}
  ],{you:0,names:['Umbral','Ironcrypt']});
  assert.deepEqual(plan.map(s=>s.kind),['lunge','number','toast','dissolve','banner','banner']);
  assert.equal(plan[1].text,'−4');assert.equal(plan[1].hero,0);
  assert.equal(plan[2].text,'Ironcrypt casts Ash Rain');
  assert.equal(plan[4].text,'Your turn');assert.equal(plan[5].text,'Defeat');
  assert.ok(plan.every(s=>s.wait>=0));
  const hot=planFeel([{seq:1,type:'turn',seat:1,turn:2},{seq:2,type:'result',winner:'draw'}],{you:null,names:['Umbral','Ironcrypt']});
  assert.deepEqual(hot.map(s=>s.text),['Ironcrypt’s turn','Both Nightcallers fall']);
  assert.equal(planFeel([{seq:1,type:'damage',seat:0,unit:2,amount:2}],{you:0,names:['a','b'],reduced:true})[0].wait,0);
}
// Match an actual Ascend intent to its seat and printed card. Generic card
// changes (including copy reversion) must not masquerade as ascensions.
{
  const evolve={type:'evolve',seat:0,unit:12,card:'FN-002',name:'Stalkshade'};
  const play={type:'play',kind:'ascend',seat:0,card:{id:'FN-002',name:'Stalkshade'}};
  const timeline=planFeel([play,{...evolve,seat:1},evolve,evolve]);
  assert.deepEqual(timeline.map(step=>step.ascends),[false,true,false]);
  assert.equal(planFeel([play,{type:'endTurn',seat:0},evolve])[0].ascends,false);
  assert.equal(planFeel([play,{...evolve,card:'FN-003'}])[0].ascends,false);
  assert.equal(planFeel([play,evolve],{reduced:true})[0].wait,0);
}
console.log('Game-feel events, stepwise AI parity, online events and animation plan passed');


// Original offline sound cues: finite, click-free endpoints, headroom and
// distinguishable signatures without touching Math.random or a browser.
{
  const rng=Math.random;
  Math.random=()=>{throw new Error('Sound cue consumed game RNG')};
  try {
    const signatures=new Set();
    for(const name of ['lunge','impact','rise','dissolve','toast','evolve','ascend','heal','turn','victory','defeat']){
      const cue=renderCombatCue(name);
      assert.ok(cue instanceof Float32Array && cue.length>CUE_RATE/10 && cue.length<=CUE_RATE);
      assert.ok(cue.every(n=>Number.isFinite(n)&&Math.abs(n)<.65));
      assert.ok(Math.abs(cue[0])<.003 && Math.abs(cue.at(-1))<.003);
      assert.ok(cue.some(n=>Math.abs(n)>.06),name+' is not silent');
      signatures.add(cue.length+':'+cue.reduce((sum,n)=>sum+n*n,0).toFixed(5));
    }
    assert.equal(signatures.size,11);
    assert.deepEqual(renderCombatCue('impact'),renderCombatCue('impact'));
    assert.equal(renderCombatCue('constructor'),null);
    assert.equal(renderCombatCue('not-a-cue'),null);
  } finally { Math.random=rng; }
}
