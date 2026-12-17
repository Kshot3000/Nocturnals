// Single-elimination tournaments with deck commitments (server/tournaments.mjs).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {Tournaments,deckCommitment} from '../server/tournaments.mjs';
import {GuestProfiles} from '../server/profiles.mjs';
import {NightLadder} from '../server/ladder.mjs';
import {starter} from '../engine.js';
import {createMatchServer} from '../server/multiplayer.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const deckOf=d=>starter(cards,d).map(c=>c.id);
const status=(fn,code,pattern)=>{try{fn();}catch(e){assert.equal(e.status,code,e.message);if(pattern)assert.match(e.message,pattern);return;}assert.fail('expected '+code);};

let clock=1_800_000_000_000;
const profiles=new GuestProfiles(),ladder=new NightLadder(profiles.db,{now:()=>clock});
const rooms=new MatchRooms(cards,{profiles,ladder,now:()=>clock});
const cups=new Tournaments(rooms);
const gods=['Gravebloom','Bloodmoon','Umbral','Abyssal','Stormhowl','Ironcrypt'];

// Creating: a name and a bracket size of 4, 8 or 16.
for(const name of [undefined,'','   ','x'.repeat(41),'bad\nname'])status(()=>cups.create({name,size:4}),400,/Name/);
for(const size of [2,3,6,32,'8'])status(()=>cups.create({name:'Cup',size}),400,/size/);
status(()=>cups.view('0123456789abcdef'),404);

// Signing up needs a guest profile and a legal, complete deck; one entry each.
{
  const t=cups.create({name:'  Lantern Cup ',size:4});
  assert.equal(t.name,'Lantern Cup');assert.equal(t.phase,'open');
  const p=profiles.create().token;
  status(()=>cups.join(t.tournament,{domain:'Umbral',deck:deckOf('Umbral')}),401,/profile/);
  status(()=>cups.join(t.tournament,{domain:'Umbral',profileToken:p}),400,/deck/);
  status(()=>cups.join(t.tournament,{domain:'Umbral',deck:deckOf('Umbral').slice(1),profileToken:p}),400,/Illegal deck/);
  status(()=>cups.join(t.tournament,{domain:'Umbral',deck:deckOf('Umbral'),profileToken:'f'.repeat(64)}),401);
  const e=cups.join(t.tournament,{domain:'Umbral',deck:deckOf('Umbral'),profileToken:p});
  status(()=>cups.join(t.tournament,{domain:'Umbral',deck:deckOf('Umbral'),profileToken:p}),409,/already entered/);
  assert.deepEqual(cups.list().tournaments.find(x=>x.tournament===t.tournament),{tournament:t.tournament,name:'Lantern Cup',size:4,entrants:1});
  status(()=>cups.leave(t.tournament,'0'.repeat(64)),401);
  assert.deepEqual(cups.leave(t.tournament,e.entry),{left:true});
  assert.equal(cups.view(t.tournament).entrants,0);
}

// A full 8-player bracket runs to a champion.
const t=cups.create({name:'First Night Open',size:8});
const entries=[],secrets=[];
for(let i=0;i<8;i++){
  const p=profiles.create().token,domain=gods[i%6];
  const e=cups.join(t.tournament,{domain,deck:deckOf(domain),profileToken:p});
  assert.match(e.commitment,/^[a-f0-9]{64}$/);
  entries.push({...e,domain});secrets.push(p,e.entry);
}
let v=cups.view(t.tournament);
assert.equal(v.phase,'running');assert.equal(v.round,1);assert.equal(v.rounds[0].length,4);
assert.equal(cups.list().tournaments.some(x=>x.tournament===t.tournament),false,'a running tournament is no longer listed');
status(()=>cups.join(t.tournament,{domain:'Umbral',deck:deckOf('Umbral'),profileToken:profiles.create().token}),409,/closed/);
status(()=>cups.leave(t.tournament,entries[0].entry),409);
// The public view hides decks, salts, profiles and every token.
const text=JSON.stringify(v);
assert.equal(v.players.some(p=>'deck' in p||'salt' in p),false);
for(const s of secrets)assert.equal(text.includes(s),false,'no credential in the public view');
for(const room of [...rooms.rooms.values()].filter(r=>r.tournament===t.tournament))for(const seat of room.seats)assert.equal(text.includes(seat.token),false);

// Each entrant finds its own room and seat token through its entry token.
const mine=x=>cups.view(t.tournament,x.entry).you;
status(()=>cups.view(t.tournament,'0'.repeat(64)),401);
const commitments=new Set();
for(const x of entries){
  const you=mine(x);
  assert.ok(you.match,'every entrant has a round-one match');
  const st=rooms.state(you.match.room,you.match.token);
  assert.equal(st.seat,you.match.seat);assert.equal(st.tournament,t.tournament);assert.equal(st.ranked,false);
  assert.equal(st.players[st.seat].domain,x.domain);
  commitments.add(v.players[you.number-1].commitment);
}
assert.equal(commitments.size,8,'each entrant has its own commitment');

// Seat 0 of every live match surrenders; the bracket advances by itself.
const finishRound=()=>{
  // Snapshot first: the last surrender of a round already opens the next one.
  const live=entries.map(mine).filter(you=>you.match&&you.match.seat===0);
  for(const you of live){
    const st=rooms.state(you.match.room,you.match.token);
    rooms.act(you.match.room,you.match.token,{revision:st.revision,type:'surrender'});
    // A tournament duel never offers a rematch.
    const after=rooms.state(you.match.room,you.match.token);
    status(()=>rooms.act(you.match.room,you.match.token,{revision:after.revision,type:'requestRematch'}),409,/no rematch/);
  }
};
finishRound();
v=cups.view(t.tournament);
assert.equal(v.round,2);assert.equal(v.rounds[0].every(m=>m.winner!==null),true);assert.equal(v.rounds[1].length,2);
assert.equal(v.players.filter(p=>p.out).length,4);
for(const x of entries){const you=mine(x);assert.equal(!!you.match,!you.out);}

// A draw is replayed in the same room with the seats swapped.
{
  const x=entries.find(e=>mine(e).match),you=mine(x),r=rooms.rooms.get(you.match.room);
  const first=r.seats[0].token;
  r.duel.s.phase='finished';r.duel.s.winner='draw';
  v=cups.view(t.tournament);
  assert.equal(v.rounds[1].some(m=>m.winner!==null),false,'a draw decides nothing');
  assert.equal(r.duel.s.phase,'mulligan');assert.equal(r.seats[1].token,first);assert.equal(r.draws,1);
  assert.equal(mine(x).match.seat,1-you.match.seat,'the entrant view follows the swapped seat');
}
finishRound();
v=cups.view(t.tournament);assert.equal(v.round,3);assert.equal(v.rounds[2].length,1);

// The final is abandoned: the tournament runs the turn clock itself, so
// timeouts forfeit it even though nobody polls the room.
for(let i=0;i<10&&cups.view(t.tournament).phase==='running';i++){clock+=rooms.turnMs+1;cups.sweep();}
v=cups.view(t.tournament);
assert.equal(v.phase,'finished');assert.ok(v.champion>=1&&v.champion<=8);
assert.equal(v.players.filter(p=>!p.out).length,1);assert.equal(v.players[v.champion-1].out,false);
const champ=entries.find(x=>mine(x).number===v.champion);assert.equal(mine(champ).champion,true);
// Every deck and salt is revealed and matches its sign-up commitment.
for(const p of v.players){assert.equal(deckCommitment(p.domain,p.deck,p.salt),p.commitment);assert.deepEqual(p.deck,deckOf(p.domain));}
// Tournament duels are ordinary casual matches for profiles and daily rewards.
const record=profiles.stats(secrets[0]);assert.ok(record.played>=1,'matches are recorded for the profile');

// A full room limit only delays a match.
{
  const tight=new MatchRooms(cards,{profiles,ladder,now:()=>clock,limit:1});
  const small=new Tournaments(tight);
  const c=small.create({name:'Tight',size:4});
  for(let i=0;i<4;i++)small.join(c.tournament,{domain:gods[i],deck:deckOf(gods[i]),profileToken:profiles.create().token});
  let w=small.view(c.tournament);
  assert.deepEqual(w.rounds[0].map(m=>m.started),[true,false]);
  tight.rooms.clear();small.sweep();
  w=small.view(c.tournament);assert.equal(w.rounds[0][1].started,true);
}

// Over HTTP.
{
  const server=createMatchServer({limiter:null});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  const call=async(method,path,body,token)=>{const r=await fetch(base+path,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  const made=await call('POST','/api/tournaments',{name:'Web Cup',size:4});
  assert.equal(made.status,201);
  assert.equal((await call('GET','/api/tournaments')).body.tournaments.some(x=>x.tournament===made.body.tournament),true);
  const joined=[];
  for(const d of ['Umbral','Abyssal','Stormhowl','Ironcrypt']){
    const p=(await call('POST','/api/profile')).body.token;
    const j=await call('POST','/api/tournaments/'+made.body.tournament+'/join',{domain:d,deck:deckOf(d),profileToken:p});
    assert.equal(j.status,201,JSON.stringify(j.body));joined.push(j.body);
  }
  const view=await call('GET','/api/tournaments/'+made.body.tournament,null,joined[0].entry);
  assert.equal(view.status,200);assert.equal(view.body.phase,'running');
  const st=await call('GET','/api/rooms/'+view.body.you.match.room+'/state',null,view.body.you.match.token);
  assert.equal(st.status,200);assert.equal(st.body.tournament,made.body.tournament);
  assert.equal((await call('GET','/api/tournaments/'+made.body.tournament,null,'0'.repeat(64))).status,401);
  assert.equal((await call('GET','/api/tournaments/ffffffffffffffff')).status,404);
  server.close();
}
// Brackets survive a server restart (saved in the profiles database).
{
  const dir=mkdtempSync(join(tmpdir(),'nocturnals-cups-')),file=join(dir,'profiles.sqlite');
  const boot=()=>{const p=new GuestProfiles(file),l=new NightLadder(p.db,{now:()=>clock}),r=new MatchRooms(cards,{profiles:p,ladder:l,now:()=>clock});return {p,r,c:new Tournaments(r)};};
  let srv=boot();
  // An open tournament keeps its sign-ups, and leaving still works after a restart.
  const open=srv.c.create({name:'Restart Open',size:4});
  const guests=[0,1,2,3].map(()=>srv.p.create().token);
  const early=srv.c.join(open.tournament,{domain:'Umbral',deck:deckOf('Umbral'),profileToken:guests[0]});
  const leaver=srv.c.join(open.tournament,{domain:'Abyssal',deck:deckOf('Abyssal'),profileToken:guests[1]});
  // A running tournament with one match decided and one still being played.
  const run=srv.c.create({name:'Restart Cup',size:4});
  const players=gods.slice(0,4).map(domain=>({domain,guest:srv.p.create().token}));
  for(const x of players)Object.assign(x,srv.c.join(run.tournament,{domain:x.domain,deck:deckOf(x.domain),profileToken:x.guest}));
  const me=(c,x)=>c.view(run.tournament,x.entry).you;
  const decided=players.find(x=>me(srv.c,x).match.seat===0);
  const m0=me(srv.c,decided).match;
  srv.r.act(m0.room,m0.token,{revision:srv.r.state(m0.room,m0.token).revision,type:'surrender'});
  const live=players.find(x=>{const y=me(srv.c,x);return y.match&&y.match.room!==m0.room;});
  const oldLive=me(srv.c,live).match;
  const before=srv.c.view(run.tournament);
  assert.equal(before.rounds[0].filter(m=>m.winner!==null).length,1);
  // Nothing secret is stored: no entry tokens, guest credentials or seat tokens.
  const rows=srv.p.db.prepare('SELECT record FROM tournaments').all().map(r=>r.record).join('\n');
  for(const x of players){assert.equal(rows.includes(x.entry),false);assert.equal(rows.includes(x.guest),false);}
  for(const g of guests)assert.equal(rows.includes(g),false);
  assert.equal(rows.includes(early.entry),false);
  srv.p.close();

  srv=boot();   // restart: rooms are gone, brackets are not
  const after=srv.c.view(run.tournament);
  assert.equal(after.phase,'running');assert.equal(after.round,1);
  assert.deepEqual(after.players.map(p=>p.commitment),before.players.map(p=>p.commitment),'commitments are unchanged');
  assert.deepEqual(after.rounds[0].map(m=>m.winner),before.rounds[0].map(m=>m.winner),'the decided match stays decided');
  assert.equal(after.rounds[0].every(m=>m.winner!==null||m.started),true,'the unfinished match is replayed in a new room');
  const fresh=me(srv.c,live).match;
  assert.ok(fresh&&fresh.room!==oldLive.room,'entry tokens still find the replayed match');
  status(()=>srv.r.state(oldLive.room,oldLive.token),404);
  const st=srv.r.state(fresh.room,fresh.token);
  assert.equal(st.tournament,run.tournament);assert.equal(st.phase,'mulligan');assert.equal(st.players[st.seat].domain,live.domain);
  // The replayed duel still uses the locked deck and counts for the right profile.
  const room=srv.r.rooms.get(fresh.room);
  assert.deepEqual(room.seats[fresh.seat].deck,deckOf(live.domain));
  assert.equal(room.seats[fresh.seat].profile,srv.p.authenticate(live.guest));
  assert.equal(me(srv.c,decided).out,true,'the player who surrendered before the restart stays out');
  srv.r.act(fresh.room,fresh.token,{revision:st.revision,type:'surrender'});
  // The final opens, is played out, and the result is saved.
  const finalists=players.filter(x=>me(srv.c,x).match);
  assert.equal(finalists.length,2);assert.equal(srv.c.view(run.tournament).round,2);
  const f=me(srv.c,finalists[0]).match;
  srv.r.act(f.room,f.token,{revision:srv.r.state(f.room,f.token).revision,type:'surrender'});
  const done=srv.c.view(run.tournament);
  assert.equal(done.phase,'finished');assert.equal(done.champion,me(srv.c,finalists[1]).number);
  // The open tournament came back with its entrants.
  assert.equal(srv.c.view(open.tournament).entrants,2);
  assert.deepEqual(srv.c.leave(open.tournament,leaver.entry),{left:true});
  status(()=>srv.c.leave(open.tournament,leaver.entry),401);
  const p1=srv.p.stats(players[0].guest);assert.ok(p1.played>=1,'tournament results are recorded across the restart');
  srv.p.close();

  srv=boot();   // a finished tournament is kept, with every deck revealed
  const shown=srv.c.view(run.tournament);
  assert.equal(shown.phase,'finished');assert.equal(shown.champion,done.champion);
  for(const p of shown.players)assert.equal(deckCommitment(p.domain,p.deck,p.salt),p.commitment);
  assert.equal(srv.c.view(open.tournament).entrants,1);
  assert.equal(srv.c.view(open.tournament,early.entry).you.number,1);
  // Expired tournaments are removed from the database too.
  clock+=srv.c.ttlMs+1;srv.c.sweep();
  assert.equal(srv.p.db.prepare('SELECT count(*) AS n FROM tournaments').get().n,0);
  srv.p.close();
  rmSync(dir,{recursive:true,force:true});
}

// Only server code can seat a profile by id: a string "profile" field in a
// request body is ignored, and a guest credential is still required.
{
  const r=rooms.create({domain:'Umbral',deck:deckOf('Umbral'),profile:'0'.repeat(32)});
  assert.equal(rooms.rooms.get(r.room).seats[0].profile,null);
  rooms.rooms.delete(r.room);
}

console.log('Tournaments: sign-up rules, locked decks with commitments revealed at the end, 8-player bracket to a champion, draws replayed, abandoned finals time out, busy server retried, brackets survive restarts, HTTP routes');
