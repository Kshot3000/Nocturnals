// Live spectating, client side: turns the public spectator view from
// GET /api/watch/:watch into a plain render model, and reads the watch token
// from a link's hash (#watch=<32 hex>). Pure and DOM-free, so it runs in
// tests. It only copies fields the spectator view already has; it never adds
// anything (no hand, seed, seat token or room code exists in the view).
const WATCH=/^[a-f0-9]{32}$/;
// '#watch=<token>' (or 'watch=<token>') -> lower-case token, else null.
export function parseWatchHash(hash){
 if(typeof hash!=='string')return null;
 const m=hash.trim().match(/^#?watch=([a-fA-F0-9]{32})$/);
 return m?m[1].toLowerCase():null;
}
export const isWatchToken=w=>typeof w==='string'&&WATCH.test(w);
// Full share URL for a watch token, next to the page at pageHref.
export function watchUrl(pageHref,watch){
 if(!isWatchToken(watch))throw Error('Invalid watch link');
 return new URL('watch.html#watch='+watch,pageHref).href;
}
const num=x=>Number.isFinite(x)?x:0;
const str=x=>typeof x==='string'?x:'';
export function clockText(seconds){const s=Math.max(0,Math.ceil(num(seconds)));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function unitOf(m){
 if(!m||typeof m!=='object')return null;
 return {id:m.id,name:str(m.card?.name),cardId:str(m.card?.id),text:str(m.card?.text),atk:num(m.atk),hp:num(m.hp),stalk:!!m.stalk,armour:num(m.armour),ready:!!m.ready};
}
function playerOf(p,seat){
 return {seat,name:str(p?.god?.name)||'Seat '+(seat+1),domain:str(p?.domain),power:str(p?.god?.power),hp:num(p?.hp),moon:num(p?.moon),max:num(p?.max),turn:num(p?.turn),
  handCount:num(p?.handCount),deckCount:num(p?.deckCount),discardCount:num(p?.discardCount),
  board:Array.isArray(p?.board)?p.board.map(unitOf):[],
  relics:Array.isArray(p?.relics)?p.relics.map(r=>({name:str(r?.card?.name),cardId:str(r?.card?.id),durability:num(r?.durability),locked:num(r?.locked)})):[]};
}
// One readable line per public event. Units are named from the events seen
// in the window or the current boards; otherwise "a monster".
export function eventLines(events,names=['Seat 1','Seat 2'],boards=[[],[]]){
 const units=new Map();
 boards.forEach((b,seat)=>b.forEach(u=>{if(u)units.set(seat+':'+u.id,u.name);}));
 const who=seat=>names[seat]??'Seat '+(num(seat)+1);
 const unit=(seat,id)=>id===null||id===undefined?null:units.get(seat+':'+id)||'a monster';
 const lines=[];
 for(const e of Array.isArray(events)?events:[]){
  if(!e||typeof e!=='object')continue;
  if((e.type==='summon'||e.type==='evolve')&&e.name)units.set(e.seat+':'+e.unit,e.name);
  let text;
  switch(e.type){
   case 'turn':text=who(e.seat)+' begins turn '+num(e.turn)+' (round '+num(e.round)+')';break;
   case 'endTurn':text=who(e.seat)+' ends the turn';break;
   case 'play':text=who(e.seat)+' plays '+(str(e.card?.name)||'a card')+(e.card?.type?' ('+e.card.type+')':'');break;
   case 'summon':text=who(e.seat)+' summons '+(str(e.name)||'a monster')+(Number.isInteger(e.slot)?' to slot '+(e.slot+1):'');break;
   case 'evolve':text=e.copy?who(e.seat)+"'s monster takes the form of "+(str(e.name)||'another monster'):who(e.seat)+"'s monster ascends into "+(str(e.name)||'a new form');break;
   case 'attack':{const t=e.target===null||e.target===undefined?who(e.targetSeat):unit(e.targetSeat,e.target);text=who(e.seat)+': '+unit(e.seat,e.unit)+' attacks '+t;break;}
   case 'damage':text=(e.unit===null||e.unit===undefined?who(e.seat):who(e.seat)+"'s "+unit(e.seat,e.unit))+' takes '+num(e.amount)+' damage';break;
   case 'heal':text=(e.unit===null||e.unit===undefined?who(e.seat):who(e.seat)+"'s "+unit(e.seat,e.unit))+' heals '+num(e.amount);break;
   case 'death':text=who(e.seat)+"'s "+(str(e.name)||'monster')+' is destroyed';break;
   case 'leave':text=who(e.seat)+"'s "+(str(e.name)||'monster')+' leaves the board';break;
   case 'power':text=who(e.seat)+' invokes '+(str(e.name)||'their power');break;
   case 'offer':text=who(e.seat)+' makes an Eclipse offering';break;
   case 'relic':text=who(e.seat)+' uses a relic';break;
   case 'shard':text=who(e.seat)+' uses an Eclipse shard';break;
   case 'result':text=e.winner==='draw'?'The duel ends in a draw':who(e.winner)+' wins the duel';break;
   default:text=who(e.seat)+': '+str(e.type);
  }
  lines.push({seq:num(e.seq),type:str(e.type),text});
 }
 return lines;
}
// Spectator view JSON -> render model. Clock seconds are relative to the
// view's own serverNow; pass elapsedMs (time since the view arrived) to tick.
export function watchModel(view,elapsedMs=0){
 if(!view||typeof view!=='object'||view.spectating!==true)throw Error('Not a spectator view');
 const base={revision:num(view.revision),phase:str(view.phase),waiting:view.phase==='waiting',finished:view.phase==='finished'};
 if(base.waiting)return {...base,status:'Waiting for a second player to join the room.',players:[],events:[],clock:null,choice:null,series:null,rematchOffered:false,winner:null,winnerName:null,moon:null,round:0,active:null,activeName:null,notice:null,ranked:false,missed:[0,0]};
 const players=(Array.isArray(view.players)?view.players:[]).slice(0,2).map(playerOf);
 const names=players.map(p=>p.name);
 const active=Number.isInteger(view.active)?view.active:null,activeName=active===null?null:names[active]??null;
 const winner=base.finished?(view.winner==='draw'?'draw':Number.isInteger(view.winner)?view.winner:null):null;
 const winnerName=winner===null?null:winner==='draw'?'Draw':names[winner]??null;
 const p=view.pending&&typeof view.pending==='object'?view.pending:null;
 const choice=p?{seat:p.seat,who:names[p.seat]??'Seat '+(num(p.seat)+1),kind:str(p.kind),card:str(p.card),left:p.left??null,
  text:(names[p.seat]??'A player')+' is answering '+(str(p.card)||'a card')+(p.kind==='split'&&p.left!==null&&p.left!==undefined?' ('+p.left+' damage left to assign)':'')}:null;
 const waitingOn=choice?choice.seat:active;
 const clock=!base.finished&&Number.isFinite(view.deadline)&&Number.isFinite(view.serverNow)?{seat:waitingOn,who:names[waitingOn]??null,seconds:Math.max(0,Math.ceil((view.deadline-view.serverNow-num(elapsedMs))/1000))}:null;
 if(clock)clock.text=(clock.who?clock.who+'’s clock · ':'Clock · ')+clockText(clock.seconds);
 const wins=Array.isArray(view.series?.wins)?view.series.wins.slice(0,2).map(num):[0,0];
 const series=view.series?{wins,draws:num(view.series.draws),text:'Room score · '+(names[0]||'Seat 1')+' '+wins[0]+' – '+wins[1]+' '+(names[1]||'Seat 2')+' · '+num(view.series.draws)+' drawn'}:null;
 const moon=view.moonPhase?{name:str(view.moonPhase.name),icon:str(view.moonPhase.icon),rule:str(view.moonPhase.rule)}:null;
 const status=(view.ranked?'Ranked · ':'')+(base.finished?(winner==='draw'?'Draw':winnerName?winnerName+' wins':'Duel over')+(view.notice?' · '+view.notice:''):view.phase==='mulligan'?'Opening hands':activeName?activeName+'’s turn':'Duel in progress');
 return {...base,status,round:num(view.round),moon,active,activeName,players,choice,clock,
  missed:Array.isArray(view.missed)?view.missed.slice(0,2).map(num):[0,0],notice:view.notice?str(view.notice):null,ranked:!!view.ranked,
  events:eventLines(view.events,names,players.map(x=>x.board)),series,rematchOffered:!!view.rematchOffered,winner,winnerName};
}
