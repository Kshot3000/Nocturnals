import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {newDuel,applyStep} from '../server/replay.mjs';

// Turn clock blame: when the duel is waiting on the opponent's off-turn answer
// (The Rent Is Due asks the caster, then the opponent), a timeout is the
// opponent's stall. The strike and any forfeit go to the seat that was asked,
// never to the active player who was left waiting.
const cards=['first-night','awakening'].flatMap(n=>JSON.parse(readFileSync(new URL('../data/'+n+'.json',import.meta.url))).cards);
const card=n=>structuredClone(cards.find(c=>c.id==='FN-'+n));
const unit=(c,id)=>({card:c,id,hp:c.health,atk:c.attack,ready:true,attacked:false,born:0,stalk:false,armour:0});
const rent=card('120');

let now=0;
const rooms=new MatchRooms(cards,{now:()=>now,turnMs:90000,mulliganMs:60000});
const a=rooms.create({domain:'Bloodmoon'}),b=rooms.join(a.room,{domain:'Umbral'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
const room=rooms.rooms.get(a.room),d=room.duel,[p,e]=d.s.players;

// Seat 0 casts the Rent, answers, and seat 1 then stalls its off-turn answer.
function castRentAndStall(){
  p.board[0]=unit(card('017'),900+now);e.board[0]=unit(card('019'),950+now);p.hand=[rent];p.moon=9;p.hp=30;e.hp=30;p.nightmareUsed=false;
  act(a,'play',{hand:0,choice:state(a).actions.plays[0].findIndex(o=>o.kind==='nightmare')});
  act(a,'choose',{choice:1});
  assert.equal(state(b).pending.seat,1,'the opponent must now answer off-turn');
  now=state(a).deadline;rooms.sweep();
}

act(a,'start',{mulligan:[]});
castRentAndStall();
assert.deepEqual(room.missed,[0,1],'the stalling opponent takes the strike, not the caster');
assert.equal(d.s.pending,null,'the stalled answer is settled');
assert.equal(d.s.active,1,'the turn still passes, as the pending-choices ruling says');
assert.match(state(a).notice,/^Umbral /,'the notice names the staller');
act(b,'end');
assert.equal(state(a).active,0);
assert.deepEqual(room.missed,[0,0],'ending its own turn clears the staller\'s strike, as for any timeout');

// Stalling again never puts the caster at risk, however often it happens.
castRentAndStall();
assert.deepEqual(room.missed,[0,1]);
assert.equal(state(a).phase,'duel');

// Two timeouts in a row by the staller (the stall, then its own turn) forfeit it.
now=state(a).deadline;rooms.sweep();
assert.equal(state(a).phase,'finished');
assert.equal(state(a).winner,0,'the caster wins when the opponent times out twice in a row');
assert.match(state(b).notice,/Umbral forfeits/);

// Replays charge the timeout to the same seat: only the asked seat can be
// charged while its off-turn choice is open.
const record=rooms.replay(a.room,a.token);
assert.equal(record.log.filter(x=>x.type==='timeout').map(x=>x.seat).join(),'1,1,1');
{
  const live=newDuel(cards,'a'.repeat(32),[{domain:'Bloodmoon'},{domain:'Umbral'}]);live.start([]);
  const [q,f]=live.s.players;q.hand.push(rent);q.moon=9;q.board[0]=unit(card('017'),801);f.board[0]=unit(card('019'),802);
  live.play(q.hand.length-1,live.options(q.hand.length-1).findIndex(o=>o.kind==='nightmare'));
  while(live.s.pending?.seat===0)live.choose(0);
  assert.equal(live.s.pending?.seat,1,'the opponent is asked off-turn');
  assert.throws(()=>applyStep(live,{type:'timeout',op:'pass',seat:0}),/wrong seat/,'the waiting caster cannot be charged in a replay');
  assert.equal(applyStep(live,{type:'timeout',op:'pass',seat:1}),true);
  assert.equal(live.s.pending,null);assert.equal(live.s.active,1);
  assert.equal(applyStep(newDuel(cards,'b'.repeat(32),[{domain:'Bloodmoon'},{domain:'Umbral'}]),{type:'timeout',op:'start',seat:0}),true,'opening timeouts still replay');
}

// An ordinary on-turn timeout still charges the active player.
{
  let t=0;
  const r2=new MatchRooms(cards,{now:()=>t,turnMs:90000,mulliganMs:60000});
  const c=r2.create({domain:'Gravebloom'});r2.join(c.room,{domain:'Ironcrypt'});
  r2.act(c.room,c.token,{revision:r2.state(c.room,c.token).revision,type:'start',mulligan:[]});
  t=r2.state(c.room,c.token).deadline;r2.sweep();
  assert.deepEqual(r2.rooms.get(c.room).missed,[1,0]);
}
// The clock follows the blame: a caster who burns its turn to the last
// millisecond before casting cannot hand the opponent an unavoidable strike,
// and the opponent's answer does not refill the caster's clock.
{
  let t=0;
  const r3=new MatchRooms(cards,{now:()=>t,turnMs:90000,mulliganMs:60000});
  const c=r3.create({domain:'Bloodmoon'}),g=r3.join(c.room,{domain:'Umbral'});
  const st=x=>r3.state(x.room,x.token),doAct=(x,type,args={})=>r3.act(x.room,x.token,{revision:st(x).revision,type,...args});
  const room3=r3.rooms.get(c.room),[q,f]=room3.duel.s.players;
  doAct(c,'start',{mulligan:[]});
  t=89999;
  q.board[0]=unit(card('017'),901);f.board[0]=unit(card('019'),951);q.hand=[rent];q.moon=9;q.hp=30;f.hp=30;q.nightmareUsed=false;
  doAct(c,'play',{hand:0,choice:st(c).actions.plays[0].findIndex(o=>o.kind==='nightmare')});
  doAct(c,'choose',{choice:1});
  assert.equal(st(g).pending.seat,1);
  assert.equal(st(g).deadline,t+90000,'the off-turn answer gets its own full clock, not the caster\'s last millisecond');
  t=90000;r3.sweep();
  assert.deepEqual(room3.missed,[0,0],'no strike when the caster\'s old deadline passes');
  t+=50000;
  doAct(g,'choose',{choice:0});
  assert.equal(room3.duel.s.pending,null);
  assert.equal(st(c).deadline,t+1,'the caster resumes with exactly the millisecond it had left');
  t+=1;r3.sweep();
  assert.deepEqual(room3.missed,[1,0],'and that millisecond running out is the caster\'s own timeout');
}
console.log('Turn clock blame: off-turn stalls charge and forfeit the stalling seat, the answer gets its own clock, replay agrees, on-turn timeouts unchanged');
