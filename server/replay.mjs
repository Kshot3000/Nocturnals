// Exact replays of online duels. Each duel draws its randomness from a fresh
// secret seed through a deterministic stream, and the server logs every
// accepted action (plus timeouts and surrenders). The seed, both decks and the
// log rebuild the duel step by step. The seed stays secret until the duel ends,
// because it would reveal both deck orders.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {runAI,lcg,levels} from '../ai.js';

// SHA-256 in counter mode, 24 bits per draw (the same granularity the server
// used before). Deterministic for a seed, unpredictable without it.
export function seededRandom(seed){
 if(typeof seed!=='string'||!/^[a-f0-9]{32,64}$/.test(seed))throw Error('Invalid replay seed');
 let counter=0,block=null,offset=32;
 return()=>{if(offset+3>32){block=createHash('sha256').update(seed+':'+counter++).digest();offset=0;}const v=block.readUIntBE(offset,3);offset+=3;return v/2**24;};
}

// Server-hosted practice: seat 1 is the practice AI. One logged 'ai' step is
// either its answer to an open choice (any turn) or the rest of its own turn,
// played by ai.js at the room's level with a logged seed, so a replay redoes
// exactly the same moves. A turn the AI leaves unfinished is ended for it.
export function practiceTurn(d,level,seed){
 const s=d.s;
 if(!levels.includes(level)||!Number.isSafeInteger(seed)||seed<0)return false;
 if(s.phase!=='duel')return false;
 if(s.pending){if(s.pending.seat!==1)return false;d.settle(1);return true;}
 if(s.active!==1)return false;
 runAI(d,level,lcg(seed));
 if(s.phase==='duel'&&s.active===1&&!s.pending)d.end();
 return true;
}

export const newDuel=(cards,seed,seats)=>game(cards,seats[0].domain,seededRandom(seed),seats[0].deck??null,seats[1].domain,seats[1].deck??null);

// Apply one logged step. Returns the engine's verdict for player actions.
// The step must be one the server could have logged: nothing after the duel
// ends (an appended surrender must not flip the winner), a real seat, and
// the seat the live server would have required for that action.
export function applyStep(d,step){
 const s=d.s;
 if(s.phase==='finished')throw Error('Replay step after the duel ended ('+step.type+')');
 if(step.seat!==0&&step.seat!==1)throw Error('Replay step has no seat ('+step.type+')');
 // A turn-clock timeout is charged to the seat the duel waited on: the
 // opponent while its off-turn choice is open, otherwise the active player.
 const waitingOn=s.phase==='duel'&&s.pending&&s.pending.seat!==s.active?s.pending.seat:s.active;
 const required=step.type==='surrender'?null:step.type==='ai'?1:step.type==='mulligan'?1:step.type==='choose'?s.pending?.seat:step.type==='timeout'?waitingOn:s.active;
 if(required!==null&&step.seat!==required)throw Error('Replay step by the wrong seat ('+step.type+')');
 switch(step.type){
 case 'start':return d.start(step.mulligan);
 case 'mulligan':return d.mulligan(step.mulligan);
 case 'play':return d.play(step.hand,step.choice);
 case 'attack':return d.attack(step.slot,step.target);
 case 'rite':return d.rite(step.choice);
 case 'choose':return d.choose(step.choice);
 case 'relic':return d.useRelic(step.choice);
 case 'offer':return d.offer(step.slot);
 case 'shard':return d.shard();
 case 'end':return d.end();
 case 'ai':return practiceTurn(d,step.level,step.seed);
 case 'surrender':s.winner=1-step.seat;s.phase='finished';return true;
 case 'timeout':
  if(step.op==='start'){d.start([]);return true;}
  if(step.op==='pass'){d.settle();d.end();return true;}
  if(step.op==='forfeit'){s.phase='finished';s.winner=1-step.seat;return true;}
 }
 throw Error('Unknown replay step '+step.type);
}

// Rebuild a finished duel from its replay record. onStep(d,step,index) runs
// after each step, for viewers that want every intermediate state.
export function replayDuel(cards,{seed,seats,log},onStep){
 const d=newDuel(cards,seed,seats);
 log.forEach((step,i)=>{if(applyStep(d,step)===false)throw Error('Replay diverged at step '+i+' ('+step.type+')');onStep?.(d,step,i);});
 return d;
}

// Replay versions. A replay rebuilds against whatever cards and engine the
// server runs now, so a later balance or rules change can make an old replay
// diverge. Each record carries a format number and a rules fingerprint: a
// SHA-256 over the rules code (engine.js, effects.js, and this replay
// module's seeded random and step application) and the card data the
// server loaded. Viewers and share links can check it before trusting a rebuild.
export const REPLAY_FORMAT=1;
const RULES_FILES=['../engine.js','../effects.js','../ai.js','./replay.mjs'];
let rulesSource=null;
const rulesCode=()=>rulesSource??=RULES_FILES.map(f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n/g,'\n')).join('\n\u0000\n');
export function rulesVersion(cards){
 if(!Array.isArray(cards))throw Error('Cards must be an array');
 return createHash('sha256').update(rulesCode()).update('\u0000').update(JSON.stringify(cards)).digest('hex').slice(0,16);
}
export const replayVersion=cards=>({format:REPLAY_FORMAT,rules:rulesVersion(cards)});

// Can this record be rebuilt faithfully with these cards and this engine?
// 'current': same format and rules, the rebuild is exact.
// 'unversioned': saved before versions existed; it may still rebuild.
// 'rules-changed': cards or engine changed since; it may diverge.
// 'newer-format': written by a newer server; don't rebuild it here.
export function replayCompatibility(cards,record){
 const v=record?.version;
 if(v==null)return {ok:false,status:'unversioned'};
 if(typeof v!=='object'||!Number.isInteger(v.format)||v.format<1||typeof v.rules!=='string'||!/^[a-f0-9]{16}$/.test(v.rules))throw Error('Invalid replay version');
 if(v.format>REPLAY_FORMAT)return {ok:false,status:'newer-format'};
 if(v.rules!==rulesVersion(cards))return {ok:false,status:'rules-changed'};
 return {ok:true,status:'current'};
}
