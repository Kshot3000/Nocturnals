// Saved replays: recorded matches keep their exact replay, only the guests
// who played can read it, anonymous duels aren't saved, and the store is capped.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GuestProfiles} from '../server/profiles.mjs';
import {MatchRooms} from '../server/matches.mjs';
import {replayDuel} from '../server/replay.mjs';
import {createMatchServer} from '../server/multiplayer.mjs';

const cards=(await Promise.all(['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].map(async s=>JSON.parse(await readFile(new URL('../data/'+s+'.json',import.meta.url)))))).flatMap(s=>s.cards);
const surrender=(rooms,room,tok)=>{const v=rooms.state(room,tok);rooms.act(room,tok,{revision:v.revision,type:'surrender'});};

{
  const profiles=new GuestProfiles(':memory:',{replayLimit:2});
  try{
    const rooms=new MatchRooms(cards,{profiles});
    const a=profiles.create(),b=profiles.create(),c=profiles.create();
    // Profile vs profile: saved, both players can read it, a third guest can't.
    const host=rooms.create({domain:'Umbral',profileToken:a.token}),guest=rooms.join(host.room,{domain:'Abyssal',profileToken:b.token});
    surrender(rooms,host.room,guest.token);
    const live=rooms.replay(host.room,host.token);
    const recent=profiles.stats(a.token).recent[0];assert.equal(recent.id,live.matchId);
    assert.deepEqual(profiles.savedReplay(a.token,live.matchId),live,'saved replay equals the live one');
    assert.deepEqual(profiles.savedReplay(b.token,live.matchId),live);
    assert.equal(replayDuel(cards,profiles.savedReplay(a.token,live.matchId)).s.winner,0);
    assert.throws(()=>profiles.savedReplay(c.token,live.matchId),e=>e.status===404,'non-players get 404');
    assert.throws(()=>profiles.savedReplay(a.token,'0'.repeat(32)),e=>e.status===404);
    assert.throws(()=>profiles.savedReplay(a.token,'nope'),e=>e.status===404);
    assert.throws(()=>profiles.savedReplay('f'.repeat(64),live.matchId),e=>e.status===401);
    // A sweep after recording doesn't save twice or change it.
    rooms.sweep();assert.equal(profiles.db.prepare('SELECT count(*) AS n FROM replays').get().n,1);
    // Rematch: the new duel gets its own saved replay.
    let v=rooms.state(host.room,host.token);rooms.act(host.room,host.token,{revision:v.revision,type:'requestRematch'});
    v=rooms.state(host.room,guest.token);rooms.act(host.room,guest.token,{revision:v.revision,type:'acceptRematch'});
    surrender(rooms,host.room,host.token);
    const second=rooms.replay(host.room,host.token);assert.notEqual(second.matchId,live.matchId);
    assert.deepEqual(profiles.savedReplay(b.token,second.matchId),second);
    // Anonymous vs anonymous: nothing to own it, not saved.
    const x=rooms.create({domain:'Umbral'}),y=rooms.join(x.room,{domain:'Bloodmoon'});surrender(rooms,x.room,y.token);
    assert.equal(profiles.db.prepare('SELECT count(*) AS n FROM replays').get().n,2);
    // Profile vs anonymous: saved for the profile. The cap (2) drops the oldest.
    const p=rooms.create({domain:'Gravebloom',profileToken:c.token}),q=rooms.join(p.room,{domain:'Abyssal'});surrender(rooms,p.room,q.token);
    const third=rooms.replay(p.room,p.token);
    assert.deepEqual(profiles.savedReplay(c.token,third.matchId),third);
    assert.equal(profiles.db.prepare('SELECT count(*) AS n FROM replays').get().n,2);
    // Same millisecond for every match here, so the cap falls back to id order; just check one of the first two is gone.
    const kept=[live,second].filter(r=>{try{profiles.savedReplay(a.token,r.matchId);return true;}catch{return false;}});
    assert.equal(kept.length,1);
    // A record for a match that was never recorded is refused.
    assert.equal(profiles.saveReplay({...live,matchId:'a'.repeat(32)},1),false);
    // The saved record carries no profile ids.
    const json=JSON.stringify(third);for(const t of [a,b,c])assert.ok(!json.includes(profiles.authenticate(t.token)));
  }finally{profiles.close();}
}
// A transient replay-save failure must not lose the replay: the result is
// recorded, and a later sweep retries the save.
{
  const profiles=new GuestProfiles(':memory:');
  try{
    const real=profiles.saveReplay.bind(profiles);let calls=0,failing=true;
    profiles.saveReplay=(...a)=>{calls++;if(failing)throw Error('transient db hiccup');return real(...a);};
    const rooms=new MatchRooms(cards,{profiles});
    const a=profiles.create(),b=profiles.create();
    const host=rooms.create({domain:'Umbral',profileToken:a.token}),guest=rooms.join(host.room,{domain:'Abyssal',profileToken:b.token});
    surrender(rooms,host.room,guest.token);
    assert.equal(profiles.stats(a.token).played,1,'the result is recorded even when the replay save fails');
    assert.equal(profiles.db.prepare('SELECT count(*) AS n FROM replays').get().n,0);
    failing=false;rooms.sweep();
    assert.equal(profiles.db.prepare('SELECT count(*) AS n FROM replays').get().n,1,'a later sweep retries the replay save');
    assert.deepEqual(profiles.savedReplay(a.token,profiles.stats(a.token).recent[0].id),rooms.replay(host.room,host.token));
    const settled=calls;rooms.sweep();assert.equal(calls,settled,'a saved replay is not saved again');
  }finally{profiles.close();}
}
// HTTP route.
{
  const server=createMatchServer({limiter:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  try{
    const post=(p,body,tok)=>fetch(base+p,{method:'POST',headers:{'content-type':'application/json',...(tok?{authorization:'Bearer '+tok}:{})},body:JSON.stringify(body)}).then(r=>r.json());
    const a=await post('/api/profile',{}),b=await post('/api/profile',{}),c=await post('/api/profile',{});
    const host=await post('/api/rooms',{domain:'Umbral',profileToken:a.token}),guest=await post('/api/rooms/'+host.room+'/join',{domain:'Bloodmoon',profileToken:b.token});
    const st=await fetch(base+'/api/rooms/'+host.room+'/state',{headers:{authorization:'Bearer '+guest.token}}).then(r=>r.json());
    await post('/api/rooms/'+host.room+'/action',{revision:st.revision,type:'surrender'},guest.token);
    const profile=await fetch(base+'/api/profile',{headers:{authorization:'Bearer '+a.token}}).then(r=>r.json());
    const get=tok=>fetch(base+'/api/replays/'+profile.recent[0].id,{headers:{authorization:'Bearer '+tok}});
    const res=await get(b.token);assert.equal(res.status,200);const rec=await res.json();
    assert.equal(rec.winner,0);assert.equal(replayDuel(cards,rec).s.winner,0);
    assert.equal((await get(c.token)).status,404);
    assert.equal((await fetch(base+'/api/replays/'+profile.recent[0].id)).status,401);
  }finally{await new Promise(r=>server.close(r));}
}
console.log('Saved replays: kept with recorded matches, players only, rematches separate, anonymous duels skipped, capped, transient save failure retried, no profile ids, HTTP route passed');
