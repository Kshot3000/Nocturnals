import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,domains,supported,validateDeck,deckWeight} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';
import {replayDuel} from '../server/replay.mjs';

// A refused action must change nothing. The match server only records accepted
// actions in the replay log, so an engine call that returns false but still
// moves a card, spends Moonlight or draws from the duel's random stream would
// make every replay and every reconnect after it disagree with the live duel.
// Two copies of each duel play the same random legal actions from the same
// seed; one copy is also hit with illegal calls between them. Each refused call
// must leave the state deep-equal, and both copies must end identically (which
// also proves no refused call consumed a random number).
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>load(set+'.json'));
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];

function randomDeck(domain,rng){
 const pool=cards.filter(c=>supported(c)&&(c.domain===domain||c.domain==='Moonless'));
 const ids=[],counts={};let weight=0,guard=0;
 while(weight<30&&guard++<5000){
  const c=pick(rng,pool),w=c.type==='Nightmare'?2:1;
  if((counts[c.id]||0)>=c.maxCopies||weight+w>30)continue;
  counts[c.id]=(counts[c.id]||0)+1;weight+=w;ids.push(c.id);
 }
 assert.equal(deckWeight(validateDeck(cards,domain,ids)),30);
 return ids;
}

// Every legal move, as [method,...args], from the option lists the UI and server use.
function legalMoves(d){
 const s=d.s,out=[];
 if(s.phase!=='duel')return out;
 if(s.pending){d.pendingOptions().forEach((_,j)=>out.push(['choose',j]));return out;}
 const p=s.players[s.active];
 p.hand.forEach((_,i)=>d.options(i).forEach((_o,j)=>out.push(['play',i,j])));
 p.board.forEach((_,i)=>d.targets(i).forEach(t=>out.push(['attack',i,t])));
 d.riteOptions().forEach((_,j)=>out.push(['rite',j]));
 d.offeringOptions().forEach(o=>out.push(['offer',o.slot]));
 d.relicActions().forEach((_,j)=>out.push(['relic',j]));
 if(p.shard)out.push(['shard']);
 return out;
}
const call=(d,[m,...a])=>m==='relic'?d.useRelic(...a):d[m](...a);
const key=m=>JSON.stringify(m);

// Integer arguments only: the match server refuses anything else before the engine sees it.
function illegalCall(d,rng){
 const s=d.s,p=s.players[s.active],legal=new Set(legalMoves(d).map(key));
 const n=()=>Math.floor(rng()*9)-2; // -2..6
 for(let tries=0;tries<20;tries++){
  const kind=pick(rng,['play','attack','rite','choose','relic','offer','shard','end','mulligan','start']);
  let m;
  switch(kind){
   case 'play':m=['play',Math.floor(rng()*(p.hand.length+3))-1,n()];break;
   case 'attack':m=['attack',n(),n()];break;
   case 'rite':case 'choose':case 'relic':m=[kind,n()];break;
   case 'offer':m=['offer',n()];break;
   case 'shard':if(!p.shard||s.pending||s.phase!=='duel')m=['shard'];break;
   case 'end':if(s.pending||s.phase!=='duel')m=['end'];break;
   case 'mulligan':if(s.phase!=='duel'||s.mulled[1]||s.players[1].turn>0)m=['mulligan',[0]];break;
   case 'start':if(s.phase!=='mulligan')m=['start',[0]];break;
  }
  if(m&&!legal.has(key(m)))return m;
 }
 return null;
}

let duels=0,refused=0;
const seeds=Number(process.env.REFUSED_SEEDS||1);
assert.ok(Number.isInteger(seeds)&&seeds>0,'REFUSED_SEEDS must be a positive integer');
for(const a of domains)for(const b of domains)for(let seed=1;seed<=seeds;seed++){
 const deckRng=lcg(seed*104729+domains.indexOf(a)*61+domains.indexOf(b)*7);
 const da=randomDeck(a,deckRng),db=randomDeck(b,deckRng);
 const clean=game(cards,a,lcg(seed+11),da,b,db),noisy=game(cards,a,lcg(seed+11),da,b,db);
 const rng=lcg(seed*31+domains.indexOf(a)*5+domains.indexOf(b)),junk=lcg(seed*97+3);
 const label=a+' v '+b+' seed '+seed;
 const poke=(where)=>{
  for(let k=Math.floor(junk()*3);k>=0;k--){
   const m=illegalCall(noisy,junk);if(!m)continue;
   const before=structuredClone(noisy.s);
   assert.equal(call(noisy,m),false,label+' '+where+': illegal '+key(m)+' was accepted');
   assert.deepStrictEqual(noisy.s,before,label+' '+where+': refused '+key(m)+' changed the duel');
   refused++;
  }
 };
 poke('before start');
 const opening=rng()<.5?[]:[0,2];
 clean.start(opening);noisy.start(opening);
 let steps=0;
 while(clean.s.phase==='duel'){
  assert.ok(steps++<4000,label+': duel did not terminate');
  poke('step '+steps);
  const moves=legalMoves(clean);
  assert.deepStrictEqual(legalMoves(noisy),moves,label+' step '+steps+': legal moves diverged');
  let m;
  if(!clean.s.pending&&(!moves.length||rng()<.1))m=['end'];
  else m=pick(rng,moves);
  if(!m)break;
  assert.equal(call(clean,m),true,label+': legal '+key(m)+' refused');
  assert.equal(call(noisy,m),true,label+': legal '+key(m)+' refused after illegal calls');
  assert.deepStrictEqual(noisy.s,clean.s,label+' step '+steps+': duels diverged after '+key(m));
 }
 assert.equal(clean.s.phase,'finished',label+': duel ended');
 poke('after the end');
 assert.deepStrictEqual(noisy.s,clean.s,label+': final states differ');
 duels++;
}
assert.equal(duels,domains.length*domains.length*seeds);

// The match server: every malformed, stale, out-of-turn or out-of-range request
// is answered with an error and leaves the room exactly as it was: same
// revision, same clock, same duel, same replay log. The finished duel must still
// rebuild move for move from its replay.
let clock=0,serverRefused=0,serverDuels=0;
const rooms=new MatchRooms(cards,{now:()=>clock});
const snapshot=r=>structuredClone({revision:r.revision,deadline:r.deadline,turnLeft:r.turnLeft,missed:r.missed,notice:r.notice,log:r.replay.log,s:r.duel.s});
function junkRequest(rng,v){
 const big=[1.5,-0.5,'0',null,{},[],NaN,Infinity,2**60,'x'.repeat(50)];
 const any=()=>pick(rng,big);
 switch(Math.floor(rng()*12)){
  case 0:return {revision:v.revision-1,type:'end'};
  case 1:return {revision:v.revision+1,type:'shard'};
  case 2:return {revision:String(v.revision),type:'end'};
  case 3:return {revision:v.revision,type:pick(rng,['','END','pass','draw','__proto__','constructor','toString'])};
  case 4:return {revision:v.revision,type:'play',hand:any(),choice:0};
  case 5:return {revision:v.revision,type:'play',hand:0,choice:50+Math.floor(rng()*50)};
  case 6:return {revision:v.revision,type:'attack',slot:pick(rng,[5,9,-1,any()]),target:-1};
  case 7:return {revision:v.revision,type:'attack',slot:0,target:pick(rng,[5,-2,any()])};
  case 8:return {revision:v.revision,type:pick(rng,['rite','choose','relic']),choice:pick(rng,[-1,60,any()])};
  case 9:return {revision:v.revision,type:'offer',slot:pick(rng,[-1,5,any()])};
  case 10:return {revision:v.revision,type:'start',mulligan:pick(rng,[[0.5],[-1],[99],'0,1',[0,0,0,0,0,0,0,0,0,0,0,0]])};
  default:return {revision:v.revision,type:'mulligan',mulligan:pick(rng,[[0.5],[99],{0:0},'0'])};
 }
}
function serverMove(room,token,rng){
 const v=rooms.state(room,token),act=body=>rooms.act(room,token,{revision:v.revision,...body});
 if(v.choices.length)return act({type:'choose',choice:Math.floor(rng()*v.choices.length)});
 if(!v.actions)return null;
 if(v.phase==='mulligan')return act({type:'start',mulligan:rng()<.5?[]:[0,1]});
 const a=v.actions,moves=[];
 a.plays.forEach((opts,i)=>opts.forEach((_o,j)=>moves.push({type:'play',hand:i,choice:j})));
 a.attacks.forEach((ts,i)=>ts.forEach(t=>moves.push({type:'attack',slot:i,target:t})));
 a.rites.forEach((_o,j)=>moves.push({type:'rite',choice:j}));
 a.relicUses.forEach((_o,j)=>moves.push({type:'relic',choice:j}));
 a.offerings.forEach(o=>moves.push({type:'offer',slot:o.slot}));
 if(a.shard)moves.push({type:'shard'});
 if(!moves.length||rng()<.1)return a.end?act({type:'end'}):null;
 return act(pick(rng,moves));
}
for(const [k,[a,b]] of domains.flatMap(x=>domains.map(y=>[x,y])).entries()){
 if(k%3)continue;
 const rng=lcg(k+501),junk=lcg(k*13+7),host=rooms.create({domain:a}),guest=rooms.join(host.room,{domain:b}),r=rooms.rooms.get(host.room);
 const tokens=[host.token,guest.token],label='server '+a+' v '+b;
 let guard=0;
 while(r.duel.s.phase!=='finished'){
  assert.ok(guard++<4000,label+': duel ended');
  const s=r.duel.s,seat=s.pending?s.pending.seat:s.active;
  for(let n=Math.floor(junk()*3);n>=0;n--){
   // Half the junk comes from the seat that is not being waited on.
   const wrong=junk()<.5,who=wrong?1-seat:seat;
   if(wrong&&who===1&&rooms.state(host.room,tokens[1]).canMulligan)continue;
   const body=wrong?{revision:r.revision,type:pick(junk,['end','shard','play','attack','rite','relic','offer','start','choose']),hand:0,choice:0,slot:0,target:-1,mulligan:[]}:junkRequest(junk,rooms.state(host.room,tokens[who]));
   const before=snapshot(r);
   assert.throws(()=>rooms.act(host.room,tokens[who],body),label+': junk '+JSON.stringify(body)+' was accepted');
   assert.deepStrictEqual(snapshot(r),before,label+': refused '+JSON.stringify(body)+' changed the room');
   serverRefused++;
  }
  serverMove(host.room,tokens[seat],rng);
 }
 const rec=rooms.replay(host.room,host.token);
 assert.deepStrictEqual(structuredClone(replayDuel(cards,rec).s),structuredClone(r.duel.s),label+': replay matches the live duel after refused requests');
 serverDuels++;
}
assert.ok(serverDuels>=12&&serverRefused>500);
console.log('Refused actions: '+refused+' illegal engine calls over '+duels+' random-deck duels changed nothing, and noisy duels stayed identical to clean ones; '+serverRefused+' malformed, stale or out-of-turn requests over '+serverDuels+' server duels left rooms untouched and replays exact');
