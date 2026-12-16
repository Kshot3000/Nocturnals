// Ranked matchmaking: wait for a fair opponent (rank band, then settled
// Glicko-2 skill), widen the band while waiting, and accept anyone after the
// patience window. Casual stays first come, first served.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GuestProfiles} from '../server/profiles.mjs';
import {MatchRooms} from '../server/matches.mjs';

const cards=['first-night','awakening'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
// Fresh profiles, a fake clock and a stub ladder whose rank steps the test
// controls, so only pairing is under test.
function setup(options={}){
  const profiles=new GuestProfiles(),steps=new Map();let clock=1_000_000;
  const ladder={rank:id=>({step:steps.get(id)??0}),record:()=>null};
  const rooms=new MatchRooms(cards,{profiles,ladder,now:()=>clock,...options});
  const guest=(rating,step=0,rd=60)=>{const g=profiles.create(),id=profiles.authenticate(g.token);steps.set(id,step);
    if(rating!==undefined)profiles.db.prepare('INSERT OR REPLACE INTO ratings VALUES(?,?,?,?,?)').run(id,rating,rd,0.06,10);return {...g,id};};
  const queue=(g,ranked=true)=>rooms.enqueue({domain:'Umbral',ranked,profileToken:g.token});
  const host=res=>{assert.equal(res.status,'matched');return rooms.rooms.get(res.match.room).seats[0].profile;};
  const players=res=>{assert.equal(res.status,'matched');return rooms.rooms.get(res.match.room).seats.map(s=>s.profile);};
  return {profiles,rooms,guest,queue,host,players,tick:ms=>{clock+=ms;}};
}

// Close rank and skill pair at once, oldest ticket hosts.
{
  const t=setup(),a=t.guest(1500,4),b=t.guest(1600,6);
  assert.equal(t.queue(a).status,'waiting');
  assert.deepEqual(t.players(t.queue(b)),[a.id,b.id],'within one tier and 200 skill');
}
// Far rank waits; the band widens by a tier every 10 s.
{
  const t=setup(),low=t.guest(undefined,0),high=t.guest(undefined,5);
  const first=t.queue(low);assert.equal(t.queue(high).status,'waiting','5 divisions apart is outside the first band');
  t.tick(9_999);assert.equal(t.rooms.queueStatus(first.ticket).status,'waiting');
  t.tick(1);assert.deepEqual(t.players(t.rooms.queueStatus(first.ticket)),[low.id,high.id],'band reaches 6 divisions at 10 s');
}
// Settled skill gaps wait too, widening at 20 points a second.
{
  const t=setup(),a=t.guest(1500),b=t.guest(1800);
  const first=t.queue(a),second=t.queue(b);assert.equal(second.status,'waiting','300 apart at 0 s');
  t.tick(4_000);assert.equal(t.rooms.queueStatus(second.ticket).status,'waiting','280 allowed at 4 s');
  t.tick(1_000);assert.deepEqual(t.players(t.rooms.queueStatus(second.ticket)),[a.id,b.id],'300 allowed at 5 s');
  assert.equal(t.rooms.queueStatus(first.ticket).status,'matched','both tickets see the match');
}
// Provisional or unrated estimates never hold a player back on skill.
{
  const t=setup(),settled=t.guest(2200),fresh=t.guest(),shaky=t.guest(900,0,200);
  t.queue(settled);
  assert.equal(t.host(t.queue(fresh)),settled.id,'unrated pairs on rank alone');
  t.queue(settled);
  assert.equal(t.host(t.queue(shaky)),settled.id,'provisional rd pairs on rank alone');
}
// Among acceptable opponents: closest rank, then closest skill, then oldest.
{
  const t=setup({patienceMs:10**9}),late=t.guest(1500,6);
  // Three waiting players who can't pair with each other: steps 6 and 2 are
  // 4 apart, and the two step-2 players are 400 apart in skill.
  const lt=t.queue(late),far=t.guest(1300,2),near=t.guest(1700,2);t.queue(far);t.queue(near);
  assert.equal(t.rooms.queue.size,3);
  assert.equal(t.host(t.queue(t.guest(1500,3))),far.id,'rank 3: step 2 (gap 1) beats step 6 (gap 3); equal skill gaps go oldest first');
  assert.equal(t.host(t.queue(t.guest(1680,4))),near.id,'rank 4: both remaining are 2 away, closer skill wins');
  assert.equal(t.rooms.queueStatus(lt.ticket).status,'waiting');
}
// Patience: after 30 s anyone is accepted, however far apart.
{
  const t=setup(),top=t.guest(2400,15),bottom=t.guest(900,0);
  const first=t.queue(top);t.tick(29_999);assert.equal(t.queue(bottom).status,'waiting');
  t.tick(1);assert.deepEqual(t.players(t.rooms.queueStatus(first.ticket)),[top.id,bottom.id]);
  // Status polls keep the original queue time.
  const t2=setup(),a=t2.guest(undefined,15),res=t2.queue(a);t2.tick(29_000);t2.rooms.queueStatus(res.ticket);t2.tick(1_000);
  assert.equal(t2.host(t2.queue(t2.guest(undefined,0))),a.id,'patience counts from enqueue, not the last poll');
}
// Never self-pairs, never crosses queues, and casual ignores rank and skill.
{
  const t=setup(),a=t.guest(1500),b=t.guest(1500);
  t.queue(a,true);
  assert.equal(t.queue(b,false).status,'waiting','casual never meets ranked');
  t.tick(60_000);assert.equal(t.queue(a,false).status,'matched','casual a meets casual b');
  const c=t.guest(3000,15),d=t.guest(800,0);t.queue(c,false);
  assert.deepEqual(t.players(t.queue(d,false)),[c.id,d.id],'casual pairs at once whatever the gap');
}
// A failed room creation leaves no ghost ticket, and a full server doesn't
// break status polls for players already waiting.
{
  const t=setup({limit:2}),top=t.guest(undefined,15),bottom=t.guest(undefined,0);
  const first=t.queue(top);t.queue(bottom);assert.equal(t.rooms.queue.size,2,'both waiting, too far apart');
  t.rooms.create({domain:'Umbral'});t.rooms.create({domain:'Umbral'});t.tick(30_000);
  assert.equal(t.rooms.queueStatus(first.ticket).status,'waiting','rooms full: still waiting, no error');
  assert.throws(()=>t.queue(t.guest(undefined,15)),/Rooms full/);assert.equal(t.rooms.queue.size,2,'the failed enqueue left no ticket');
}
// A profile store without ratings falls back to rank bands and queue order.
{
  const profiles=new GuestProfiles(),ladder={rank:()=>({step:0}),record:()=>null};
  const rooms=new MatchRooms(cards,{profiles:{authenticate:t=>profiles.authenticate(t),record:()=>false},ladder});
  const [a,b]=[profiles.create(),profiles.create()];
  rooms.enqueue({domain:'Umbral',ranked:true,profileToken:a.token});
  assert.equal(rooms.enqueue({domain:'Umbral',ranked:true,profileToken:b.token}).status,'matched');
}
// A guest whose profile stops authenticating while queued must not leak a
// room per status poll, and a backward clock step never shrinks the band.
{
  let clock=1_000_000;const revoked=new Set(),steps={a:0,b:15};
  const rooms=new MatchRooms(cards,{now:()=>clock,
    profiles:{authenticate:t=>revoked.has(t)?null:t,rating:()=>({rating:1500,rd:300}),record:()=>false},
    ladder:{rank:id=>({step:steps[id]??0}),record:()=>null}});
  const first=rooms.enqueue({domain:'Umbral',ranked:true,profileToken:'a'});
  rooms.enqueue({domain:'Umbral',ranked:true,profileToken:'b'});
  clock+=30_000;revoked.add('b');
  for(let i=0;i<3;i++)assert.equal(rooms.queueStatus(first.ticket).status,'waiting');
  assert.equal(rooms.rooms.size,0,'failed joins leave no rooms behind');
  const at={ranked:true,queued:clock,step:0,skill:1500},near={ranked:true,queued:clock,step:3,skill:1500};
  assert.equal(rooms.acceptable(at,near,clock-100_000),true,'backward clock keeps the opening band');
}
console.log('Ranked matchmaking bands, skill gate, patience and casual FIFO passed');
