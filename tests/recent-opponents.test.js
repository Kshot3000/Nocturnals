// Recent opponents on guest profiles: head-to-head records, newest first,
// per-viewer tags that never expose guest ids, anonymous opponents left out.
import assert from 'node:assert/strict';
import {GuestProfiles,rivalTag} from '../server/profiles.mjs';

const profiles=new GuestProfiles();
try{
  const a=profiles.create(),b=profiles.create(),c=profiles.create();
  const id=t=>profiles.authenticate(t.token);
  assert.deepEqual(profiles.stats(a.token).opponents,[]);
  let n=0;
  const play=(first,firstGod,second,secondGod,winner)=>assert.equal(profiles.record({id:'m'+(++n),seats:[{profile:first&&id(first),domain:firstGod},{profile:second&&id(second),domain:secondGod}],winner,reason:'combat',completed:n*1000}),true);
  play(a,'Umbral',b,'Bloodmoon',0);      // 1: a beats b
  play(b,'Abyssal',a,'Umbral',0);        // 2: b beats a (b now Abyssal)
  play(a,'Umbral',c,'Gravebloom','draw');// 3: draw with c
  play(a,'Umbral',b,'Abyssal',0);        // 4: a beats b again
  play(a,'Gravebloom',null,'Bloodmoon',1);// 5: anonymous, left out
  const s=profiles.stats(a.token);
  assert.deepEqual(s.opponents,[
    {opponent:rivalTag(id(a),id(b)),played:3,wins:2,draws:0,losses:1,lastGod:'Abyssal',last:4000},
    {opponent:rivalTag(id(a),id(c)),played:1,wins:0,draws:1,losses:0,lastGod:'Gravebloom',last:3000},
  ],'newest first, head-to-head from either seat, last god seen, anonymous left out');
  // Tags are 8 hex chars, stable per viewer, different between viewers, and no guest id leaks.
  const json=JSON.stringify(s);
  for(const other of [b,c])assert.ok(!json.includes(id(other)),'opponent guest id must not appear');
  assert.match(s.opponents[0].opponent,/^[a-f0-9]{8}$/);
  assert.equal(profiles.stats(a.token).opponents[0].opponent,s.opponents[0].opponent);
  const sb=profiles.stats(b.token);
  assert.notEqual(sb.opponents[0].opponent,s.opponents[0].opponent,'each viewer sees different tags');
  assert.deepEqual(sb.opponents.map(r=>[r.played,r.wins,r.losses,r.lastGod]),[[3,1,2,'Umbral']]);
  // Recent matches carry the same tag, or null for an anonymous opponent.
  assert.equal(s.recent[0].opponent,null);
  assert.equal(s.recent[1].opponent,s.opponents[0].opponent);
  assert.equal(s.recent[2].opponent,s.opponents[1].opponent);
  assert.ok(!('opp' in s.recent[0]));
  // Ten most recent rivals only.
  const d=profiles.create();
  for(let i=0;i<12;i++){const o=profiles.create();play(d,'Umbral',o,'Abyssal',0);}
  assert.equal(profiles.stats(d.token).opponents.length,10);
  console.log('Recent opponents: head-to-head, newest first, per-viewer tags, no id leaks, anonymous excluded, capped at 10 passed');
}finally{profiles.close();}
