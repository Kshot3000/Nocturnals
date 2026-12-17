// Replay share links: a player mints a link anyone can open without a
// profile; minting again replaces it, unsharing revokes it, strangers can't
// mint, and links die with the replay when the store drops it.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GuestProfiles} from '../server/profiles.mjs';
import {MatchRooms} from '../server/matches.mjs';
import {createMatchServer} from '../server/multiplayer.mjs';

const cards=(await Promise.all(['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].map(async s=>JSON.parse(await readFile(new URL('../data/'+s+'.json',import.meta.url)))))).flatMap(s=>s.cards);
const surrender=(rooms,room,tok)=>{const v=rooms.state(room,tok);rooms.act(room,tok,{revision:v.revision,type:'surrender'});};
const status=fn=>{try{fn();return 200;}catch(e){return e.status;}};

{
  const profiles=new GuestProfiles(':memory:',{replayLimit:2});
  try{
    const rooms=new MatchRooms(cards,{profiles});
    const a=profiles.create(),b=profiles.create(),c=profiles.create();
    const duel=(ta,tb)=>{const h=rooms.create({domain:'Umbral',profileToken:ta}),g=rooms.join(h.room,{domain:'Abyssal',profileToken:tb});surrender(rooms,h.room,g.token);return rooms.replay(h.room,h.token);};
    const live=duel(a.token,b.token);
    // A player mints a link; it opens with no profile and equals the saved record.
    const link=profiles.shareReplay(a.token,live.matchId);
    assert.match(link.token,/^[a-f0-9]{32}$/);assert.equal(link.path,'/api/shared-replays/'+link.token);
    assert.deepEqual(profiles.sharedReplay(link.token),live);
    // Match history says which matches can be watched and which you've shared.
    const row=(tok,id)=>profiles.stats(tok).recent.find(m=>m.id===id);
    assert.equal(row(a.token,live.matchId).saved,true);assert.equal(row(a.token,live.matchId).shared,true);
    assert.equal(row(b.token,live.matchId).shared,false,"the other player's flag is their own");
    // Only a hash is stored, never the link itself or a profile id in the record.
    const rows=profiles.db.prepare('SELECT * FROM replay_shares').all();assert.equal(rows.length,1);
    assert.ok(!JSON.stringify(rows).includes(link.token));
    // Minting again replaces your link; the other player's link is separate.
    const again=profiles.shareReplay(a.token,live.matchId);assert.notEqual(again.token,link.token);
    assert.equal(status(()=>profiles.sharedReplay(link.token)),404,'old link stops working');
    const theirs=profiles.shareReplay(b.token,live.matchId);
    assert.deepEqual(profiles.sharedReplay(again.token),live);assert.deepEqual(profiles.sharedReplay(theirs.token),live);
    // A stranger can't mint or revoke (404, same as an unknown match); bad credentials are 401.
    assert.equal(status(()=>profiles.shareReplay(c.token,live.matchId)),404);
    assert.equal(status(()=>profiles.unshareReplay(c.token,live.matchId)),404);
    assert.equal(status(()=>profiles.shareReplay('f'.repeat(64),live.matchId)),401);
    assert.equal(status(()=>profiles.shareReplay(a.token,'a'.repeat(32))),404);
    // Malformed and unknown links are the same 404.
    for(const bad of ['', 'nope', 'A'.repeat(32), 'a'.repeat(32), null])assert.equal(status(()=>profiles.sharedReplay(bad)),404);
    // Unsharing revokes only your own link, once.
    assert.deepEqual(profiles.unshareReplay(a.token,live.matchId),{revoked:true});
    assert.deepEqual(profiles.unshareReplay(a.token,live.matchId),{revoked:false});
    assert.equal(status(()=>profiles.sharedReplay(again.token)),404);
    assert.equal(row(a.token,live.matchId).shared,false);assert.equal(row(b.token,live.matchId).shared,true);
    assert.deepEqual(profiles.sharedReplay(theirs.token),live);
    // When the capped store (2) drops the replay, its links die and their rows go.
    duel(a.token,c.token);duel(b.token,c.token);
    // Two more duels with later timestamps push the first one out whatever the id order.
    const before=Date.now();while(Date.now()===before){}
    duel(a.token,b.token);while(Date.now()===before+1){}duel(c.token,a.token);
    assert.equal(status(()=>profiles.savedReplay(b.token,live.matchId)),404,'oldest replay dropped');
    assert.equal(status(()=>profiles.sharedReplay(theirs.token)),404);
    assert.equal(profiles.db.prepare('SELECT count(*) AS n FROM replay_shares WHERE match_id=?').get(live.matchId).n,0);
    assert.deepEqual([row(b.token,live.matchId).saved,row(b.token,live.matchId).shared],[false,false],'dropped replay: still in history, no longer watchable');
  }finally{profiles.close();}
}
// HTTP routes.
{
  const server=createMatchServer({limiter:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  try{
    const req=(method,p,tok,body)=>fetch(base+p,{method,headers:{'content-type':'application/json',...(tok?{authorization:'Bearer '+tok}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const post=async(p,body,tok)=>(await req('POST',p,tok,body)).json();
    const a=await post('/api/profile',{}),b=await post('/api/profile',{}),c=await post('/api/profile',{});
    const host=await post('/api/rooms',{domain:'Umbral',profileToken:a.token}),guest=await post('/api/rooms/'+host.room+'/join',{domain:'Abyssal',profileToken:b.token});
    const st=await fetch(base+'/api/rooms/'+host.room+'/state',{headers:{authorization:'Bearer '+guest.token}}).then(r=>r.json());
    await post('/api/rooms/'+host.room+'/action',{revision:st.revision,type:'surrender'},guest.token);
    const id=(await fetch(base+'/api/profile',{headers:{authorization:'Bearer '+a.token}}).then(r=>r.json())).recent[0].id;
    const saved=await fetch(base+'/api/replays/'+id,{headers:{authorization:'Bearer '+a.token}}).then(r=>r.json());
    const minted=await req('POST','/api/replays/'+id+'/share',a.token);assert.equal(minted.status,201);
    const link=await minted.json();
    const open=await fetch(base+link.path);assert.equal(open.status,200);assert.equal(open.headers.get('cache-control'),'no-store');
    assert.deepEqual(await open.json(),saved,'anyone can open the link without a profile');
    // The shared timeline is the same one the players get, no profile needed.
    const mine=await fetch(base+'/api/replays/'+id+'/timeline',{headers:{authorization:'Bearer '+a.token}}).then(r=>r.json());
    const tl=await fetch(base+link.path+'/timeline');assert.equal(tl.status,200);
    const timeline=await tl.json();assert.deepEqual(timeline,mine);assert.ok(timeline.frames.length>1);
    assert.equal((await fetch(base+'/api/shared-replays/'+'0'.repeat(32)+'/timeline')).status,404);
    const flags=async tok=>(await fetch(base+'/api/profile',{headers:{authorization:'Bearer '+tok}}).then(r=>r.json())).recent[0];
    assert.equal((await flags(a.token)).shared,true);assert.equal((await flags(b.token)).shared,false);assert.equal((await flags(b.token)).saved,true);
    assert.equal((await req('POST','/api/replays/'+id+'/share')).status,401);
    assert.equal((await req('POST','/api/replays/'+id+'/share',c.token)).status,404);
    // Cross-origin minting is refused like every other API call.
    assert.equal((await fetch(base+'/api/replays/'+id+'/share',{method:'POST',headers:{authorization:'Bearer '+a.token,origin:'https://evil.example'}})).status,403);
    const del=await req('DELETE','/api/replays/'+id+'/share',a.token);assert.equal(del.status,200);assert.deepEqual(await del.json(),{revoked:true});
    assert.equal((await fetch(base+link.path)).status,404);
    assert.equal((await fetch(base+link.path+'/timeline')).status,404,'revoked link: no timeline either');
    assert.equal((await flags(a.token)).shared,false);
    assert.equal((await fetch(base+'/api/shared-replays/xyz')).status,404);
  }finally{await new Promise(r=>server.close(r));}
}
console.log('Replay share links: open without a profile, hashed at rest, re-mint replaces, per-player, revocable, strangers refused, links die with dropped replays, shared timeline, history saved/shared flags, HTTP routes passed');
