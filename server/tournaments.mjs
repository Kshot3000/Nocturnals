// Single-elimination tournaments with provable deck commitments (ROADMAP
// Phase 4). In-memory, like rooms. A tournament fills its bracket (4, 8 or 16
// guest profiles), then pairs each round in ordinary match rooms, so duels use
// the normal turn clock, forfeits, replays, profiles and daily rewards (they
// are casual, never ranked). Decks lock at sign-up: only the patron domain and
// a SHA-256 commitment to {domain, deck, salt} are public until the
// tournament ends, when every deck and salt is revealed so anyone can check
// that nobody changed decks mid-event.
//
// Brackets are saved in the profiles database when the rooms have one, so a
// server restart keeps every tournament: sign-ups, results and champions. The
// duels themselves live in memory like every room, so a match that was still
// being played when the server stopped is replayed from the start (fresh
// room, fresh seat token from the entrant view). Only hashes of entry tokens
// are kept, and entrants are stored by profile id, never by guest credential.
import {createHash,randomBytes,randomInt} from 'node:crypto';
import {asProfile} from './matches.mjs';

export const SIZES=Object.freeze([4,8,16]);
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const clone=x=>structuredClone(x);
const tournamentId=()=>randomBytes(8).toString('hex');
const entryToken=()=>randomBytes(32).toString('hex');
const hashToken=t=>createHash('sha256').update('tournament-entry:'+t).digest('hex');
// The saved form drops live room links; ref is rebuilt from the rooms map.
const record=t=>JSON.stringify({...t,rounds:t.rounds.map(round=>round.map(({ref,...m})=>m))});

// Anyone can recompute this from a revealed entry.
export function deckCommitment(domain,deck,salt){
 return createHash('sha256').update(JSON.stringify({domain,deck,salt})).digest('hex');
}

export class Tournaments{
 constructor(rooms,{limit=50,ttlMs=6*3600000,now=rooms.now,db=rooms.profiles?.db??null}={}){
  this.rooms=rooms;this.limit=limit;this.ttlMs=ttlMs;this.now=now;this.events=new Map();this.db=db;
  if(db){
   db.exec('CREATE TABLE IF NOT EXISTS tournaments(id TEXT PRIMARY KEY, record TEXT NOT NULL)');
   for(const row of db.prepare('SELECT record FROM tournaments').all())this.restore(JSON.parse(row.record));
  }
 }
 // A match whose room this process still holds keeps it; any other unfinished
 // match (after a restart) gets a new room on the next sweep.
 restore(t){
  for(const round of t.rounds)for(const m of round){
   const r=m.winner===null&&m.room?this.rooms.rooms.get(m.room):null;
   m.ref=r&&r.tournament===t.id?r:null;
   if(!m.ref&&m.winner===null){m.room=null;m.tokens=null;}
  }
  this.events.set(t.id,t);
 }
 save(t){if(this.db)this.db.prepare('INSERT OR REPLACE INTO tournaments VALUES(?,?)').run(t.id,record(t));}
 drop(id){this.events.delete(id);if(this.db)this.db.prepare('DELETE FROM tournaments WHERE id=?').run(id);}
 create({name,size=8}={}){
  this.sweep();
  if(typeof name!=='string'||!(name=name.trim()).length||name.length>40||/[\u0000-\u001f\u007f]/.test(name))fail('Name the tournament (1 to 40 characters)');
  if(!SIZES.includes(size))fail('Tournament size must be 4, 8 or 16');
  if(this.events.size>=this.limit)fail('Tournaments full',503);
  let id;do{id=tournamentId();}while(this.events.has(id));
  const t={id,name,size,phase:'open',entrants:[],rounds:[],champion:null,created:this.now(),touched:this.now()};
  this.events.set(id,t);this.save(t);
  return this.view(id);
 }
 get(id){const t=typeof id==='string'&&this.events.get(id);if(!t)fail('Tournament unavailable',404);return t;}
 // Sign up with a guest profile and a locked, legal deck.
 join(id,{domain,deck,profileToken}={}){
  this.sweep();const t=this.get(id);
  if(t.phase!=='open')fail('Sign-ups are closed',409);
  if(profileToken===undefined)fail('Create a free guest profile to enter a tournament',401);
  if(!Array.isArray(deck))fail('Bring a complete deck: it is locked when you sign up');
  const seat=this.rooms.seat(domain,deck,profileToken);   // checks the faction, deck and profile
  if(!seat.profile)fail('Profiles unavailable',503);
  if(t.entrants.some(e=>e.profile===seat.profile))fail('This profile has already entered',409);
  const salt=randomBytes(16).toString('hex'),token=entryToken();
  const entry={token:hashToken(token),profile:seat.profile,domain,deck:clone(deck),salt,commitment:deckCommitment(domain,deck,salt),out:false};
  t.entrants.push(entry);t.touched=this.now();
  if(t.entrants.length===t.size)this.start(t);
  this.save(t);
  return {tournament:id,entry:token,commitment:entry.commitment};
 }
 leave(id,token){
  const t=this.get(id),i=this.entrant(t,token);
  if(t.phase!=='open')fail('The tournament has started',409);
  t.entrants.splice(i,1);t.touched=this.now();this.save(t);
  return {left:true};
 }
 entrant(t,token){const h=typeof token==='string'?hashToken(token):null,i=t.entrants.findIndex(e=>e.token===h);if(i<0)fail('Unauthorized',401);return i;}
 // Random seeding, then round one.
 start(t){
  for(let i=t.entrants.length-1;i>0;i--){const j=randomInt(i+1);[t.entrants[i],t.entrants[j]]=[t.entrants[j],t.entrants[i]];}
  t.phase='running';t.started=this.now();
  this.pair(t,t.entrants.map((_,i)=>i));
 }
 pair(t,alive){
  const round=[];
  for(let i=0;i<alive.length;i+=2)round.push({players:[alive[i],alive[i+1]],room:null,tokens:null,ref:null,winner:null});
  t.rounds.push(round);
  for(const m of round)this.openRoom(t,m);
 }
 // A full server (rooms limit) only delays a match: sweep retries it.
 // Entrants are seated by the profile id checked at sign-up.
 openRoom(t,m){
  const [a,b]=m.players.map(i=>t.entrants[i]);
  let host;
  try{host=this.rooms.create({domain:a.domain,deck:a.deck,[asProfile]:a.profile});}catch(e){if(e.status===503)return false;throw e;}
  let guest;
  try{guest=this.rooms.join(host.room,{domain:b.domain,deck:b.deck,[asProfile]:b.profile});}catch(e){this.rooms.rooms.delete(host.room);if(e.status===503)return false;throw e;}
  m.room=host.room;m.tokens=[host.token,guest.token];m.ref=this.rooms.rooms.get(host.room);m.ref.tournament=t.id;
  return true;
 }
 advance(t){
  if(t.phase!=='running')return;
  const round=t.rounds.at(-1);let changed=false;
  for(const m of round){
   if(m.winner!==null)continue;
   if(!m.ref){changed=this.openRoom(t,m)||changed;continue;}
   const r=m.ref;
   // Rooms the players stopped polling still run their clock from here, so
   // an abandoned duel ends in timeouts instead of stalling the bracket.
   this.rooms.expireTurn(r);this.rooms.record(r);
   if(r.duel?.s.phase!=='finished'||!r.recorded)continue;
   const w=r.duel.s.winner;
   if(w==='draw'){this.rooms.beginMatch(r,[...r.seats].reverse());continue;}   // replay a draw, seats swapped
   const token=r.seats[w].token;
   m.winner=m.players[m.tokens.indexOf(token)];
   t.entrants[m.players[0]===m.winner?m.players[1]:m.players[0]].out=true;
   t.touched=this.now();changed=true;
  }
  if(round.some(m=>m.winner===null)){if(changed)this.save(t);return;}
  const alive=round.map(m=>m.winner);
  if(alive.length===1){t.phase='finished';t.champion=alive[0];t.finished=this.now();}
  else this.pair(t,alive);
  this.save(t);
 }
 sweep(){
  for(const [id,t] of this.events){
   this.advance(t);
   const idle=this.now()-(t.phase==='finished'?t.finished:t.touched);
   if(idle>this.ttlMs||(t.phase==='open'&&!t.entrants.length&&this.now()-t.created>this.ttlMs/6))this.drop(id);
  }
 }
 // Public view, plus your own match when you pass your entry token. Entrants
 // are shown by bracket number and patron only: no profile ids, and decks
 // stay hidden behind their commitments until the tournament is over.
 view(id,token){
  this.sweep();const t=this.get(id),done=t.phase==='finished';
  const out={tournament:t.id,name:t.name,size:t.size,phase:t.phase,entrants:t.entrants.length,round:t.rounds.length,champion:t.champion===null?null:t.champion+1,
   players:t.entrants.map((e,i)=>({number:i+1,domain:e.domain,commitment:e.commitment,out:e.out,...(done?{deck:clone(e.deck),salt:e.salt}:{})})),
   rounds:t.rounds.map(round=>round.map(m=>({players:m.players.map(i=>i+1),winner:m.winner===null?null:m.winner+1,started:!!m.ref})))};
  if(token!==undefined){
   const i=this.entrant(t,token);
   const m=t.rounds.at(-1)?.find(m=>m.players.includes(i)&&m.winner===null&&m.ref);
   out.you={number:i+1,out:t.entrants[i].out,champion:t.champion===i,match:m?{room:m.room,seat:m.ref.seats.findIndex(s=>s.token===m.tokens[m.players.indexOf(i)]),token:m.tokens[m.players.indexOf(i)]}:null};
  }
  return out;
 }
 list(){this.sweep();return {tournaments:[...this.events.values()].filter(t=>t.phase==='open').map(t=>({tournament:t.id,name:t.name,size:t.size,entrants:t.entrants.length}))};}
}
