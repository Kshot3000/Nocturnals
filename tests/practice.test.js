// Server-hosted practice against the AI: the server plays seat 1 with ai.js,
// so the result can be trusted and Normal and Hard wins count toward daily
// wins, quests and XP. Easy counts for nothing; practice never moves rank or
// skill rating and stays out of the online match history. Every AI move is a
// logged step, so practice duels replay exactly.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {replayDuel} from '../server/replay.mjs';
import {GuestProfiles} from '../server/profiles.mjs';
import {NightLadder} from '../server/ladder.mjs';
import {domains} from '../engine.js';
import {createMatchServer} from '../server/multiplayer.mjs';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];

let clock=1_800_000_000_000;
const profiles=new GuestProfiles(),ladder=new NightLadder(profiles.db,{now:()=>clock});
const rooms=new MatchRooms(cards,{profiles,ladder,now:()=>clock});

// The human (seat 0) picks random legal moves from what the server offers.
function move(x,rng){
  const v=rooms.state(x.room,x.token),act=body=>rooms.act(x.room,x.token,{revision:v.revision,...body});
  if(v.choices.length)return act({type:'choose',choice:Math.floor(rng()*v.choices.length)});
  if(!v.actions)return null;
  if(v.phase==='mulligan')return act({type:'start',mulligan:rng()<.5?[]:[0]});
  const a=v.actions,moves=[];
  a.plays.forEach((opts,i)=>opts.forEach((_o,j)=>moves.push({type:'play',hand:i,choice:j})));
  a.attacks.forEach((ts,i)=>ts.forEach(t=>moves.push({type:'attack',slot:i,target:t})));
  a.rites.forEach((_o,j)=>moves.push({type:'rite',choice:j}));
  if(!moves.length||rng()<.15)return a.end?act({type:'end'}):null;
  return act(pick(rng,moves));
}
const same=(x,label)=>{
  const r=rooms.rooms.get(x.room),rec=rooms.replay(x.room,x.token);
  assert.deepEqual(structuredClone(replayDuel(cards,rec).s),structuredClone(r.duel.s),label+': replay matches the live duel');
  return rec;
};

// Full random practice duels at every level replay exactly; the AI never
// waits on the human's clock and only ever acts for seat 1.
let duels=0,aiSteps=0,slowest=0;
for(const [k,level] of ['easy','normal','hard','normal','hard','easy'].entries()){
  const rng=lcg(k+7),domain=domains[k],x=rooms.practice({domain,level});
  assert.equal(x.seat,0,'the human holds seat 0');
  const v0=rooms.state(x.room,x.token);
  assert.deepEqual(v0.practice,{level,rewards:level!=='easy'});
  assert.equal(v0.players[1].domain,domains[(k+1)%6],'default opponent is the next god');
  assert.throws(()=>rooms.join(x.room,{domain:'Umbral'}),/Room full/,'nobody can take the AI seat');
  let guard=0;
  while(rooms.rooms.get(x.room).duel.s.phase!=='finished'&&guard++<3000){
    const t=performance.now();move(x,rng);slowest=Math.max(slowest,performance.now()-t);
    const s=rooms.rooms.get(x.room).duel.s;
    if(s.phase==='duel')assert.ok(s.active===0||s.pending?.seat===0,'after any human action it is the human\'s move again');
  }
  // A drawn-out random duel can hit the guard; surrender ends it cleanly.
  if(rooms.rooms.get(x.room).duel.s.phase!=='finished')rooms.act(x.room,x.token,{revision:rooms.state(x.room,x.token).revision,type:'surrender'});
  const rec=same(x,level+' practice '+k);
  const ai=rec.log.filter(st=>st.type==='ai');aiSteps+=ai.length;duels++;
  assert.ok(ai.length>0,'the AI moved');
  assert.ok(ai.every(st=>st.seat===1&&st.level===level&&Number.isSafeInteger(st.seed)),'AI steps carry seat, level and seed');
  // Practice rematch starts at once and keeps the human in seat 0.
  const before=rooms.rooms.get(x.room).matchId;
  const after=rooms.act(x.room,x.token,{revision:rooms.state(x.room,x.token).revision,type:'requestRematch'});
  assert.equal(after.phase,'mulligan');assert.equal(after.seat,0);assert.notEqual(rooms.rooms.get(x.room).matchId,before);
}
assert.ok(slowest<5000,'no single request takes more than 5 s (slowest '+Math.round(slowest)+' ms)');

// A tampered AI step is refused on replay.
{
  const x=rooms.practice({domain:'Bloodmoon',level:'normal'}),rng=lcg(99);
  while(rooms.rooms.get(x.room).duel.s.phase!=='finished')if(!move(x,rng))break;
  const rec=same(x,'tamper base'),bad=structuredClone(rec),i=bad.log.findIndex(st=>st.type==='ai');
  bad.log[i].level='impossible';
  assert.throws(()=>replayDuel(cards,bad),/diverged/);
}

// Rewards: a Normal or Hard win counts toward daily wins, quests and XP; Easy
// counts for nothing. Rank, skill rating and match history never move.
const guest=profiles.create();
const win=level=>{
  const x=rooms.practice({domain:'Stormhowl',level,profileToken:guest.token});
  rooms.act(x.room,x.token,{revision:rooms.state(x.room,x.token).revision,type:'start',mulligan:[]});
  // Stormhowl's Moonrite can hit the Nightcaller: leave the AI on 1 Health.
  const s=rooms.rooms.get(x.room).duel.s;s.players[1].hp=1;s.players[0].moon=9;
  const v=rooms.state(x.room,x.token),choice=v.actions.rites.findIndex(o=>o.side===1&&o.slot===-1);
  assert.ok(choice>=0,'Moonrite can target the enemy Nightcaller');
  return rooms.act(x.room,x.token,{revision:v.revision,type:'rite',choice});
};
const startXp=ladder.view(guest.id).level.xp,rank=structuredClone(ladder.rank(guest.id));
const easy=win('easy');
assert.equal(easy.winner,0);assert.equal(easy.ladder,null,'Easy reports no rewards');
assert.equal(ladder.view(guest.id).daily.wins,0,'Easy win does not count');
assert.equal(ladder.view(guest.id).level.xp,startXp);
const normal=win('normal');
assert.equal(normal.winner,0);assert.equal(normal.ladder.ranked,false);assert.equal(normal.ladder.outcome,'win');
assert.equal(ladder.view(guest.id).daily.wins,1,'Normal win counts as a daily win');
assert.ok(normal.ladder.rewards.length>=1,'first daily win reward');
assert.ok(ladder.view(guest.id).level.xp>startXp,'XP earned');
const hard=win('hard');assert.equal(hard.ladder.outcome,'win');
assert.equal(ladder.view(guest.id).daily.wins,2,'Hard win counts too');
assert.deepEqual(ladder.rank(guest.id),rank,'rank never moves in practice');
assert.equal(ladder.rankedResults().length,0,'nothing ranked recorded');
const record=profiles.stats(guest.token);
assert.equal(record.played,0,'practice stays out of the online match history');
assert.equal(record.skill.rated,0,'and never rates skill');

// Farming: surrendering a practice duel, before or after start, and the
// instant rematch earn nothing (no XP, no daily win, no quest progress).
{
  const xp=ladder.view(guest.id).level.xp,quests=JSON.stringify(ladder.view(guest.id).quests),wins=ladder.view(guest.id).daily.wins;
  const x=rooms.practice({domain:'Umbral',level:'normal',profileToken:guest.token});
  for(let i=0;i<10;i++){
    if(i%2)rooms.act(x.room,x.token,{revision:rooms.state(x.room,x.token).revision,type:'start',mulligan:[]});
    const v=rooms.act(x.room,x.token,{revision:rooms.state(x.room,x.token).revision,type:'surrender'});
    assert.equal(v.ladder,null,'a surrendered practice duel reports no rewards');
    rooms.act(x.room,x.token,{revision:rooms.state(x.room,x.token).revision,type:'requestRematch'});
  }
  assert.equal(ladder.view(guest.id).level.xp,xp,'no XP from surrender loops');
  assert.equal(JSON.stringify(ladder.view(guest.id).quests),quests,'no quest progress');
  assert.equal(ladder.view(guest.id).daily.wins,wins);
  // A timeout forfeit pays nothing either.
  const y=rooms.practice({domain:'Umbral',level:'normal',profileToken:guest.token});
  rooms.act(y.room,y.token,{revision:rooms.state(y.room,y.token).revision,type:'start',mulligan:[]});
  clock+=rooms.turnMs+1;rooms.sweep();clock+=rooms.turnMs+1;rooms.sweep();
  const fy=rooms.state(y.room,y.token);
  assert.equal(fy.phase,'finished');assert.equal(fy.ladder,null,'forfeit pays nothing');
  assert.equal(ladder.view(guest.id).level.xp,xp);
}

// Bad input.
assert.throws(()=>rooms.practice({domain:'Umbral',level:'nightmare'}),/difficulty/);
assert.throws(()=>rooms.practice({domain:'Nobody'}),/faction/);
{const x=rooms.practice({domain:'Umbral',opponent:'Ironcrypt'});assert.equal(rooms.state(x.room,x.token).players[1].domain,'Ironcrypt','chosen opponent god');}

// Turn clock: if the human runs out of time, the turn passes and the AI plays.
{
  const x=rooms.practice({domain:'Abyssal',level:'normal'});
  rooms.act(x.room,x.token,{revision:rooms.state(x.room,x.token).revision,type:'start',mulligan:[]});
  clock+=rooms.turnMs+1;rooms.sweep();
  const v=rooms.state(x.room,x.token),s=rooms.rooms.get(x.room).duel.s;
  assert.equal(s.active,0,'the AI took its turn after the timeout');
  assert.equal(s.players[1].turn,1);assert.ok(v.deadline>clock,'the human has a fresh clock');
}

// HTTP route.
{
  const server=createMatchServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  try{
    const res=await fetch(base+'/api/practice',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({domain:'Gravebloom',level:'hard'})});
    assert.equal(res.status,201);const x=await res.json();assert.equal(x.seat,0);
    const st=await (await fetch(base+'/api/rooms/'+x.room+'/state',{headers:{authorization:'Bearer '+x.token}})).json();
    assert.equal(st.practice.level,'hard');assert.equal(st.phase,'mulligan');
    const bad=await fetch(base+'/api/practice',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({domain:'Gravebloom',level:'x'})});
    assert.equal(bad.status,400);
  }finally{server.close();}
}
console.log('Practice: '+duels+' server AI duels ('+aiSteps+' AI steps) replayed exactly; Normal/Hard wins count daily, Easy and rank untouched; slowest request '+Math.round(slowest)+' ms');
