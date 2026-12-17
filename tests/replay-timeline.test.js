// Replay timeline: random duels driven through MatchRooms rebuild into one
// frame per logged step, the last frame matches the live duel, every public
// event lands in exactly one frame, no hidden cards leak, changed or broken
// records stop with a divergence note, and the saved-replay route serves it.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {GuestProfiles} from '../server/profiles.mjs';
import {REPLAY_FORMAT,newDuel,applyStep} from '../server/replay.mjs';
import {replayTimeline,TIMELINE_STEP_LIMIT} from '../server/replay-timeline.mjs';
import {createMatchServer} from '../server/multiplayer.mjs';
import {domains} from '../engine.js';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];

function move(rooms,room,token,rng){
  const v=rooms.state(room,token),act=body=>rooms.act(room,token,{revision:v.revision,...body});
  if(v.choices.length)return act({type:'choose',choice:Math.floor(rng()*v.choices.length)});
  if(!v.actions)return null;
  if(v.phase==='mulligan')return act({type:'start',mulligan:rng()<.5?[]:[0,1]});
  const a=v.actions,moves=[];
  a.plays.forEach((opts,i)=>opts.forEach((_o,j)=>moves.push({type:'play',hand:i,choice:j})));
  a.attacks.forEach((ts,i)=>ts.forEach(t=>moves.push({type:'attack',slot:i,target:t})));
  a.rites.forEach((_o,j)=>moves.push({type:'rite',choice:j}));
  if(!moves.length||rng()<.1)return a.end?act({type:'end'}):null;
  return act(pick(rng,moves));
}
function playOut(rooms,host,guest,rng){
  let guard=0;
  while(rooms.rooms.get(host.room).duel.s.phase!=='finished'){
    assert.ok(guard++<4000,'duel ended');
    const s=rooms.rooms.get(host.room).duel.s,seat=s.pending?s.pending.seat:s.active;
    move(rooms,host.room,seat===0?host.token:guest.token,rng);
  }
}

let frames=0,events=0;
const rooms=new MatchRooms(cards);
for(const [k,[a,b]] of domains.flatMap(x=>domains.map(y=>[x,y])).entries()){
  if(k%6)continue; // 6 pairings
  const rng=lcg(100+k),host=rooms.create({domain:a}),guest=rooms.join(host.room,{domain:b});
  playOut(rooms,host,guest,rng);
  const live=rooms.rooms.get(host.room).duel.s,rec=rooms.replay(host.room,host.token);
  const t=replayTimeline(cards,rec);
  assert.equal(t.diverged,null,a+' v '+b+': no divergence');
  assert.deepEqual(t.compatibility,{ok:true,status:'current'});
  assert.equal(t.frames.length,rec.log.length+1,'one frame per step plus the opening');
  assert.equal(t.frames[0].step,null);assert.equal(t.frames[0].state.phase,'mulligan');
  t.frames.slice(1).forEach((f,i)=>{assert.equal(f.index,i+1);assert.deepEqual(f.step,rec.log[i]);});
  const last=t.frames.at(-1).state;
  assert.equal(last.phase,'finished');assert.equal(last.winner,live.winner);assert.equal(t.winner,live.winner);
  live.players.forEach((p,seat)=>{
    assert.equal(last.players[seat].hp,p.hp,'god hp matches');
    assert.equal(last.players[seat].hand,p.hand.length);assert.equal(last.players[seat].deck,p.deck.length);
    assert.deepEqual(last.players[seat].board.map(m=>m&&m.card),p.board.map(m=>m&&m.card.id),'board matches');
  });
  // Every event exactly once, in order.
  const seqs=t.frames.flatMap(f=>f.events.map(e=>e.seq));
  assert.deepEqual(seqs,Array.from({length:live.eventSeq},(_x,i)=>i+1),'events covered once each');
  assert.ok(t.frames.at(-1).events.some(e=>e.type==='result'),'result event on the last frame');
  // Every frame matches an independent rebuild: units carry the id the
  // events reference and the effective attack (auras are not in raw atk),
  // plus relics and discard counts, so a viewer never invents board state.
  const d=newDuel(cards,rec.seed,rec.seats);
  const checkFrame=fi=>{const f=t.frames[fi];d.s.players.forEach((p,seat)=>{
    assert.equal(f.state.players[seat].discard,p.discard.length,'discard count');
    assert.deepEqual(f.state.players[seat].relics.map(r=>r.card),p.relics.map(r=>r.card.id),'relics match');
    p.board.forEach((m,slot)=>{const u=f.state.players[seat].board[slot];
      if(!m)return assert.equal(u,null);
      assert.equal(u.id,m.id,'unit id');assert.equal(u.attack,d.attackValue(seat,slot),'effective attack');
      assert.equal(u.hp,m.hp);assert.equal(u.stalk,!!m.stalk);assert.equal(u.armour,m.armour||0);});
  });};
  checkFrame(0);rec.log.forEach((step,i)=>{applyStep(d,step);checkFrame(i+1);});
  // An event naming a unit resolves in the frame before or after its step.
  t.frames.forEach((f,i)=>{const ids=new Set([t.frames[i-1],f].filter(Boolean).flatMap(x=>x.state.players.flatMap(p=>p.board.filter(Boolean).map(u=>u.id))));
    f.events.forEach(e=>{if(e.unit!=null)assert.ok(ids.has(e.unit),'event unit '+e.unit+' resolves at frame '+i);});});
  // No hand or deck card lists in any frame.
  const json=JSON.stringify(t.frames.map(f=>f.state));
  assert.equal(/"hand":\[|"deck":\[/.test(json),false,'hidden zones are counts only');
  frames+=t.frames.length;events+=seqs.length;
}

// Broken, changed and foreign records.
{
  const host=rooms.create({domain:'Umbral'}),guest=rooms.join(host.room,{domain:'Abyssal'});
  playOut(rooms,host,guest,lcg(7));
  const rec=rooms.replay(host.room,host.token);
  // A step that no longer applies stops the timeline there.
  const bad=structuredClone(rec);bad.log.splice(3,0,{seat:1-bad.log[3].seat,type:'end'});
  const tb=replayTimeline(cards,bad);
  assert.equal(tb.diverged.step,3);assert.equal(tb.frames.length,4,'frames up to the divergence');
  // Rules changed: still rebuilt, flagged.
  const tweaked=structuredClone(cards);tweaked.push({...tweaked[0],id:'ZZ-999'});
  assert.equal(replayTimeline(tweaked,rec).compatibility.status,'rules-changed');
  const {version,...old}=rec;assert.equal(replayTimeline(cards,old).compatibility.status,'unversioned');
  assert.throws(()=>replayTimeline(cards,{...rec,version:{format:REPLAY_FORMAT+1,rules:version.rules}}),/newer server/);
  assert.throws(()=>replayTimeline(cards,{...rec,log:Array(TIMELINE_STEP_LIMIT+1).fill(rec.log[0])}),/too long/);
  assert.throws(()=>replayTimeline(cards,null),/Invalid replay record/);
  const lied=replayTimeline(cards,{...rec,winner:rec.winner===0?1:0});
  assert.match(lied.diverged.reason,/winner differs/);
}

// HTTP: players read the timeline of a saved match; others and anonymous get no answer.
{
  const server=createMatchServer({limiter:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    const base='http://127.0.0.1:'+server.address().port;
    const post=(p,body,tok)=>fetch(base+p,{method:'POST',headers:{'content-type':'application/json',...(tok?{authorization:'Bearer '+tok}:{})},body:JSON.stringify(body)}).then(r=>r.json());
    const a=await post('/api/profile',{}),b=await post('/api/profile',{}),c=await post('/api/profile',{});
    const host=await post('/api/rooms',{domain:'Umbral',profileToken:a.token}),guest=await post('/api/rooms/'+host.room+'/join',{domain:'Abyssal',profileToken:b.token});
    const st=await fetch(base+'/api/rooms/'+host.room+'/state',{headers:{authorization:'Bearer '+guest.token}}).then(r=>r.json());
    await post('/api/rooms/'+host.room+'/action',{revision:st.revision,type:'surrender'},guest.token);
    const id=(await fetch(base+'/api/profile',{headers:{authorization:'Bearer '+a.token}}).then(r=>r.json())).recent[0].id;
    const get=tok=>fetch(base+'/api/replays/'+id+'/timeline',tok?{headers:{authorization:'Bearer '+tok}}:{});
    const res=await get(b.token);assert.equal(res.status,200);
    const t=await res.json();
    assert.equal(t.matchId,id);assert.equal(t.diverged,null);assert.equal(t.frames.at(-1).state.phase,'finished');
    assert.equal(t.frames.at(-1).step.type,'surrender');
    assert.equal((await get(c.token)).status,404,'not a player');
    assert.equal((await get(null)).status,401,'anonymous');
    assert.equal((await fetch(base+'/api/replays/'+'0'.repeat(32)+'/timeline',{headers:{authorization:'Bearer '+a.token}})).status,404,'unknown match');
  }finally{server.close();}
}

console.log('Replay timeline: '+frames+' frames and '+events+' events from 6 random duels match the live duels; divergence, changed/old/newer records, hidden zones and HTTP route checked');
