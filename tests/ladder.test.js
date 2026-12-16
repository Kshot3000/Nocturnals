// Night Ladder: ranked tiers, seasons, daily win rewards, quests and levels.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyResult,newRank,rankLabel,seasonReset,dailyQuests,questInfo,advanceQuests,tally,emptyStats,levelFor,rewardsBetween,TOP} from '../ladder.js';
import {GuestProfiles} from '../server/profiles.mjs';
import {NightLadder} from '../server/ladder.mjs';
import {MatchRooms} from '../server/matches.mjs';
import {createMatchServer} from '../server/multiplayer.mjs';

// Rank math.
{
  let r=newRank('2026-12');assert.equal(rankLabel(r),'Gloam III');
  r=applyResult(r,'win').rank;assert.equal(r.points,25);
  r=applyResult(r,'win').rank;assert.equal(r.points,50);
  const third=applyResult(r,'win');assert.equal(third.rank.points,85);assert.equal(third.delta,35,'streak bonus from the third win');
  const up=applyResult(third.rank,'win');assert.ok(up.promoted);assert.equal(rankLabel(up.rank),'Gloam II');assert.equal(up.rank.points,20);
  const lost=applyResult(up.rank,'loss');assert.equal(lost.rank.points,20,'Gloam never loses points');assert.equal(lost.rank.streak,0);
  // Dusk II with 5 points drops to Dusk III at 75; Dusk III is the tier floor.
  const down=applyResult({...newRank('s'),step:4,points:5},'loss');assert.ok(down.demoted);assert.equal(rankLabel(down.rank),'Dusk III');assert.equal(down.rank.points,75);
  assert.equal(applyResult({...newRank('s'),step:3,points:5},'loss').rank.step,3);
  assert.equal(applyResult({...newRank('s'),step:3,points:5},'loss').rank.points,0);
  // Underdog bonus, no streak bonus from Midnight up, Long Night keeps counting.
  assert.equal(applyResult({...newRank('s'),step:2},'win',5).delta,30);
  assert.equal(applyResult({...newRank('s'),step:9,streak:4},'win').delta,25);
  const top=applyResult({...newRank('s'),step:14,points:90},'win').rank;assert.equal(top.step,TOP);assert.equal(rankLabel(top),'Long Night · 15 pts');
  assert.equal(applyResult({...top,points:10},'loss').rank.step,TOP);
  const draw=applyResult({...newRank('s'),streak:3},'draw');assert.equal(draw.delta,0);assert.equal(draw.rank.streak,0);
  // Seasons start at the beginning of the tier below.
  assert.equal(seasonReset({step:10},'x').step,6);assert.equal(seasonReset({step:TOP},'x').step,12);assert.equal(seasonReset({step:2},'x').step,0);assert.equal(seasonReset(null,'x').step,0);
}
// Daily quests are stable per player and day, varied, with at most one "win as" quest.
{
  const a=dailyQuests('2026-12-16','p1');assert.deepEqual(a,dailyQuests('2026-12-16','p1'));
  assert.equal(new Set(a.map(q=>q.id)).size,3);
  const many=[...Array(60)].map((_,i)=>dailyQuests('2026-12-'+String(i%28+1).padStart(2,'0'),'p'+i));
  for(const qs of many)assert.ok(qs.filter(q=>questInfo(q.id).domain).length<=1);
  assert.ok(new Set(many.flat().map(q=>q.id)).size>8);
  const qs=[{id:'summon12',progress:10,done:false},{id:'win-bloodmoon',progress:0,done:false},{id:'win2',progress:1,done:true}];
  assert.equal(advanceQuests(qs,{summons:5,wins:1},'Umbral'),90);
  assert.deepEqual(qs.map(q=>[q.progress,q.done]),[[12,true],[0,false],[1,true]]);
  assert.equal(advanceQuests(qs,{wins:1},'Bloodmoon'),120);
}
// Stats from public events.
{
  const st=tally(emptyStats(),[{type:'summon',seat:0},{type:'summon',seat:1},{type:'death',seat:1},{type:'death',seat:0},{type:'damage',seat:1,unit:null,amount:4},{type:'damage',seat:1,unit:3,amount:9},{type:'evolve',seat:0},{type:'play',seat:0,kind:'nightmare'},{type:'play',seat:0,kind:'summon'},{type:'power',seat:0}],0);
  assert.deepEqual(st,{played:0,wins:0,summons:1,kills:1,heroDamage:4,ascends:1,rites:1,powers:1});
}
// Levels.
{
  assert.deepEqual(levelFor(0),{level:1,into:0,need:300});assert.deepEqual(levelFor(300),{level:2,into:0,need:350});assert.equal(levelFor(650).level,3);
  assert.deepEqual(rewardsBetween(1,3),['Title: Lamplighter','Card back: Moth Wing']);
}
// Persistence: ranked records, daily win track, quests, XP, idempotence, swaps, seasons.
{
  let clock=Date.parse('2026-12-16T10:00:00Z');
  const profiles=new GuestProfiles(),ladder=new NightLadder(profiles.db,{now:()=>clock});
  const a=profiles.authenticate(profiles.create().token),b=profiles.authenticate(profiles.create().token);
  const seats=[{profile:a,domain:'Umbral',stats:{...emptyStats(),summons:3}},{profile:b,domain:'Ironcrypt',stats:emptyStats()}];
  const first=ladder.record({matchId:'m1',ranked:true,seats,winner:0});
  assert.equal(first[a].after,'Gloam III');assert.equal(first[a].delta,25);assert.equal(first[b].delta,0);
  const questXp=()=>ladder.view(a).quests.filter(q=>q.done).reduce((n,q)=>n+q.xp,0);assert.equal(first[a].xp,130+questXp());assert.equal(first[a].quests.length,ladder.view(a).quests.filter(q=>q.done).length);assert.deepEqual(first[a].rewards,['First win of the night · +100 XP']);
  assert.deepEqual(ladder.record({matchId:'m1',ranked:true,seats,winner:0}),first,'idempotent');
  assert.equal(ladder.view(a).daily.wins,1);assert.equal(ladder.view(a).level.xp,first[a].xp);
  // Casual wins count toward the daily track but not rank.
  const casual=ladder.record({matchId:'m2',ranked:false,seats,winner:0});assert.equal(casual[a].delta,undefined);assert.equal(ladder.rank(a).points,25);
  ladder.record({matchId:'m3',ranked:true,seats,winner:0});
  const v=ladder.view(a);assert.equal(v.daily.wins,3);assert.deepEqual(v.daily.track.map(t=>t.earned),[true,true,false]);
  assert.equal(v.rank.points,50);assert.equal(v.rank.label,'Gloam III');assert.equal(v.quests.length,3);
  const top=ladder.leaderboard();assert.equal(top[0].name,'Nightcaller '+a.slice(0,6));assert.equal(top.length,2);
  // One swap a day, unfinished quests only.
  const open=v.quests.findIndex(q=>!q.done);
  if(open>=0){const swapped=ladder.swap(a,open);
  assert.notEqual(swapped.quests[open].id,v.quests[open].id);assert.equal(swapped.canSwap,false);
  assert.throws(()=>ladder.swap(a,open),/already swapped/);}
  else assert.throws(()=>ladder.swap(a,0),/unfinished/);
  // Tomorrow: fresh daily track and quests. Next month: one tier lower.
  clock+=86400000;assert.equal(ladder.view(a).daily.wins,0);assert.ok(ladder.view(a).canSwap);
  ladder.saveRank(a,{...ladder.rank(a),step:7,points:40});
  clock=Date.parse('2027-01-02T00:00:00Z');const jan=ladder.view(a);assert.equal(jan.season,'2027-01');assert.equal(jan.rank.label,'Dusk III');assert.equal(jan.rank.points,0);
  assert.deepEqual(ladder.rankedResults().map(r=>[r.matchId,r.accountId===a||r.accountId===b,r.won]).filter(r=>r[2]).map(r=>r[0]),['m1','m3']);
  profiles.close();
}
// Ranked matchmaking and results in rooms.
{
  const cards=['first-night','awakening'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
  const profiles=new GuestProfiles(),ladder=new NightLadder(profiles.db),rooms=new MatchRooms(cards,{profiles,ladder});
  const [p1,p2,p3]=[profiles.create(),profiles.create(),profiles.create()];
  assert.throws(()=>rooms.enqueue({domain:'Umbral',ranked:true}),/guest profile/);
  const casual=rooms.enqueue({domain:'Umbral',profileToken:p3.token});
  const one=rooms.enqueue({domain:'Umbral',ranked:true,profileToken:p1.token});assert.equal(one.status,'waiting','ranked never pairs with casual');
  assert.throws(()=>rooms.enqueue({domain:'Umbral',ranked:true,profileToken:p1.token}),/Already searching/);
  const two=rooms.enqueue({domain:'Bloodmoon',ranked:true,profileToken:p2.token});assert.equal(two.status,'matched');
  assert.equal(rooms.queueStatus(casual.ticket).status,'waiting');
  const host=rooms.queueStatus(one.ticket).match,guest=two.match;
  let view=rooms.state(host.room,host.token);assert.equal(view.ranked,true);
  view=rooms.act(host.room,host.token,{revision:view.revision,type:'start',mulligan:[]});
  view=rooms.act(guest.room,guest.token,{revision:view.revision,type:'surrender'});
  assert.equal(view.ladder.outcome,'loss');
  const winner=rooms.state(host.room,host.token);assert.equal(winner.ladder.outcome,'win');assert.equal(winner.ladder.delta,25);assert.ok(winner.ladder.rewards.length);
  // Rematches in a ranked room are casual.
  rooms.act(host.room,host.token,{revision:winner.revision,type:'requestRematch'});
  const g=rooms.state(guest.room,guest.token);rooms.act(guest.room,guest.token,{revision:g.revision,type:'acceptRematch'});
  assert.equal(rooms.state(host.room,host.token).ranked,false);
  // Private rooms can never be ranked, whatever the request says.
  const priv=rooms.create({domain:'Umbral',profileToken:p1.token,ranked:true});rooms.join(priv.room,{domain:'Umbral',profileToken:p2.token});
  assert.equal(rooms.state(priv.room,priv.token).ranked,false);
  profiles.close();
}
// HTTP routes.
{
  const server=createMatchServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  try{
    const p=await (await fetch(base+'/api/profile',{method:'POST'})).json();
    const auth={authorization:'Bearer '+p.token};
    const view=await (await fetch(base+'/api/ladder',{headers:auth})).json();
    assert.equal(view.rank.label,'Gloam III');assert.equal(view.quests.length,3);assert.equal(view.level.level,1);
    assert.equal((await fetch(base+'/api/ladder')).status,401);
    const swapped=await fetch(base+'/api/ladder/swap',{method:'POST',headers:{...auth,'content-type':'application/json'},body:JSON.stringify({index:0})});
    assert.equal(swapped.status,200);assert.equal((await swapped.json()).canSwap,false);
    assert.deepEqual(await (await fetch(base+'/api/ladder/top')).json(),[]);
    assert.equal((await fetch(base+'/api/queue',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({domain:'Umbral',ranked:true})})).status,401);
    assert.equal((await fetch(base+'/ladder.js')).status,200);
  }finally{server.close();}
}
console.log('Night Ladder ranks, seasons, daily wins, quests, levels, ranked queue and routes passed');
