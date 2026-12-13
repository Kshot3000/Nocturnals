import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {GuestProfiles} from '../server/profiles.mjs';
import {MatchRooms} from '../server/matches.mjs';
const cards=['first-night','awakening'].flatMap(n=>JSON.parse(readFileSync(new URL('../data/'+n+'.json',import.meta.url))).cards);
const dir=mkdtempSync(join(tmpdir(),'nocturnals-'));const path=join(dir,'test.sqlite');
let profiles=new GuestProfiles(path);
try{
 const a=profiles.create(),b=profiles.create();assert.throws(()=>profiles.stats('invalid'),/Invalid/);
 const rooms=new MatchRooms(cards,{profiles});const x=rooms.create({domain:'Gravebloom',profileToken:a.token});assert.throws(()=>rooms.join(x.room,{domain:'Bloodmoon',profileToken:a.token}),/own profile/);
 const y=rooms.join(x.room,{domain:'Bloodmoon',profileToken:b.token});const revision=rooms.state(x.room,x.token).revision;
 rooms.act(y.room,y.token,{revision,type:'surrender'});
 assert.equal(profiles.stats(a.token).wins,1);assert.equal(profiles.stats(b.token).losses,1);rooms.state(x.room,x.token);assert.equal(profiles.stats(a.token).played,1);
 const r=rooms.rooms.get(x.room);assert.equal(profiles.record({id:r.matchId,seats:r.seats,winner:0,reason:'surrender',completed:Date.now()}),false);
 const move=(user,type)=>rooms.act(x.room,user.token,{revision:rooms.state(x.room,user.token).revision,type});
 move(x,'requestRematch');
 move(y,'acceptRematch');
 move(x,'surrender');
 assert.deepEqual(move(y,'requestRematch').series,{you:1,opponent:1,draws:0});
 for(const user of [a,b]){
  const stats=profiles.stats(user.token);
  assert.equal(stats.played,2);
  assert.equal(stats.wins,1);
  assert.equal(stats.losses,1);
 }
 profiles.close();profiles=new GuestProfiles(path);assert.equal(profiles.stats(a.token).wins,1);assert.equal(profiles.stats(b.token).recent[0].reason,'surrender');
 console.log('Guest profile authorization, self-play rejection, idempotent result and database restart persistence passed');
}finally{profiles.close();rmSync(dir,{recursive:true,force:true});}
