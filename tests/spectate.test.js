// Live spectating: a seated player opens a watch link; anyone holding it sees
// exactly the public part of the seat view (never a hand, peek, seen cards,
// choices, actions, ladder, seat token, room code or seed), through random
// duels, rematches, revoking and room expiry. Watching never keeps a room alive.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {domains} from '../engine.js';
import {createMatchServer} from '../server/multiplayer.mjs';
import {FairMatchRooms} from '../server/fair-matches.mjs';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];
const status=fn=>{try{fn();return 200;}catch(e){return e.status;}};
const PUBLIC=['revision','phase','active','winner','round','moonPhase','players','pending','deadline','serverNow','missed','notice','events','ranked'];
const PRIVATE=['room','seat','hand','canMulligan','peek','seen','choices','actions','ladder','offer','token','watch','watched'];

let clock=0;
const rooms=new MatchRooms(cards,{now:()=>clock});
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
// The spectator view must equal both seat views on every public field, carry
// none of the private ones, and never contain a secret string.
function check(host,guest,watch,label){
  const r=rooms.rooms.get(host.room),view=rooms.spectate(watch),seats=[rooms.state(host.room,host.token),rooms.state(host.room,guest.token)];
  assert.equal(view.spectating,true);
  for(const seat of seats)for(const k of PUBLIC)assert.deepEqual(view[k],seat[k],label+': '+k+' matches the seat view');
  for(const k of PRIVATE)assert.equal(k in view,false,label+': no '+k);
  assert.deepEqual(view.series,{wins:r.seats.map(x=>x.wins),draws:r.draws});
  assert.equal(view.rematchOffered,!!r.offer);
  const text=JSON.stringify(view);
  for(const secret of [host.token,guest.token,host.room,r.replay.seed])assert.equal(text.includes(secret),false,label+': no secret in the view');
  return view;
}

// Opening, sharing and the watched flag.
{
  const host=rooms.create({domain:'Umbral'});
  assert.equal(rooms.state(host.room,host.token).watched,false);
  const early=rooms.openWatch(host.room,host.token);
  assert.match(early.watch,/^[a-f0-9]{32}$/);assert.equal(early.path,'/api/watch/'+early.watch);
  assert.deepEqual(rooms.spectate(early.watch),{spectating:true,revision:0,serverNow:clock,phase:'waiting',deadline:null},'a waiting room is watchable');
  const guest=rooms.join(host.room,{domain:'Abyssal'});
  const before=rooms.state(host.room,guest.token).revision;
  assert.deepEqual(rooms.openWatch(host.room,guest.token),early,'one link per room, either seat gets it');
  assert.equal(rooms.state(host.room,guest.token).revision,before,'opening a link never makes a pending action stale');
  assert.equal(rooms.state(host.room,host.token).watched,true);assert.equal(rooms.state(host.room,guest.token).watched,true);
  assert.equal(status(()=>rooms.openWatch(host.room,'f'.repeat(64))),401,'strangers cannot open a link');
  assert.equal(status(()=>rooms.closeWatch(host.room,'f'.repeat(64))),401,'or close one');
  for(const bad of ['', 'nope', 'A'.repeat(32), 'a'.repeat(32), early.watch.toUpperCase(), null, undefined, 42])assert.equal(status(()=>rooms.spectate(bad)),404);
  check(host,guest,early.watch,'opening');
  // Closing revokes it once; reopening mints a new link.
  assert.deepEqual(rooms.closeWatch(host.room,host.token),{revoked:true});
  assert.deepEqual(rooms.closeWatch(host.room,guest.token),{revoked:false});
  assert.equal(status(()=>rooms.spectate(early.watch)),404);assert.equal(rooms.state(host.room,host.token).watched,false);
  const again=rooms.openWatch(host.room,guest.token);assert.notEqual(again.watch,early.watch);check(host,guest,again.watch,'reopened');
  assert.equal(rooms.watchers.size,1);
}

// Random duels: the spectator follows every step, rematches included.
let duels=0,steps=0;
for(const [k,[a,b]] of domains.flatMap(x=>domains.map(y=>[x,y])).entries()){
  if(k%6)continue; // 6 pairings keep the suite quick
  const rng=lcg(k+7),host=rooms.create({domain:a}),guest=rooms.join(host.room,{domain:b});
  const {watch}=rooms.openWatch(host.room,rng()<.5?host.token:guest.token);
  for(let game=0;game<2;game++){
    let guard=0;
    while(rooms.rooms.get(host.room).duel.s.phase!=='finished'&&guard++<600){
      const d=rooms.rooms.get(host.room).duel,s=d.s,seat=s.pending?s.pending.seat:s.active;
      // Seat order flips on a rematch, so find the token that holds this seat.
      const r=rooms.rooms.get(host.room),tok=[host.token,guest.token].find(t=>r.seats.findIndex(x=>x.token===t)===seat);
      if(rng()<.03){clock+=200000;rooms.sweep();}else if(!move(host.room,tok,rng))rooms.act(host.room,tok,{revision:rooms.state(host.room,tok).revision,type:'surrender'});
      check(host,guest,watch,'duel '+k+' game '+game+' step '+guard);steps++;
    }
    assert.equal(rooms.spectate(watch).phase,'finished');duels++;
    if(game===0){
      const r=rooms.rooms.get(host.room),t=r.seats[0].token,u=r.seats[1].token;
      rooms.act(host.room,t,{revision:rooms.state(host.room,t).revision,type:'requestRematch'});
      assert.equal(check(host,guest,watch,'offer').rematchOffered,true);
      rooms.act(host.room,u,{revision:rooms.state(host.room,u).revision,type:'acceptRematch'});
      const v=check(host,guest,watch,'rematch');assert.equal(v.phase,'mulligan');assert.equal(v.series.wins.reduce((x,y)=>x+y,0)+v.series.draws,1);
    }
  }
}
assert.ok(duels>=12&&steps>200,'spectated '+duels+' duels over '+steps+' steps');

// Watching never keeps a room alive; the link dies with the room.
{
  const ttl=new MatchRooms(cards,{now:()=>clock,ttlMs:1000});
  const host=ttl.create({domain:'Stormhowl'}),guest=ttl.join(host.room,{domain:'Ironcrypt'}),{watch}=ttl.openWatch(host.room,host.token);
  clock+=600;assert.equal(ttl.spectate(watch).phase,'mulligan');
  clock+=600;assert.equal(status(()=>ttl.spectate(watch)),404,'spectating at 600 ms did not keep the room alive past its 1000 ms ttl');
  assert.equal(ttl.rooms.size,0);assert.equal(ttl.watchers.size,0);
  assert.equal(status(()=>ttl.state(host.room,guest.token)),404);
}

// HTTP routes.
{
  const server=createMatchServer({limiter:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  try{
    const req=(method,p,tok,body)=>fetch(base+p,{method,headers:{'content-type':'application/json',...(tok?{authorization:'Bearer '+tok}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const host=await (await req('POST','/api/rooms',null,{domain:'Gravebloom'})).json(),guest=await (await req('POST','/api/rooms/'+host.room+'/join',null,{domain:'Bloodmoon'})).json();
    assert.equal((await req('POST','/api/rooms/'+host.room+'/watch')).status,401);
    assert.equal((await fetch(base+'/api/rooms/'+host.room+'/watch',{method:'POST',headers:{authorization:'Bearer '+host.token,origin:'https://evil.example'}})).status,403,'cross-origin refused');
    const opened=await req('POST','/api/rooms/'+host.room+'/watch',host.token);assert.equal(opened.status,201);
    const link=await opened.json();
    const open=await fetch(base+link.path);assert.equal(open.status,200);assert.equal(open.headers.get('cache-control'),'no-store');
    const view=await open.json(),seat=await (await req('GET','/api/rooms/'+host.room+'/state',guest.token)).json();
    for(const k of PUBLIC)if(k!=='serverNow')assert.deepEqual(view[k],seat[k],'HTTP '+k);
    assert.equal(seat.watched,true);assert.equal('hand' in view,false);
    const text=JSON.stringify(view);for(const s of [host.token,guest.token,host.room])assert.equal(text.includes(s),false);
    const del=await req('DELETE','/api/rooms/'+host.room+'/watch',guest.token);assert.equal(del.status,200);assert.deepEqual(await del.json(),{revoked:true});
    assert.equal((await fetch(base+link.path)).status,404);
    assert.equal((await fetch(base+'/api/watch/'+'0'.repeat(32))).status,404);
    assert.equal((await fetch(base+'/api/watch/xyz')).status,404);
  }finally{await new Promise(r=>server.close(r));}
}

// Fair-play rooms (#10) are watchable too, and the spectator gets none of the
// fair record: no opening, transcript, server seeds, deck salts or tickets.
{
  const fair=new FairMatchRooms(cards,{now:()=>clock});
  const t1=fair.issueTicket(),t2=fair.issueTicket();
  const host=fair.create({domain:'Umbral',fairTicket:t1.ticket,clientSeed:'a'.repeat(64)});
  const guest=fair.join(host.room,{domain:'Abyssal',fairTicket:t2.ticket,clientSeed:'b'.repeat(64)});
  const {watch}=fair.openWatch(host.room,host.token),r=fair.rooms.get(host.room);
  assert.equal(r.replay,null,'fair rooms log no plain replay');
  assert.ok(fair.state(host.room,host.token).fair,'seats still see the fair opening');
  const secrets=[host.token,guest.token,host.room,t1.ticket,t2.ticket,...r.fair.secrets.serverSeeds,...r.fair.secrets.decks.map(d=>d.salt)];
  for(const stage of ['mulligan','duel']){
    const view=fair.spectate(watch);
    assert.equal(view.phase,stage);
    for(const k of [...PRIVATE,'fair','transcript','opening','receipt','anchor'])assert.equal(k in view,false,'fair spectator: no '+k);
    const text=JSON.stringify(view);
    for(const secret of secrets)assert.equal(text.includes(secret),false,'fair spectator: no secret in the view');
    if(stage==='mulligan')fair.act(host.room,host.token,{revision:fair.state(host.room,host.token).revision,type:'start',mulligan:[]});
  }
}
console.log('Live spectating: watch links (one per room, either seat, revocable, no revision bump), spectator view equals the public seat view over '+duels+' random duels / '+steps+' steps incl. timeouts and rematches, no hidden info or secrets, rooms expire under watchers, fair rooms leak no seeds/salts/transcript, HTTP routes passed');
