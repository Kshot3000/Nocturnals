// Replay viewer model: turns one frame of a replay timeline (GET
// /api/replays/:matchId/timeline or /api/shared-replays/:token/timeline) into
// plain data a page can render, and parses the replay.html hash. No DOM here,
// so tests can feed every frame of a real duel through it.
import {gods,phaseForRound} from './engine.js';

// Formats the server uses: match ids and share tokens are 16 random bytes in
// hex, guest profile tokens 32. Anything else never reaches the network.
export const MATCH_ID=/^[a-f0-9]{32}$/;
export const SHARE_TOKEN=/^[a-f0-9]{32}$/;
export const PROFILE_TOKEN=/^[a-f0-9]{64}$/;

export const replayLink=matchId=>'replay.html#match='+matchId;
export const sharedLink=token=>'replay.html#shared='+token;

// '#match=<id>' (saved, needs the local guest profile) or '#shared=<token>'.
export function parseReplayHash(hash){
 const raw=String(hash??'').replace(/^#/,'');
 if(!raw)return {kind:'none'};
 const m=raw.match(/^(match|shared)=(.*)$/);
 if(!m)return {kind:'invalid',error:'This replay link is not recognised.'};
 const [,key,value]=m;
 if(key==='match')return MATCH_ID.test(value)?{kind:'match',matchId:value}:{kind:'invalid',error:'This replay link has a malformed match id.'};
 return SHARE_TOKEN.test(value)?{kind:'shared',token:value}:{kind:'invalid',error:'This shared replay link is malformed.'};
}

export function timelinePath(target){
 if(target?.kind==='match'&&MATCH_ID.test(target.matchId))return './api/replays/'+target.matchId+'/timeline';
 if(target?.kind==='shared'&&SHARE_TOKEN.test(target.token))return './api/shared-replays/'+target.token+'/timeline';
 throw Error('No replay to load');
}

// The stored guest profile, only if its token has the server's format.
export function profileToken(stored){
 try{const p=typeof stored==='string'?JSON.parse(stored):stored;return p&&PROFILE_TOKEN.test(p.token)?p.token:null;}catch{return null;}
}

export function loadError(status,kind){
 if(status===404)return kind==='shared'?'This shared replay is not available: the link was revoked, replaced by a newer link, or the replay is no longer stored.':'This replay is not available: it is not one of your matches, or it is no longer stored.';
 if(status===409)return 'This replay cannot be shown here: it was made by a newer server, or its timeline could not be built.';
 if(status===401||status===403)return 'Your guest profile was not accepted. Open the online page on this device and refresh your record.';
 if(status===429)return 'Too many requests. Try again in a moment.';
 return 'Replay unavailable'+(status?' (HTTP '+status+')':'')+'.';
}
export const missingProfile='Saved replays need the guest profile that played the match. Open it on the device where you created your profile, or ask the player for a share link.';

export function validTimeline(t){
 return !!t&&typeof t==='object'&&Array.isArray(t.frames)&&t.frames.length>0&&t.frames.every((f,i)=>f&&f.index===i&&f.state&&Array.isArray(f.state.players)&&f.state.players.length===2);
}

const seatName=(state,seat)=>{const d=state?.players?.[seat]?.domain;return 'Seat '+(seat+1)+(d?' ('+(gods[d]?.name??d)+')':'');};
const unitNames=frames=>{const names=new Map();for(const f of frames)for(const p of f?.state?.players??[])for(const u of p.board)if(u)names.set(u.id,u.name);return names;};
const unitLabel=(names,id)=>id==null?null:names.get(id)??'a unit';

// One readable line for the logged step. Card names come only from the
// step's own public events (what was played, summoned), never from a hand.
export function describeStep(step,events=[],state=null,names=new Map()){
 if(!step)return 'Opening hands dealt.';
 const who=seatName(state,step.seat),ev=t=>events.find(e=>e.type===t);
 switch(step.type){
  case 'start':return who+(step.mulligan?.length?' kept their hand after redrawing '+step.mulligan.length+(step.mulligan.length===1?' card':' cards'):' kept their opening hand')+'.';
  case 'mulligan':return who+' took a second mulligan'+(step.mulligan?.length?' of '+step.mulligan.length+(step.mulligan.length===1?' card':' cards'):'')+'.';
  case 'play':{const p=ev('play');return who+' played '+(p?.card?.name??'a card')+(p?.kind&&p.kind!=='summon'&&p.kind!=='cast'?' ('+p.kind+')':'')+'.';}
  case 'attack':{const a=ev('attack');const atk=unitLabel(names,a?.unit),tgt=a?(a.target==null?'the enemy Nightcaller':unitLabel(names,a.target)):null;return who+(atk?"'s "+atk+' attacked '+(tgt??'a target'):' attacked')+'.';}
  case 'rite':{const p=ev('power');return who+' used the rite'+(p?.name?' '+p.name:'')+'.';}
  case 'choose':return who+' made a choice.';
  case 'relic':return who+' used a relic.';
  case 'offer':{const o=ev('offer');return who+' offered '+(unitLabel(names,o?.unit)??'a unit')+' to the Eclipse.';}
  case 'shard':return who+' used the Eclipse shard (+1 Moonlight).';
  case 'end':return who+' ended their turn.';
  case 'ai':return who+' took its practice AI turn.';
  case 'surrender':return who+' surrendered.';
  case 'timeout':return who+(step.op==='forfeit'?' forfeited after repeated turn timeouts.':step.op==='start'?' ran out of time on the opening hand; the duel began.':' ran out of time; turn passed.');
 }
 return who+' took an action ('+String(step.type)+').';
}

export function describeEvent(e,state,names=new Map()){
 const who='Seat '+(e.seat+1),u=unitLabel(names,e.unit),name=e.name??u??'a unit';
 switch(e.type){
  case 'damage':return who+"'s "+(u??'Nightcaller')+' took '+e.amount+' damage.';
  case 'heal':return who+"'s "+(u??'Nightcaller')+' healed '+e.amount+'.';
  case 'death':return who+"'s "+name+' died.';
  case 'leave':return who+"'s "+name+' left the board.';
  case 'summon':return name+' entered for '+who+' in slot '+(e.slot+1)+'.';
  case 'evolve':return who+"'s "+(u??'unit')+' became '+(e.name??'a new form')+'.';
  case 'turn':return 'Round '+e.round+': '+who+"'s turn "+e.turn+'.';
  case 'result':return resultLine(e.winner,state);
 }
 return null; // intents (play, attack, power, ...) are already in the step line
}

export function resultLine(winner,state,reason=null){
 if(winner===null||winner===undefined)return null;
 const why=reason?' ('+reason+')':'';
 return winner===-1?'The duel ended in a draw'+why+'.':seatName(state,winner)+' won'+why+'.';
}

export function notices(timeline){
 const out=[],status=timeline?.compatibility?.status;
 if(status==='rules-changed')out.push('Cards or rules changed since this duel was played, so this rebuild may differ from what happened.');
 else if(status==='unversioned')out.push('This duel was recorded before replays carried a version, so the rebuild may differ from what happened.');
 else if(status&&status!=='current')out.push('Replay compatibility: '+status+'.');
 if(timeline?.diverged)out.push('The replay stops at step '+timeline.diverged.step+': '+timeline.diverged.reason+'.');
 return out;
}

// Everything the page shows for one frame. Only public fields are copied
// (counts for hands, decks and discards), never the raw frame.
export function frameModel(timeline,index){
 if(!validTimeline(timeline))throw Error('Invalid replay timeline');
 const frames=timeline.frames,i=Math.max(0,Math.min(frames.length-1,Math.trunc(Number(index))||0)),f=frames[i],s=f.state;
 const names=unitNames([frames[i-1],f]),phase=phaseForRound(s.round??1),last=i===frames.length-1;
 const winner=s.phase==='finished'?(s.winner??timeline.winner):null;
 return {
  index:i,total:frames.length,last,counter:'Step '+i+' of '+(frames.length-1),
  matchId:MATCH_ID.test(timeline.matchId)?timeline.matchId:null,
  phase:s.phase,round:s.round,active:s.active,activeName:seatName(s,s.active),
  moon:{icon:phase.icon,name:phase.name,rule:phase.rule},
  players:s.players.map((p,seat)=>({seat,label:seatName(s,seat),domain:p.domain,god:gods[p.domain]?.name??p.domain,hp:p.hp,moonlight:p.moon,max:p.max,hand:p.hand,deck:p.deck,discard:p.discard,
   board:p.board.map(u=>u?{id:u.id,slot:u.slot,card:u.card,name:u.name,attack:u.attack,hp:u.hp,armour:u.armour,stalk:u.stalk,ready:u.ready}:null),
   relics:p.relics.map(r=>({card:r.card,name:r.name,durability:r.durability}))})),
  action:describeStep(f.step,f.events,s,names),
  events:f.events.map(e=>describeEvent(e,s,names)).filter(Boolean),
  result:winner===null?null:resultLine(winner,s,last?timeline.reason:null),
  notices:notices(timeline)
 };
}
