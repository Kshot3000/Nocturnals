// Exact replays of online duels. Each duel draws its randomness from a fresh
// secret seed through a deterministic stream, and the server logs every
// accepted action (plus timeouts and surrenders). The seed, both decks and the
// log rebuild the duel step by step. The seed stays secret until the duel ends,
// because it would reveal both deck orders.
import {createHash} from 'node:crypto';
import {game} from '../engine.js';

// SHA-256 in counter mode, 24 bits per draw (the same granularity the server
// used before). Deterministic for a seed, unpredictable without it.
export function seededRandom(seed){
 if(typeof seed!=='string'||!/^[a-f0-9]{32,64}$/.test(seed))throw Error('Invalid replay seed');
 let counter=0,block=null,offset=32;
 return()=>{if(offset+3>32){block=createHash('sha256').update(seed+':'+counter++).digest();offset=0;}const v=block.readUIntBE(offset,3);offset+=3;return v/2**24;};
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
 const required=step.type==='surrender'?null:step.type==='mulligan'?1:step.type==='choose'?s.pending?.seat:s.active;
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
