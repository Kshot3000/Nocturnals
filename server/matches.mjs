// In-memory, authoritative unranked rooms. Tokens are opaque bearer capabilities.
import {randomBytes} from 'node:crypto';
import {domains,validateDeck} from '../engine.js';
import {emptyStats,tally} from '../ladder.js';
import {isProvisional} from './rating.mjs';
import {newDuel,replayVersion,practiceTurn} from './replay.mjs';
import {levels} from '../ai.js';
const token=()=>randomBytes(32).toString('hex');
const code=()=>randomBytes(6).toString('hex').toUpperCase();
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const clone=x=>structuredClone(x);
// The duel is waiting on the opponent, not the active player, while an
// off-turn choice (such as its answer to The Rent Is Due) is open.
const offTurn=s=>s.phase==='duel'&&!!s.pending&&s.pending.seat!==s.active;
// Never send the other hand or either deck order. Omit internal chronicle
// because some card effects reveal private information there. Shared by the
// seat view and the spectator view, so neither can show more than the other.
const publicPlayerOf=d=>p=>({domain:p.domain,god:p.god,hp:p.hp,moon:p.moon,max:p.max,turn:p.turn,board:p.board.map((m,i)=>m?{...clone(m),atk:d.attackValue(d.s.players.indexOf(p),i)}:null),relics:clone(p.relics),keyUsed:p.keyUsed,nightmareUsed:p.nightmareUsed,attackLocked:p.attackLocked,handCount:p.hand.length,deckCount:p.deck.length,discardCount:p.discard.length});
const publicPending=s=>s.pending?{seat:s.pending.seat,kind:s.pending.kind,card:s.pending.card,left:s.pending.left??null}:null;
// Say why a deck was refused (copy limit, Domain lock, slot count) so a
// player with a stale saved deck can fix it. The engine's reasons name only
// public card ids and names; the length cap keeps a hostile card id from
// being echoed back at any size.
const illegalDeck=e=>'Illegal deck: '+String(e?.message??'').slice(0,120);
const watchCode=()=>randomBytes(16).toString('hex');
// Server-side callers (tournaments) seat a profile they authenticated earlier
// by its id. A Symbol key can never arrive in a JSON request body, so players
// cannot use it to claim someone else's profile.
export const asProfile=Symbol('nocturnals.profile');
export class MatchRooms{
 constructor(cards,{ttlMs=3600000,limit=500,now=Date.now,turnMs=90000,mulliganMs=60000,profiles=null,ladder=null,patienceMs=30000}={}){this.ladder=ladder;this.patienceMs=patienceMs;this.cards=cards;this.rooms=new Map();this.queue=new Map();this.watchers=new Map();this.ttlMs=ttlMs;this.limit=limit;this.now=now;this.turnMs=turnMs;this.mulliganMs=mulliganMs;this.profiles=profiles;}
 // Per-seat quest statistics, folded in from the public event stream.
 tally(r){if(!r.duel)return;const fresh=r.duel.s.events.filter(e=>e.seq>r.seenSeq);if(!fresh.length)return;r.seenSeq=fresh.at(-1).seq;r.stats.forEach((st,seat)=>tally(st,fresh,seat));}
 record(r,reason='combat'){this.tally(r);if(r.duel?.s.phase==='finished'&&!r.recorded){r.resultReason??=reason;r.completedAt??=this.now();try{if(!r.practice)this.profiles?.record({id:r.matchId,seats:r.seats,winner:r.duel.s.winner,reason:r.resultReason,completed:r.completedAt});
 if(this.ladder&&(!r.practice||(r.practice.rewards&&r.resultReason==='combat')))r.ladder=this.ladder.record({matchId:r.matchId,ranked:r.ranked,winner:r.duel.s.winner,seats:r.seats.map((x,i)=>({profile:x.profile,domain:x.domain,stats:r.stats[i]}))});if(r.duel.s.winner==='draw')r.draws++;
 else r.seats[r.duel.s.winner].wins++;
 r.recorded=true;}catch(e){console.error('Match result persistence failed:',e.message);}
 }
 // Keep the replay with the recorded match. Best effort: a failure here never
 // blocks the result, but it is retried on later sweeps (every request sweeps
 // first, so the save is attempted again before a rematch can replace the
 // duel) instead of being lost to one transient database error.
 if(r.duel?.s.phase==='finished'&&r.recorded&&r.replay&&!r.replaySaved&&!r.practice){try{this.profiles?.saveReplay?.(this.replayRecord(r),r.completedAt);r.replaySaved=true;}catch(e){console.error('Replay persistence failed:',e.message);}}}
 sweep(){for(const [id,r] of this.rooms)if(this.now()-r.touched>this.ttlMs){this.rooms.delete(id);if(r.watch)this.watchers.delete(r.watch);}else{if(r.offer&&this.now()>=r.offer.expires){r.offer=null;r.revision++;}this.expireTurn(r);this.record(r);}for(const [id,q] of this.queue)if(this.now()-q.touched>120000)this.queue.delete(id);}
 expireTurn(r){
  if(!r.duel||r.deadline===null||this.now()<r.deadline)return;
  const d=r.duel,s=d.s;if(s.phase==='finished'){r.deadline=null;return;}
  // The strike goes to whoever the duel was waiting on. That is the active
  // player, unless an off-turn choice (such as the opponent's answer to The
  // Rent Is Due) is still open: then the opponent stalled, and the active
  // player must not be charged a missed turn or forfeit for it.
  const seat=offTurn(s)?s.pending.seat:s.active;
  if(s.phase==='mulligan'){r.replay?.log.push({type:'timeout',op:'start',seat});d.start([]);r.notice='Opening hand timer expired; duel began.';}
  else if(s.phase==='duel'){
   r.missed[seat]++;
   if(r.missed[seat]>=2){r.replay?.log.push({type:'timeout',op:'forfeit',seat});s.phase='finished';s.winner=1-seat;r.notice='Two consecutive turn timeouts; '+s.players[seat].domain+' forfeits.';}
   else{r.replay?.log.push({type:'timeout',op:'pass',seat});d.settle();d.end();r.notice=s.players[seat].domain+' ran out of time; turn passed.';}
  }
  r.revision++;r.turnLeft=null;r.deadline=s.phase==='finished'?null:this.now()+this.turnMs;this.driveAI(r);this.record(r,r.missed[seat]>=2?'timeout':'combat');
 }
 seat(domain,deck,profileToken,trusted){if(!domains.includes(domain))fail('Unknown faction');if(deck!==undefined){try{validateDeck(this.cards,domain,deck);}catch(e){fail(illegalDeck(e));}}const profile=typeof trusted==='string'?trusted:profileToken===undefined?null:this.profiles?.authenticate(profileToken);if(profileToken!==undefined&&!profile)fail('Profiles unavailable',503);return {domain,wins:0,deck:deck?clone(deck):undefined,token:token(),profile};}
 // Rooms opened by players are never ranked; only the ranked queue sets it.
 create(opts={},{ranked=false}={}){const {domain,deck,profileToken}=opts;this.sweep();if(this.rooms.size>=this.limit)fail('Rooms full',503);const first=this.seat(domain,deck,profileToken,opts[asProfile]);let id;do{id=code();}while(this.rooms.has(id));this.rooms.set(id,{id,seats:[first],revision:0,touched:this.now(), duel:null,draws:0,deadline:null,missed:[0,0],notice:null,ranked:ranked===true&&!!this.ladder});return {room:id,seat:0,token:first.token};}
 // Casual and ranked queues are separate. Casual pairs the first waiting
 // player. Ranked needs a guest profile, never pairs a profile with itself and
 // waits for a fair opponent: the rank gap it accepts starts at one tier (3
 // divisions) and widens by a tier every 10 s of waiting; once both players
 // have settled skill estimates (Glicko-2, not provisional) their gap must be
 // within 200 + 20 per second waited. After patienceMs anyone is accepted, so
 // a quiet queue still finds a match. Waiting tickets retry on every status
 // poll. Among acceptable opponents: closest rank, then closest skill, then
 // whoever has waited longest.
 enqueue({domain,deck,profileToken,ranked=false}={}){
  this.sweep();ranked=ranked===true;
  if(ranked&&(!this.ladder||profileToken===undefined))fail('Create a free guest profile to play ranked',401);
  const candidate=this.seat(domain,deck,profileToken);
  if(this.queue.size>=this.limit*2)fail('Matchmaking full',503);
  const step=ranked?this.ladder.rank(candidate.profile).step:0;
  const ticket=token(),entry={domain:candidate.domain,deck:candidate.deck,profile:candidate.profile,profileToken,touched:this.now(),queued:this.now(),order:this.queueOrder=(this.queueOrder??0)+1,match:null,ranked,step,skill:ranked?this.skillOf(candidate.profile):null};
  if(ranked&&[...this.queue.values()].some(q=>q.ranked&&!q.match&&q.profile===entry.profile))fail('Already searching for a ranked match',409);
  // Match before queueing, so a failed room creation leaves no ghost ticket.
  this.tryMatch(entry);
  this.queue.set(ticket,entry);
  return {ticket,status:entry.match?'matched':'waiting',...(entry.match?{match:entry.match}:{})};
 }
 // Settled hidden Glicko-2 estimate, or null if provisional or unreadable.
 skillOf(profile){if(!profile||typeof this.profiles?.rating!=='function')return null;try{const r=this.profiles.rating(profile);return Number.isFinite(r.rating)&&Number.isFinite(r.rd)&&!isProvisional(r)?r.rating:null;}catch{return null;}}
 acceptable(a,b,now=this.now()){
  if(!a.ranked)return true;
  const waited=Math.max(0,now-a.queued,now-b.queued);if(waited>=this.patienceMs)return true;
  if(Math.abs(a.step-b.step)>3*(1+Math.floor(waited/10000)))return false;
  return a.skill===null||b.skill===null||Math.abs(a.skill-b.skill)<=200+20*waited/1000;
 }
 tryMatch(entry){
  if(entry.match)return;
  const now=this.now(),skillGap=q=>entry.skill===null||q.skill===null?0:Math.abs(q.skill-entry.skill);
  const opponent=[...this.queue.values()].filter(q=>q!==entry&&!q.match&&q.ranked===entry.ranked&&(!entry.profile||q.profile!==entry.profile)&&this.acceptable(entry,q,now))
   .sort((a,b)=>Math.abs(a.step-entry.step)-Math.abs(b.step-entry.step)||skillGap(a)-skillGap(b)||a.order-b.order)[0];
  if(!opponent)return;
  const [host,guest]=opponent.order<entry.order?[opponent,entry]:[entry,opponent];
  const a=this.create({domain:host.domain,deck:host.deck,profileToken:host.profileToken},{ranked:entry.ranked});
  // A failed join must not leave the new room behind: status polls retry the
  // match, so one bad guest would otherwise leak a room per poll.
  let b;try{b=this.join(a.room,{domain:guest.domain,deck:guest.deck,profileToken:guest.profileToken});}catch(e){this.rooms.delete(a.room);throw e;}
  host.match=a;guest.match=b;host.touched=guest.touched=now;
 }
 queueStatus(ticket){this.sweep();const q=this.queue.get(ticket);if(!q)fail('Queue ticket expired',404);q.touched=this.now();try{this.tryMatch(q);}catch(e){if(e.status!==503)throw e;}return {status:q.match?'matched':'waiting',...(q.match?{match:q.match}:{})};}
 cancelQueue(ticket){this.sweep();const q=this.queue.get(ticket);if(!q)fail('Queue ticket expired',404);if(q.match)fail('Already matched; recover room instead',409);this.queue.delete(ticket);return {status:'cancelled'};}
 room(id){this.sweep();const r=this.rooms.get(id);if(!r)fail('Room unavailable',404);return r;}
 // Practice against the server's AI (seat 1, levels from ai.js). The human
 // always holds seat 0 and moves first. Results are decided here, so Normal
 // and Hard wins count toward daily wins, quests and XP like a casual duel;
 // Easy counts for nothing, and so does a practice duel that ends any way
 // but combat (surrender, timeout forfeit), so surrender-and-rematch loops
 // earn no XP or quest progress. Practice never moves rank or skill rating
 // and is kept out of the online match history.
 practice({domain,deck,profileToken,level='normal',opponent}={}){
  if(!levels.includes(level))fail('Unknown difficulty');
  const foe=domains.includes(opponent)?opponent:domains[(domains.indexOf(domain)+1)%domains.length];
  const created=this.create({domain,deck,profileToken}),r=this.rooms.get(created.room);
  r.practice={level,rewards:level!=='easy'};
  this.beginMatch(r,[r.seats[0],this.seat(foe)]);
  return created;
 }
 // Let the AI answer an open choice or play its whole turn, logging each
 // step with its seed for the replay. The human's clock restarts after an AI
 // turn, or resumes where it paused after an off-turn AI answer.
 driveAI(r){
  if(!r.practice||!r.duel)return;
  const s=r.duel.s;let turn=false,moved=false;
  for(let n=0;n<40&&s.phase==='duel'&&(s.pending?s.pending.seat===1:s.active===1);n++){
   const step={type:'ai',seat:1,level:r.practice.level,seed:randomBytes(4).readUInt32BE(0)>>>1};
   if(!s.pending)turn=true;
   if(!practiceTurn(r.duel,step.level,step.seed))break;
   r.replay?.log.push(step);moved=true;
  }
  if(!moved)return;
  r.missed[1]=0;
  if(s.phase==='finished'){r.deadline=null;r.turnLeft=null;}
  else if(turn||r.turnLeft===null){r.deadline=this.now()+this.turnMs;r.turnLeft=null;}
  else{r.deadline=this.now()+r.turnLeft;r.turnLeft=null;}
 }
 // Subclasses (fair play) override where shuffles get their randomness.
 // Returns the duel and, when it can be rebuilt exactly, its replay seed.
 newDuel(r,seats){const seed=randomBytes(16).toString('hex');return {duel:newDuel(this.cards,seed,seats),seed};}
 beginMatch(r,seats){
  const [first,second]=seats;
  // Keep the last finished duel's replay available while a rematch is played.
  if(r.duel?.s.phase==='finished'&&r.replay)r.previousReplay=this.replayRecord(r);
  const matchId=randomBytes(16).toString('hex'),{duel,seed}=this.newDuel(r,seats,matchId);
  // Only the first duel in a ranked room is ranked; rematches are casual.
  // A duel without a replay seed (fair-play rooms keep their own transcript) logs no replay.
  Object.assign(r,{seats,duel,matchId,replay:seed?{seed,seats:seats.map(x=>({domain:x.domain,deck:x.deck?clone(x.deck):null})),log:[]}:null,recorded:false,replaySaved:false,ranked:!!r.ranked&&!r.duel,stats:[emptyStats(),emptyStats()],seenSeq:0,ladder:null,
   resultReason:null,completedAt:null,notice:null,missed:[0,0],offer:null,
   deadline:this.now()+this.mulliganMs,turnLeft:null,revision:r.revision+1,touched:this.now()});
 }
 rematch(r,seat,type){
  if(r.duel.s.phase!=='finished')fail('Finish the duel first',409);
  if(r.tournament)fail('Tournament duels have no rematch; the bracket moves on',409);
  if(r.practice&&type==='requestRematch'){if(!r.recorded)fail('Still saving the previous result',409);this.beginMatch(r,r.seats);return;}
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
 join(id,opts={}){const {domain,deck,profileToken}=opts;const r=this.room(id);if(r.seats.length!==1)fail('Room full',409);const second=this.seat(domain,deck,profileToken,opts[asProfile]);if(second.profile&&second.profile===r.seats[0].profile)fail('Cannot play your own profile',409);this.beginMatch(r,[r.seats[0],second]);return {room:id,seat:1,token:second.token};}
 auth(id,t){const r=this.room(id);const seat=r.seats.findIndex(s=>s.token===t);if(seat<0)fail('Unauthorized',401);r.touched=this.now();return {r,seat};}
 state(id,t){const {r,seat}=this.auth(id,t);if(!r.duel)return {room:id,seat,revision:r.revision,phase:'waiting',deadline:null,serverNow:this.now(),watched:!!r.watch};
 const d=r.duel,s=d.s,own=s.players[seat],active=s.active===seat;
 const publicPlayer=publicPlayerOf(d);
 const attacks=active&&s.phase!=='finished'?own.board.map((_,i)=>d.targets(i)):null;
 // Only the active seat receives its legal strikes with immediate impact.
 const actions=active&&s.phase!=='finished'?{plays:own.hand.map((_,i)=>d.options(i)),attacks,strikePreviews:attacks.map((targets,slot)=>targets.map(target=>d.strikePreview(slot,target)).filter(Boolean)),rites:d.riteOptions(),riteCost:d.riteCost(),relicUses:d.relicActions(),offerings:d.offeringOptions(),shard:s.phase==='duel'&&!s.pending&&own.shard,end:s.phase==='duel'&&!s.pending}:null;
 return {series:{you:r.seats[seat].wins,opponent:r.seats[1-seat].wins,draws:r.draws},offer:r.offer&&{...r.offer},room:id,seat,revision:r.revision,phase:s.phase,active:s.active,winner:s.winner,round:s.round,moonPhase:s.moonPhase,players:s.players.map(publicPlayer),hand:clone(own.hand),canMulligan:seat===1&&s.phase==='duel'&&!s.mulled[1]&&own.turn===0,peek:clone(own.peek??null),seen:clone(own.seen??null),pending:publicPending(s),choices:s.pending?.seat===seat?d.pendingOptions():[],actions,deadline:r.deadline,serverNow:this.now(),missed:clone(r.missed),notice:r.notice,events:clone(s.events.slice(-60)),ranked:!!r.ranked,practice:r.practice?{...r.practice}:null,tournament:r.tournament??null,watched:!!r.watch,ladder:(r.seats[seat].profile&&r.ladder?.[r.seats[seat].profile])||null};
 }
 // Live spectating. A seated player opens a watch link for the room; anyone
 // holding it gets the spectator view, which is the public part of the seat
 // view: no hand, peek, seen cards, choices, actions or ladder, never a seat
 // token, the room code or the seed. Either player may open or close it, and
 // it carries over to rematches in the same room. Opening or closing it
 // doesn't bump the revision (no one's pending action goes stale); the seat
 // view says watched:true while a link is open. Watching never keeps a room
 // alive; the link dies with the room.
 openWatch(id,t){const {r}=this.auth(id,t);if(!r.watch){let w;do{w=watchCode();}while(this.watchers.has(w));r.watch=w;this.watchers.set(w,id);}return {watch:r.watch,path:'/api/watch/'+r.watch};}
 closeWatch(id,t){const {r}=this.auth(id,t);if(!r.watch)return {revoked:false};this.watchers.delete(r.watch);r.watch=null;return {revoked:true};}
 spectate(w){
  this.sweep();
  const id=typeof w==='string'&&/^[a-f0-9]{32}$/.test(w)?this.watchers.get(w):undefined,r=id&&this.rooms.get(id);
  if(!r||r.watch!==w)fail('Watch link unavailable',404);
  const base={spectating:true,revision:r.revision,serverNow:this.now()};
  if(!r.duel)return {...base,phase:'waiting',deadline:null};
  const d=r.duel,s=d.s;
  return {...base,series:{wins:r.seats.map(x=>x.wins),draws:r.draws},rematchOffered:!!r.offer,phase:s.phase,active:s.active,winner:s.winner,round:s.round,moonPhase:s.moonPhase,players:s.players.map(publicPlayerOf(d)),pending:publicPending(s),deadline:r.deadline,missed:clone(r.missed),notice:r.notice,events:clone(s.events.slice(-60)),ranked:!!r.ranked};
 }
 replayRecord(r){this.replayVersion??=replayVersion(this.cards);return clone({version:this.replayVersion,matchId:r.matchId,seed:r.replay.seed,seats:r.replay.seats,log:r.replay.log,winner:r.duel.s.winner,reason:r.resultReason??null,ranked:!!r.ranked});}
 // Both seats can fetch the exact replay once the duel is over (the seed is
 // secret until then). During a rematch, the previous finished duel is served.
 replay(id,t){const {r}=this.auth(id,t);if(r.duel?.s.phase==='finished'&&r.replay)return this.replayRecord(r);if(r.previousReplay)return clone(r.previousReplay);fail('Replay is available once the duel ends',409);}
 act(id,t,{revision,type,hand,choice,slot,target,mulligan}={}){
 const {r,seat}=this.auth(id,t);if(!r.duel)fail('Waiting for opponent',409);if(!Number.isSafeInteger(revision)||revision!==r.revision)fail('Stale action; refresh state',409);
 if(['requestRematch','acceptRematch','dismissRematch'].includes(type)){
  this.rematch(r,seat,type);
  return this.state(id,t);
 }
 const d=r.duel;if(d.s.phase==='finished')fail('Match finished',409);if(type==='surrender'){r.replay?.log.push({type:'surrender',seat});d.s.winner=1-seat;d.s.phase='finished';r.deadline=null;r.notice=d.s.players[seat].domain+' surrendered.';this.record(r,'surrender');r.revision++;return this.state(id,t);}if(d.s.active!==seat&&!(type==='choose'&&d.s.pending?.seat===seat)&&!(type==='mulligan'&&seat===1))fail('Not your turn',409);
 const integer=n=>Number.isSafeInteger(n),wasOffTurn=offTurn(d.s);let ok=false;
 switch(type){
 case 'start':if(Array.isArray(mulligan)&&mulligan.length<=d.s.players[seat].hand.length&&mulligan.every(i=>integer(i)&&i>=0&&i<d.s.players[seat].hand.length))ok=d.start(mulligan);break;
 case 'play':if(integer(hand)&&integer(choice)&&hand>=0&&choice>=0)ok=d.play(hand,choice);break;
 case 'attack':if(integer(slot)&&integer(target)&&slot>=0&&slot<5&&target>=-1&&target<5)ok=d.attack(slot,target);break;
 case 'rite':if(integer(choice)&&choice>=0)ok=d.rite(choice);break;
 case 'choose':if(integer(choice)&&choice>=0&&d.s.pending?.seat===seat)ok=d.choose(choice);break;
 case 'relic':if(integer(choice)&&choice>=0)ok=d.useRelic(choice);break;
 case 'offer':if(integer(slot)&&slot>=0&&slot<5)ok=d.offer(slot);break;
 case 'shard':ok=d.shard();break;
 case 'mulligan':if(seat===1&&Array.isArray(mulligan)&&mulligan.length<=d.s.players[seat].hand.length&&mulligan.every(i=>integer(i)&&i>=0&&i<d.s.players[seat].hand.length))ok=d.mulligan(mulligan);break;
 case 'end':ok=d.end();break;
 default:fail('Unknown action');
 }if(!ok)fail('Illegal action',409);r.replay?.log.push({seat,type,...{start:{mulligan:Array.isArray(mulligan)?[...mulligan]:[]},mulligan:{mulligan:Array.isArray(mulligan)?[...mulligan]:[]},play:{hand,choice},attack:{slot,target},rite:{choice},choose:{choice},relic:{choice},offer:{slot}}[type]});if(type==='end')r.missed[seat]=0;
 // Blame follows the seat being waited on, so the clock must too: an off-turn
 // answer gets its own full clock while the active player's remaining time is
 // paused, then restored exactly. Otherwise a caster could burn its clock to
 // the last millisecond, cast The Rent Is Due, and hand the opponent a strike
 // it had no time to avoid -- and the answer must not refill the caster either.
 if(d.s.phase==='finished'){r.deadline=null;r.turnLeft=null;}
 else if(type==='start'||type==='end'){r.deadline=this.now()+this.turnMs;r.turnLeft=null;}
 else if(!wasOffTurn&&offTurn(d.s)){r.turnLeft=r.deadline===null?this.turnMs:Math.max(0,r.deadline-this.now());r.deadline=this.now()+this.turnMs;}
 else if(wasOffTurn&&!offTurn(d.s)){r.deadline=this.now()+(r.turnLeft??this.turnMs);r.turnLeft=null;}
 r.notice=null;this.driveAI(r);this.record(r);r.revision++;return this.state(id,t);
 }
}
