// Single-elimination tournaments with provable deck commitments (ROADMAP
// Phase 4). In-memory, like rooms. A tournament fills its bracket (4, 8 or 16
// guest profiles), then pairs each round in ordinary match rooms, so duels use
// the normal turn clock, forfeits, replays, profiles and daily rewards (they
// are casual, never ranked). Decks lock at sign-up: only the patron domain and
// a SHA-256 commitment to {domain, deck, salt} are public until the
// tournament ends, when every deck and salt is revealed so anyone can check
// that nobody changed decks mid-event.
import {createHash,randomBytes,randomInt} from 'node:crypto';

export const SIZES=Object.freeze([4,8,16]);
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const clone=x=>structuredClone(x);
const tournamentId=()=>randomBytes(8).toString('hex');
const entryToken=()=>randomBytes(32).toString('hex');

// Anyone can recompute this from a revealed entry.
export function deckCommitment(domain,deck,salt){
 return createHash('sha256').update(JSON.stringify({domain,deck,salt})).digest('hex');
}

export class Tournaments{
 constructor(rooms,{limit=50,ttlMs=6*3600000,now=rooms.now}={}){this.rooms=rooms;this.limit=limit;this.ttlMs=ttlMs;this.now=now;this.events=new Map();}
 create({name,size=8}={}){
  this.sweep();
  if(typeof name!=='string'||!(name=name.trim()).length||name.length>40||/[\u0000-\u001f\u007f]/.test(name))fail('Name the tournament (1 to 40 characters)');
  if(!SIZES.includes(size))fail('Tournament size must be 4, 8 or 16');
  if(this.events.size>=this.limit)fail('Tournaments full',503);
  let id;do{id=tournamentId();}while(this.events.has(id));
  this.events.set(id,{id,name,size,phase:'open',entrants:[],rounds:[],champion:null,created:this.now(),touched:this.now()});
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
  const entry={token,profile:seat.profile,profileToken,domain,deck:clone(deck),salt,commitment:deckCommitment(domain,deck,salt),out:false};
  t.entrants.push(entry);t.touched=this.now();
  if(t.entrants.length===t.size)this.start(t);
  return {tournament:id,entry:token,commitment:entry.commitment};
 }
 leave(id,token){
  const t=this.get(id),i=t.entrants.findIndex(e=>e.token===token);
  if(i<0)fail('Unauthorized',401);
  if(t.phase!=='open')fail('The tournament has started',409);
  t.entrants.splice(i,1);t.touched=this.now();
  return {left:true};
 }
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
 openRoom(t,m){
  const [a,b]=m.players.map(i=>t.entrants[i]);
  let host;
  try{host=this.rooms.create({domain:a.domain,deck:a.deck,profileToken:a.profileToken});}catch(e){if(e.status===503)return;throw e;}
  let guest;
  try{guest=this.rooms.join(host.room,{domain:b.domain,deck:b.deck,profileToken:b.profileToken});}catch(e){this.rooms.rooms.delete(host.room);if(e.status===503)return;throw e;}
  m.room=host.room;m.tokens=[host.token,guest.token];m.ref=this.rooms.rooms.get(host.room);m.ref.tournament=t.id;
 }
 advance(t){
  if(t.phase!=='running')return;
  const round=t.rounds.at(-1);
  for(const m of round){
   if(m.winner!==null)continue;
   if(!m.ref){this.openRoom(t,m);continue;}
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
   t.touched=this.now();
  }
  if(round.some(m=>m.winner===null))return;
  const alive=round.map(m=>m.winner);
  if(alive.length===1){t.phase='finished';t.champion=alive[0];t.finished=this.now();}
  else this.pair(t,alive);
 }
 sweep(){
  for(const [id,t] of this.events){
   this.advance(t);
   const idle=this.now()-(t.phase==='finished'?t.finished:t.touched);
   if(idle>this.ttlMs||(t.phase==='open'&&!t.entrants.length&&this.now()-t.created>this.ttlMs/6))this.events.delete(id);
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
   const i=t.entrants.findIndex(e=>e.token===token);if(i<0)fail('Unauthorized',401);
   const m=t.rounds.at(-1)?.find(m=>m.players.includes(i)&&m.winner===null&&m.ref);
   out.you={number:i+1,out:t.entrants[i].out,champion:t.champion===i,match:m?{room:m.room,seat:m.ref.seats.findIndex(s=>s.token===m.tokens[m.players.indexOf(i)]),token:m.tokens[m.players.indexOf(i)]}:null};
  }
  return out;
 }
 list(){this.sweep();return {tournaments:[...this.events.values()].filter(t=>t.phase==='open').map(t=>({tournament:t.id,name:t.name,size:t.size,entrants:t.entrants.length}))};}
}
