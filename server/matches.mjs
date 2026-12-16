// In-memory, authoritative unranked rooms. Tokens are opaque bearer capabilities.
import {randomBytes,randomInt} from 'node:crypto';
import {game,domains,validateDeck} from '../engine.js';
const token=()=>randomBytes(32).toString('hex');
const code=()=>randomBytes(6).toString('hex').toUpperCase();
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const clone=x=>structuredClone(x);
export class MatchRooms{
 constructor(cards,{ttlMs=3600000,limit=500,now=Date.now,turnMs=90000,mulliganMs=60000,profiles=null}={}){this.cards=cards;this.rooms=new Map();this.queue=new Map();this.ttlMs=ttlMs;this.limit=limit;this.now=now;this.turnMs=turnMs;this.mulliganMs=mulliganMs;this.profiles=profiles;}
 record(r,reason='combat'){if(r.duel?.s.phase==='finished'&&!r.recorded){r.resultReason??=reason;r.completedAt??=this.now();try{this.profiles?.record({id:r.matchId,seats:r.seats,winner:r.duel.s.winner,reason:r.resultReason,completed:r.completedAt});if(r.duel.s.winner==='draw')r.draws++;
 else r.seats[r.duel.s.winner].wins++;
 r.recorded=true;}catch(e){console.error('Match result persistence failed:',e.message);}}}
 sweep(){for(const [id,r] of this.rooms)if(this.now()-r.touched>this.ttlMs)this.rooms.delete(id);else{if(r.offer&&this.now()>=r.offer.expires){r.offer=null;r.revision++;}this.expireTurn(r);this.record(r);}for(const [id,q] of this.queue)if(this.now()-q.touched>120000)this.queue.delete(id);}
 expireTurn(r){
  if(!r.duel||r.deadline===null||this.now()<r.deadline)return;
  const d=r.duel,s=d.s;if(s.phase==='finished'){r.deadline=null;return;}
  const seat=s.active;
  if(s.phase==='mulligan'){d.start([]);r.notice='Opening hand timer expired; duel began.';}
  else if(s.phase==='duel'){
   r.missed[seat]++;
   if(r.missed[seat]>=2){s.phase='finished';s.winner=1-seat;r.notice='Two consecutive turn timeouts; '+s.players[seat].domain+' forfeits.';}
   else{d.settle();d.end();r.notice=s.players[seat].domain+' ran out of time; turn passed.';}
  }
  r.revision++;r.deadline=s.phase==='finished'?null:this.now()+this.turnMs;this.record(r,r.missed[seat]>=2?'timeout':'combat');
 }
 seat(domain,deck,profileToken){if(!domains.includes(domain))fail('Unknown faction');if(deck!==undefined){try{validateDeck(this.cards,domain,deck);}catch{fail('Illegal deck');}}const profile=profileToken===undefined?null:this.profiles?.authenticate(profileToken);if(profileToken!==undefined&&!profile)fail('Profiles unavailable',503);return {domain,wins:0,deck:deck?clone(deck):undefined,token:token(),profile};}
 create({domain,deck,profileToken}={}){this.sweep();if(this.rooms.size>=this.limit)fail('Rooms full',503);const first=this.seat(domain,deck,profileToken);let id;do{id=code();}while(this.rooms.has(id));this.rooms.set(id,{id,seats:[first],revision:0,touched:this.now(),duel:null,draws:0,deadline:null,missed:[0,0],notice:null});return {room:id,seat:0,token:first.token};}
 enqueue({domain,deck,profileToken}={}){
  this.sweep();const candidate=this.seat(domain,deck,profileToken);
  if(this.queue.size>=this.limit*2)fail('Matchmaking full',503);
  const ticket=token(),entry={domain:candidate.domain,deck:candidate.deck,profile:candidate.profile,profileToken,touched:this.now(),match:null};
  const waiting=[...this.queue.values()].find(q=>!q.match&&(!entry.profile||q.profile!==entry.profile));
  if(waiting){
   const a=this.create({domain:waiting.domain,deck:waiting.deck,profileToken:waiting.profileToken});
   const b=this.join(a.room,{domain:entry.domain,deck:entry.deck,profileToken:entry.profileToken});
   waiting.match=a;waiting.touched=this.now();entry.match=b;
  }
  this.queue.set(ticket,entry);
  return {ticket,status:entry.match?'matched':'waiting',...(entry.match?{match:entry.match}:{})};
 }
 queueStatus(ticket){this.sweep();const q=this.queue.get(ticket);if(!q)fail('Queue ticket expired',404);q.touched=this.now();return {status:q.match?'matched':'waiting',...(q.match?{match:q.match}:{})};}
 cancelQueue(ticket){this.sweep();const q=this.queue.get(ticket);if(!q)fail('Queue ticket expired',404);if(q.match)fail('Already matched; recover room instead',409);this.queue.delete(ticket);return {status:'cancelled'};}
 room(id){this.sweep();const r=this.rooms.get(id);if(!r)fail('Room unavailable',404);return r;}
 // Subclasses (fair play) override where shuffles get their randomness.
 newDuel(r,[first,second]){return game(this.cards,first.domain,()=>randomInt(0,2**24)/2**24,first.deck??null,second.domain,second.deck??null);}
 beginMatch(r,seats){
  const [first,second]=seats;
  const matchId=randomBytes(16).toString('hex'),duel=this.newDuel(r,seats,matchId);
  Object.assign(r,{seats,duel,matchId,recorded:false,
   resultReason:null,completedAt:null,notice:null,missed:[0,0],offer:null,
   deadline:this.now()+this.mulliganMs,revision:r.revision+1,touched:this.now()});
 }
 rematch(r,seat,type){
  if(r.duel.s.phase!=='finished')fail('Finish the duel first',409);
  if(type==='requestRematch'){
   if(r.offer)fail('An offer is already open',409);
   r.offer={from:seat,expires:this.now()+60000};
  }else{
   if(!r.offer)fail('No active offer',409);
   if(type==='acceptRematch'){
    if(r.offer.from===seat)fail('Waiting for opponent',409);
    if(!r.recorded)fail('Still saving the previous result',409);
    this.beginMatch(r,[...r.seats].reverse());
    return;
   }
   r.offer=null;
  }
  r.revision++;
 }
 join(id,{domain,deck,profileToken}={}){const r=this.room(id);if(r.seats.length!==1)fail('Room full',409);const second=this.seat(domain,deck,profileToken);if(second.profile&&second.profile===r.seats[0].profile)fail('Cannot play your own profile',409);this.beginMatch(r,[r.seats[0],second]);return {room:id,seat:1,token:second.token};}
 auth(id,t){const r=this.room(id);const seat=r.seats.findIndex(s=>s.token===t);if(seat<0)fail('Unauthorized',401);r.touched=this.now();return {r,seat};}
 state(id,t){const {r,seat}=this.auth(id,t);if(!r.duel)return {room:id,seat,revision:r.revision,phase:'waiting',deadline:null,serverNow:this.now()};
 const d=r.duel,s=d.s,own=s.players[seat],active=s.active===seat;
 // Never send the other hand or either deck order. Omit internal chronicle
 // because some card effects reveal private information there.
 const publicPlayer=p=>({domain:p.domain,god:p.god,hp:p.hp,moon:p.moon,max:p.max,turn:p.turn,board:p.board.map((m,i)=>m?{...clone(m),atk:d.attackValue(s.players.indexOf(p),i)}:null),relics:clone(p.relics),keyUsed:p.keyUsed,nightmareUsed:p.nightmareUsed,attackLocked:p.attackLocked,handCount:p.hand.length,deckCount:p.deck.length,discardCount:p.discard.length});
 const actions=active&&s.phase!=='finished'?{plays:own.hand.map((_,i)=>d.options(i)),attacks:own.board.map((_,i)=>d.targets(i)),rites:d.riteOptions(),riteCost:d.riteCost(),relicUses:d.relicActions(),offerings:d.offeringOptions(),shard:s.phase==='duel'&&!s.pending&&own.shard,end:s.phase==='duel'&&!s.pending}:null;
 return {series:{you:r.seats[seat].wins,opponent:r.seats[1-seat].wins,draws:r.draws},offer:r.offer&&{...r.offer},room:id,seat,revision:r.revision,phase:s.phase,active:s.active,winner:s.winner,round:s.round,moonPhase:s.moonPhase,players:s.players.map(publicPlayer),hand:clone(own.hand),canMulligan:seat===1&&s.phase==='duel'&&!s.mulled[1]&&own.turn===0,peek:clone(own.peek??null),pending:s.pending?{seat:s.pending.seat,kind:s.pending.kind,card:s.pending.card,left:s.pending.left??null}:null,choices:s.pending?.seat===seat?d.pendingOptions():[],actions,deadline:r.deadline,serverNow:this.now(),missed:clone(r.missed),notice:r.notice};
 }
 act(id,t,{revision,type,hand,choice,slot,target,mulligan}={}){
 const {r,seat}=this.auth(id,t);if(!r.duel)fail('Waiting for opponent',409);if(!Number.isSafeInteger(revision)||revision!==r.revision)fail('Stale action; refresh state',409);
 if(['requestRematch','acceptRematch','dismissRematch'].includes(type)){
  this.rematch(r,seat,type);
  return this.state(id,t);
 }
 const d=r.duel;if(d.s.phase==='finished')fail('Match finished',409);if(type==='surrender'){d.s.winner=1-seat;d.s.phase='finished';r.deadline=null;r.notice=d.s.players[seat].domain+' surrendered.';this.record(r,'surrender');r.revision++;return this.state(id,t);}if(d.s.active!==seat&&!(type==='choose'&&d.s.pending?.seat===seat)&&!(type==='mulligan'&&seat===1))fail('Not your turn',409);
 const integer=n=>Number.isSafeInteger(n);let ok=false;
 switch(type){
 case 'start':if(Array.isArray(mulligan)&&mulligan.length<=3&&mulligan.every(i=>integer(i)&&i>=0&&i<d.s.players[seat].hand.length))ok=d.start(mulligan);break;
 case 'play':if(integer(hand)&&integer(choice)&&hand>=0&&choice>=0)ok=d.play(hand,choice);break;
 case 'attack':if(integer(slot)&&integer(target)&&slot>=0&&slot<5&&target>=-1&&target<5)ok=d.attack(slot,target);break;
 case 'rite':if(integer(choice)&&choice>=0)ok=d.rite(choice);break;
 case 'choose':if(integer(choice)&&choice>=0&&d.s.pending?.seat===seat)ok=d.choose(choice);break;
 case 'relic':if(integer(choice)&&choice>=0)ok=d.useRelic(choice);break;
 case 'offer':if(integer(slot)&&slot>=0&&slot<5)ok=d.offer(slot);break;
 case 'shard':ok=d.shard();break;
 case 'mulligan':if(seat===1&&Array.isArray(mulligan)&&mulligan.length<=3&&mulligan.every(i=>integer(i)&&i>=0&&i<d.s.players[seat].hand.length))ok=d.mulligan(mulligan);break;
 case 'end':ok=d.end();break;
 default:fail('Unknown action');
 }if(!ok)fail('Illegal action',409);if(type==='end')r.missed[seat]=0;if(d.s.phase==='finished')r.deadline=null;else if(type==='start'||type==='end')r.deadline=this.now()+this.turnMs;r.notice=null;this.record(r);r.revision++;return this.state(id,t);
 }
}
