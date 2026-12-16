// Persists the Night Ladder (ranked seasons), daily win rewards, daily quests
// and Nightcaller XP for guest profiles. Shares the guest profile database.
// Free and off-chain only. Rules live in ../ladder.js.
import {applyResult,newRank,seasonOf,seasonReset,seasonEnds,dayOf,dailyQuests,advanceQuests,winTrack,matchXp,
 levelFor,rewardsBetween,rankLabel,questInfo,tierOf,tiers} from '../ladder.js';
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export class NightLadder{
 constructor(db,{now=Date.now}={}){
  this.db=db;this.now=now;
  db.exec(`CREATE TABLE IF NOT EXISTS ladder(profile TEXT NOT NULL, season TEXT NOT NULL, step INTEGER NOT NULL, points INTEGER NOT NULL, streak INTEGER NOT NULL, peak INTEGER NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL, draws INTEGER NOT NULL, PRIMARY KEY(profile,season));
   CREATE INDEX IF NOT EXISTS ladder_board ON ladder(season,step,points);
   CREATE TABLE IF NOT EXISTS progress(profile TEXT PRIMARY KEY, xp INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS daily(profile TEXT NOT NULL, day TEXT NOT NULL, wins INTEGER NOT NULL, quests TEXT NOT NULL, swapped INTEGER NOT NULL, PRIMARY KEY(profile,day));
   CREATE TABLE IF NOT EXISTS ladder_results(match TEXT NOT NULL, profile TEXT NOT NULL, ranked INTEGER NOT NULL, won INTEGER NOT NULL, tier TEXT NOT NULL, day TEXT NOT NULL, summary TEXT NOT NULL, PRIMARY KEY(match,profile));`);
 }
 // Current-season rank; the first visit in a new season applies the reset.
 rank(profile,season=seasonOf(this.now())){
  const row=this.db.prepare('SELECT * FROM ladder WHERE profile=? AND season=?').get(profile,season);
  if(row)return {...row};
  const last=this.db.prepare('SELECT * FROM ladder WHERE profile=? AND season<? ORDER BY season DESC LIMIT 1').get(profile,season);
  return seasonReset(last,season);
 }
 saveRank(profile,r){this.db.prepare('INSERT OR REPLACE INTO ladder VALUES(?,?,?,?,?,?,?,?,?)').run(profile,r.season,r.step,r.points,r.streak,r.peak,r.wins,r.losses,r.draws);}
 xp(profile){return this.db.prepare('SELECT xp FROM progress WHERE profile=?').get(profile)?.xp??0;}
 day(profile,day=dayOf(this.now())){
  const row=this.db.prepare('SELECT * FROM daily WHERE profile=? AND day=?').get(profile,day);
  return row?{day,wins:row.wins,quests:JSON.parse(row.quests),swapped:row.swapped}:{day,wins:0,quests:dailyQuests(day,profile),swapped:0};
 }
 saveDay(profile,d){this.db.prepare('INSERT OR REPLACE INTO daily VALUES(?,?,?,?,?)').run(profile,d.day,d.wins,JSON.stringify(d.quests),d.swapped);}
 // Record one finished match for every seat that has a profile. Idempotent
 // per match. Returns each profile's summary for the post-match screen.
 record({matchId,ranked,seats,winner}){
  const out={};
  const steps=seats.map(s=>s.profile?this.rank(s.profile).step:0);
  this.db.exec('BEGIN');
  try{
   seats.forEach((seat,i)=>{
    if(!seat.profile)return;
    const done=this.db.prepare('SELECT summary FROM ladder_results WHERE match=? AND profile=?').get(matchId,seat.profile);
    if(done){out[seat.profile]=JSON.parse(done.summary);return;}
    const outcome=winner==='draw'?'draw':winner===i?'win':'loss';
    const summary={ranked:!!ranked,outcome,xp:matchXp(outcome),rewards:[],quests:[]};
    // Rank only moves in ranked matches between two profiles.
    if(ranked&&seats.every(s=>s.profile)){
     const before=this.rank(seat.profile);
     const r=applyResult(before,outcome,steps[1-i]);
     this.saveRank(seat.profile,r.rank);
     Object.assign(summary,{before:rankLabel(before),after:rankLabel(r.rank),delta:r.delta,promoted:r.promoted,demoted:r.demoted});
    }
    const d=this.day(seat.profile);
    if(outcome==='win'){d.wins++;for(const step of winTrack)if(step.wins===d.wins){summary.xp+=step.xp;summary.rewards.push(step.label+' · +'+step.xp+' XP');}}
    const before=d.quests.map(q=>q.done);
    summary.xp+=advanceQuests(d.quests,{...seat.stats,played:1,wins:outcome==='win'?1:0},seat.domain);
    d.quests.forEach((q,j)=>{if(q.done&&!before[j])summary.quests.push(questInfo(q.id).text+' · +'+questInfo(q.id).xp+' XP');});
    this.saveDay(seat.profile,d);
    const oldXp=this.xp(seat.profile),newXp=oldXp+summary.xp;
    this.db.prepare('INSERT OR REPLACE INTO progress VALUES(?,?)').run(seat.profile,newXp);
    const was=levelFor(oldXp).level,now=levelFor(newXp).level;
    if(now>was)Object.assign(summary,{levelUp:now,unlocked:rewardsBetween(was,now)});
    const rank=this.rank(seat.profile);
    this.db.prepare('INSERT INTO ladder_results VALUES(?,?,?,?,?,?,?)').run(matchId,seat.profile,ranked?1:0,outcome==='win'?1:0,tiers[tierOf(rank.step)],dayOf(this.now()),JSON.stringify(summary));
    out[seat.profile]=summary;
   });
   this.db.exec('COMMIT');
  }catch(e){this.db.exec('ROLLBACK');throw e;}
  return out;
 }
 // Everything the ladder panel shows.
 view(profile){
  const now=this.now(),rank=this.rank(profile),d=this.day(profile),xp=this.xp(profile);
  return {season:rank.season,seasonEnds:seasonEnds(now),rank:{...rank,label:rankLabel(rank),tier:tiers[tierOf(rank.step)]},
   daily:{day:d.day,wins:d.wins,track:winTrack.map(t=>({...t,earned:d.wins>=t.wins})),nextReset:Date.parse(d.day+'T00:00:00Z')+86400000},
   quests:d.quests.map(q=>({...q,...questInfo(q.id)})),canSwap:!d.swapped,level:{xp,...levelFor(xp)}};
 }
 // Swap one unfinished quest for a new one, once per day.
 swap(profile,index){
  const d=this.day(profile);
  if(d.swapped)fail('You already swapped a quest today',409);
  const q=d.quests[index];if(!q||q.done)fail('Choose an unfinished quest');
  const others=d.quests.filter((_,j)=>j!==index);
  const next=dailyQuests(d.day+':swap',profile,d.quests.map(x=>x.id)).find(x=>!(questInfo(x.id).domain&&others.some(y=>questInfo(y.id).domain)));
  if(!next)fail('No other quest available',409);
  d.quests[index]=next;d.swapped=1;this.saveDay(profile,d);
  return this.view(profile);
 }
 leaderboard(limit=20){
  const season=seasonOf(this.now());
  return this.db.prepare('SELECT profile,step,points,wins,losses FROM ladder WHERE season=? AND (wins+losses+draws)>0 ORDER BY step DESC, points DESC, wins DESC LIMIT ?').all(season,limit)
   .map((r,i)=>({place:i+1,name:'Nightcaller '+r.profile.slice(0,6),label:rankLabel(r),wins:r.wins,losses:r.losses}));
 }
 // Finished ranked results for a later reward layer (e.g. the token
 // prototype). Read-only; nothing here pays out.
 rankedResults(sinceDay='0000-00-00'){
  return this.db.prepare('SELECT match AS matchId, profile AS accountId, day, tier, won FROM ladder_results WHERE ranked=1 AND day>=? ORDER BY day').all(sinceDay).map(r=>({...r,won:!!r.won}));
 }
}
