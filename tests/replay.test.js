// Exact replays: random online duels driven only through MatchRooms' public
// actions (plus timeouts, surrenders and rematches) must rebuild move for move
// from {seed, seats, log}, and the seed must stay secret until the duel ends.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {replayDuel,seededRandom} from '../server/replay.mjs';
import {domains} from '../engine.js';
import {createMatchServer} from '../server/multiplayer.mjs';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];

// Seeded stream: deterministic, in [0,1), seed-checked.
{
  const a=seededRandom('ab'.repeat(16)),b=seededRandom('ab'.repeat(16)),c=seededRandom('cd'.repeat(16));
  const xs=Array.from({length:500},a),ys=Array.from({length:500},b),zs=Array.from({length:500},c);
  assert.deepEqual(xs,ys);assert.notDeepEqual(xs,zs);assert.ok(xs.every(x=>x>=0&&x<1));
  assert.ok(Math.abs(xs.reduce((t,x)=>t+x,0)/xs.length-.5)<.05,'roughly uniform');
  assert.throws(()=>seededRandom('nope'),/seed/);
}

let clock=0;
const rooms=new MatchRooms(cards,{now:()=>clock});
const same=(room,label)=>{
  const r=rooms.rooms.get(room.room),rec=rooms.replay(room.room,room.token);
  assert.equal(rec.matchId,r.matchId);
  const rebuilt=replayDuel(cards,rec);
  assert.deepEqual(structuredClone(rebuilt.s),structuredClone(r.duel.s),label+': replay matches the live duel');
  assert.equal(rec.winner,r.duel.s.winner);
  return rec;
};
// One seat's move from the options the server offers it.
function move(room,token,rng){
  const v=rooms.state(room,token),act=body=>rooms.act(room,token,{revision:v.revision,...body});
  if(v.choices.length)return act({type:'choose',choice:Math.floor(rng()*v.choices.length)});
  if(v.canMulligan&&rng()<.5)return act({type:'mulligan',mulligan:[0]});
  if(!v.actions)return null;
  if(v.phase==='mulligan')return act({type:'start',mulligan:rng()<.5?[]:[0,1]});
  const a=v.actions,moves=[];
  a.plays.forEach((opts,i)=>opts.forEach((_o,j)=>moves.push({type:'play',hand:i,choice:j})));
  a.attacks.forEach((ts,i)=>ts.forEach(t=>moves.push({type:'attack',slot:i,target:t})));
  a.rites.forEach((_o,j)=>moves.push({type:'rite',choice:j}));
  a.relicUses.forEach((_o,j)=>moves.push({type:'relic',choice:j}));
  a.offerings.forEach(o=>moves.push({type:'offer',slot:o.slot}));
  if(a.shard)moves.push({type:'shard'});
  if(!moves.length||rng()<.1)return a.end?act({type:'end'}):null;
  return act(pick(rng,moves));
}
const tokenFor=(host,guest,seat)=>seat===0?host.token:guest.token;

let duels=0,steps=0,timeouts=0;
for(const [k,[a,b]] of domains.flatMap(x=>domains.map(y=>[x,y])).entries()){
  if(k%3)continue; // 12 pairings keep the suite quick
  const rng=lcg(k+1),host=rooms.create({domain:a}),guest=rooms.join(host.room,{domain:b});
  // The seed is secret while the duel runs.
  assert.throws(()=>rooms.replay(host.room,host.token),/once the duel ends/);
  assert.equal(JSON.stringify(rooms.state(host.room,host.token)).includes(rooms.rooms.get(host.room).replay.seed),false,'seed never in state');
  let guard=0;
  while(rooms.rooms.get(host.room).duel.s.phase!=='finished'){
    assert.ok(guard++<4000,'duel ended');
    const s=rooms.rooms.get(host.room).duel.s;
    // Now and then let the clock run out instead of moving.
    if(rng()<.01){clock+=200_000;rooms.sweep();timeouts++;continue;}
    const seat=s.pending?s.pending.seat:s.active;
    move(host.room,tokenFor(host,guest,seat),rng);
    // The second seat can mulligan out of turn on its first turn.
    if(rooms.rooms.get(host.room).duel.s.phase!=='finished'&&rng()<.2)try{const v=rooms.state(host.room,guest.token);if(v.canMulligan)move(host.room,guest.token,rng);}catch{}
  }
  const rec=same(host,a+' v '+b);steps+=rec.log.length;duels++;
  assert.deepEqual(rooms.replay(host.room,guest.token),rec,'both seats see the same replay');
  assert.ok(rec.log.every(x=>Number.isInteger(x.seat)),'every step names its seat');
}
assert.ok(timeouts>0,'timeouts were exercised');

// Surrender, then a rematch: the finished duel stays available, the new one is secret.
{
  const host=rooms.create({domain:'Umbral'}),guest=rooms.join(host.room,{domain:'Abyssal'});
  move(host.room,host.token,lcg(9));
  const v=rooms.state(host.room,guest.token);rooms.act(host.room,guest.token,{revision:v.revision,type:'surrender'});
  const first=same(host,'surrender');assert.equal(first.log.at(-1).type,'surrender');assert.equal(first.winner,0);
  const ask=rooms.state(host.room,host.token);rooms.act(host.room,host.token,{revision:ask.revision,type:'requestRematch'});
  const ok=rooms.state(host.room,guest.token);rooms.act(host.room,guest.token,{revision:ok.revision,type:'acceptRematch'});
  assert.deepEqual(rooms.replay(host.room,host.token),first,'previous replay served during the rematch');
  assert.notEqual(rooms.rooms.get(host.room).replay.seed,first.seed,'fresh seed per duel');
  // Seats swapped for the rematch; the replay records the new order.
  assert.equal(rooms.rooms.get(host.room).replay.seats[0].domain,'Abyssal');
  assert.throws(()=>rooms.replay(host.room,'f'.repeat(64)),/Unauthorized/);
}
// A tampered log is caught, not silently replayed.
{
  const host=rooms.create({domain:'Gravebloom'}),guest=rooms.join(host.room,{domain:'Bloodmoon'});
  let rng=lcg(77),g=0;while(rooms.rooms.get(host.room).duel.s.phase!=='finished'&&g++<4000){const s=rooms.rooms.get(host.room).duel.s;move(host.room,tokenFor(host,guest,s.pending?s.pending.seat:s.active),rng);}
  const rec=same(host,'tamper base'),i=rec.log.findIndex(x=>x.type==='attack'||x.type==='play');
  if(i>=0){const bad=structuredClone(rec);bad.log.splice(i,0,{seat:bad.log[i].seat,type:'attack',slot:4,target:-1},{seat:bad.log[i].seat,type:'attack',slot:4,target:-1});
    assert.throws(()=>{const d=replayDuel(cards,bad);assert.deepEqual(structuredClone(d.s),structuredClone(rooms.rooms.get(host.room).duel.s));});}
}
// Nothing replays after the end, seats must be the server's, and the log
// keeps only the fields each action uses (no client-supplied bloat).
{
  const host=rooms.create({domain:'Umbral'}),guest=rooms.join(host.room,{domain:'Abyssal'});
  const v=rooms.state(host.room,host.token);
  rooms.act(host.room,host.token,{revision:v.revision,type:'start',mulligan:[],hand:'x'.repeat(7000),slot:{a:1},target:'y'});
  assert.deepEqual(Object.keys(rooms.rooms.get(host.room).replay.log[0]).sort(),['mulligan','seat','type']);
  const g=rooms.state(host.room,guest.token);rooms.act(host.room,guest.token,{revision:g.revision,type:'surrender'});
  const rec=same(host,'tamper guards');assert.equal(rec.winner,0);
  for(const extra of [{type:'surrender',seat:0},{type:'timeout',op:'forfeit',seat:0}])
    assert.throws(()=>replayDuel(cards,{...rec,log:[...rec.log,extra]}),/after the duel ended/);
  const wrongSeat=structuredClone(rec);wrongSeat.log[0].seat=1;
  assert.throws(()=>replayDuel(cards,wrongSeat),/wrong seat/);
  const noSeat=structuredClone(rec);noSeat.log[1]={type:'surrender',seat:7};
  assert.throws(()=>replayDuel(cards,noSeat),/no seat/);
}
// HTTP route: GET /api/rooms/:id/replay with the seat token.
{
  const server=createMatchServer({limiter:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  try{
    const post=(p,body,tok)=>fetch(base+p,{method:'POST',headers:{'content-type':'application/json',...(tok?{authorization:'Bearer '+tok}:{})},body:JSON.stringify(body)}).then(r=>r.json());
    const host=await post('/api/rooms',{domain:'Umbral'}),guest=await post('/api/rooms/'+host.room+'/join',{domain:'Bloodmoon'});
    const get=tok=>fetch(base+'/api/rooms/'+host.room+'/replay',{headers:{authorization:'Bearer '+tok}});
    assert.equal((await get(host.token)).status,409,'not before the end');
    const st=await fetch(base+'/api/rooms/'+host.room+'/state',{headers:{authorization:'Bearer '+guest.token}}).then(r=>r.json());
    await post('/api/rooms/'+host.room+'/action',{revision:st.revision,type:'surrender'},guest.token);
    const res=await get(host.token);assert.equal(res.status,200);const rec=await res.json();
    assert.equal(rec.winner,0);assert.match(rec.seed,/^[a-f0-9]{32}$/);
    assert.equal(replayDuel(cards,rec).s.winner,0);
  }finally{await new Promise(r=>server.close(r));}
}
console.log('Exact replays: '+duels+' random server duels ('+steps+' logged steps, '+timeouts+' clock expiries) rebuilt move for move; seed secret until the end; rematch, tamper and route checks passed');
