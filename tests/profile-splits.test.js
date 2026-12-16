// Guest profile per-god splits: record by the god you played and by the
// opponent's god, including draws and matches against anonymous players.
import assert from 'node:assert/strict';
import {GuestProfiles} from '../server/profiles.mjs';

const profiles=new GuestProfiles();
try{
  const a=profiles.create(),b=profiles.create(),c=profiles.create();
  const id=t=>profiles.authenticate(t.token);
  const empty=profiles.stats(a.token);
  assert.deepEqual(empty.byGod,[]);assert.deepEqual(empty.vsGod,[]);
  let n=0;
  const play=(first,firstGod,second,secondGod,winner)=>assert.equal(profiles.record({id:'m'+(++n),seats:[{profile:first&&id(first),domain:firstGod},{profile:second&&id(second),domain:secondGod}],winner,reason:'combat',completed:n}),true);
  play(a,'Umbral',b,'Bloodmoon',0);     // a wins as Umbral (first seat)
  play(b,'Abyssal',a,'Umbral',0);       // a loses as Umbral (second seat)
  play(c,'Bloodmoon',a,'Umbral',1);     // a wins as Umbral (second seat)
  play(a,'Gravebloom',b,'Bloodmoon','draw');
  play(a,'Gravebloom',null,'Abyssal',1); // anonymous opponent beats a
  const s=profiles.stats(a.token);
  assert.equal(s.played,5);
  assert.deepEqual(s.byGod,[
    {domain:'Umbral',played:3,wins:2,draws:0,losses:1,winRate:67},
    {domain:'Gravebloom',played:2,wins:0,draws:1,losses:1,winRate:0},
  ],'grouped by the god a played, most played first');
  assert.deepEqual(s.vsGod,[
    {domain:'Bloodmoon',played:3,wins:2,draws:1,losses:0,winRate:67},
    {domain:'Abyssal',played:2,wins:0,draws:0,losses:2,winRate:0},
  ],'grouped by the opponent god, anonymous opponents included');
  // Totals agree with the splits.
  for(const key of ['played','wins','draws','losses'])
    for(const split of [s.byGod,s.vsGod])assert.equal(split.reduce((t,r)=>t+r[key],0),s[key],key);
  // The other side of the same matches.
  const sb=profiles.stats(b.token);
  assert.deepEqual(sb.byGod.map(r=>[r.domain,r.played,r.wins,r.draws,r.losses]),[['Bloodmoon',2,0,1,1],['Abyssal',1,1,0,0]]);
  assert.deepEqual(sb.vsGod.map(r=>[r.domain,r.played]),[['Gravebloom',1],['Umbral',2]].sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0])));
  // Ties in played count sort by god name.
  const d=profiles.create();
  play(d,'Umbral',null,'Abyssal',0);play(d,'Abyssal',null,'Umbral',0);
  assert.deepEqual(profiles.stats(d.token).byGod.map(r=>r.domain),['Abyssal','Umbral']);
  console.log('Guest profile per-god splits (as and against), draws, anonymous opponents and totals passed');
}finally{profiles.close();}
