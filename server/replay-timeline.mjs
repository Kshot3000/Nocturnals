// Replay timeline: turns a finished replay record into frames a viewer can
// step through without running the engine itself. Frame 0 is the duel before
// any action; each later frame follows one logged step and lists the public
// events that step caused (damage, deaths, turns, the result) plus a compact
// board snapshot. Kept apart from replay.mjs so changes here don't move the
// rules fingerprint of saved replays.
import {newDuel,applyStep,replayCompatibility} from './replay.mjs';

export const TIMELINE_STEP_LIMIT=5000;

const unit=(m,slot)=>m?{slot,card:m.card.id,name:m.card.name,attack:m.atk,hp:m.hp}:null;
// Public counts only: hands and decks are sizes, not card lists, so a
// timeline never carries more than the board showed (the full record with
// both decks stays at GET /api/replays/:matchId for its players).
const snapshot=s=>({phase:s.phase,active:s.active,round:s.round,winner:s.winner,players:s.players.map(p=>({domain:p.domain,hp:p.hp,moon:p.moon,max:p.max,hand:p.hand.length,deck:p.deck.length,board:p.board.map(unit)}))});
const stepInfo=step=>{const {seat,type,...rest}=step;return {seat,type,...rest};};

// compatibility.status 'newer-format' is refused. 'rules-changed' and
// 'unversioned' records are rebuilt anyway, but if a step no longer applies
// the timeline stops there and says so in diverged, instead of throwing.
export function replayTimeline(cards,record){
 if(!record||typeof record!=='object'||!Array.isArray(record.log))throw Error('Invalid replay record');
 if(record.log.length>TIMELINE_STEP_LIMIT)throw Error('Replay too long for a timeline');
 const compatibility=replayCompatibility(cards,record);
 if(compatibility.status==='newer-format')throw Error('Replay was saved by a newer server');
 const d=newDuel(cards,record.seed,record.seats);
 let seq=d.s.eventSeq??0,diverged=null;
 const frames=[{index:0,step:null,events:[],state:snapshot(d.s)}];
 for(const [i,step] of record.log.entries()){
  let ok;
  try{ok=applyStep(d,step);}catch(e){diverged={step:i,reason:e.message};break;}
  if(ok===false){diverged={step:i,reason:'Illegal action ('+step.type+')'};break;}
  const events=(d.s.events??[]).filter(e=>e.seq>seq).map(e=>structuredClone(e));
  seq=d.s.eventSeq??seq;
  frames.push({index:i+1,step:stepInfo(structuredClone(step)),events,state:snapshot(d.s)});
 }
 if(!diverged&&record.winner!==undefined&&d.s.winner!==record.winner)diverged={step:record.log.length,reason:'Rebuilt winner differs from the recorded one'};
 return {matchId:record.matchId??null,compatibility,winner:record.winner??null,reason:record.reason??null,diverged,frames};
}
