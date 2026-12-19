import {paintDuelRail,paintHandLabel,paintStageGods,paintMoonForecast,paintTurnRibbon} from './duel-hud.js';
import {gods,domains,starter,validateDeck,deckWeight} from './engine.js';
import {cardArtNode,cardFace,unitFace,renderRelics,paintAscend,showCard} from './card-art.js';
import {createScore} from './night-score.js';
import {createFeel} from './feel.js';
import {renderLadder,describeResult} from './ladder-ui.js';
import {MATCH_ID,replayLink,sharedLink} from './replay-view.js';
import {watchUrl} from './watch-view.js';
const $=id=>document.getElementById(id);
const btn=(text,fn,kind='btn btn-ghost')=>{const b=document.createElement('button');b.className=kind;b.textContent=text;b.onclick=fn;return b;};
for(const d of domains){const o=document.createElement('option');o.value=d;o.textContent=gods[d].name;$('faction').append(o);}
let backoffUntil=0; // set from an api-bucket 429's Retry-After; a profile/create-only limit must not stall background polls
let session=null,state=null,busy=false,pending=null,timer=null,queueTicket=null,queueTimer=null,queueBusy=false,clockOffset=0,clockTimer=null,profile=null;
const msg=t=>$('notice').textContent=t;
async function request(path,body,auth=session?.token,base='./api/rooms'){
 const res=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'content-type':'application/json'}),...(auth?{authorization:'Bearer '+auth}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store'});
 let data;try{data=await res.json();}catch{throw Error('Multiplayer server unavailable on this host.');}
 if(res.status===429){const wait=Math.min(120,Math.max(1,Number(res.headers.get('retry-after'))||Number(data.retryAfter)||5));if(!Array.isArray(data.limited)||data.limited.includes('api'))backoffUntil=Date.now()+Math.min(wait,Number(data.bucketRetryAfter?.api)||wait)*1000;throw Error((data.error||'Too many requests')+' · try again in '+wait+'s');}
 if(!res.ok)throw Error(data.error||'Request failed');return data;
}
let library=[];
let savedIds=null;
function updateDeck(){
 const domain=$('faction').value;
 const saved=$('deckChoice').value==='saved';
 const list=$('deckRoster');
 list.replaceChildren();
 savedIds=null;
 if(!library.length){
  $('deckSummary').textContent='Card data unavailable. Free starters are still available.';
  return;
 }
 try{
  let deck;
  if(saved){
   const raw=localStorage.getItem('nocturnals.deck.v1.'+domain);
   if(raw===null){
    $('deckSummary').textContent='No saved deck for '+domain+' on this device. Save one in Deck Forge or choose the free starter.';
    return;
   }
   const ids=JSON.parse(raw);
   deck=validateDeck(library,domain,ids);
   savedIds=ids;
  }else deck=starter(library,domain);
  const monsters=deck.filter(c=>c.type==='Monster').length;
  $('deckSummary').textContent=domain+' · '+deck.length+' cards · '+deckWeight(deck)+' slots · '+monsters+' monsters';
  for(const card of new Set(deck)){
   const count=deck.filter(c=>c.id===card.id).length;
   const item=btn('',()=>{$('inspectClock').textContent='';showCard(card);},'forge-card');
   item.append(cardArtNode(card),count+' × '+card.name+' · '+card.cost+' ☾');
   const row=document.createElement('div');
   row.className='deck-row';
   item.style.gridColumn='1 / -1';
   row.append(item);
   list.append(row);
  }
 }catch{
  savedIds=null;
  $('deckSummary').textContent='Could not load this deck. Check Deck Forge or choose the free starter.';
 }
}
function profileBody(){
 const body={domain:$('faction').value,...(profile?.token?{profileToken:profile.token}:{})};
 if($('deckChoice').value==='saved'){
  if(!savedIds)throw Error('Select a valid saved deck or the free starter.');
  body.deck=savedIds;
 }
 return body;
}
$('faction').onchange=$('deckChoice').onchange=updateDeck;
window.addEventListener('storage',event=>{
 if(!session&&!$('faction').disabled&&(!event.key||event.key.startsWith('nocturnals.deck.v1.')))updateDeck();
});
Promise.all(['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].map(async set=>{
 const result=await fetch('./data/'+set+'.json');
 if(!result.ok)throw Error('Card data unavailable');
 return (await result.json()).cards;
})).then(sets=>{library=sets.flat();}).catch(()=>{}).finally(updateDeck);
async function refreshProfile(){if(!profile)return;try{const record=await request('',undefined,profile.token,'./api/profile');$('profileStats').textContent=record.played+' played · '+record.wins+' wins · '+record.losses+' losses · '+record.draws+' draws';$('profileHistory').replaceChildren();for(const m of record.recent.slice(0,5)){const item=document.createElement('p');item.textContent=(m.winner===-1?'Draw':m.winner===m.seat?'Victory':'Defeat')+' · '+m.first_domain+' vs '+m.second_domain+' · '+m.reason;if(m.saved&&MATCH_ID.test(m.id)){const watch=document.createElement('a');watch.href=replayLink(m.id);watch.textContent='Watch replay';item.append(' · ',watch,' ',btn('Share replay',()=>shareReplay(m.id)));}$('profileHistory').append(item);}const split=(label,rows)=>{if(!rows?.length)return;const line=document.createElement('p');line.textContent=label+rows.slice(0,6).map(r=>r.domain+' '+r.wins+'–'+r.losses+(r.draws?'–'+r.draws:'')+' ('+r.winRate+'%)').join(' · ');$('profileHistory').append(line);};split('As: ',record.byGod);split('Against: ',record.vsGod);if(record.opponents?.length){const line=document.createElement('p');line.textContent='Recent opponents: '+record.opponents.slice(0,5).map(r=>'#'+r.opponent+' ('+r.lastGod+') '+r.wins+'–'+r.losses+(r.draws?'–'+r.draws:'')).join(' · ');$('profileHistory').append(line);}$('profileCreate').hidden=true;$('profileRefresh').hidden=false;$('rankedMatch').disabled=!!queueTicket;$('rankedMatch').title='';await refreshLadder();}catch(e){$('profileStats').textContent='Record unavailable: '+e.message;}}
// Night Ladder: rank, daily wins and quests for the guest profile.
const ladderPanel=document.createElement('div');ladderPanel.id='ladderPanel';$('playerProfile').append(ladderPanel);
async function refreshLadder(){if(!profile)return;try{const [view,top]=await Promise.all([request('',undefined,profile.token,'./api/ladder'),request('/top',undefined,null,'./api/ladder')]);renderLadder(ladderPanel,view,top,{onSwap:async index=>{try{renderLadder(ladderPanel,await request('/swap',{index},profile.token,'./api/ladder'),top,{});}catch(e){msg(e.message);}}});}catch(e){ladderPanel.textContent='Ladder unavailable: '+e.message;}}
$('profileCreate').onclick=async()=>{if(profile)return;$('profileCreate').disabled=true;try{profile=await request('',{},null,'./api/profile');try{localStorage.setItem('nocturnals-profile',JSON.stringify(profile));}catch{}await refreshProfile();}catch(e){$('profileStats').textContent=e.message;}finally{$('profileCreate').disabled=false;}};
// A new share link replaces your previous one for that match (the old link stops working).
async function shareReplay(id){if(!profile)return;try{const link=await request('',{},profile.token,'./api/replays/'+id+'/share');const url=new URL(sharedLink(link.token),location.href).href;try{await navigator.clipboard.writeText(url);msg('Replay link copied. Anyone with it can watch; any earlier link for this match stops working.');}catch{msg('Share this replay link manually: '+url);}refreshProfile();}catch(e){msg('Replay link unavailable: '+e.message);}}
$('profileRefresh').onclick=refreshProfile;
try{profile=JSON.parse(localStorage.getItem('nocturnals-profile'));if(profile?.token)refreshProfile();else profile=null;}catch{profile=null;}
function storeSession(value){session=value;try{sessionStorage.setItem('nocturnals-room',JSON.stringify(value));}catch{}}
function syncClock(s){if(Number.isFinite(s.serverNow))clockOffset=s.serverNow-Date.now();updateClock();}
function updateClock(){
 if(state?.offer&&$('offerTime'))$('offerTime').textContent=Math.max(0,Math.ceil((state.offer.expires-Date.now()-clockOffset)/1000))+'s';
 const visible=!!(state?.deadline&&state.phase!=='finished');$('turnClock').hidden=!visible;if(!visible)return;const seconds=Math.max(0,Math.ceil((state.deadline-(Date.now()+clockOffset))/1000));$('turnClockLabel').textContent=(state.active===state.seat?'Your':'Opponent’s')+' clock · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');$('inspectClock').textContent=$('turnClockLabel').textContent;$('turnClock').classList.toggle('clock-urgent',seconds<=15);$('timeoutNotice').textContent=state.notice||'Two consecutive missed turns cause a forfeit.';}
// Animate only events newer than the last state shown. A reconnect starts
// fresh; a rematch restarts the stream at 1.
const score=createScore(document);
const feel=createFeel();let lastSeq=null;
function show(next){const before=feel.capture(),events=next.events||[],top=events.at(-1)?.seq??0;if(lastSeq!==null&&top<lastSeq)lastSeq=0;const fresh=lastSeq===null?[]:events.filter(e=>e.seq>lastSeq);lastSeq=top;resetView();state=next;render();if(fresh.length)feel.play(fresh,before,{you:next.seat,names:(next.players||[]).map(x=>x.god.name)});}
function open(value){lastSeq=null;resetView();showWatched(false);storeSession(value);$('lobby').hidden=true;$('match').hidden=false;$('roomLabel').textContent='Room '+session.room;refresh();clearInterval(timer);timer=setInterval(refresh,1500);clearInterval(clockTimer);clockTimer=setInterval(updateClock,250);}
async function refresh(){if(!session||busy||Date.now()<backoffUntil)return;const current=session;try{const next=await request('/'+session.room+'/state');if(current!==session||busy)return;if(!state||next.revision>state.revision)show(next);showWatched(!!next.watched);syncClock(next);msg('');}catch(e){if(current===session)msg(e.message+' · reconnecting');}}
async function act(type,args={}){if(!session||!state||busy)return;busy=true;const current=session;try{const next=await request('/'+session.room+'/action',{revision:state.revision,type,...args});if(current===session){show(next);syncClock(next);msg('');}}catch(e){msg(e.message);}finally{busy=false;refresh();}}
async function enter(join){if(busy)return;busy=true;try{const code=$('room').value.trim().toUpperCase();if(join&&!/^[A-F0-9]{12}$/.test(code))throw Error('Enter a valid room code');const result=await request(join?'/'+code+'/join':'',profileBody(),null);busy=false;open(result);}catch(e){msg(e.message);}finally{busy=false;}}
function queueControls(waiting){for(const id of ['quickMatch','create','join','faction','deckChoice','room'])$(id).disabled=waiting;$('rankedMatch').disabled=waiting||!profile;$('cancelQueue').hidden=!waiting;}
function rememberQueue(ticket){queueTicket=ticket;try{if(ticket)sessionStorage.setItem('nocturnals-queue',ticket);else sessionStorage.removeItem('nocturnals-queue');}catch{}}
function stopQueue(){clearInterval(queueTimer);rememberQueue(null);queueControls(false);updateDeck();}
function matched(match){stopQueue();open(match);}
async function queuePoll(){if(!queueTicket||queueBusy||Date.now()<backoffUntil)return;queueBusy=true;const ticket=queueTicket;try{const q=await request('/status',undefined,ticket,'./api/queue');if(ticket!==queueTicket)return;if(q.match)matched(q.match);else msg('Searching for an opponent…');}catch(e){if(ticket===queueTicket){msg(e.message);if(e.message.includes('expired'))stopQueue();}}finally{queueBusy=false;}}
async function findMatch(ranked){if(queueBusy||session)return;queueBusy=true;queueControls(true);try{const q=await request('',{...profileBody(),...(ranked?{ranked:true}:{})},null,'./api/queue');rememberQueue(q.ticket);if(q.match)matched(q.match);else{msg((ranked?'Searching for a ranked opponent…':'Searching for a casual opponent…'));queueTimer=setInterval(queuePoll,1500);}}catch(e){stopQueue();msg(e.message);}finally{queueBusy=false;}}
$('quickMatch').onclick=()=>findMatch(false);
{const ranked=btn('Find ranked match',()=>findMatch(true),'btn btn-blood');ranked.id='rankedMatch';ranked.disabled=true;ranked.title='Create a free guest profile to play ranked';$('quickMatch').after(ranked);}
// Practice against the server's AI. Normal and Hard wins count toward daily wins and quests (UI hook for Sol to style).
async function practice(){if(busy||session||queueTicket)return;busy=true;try{const result=await request('',{...profileBody(),level:$('practiceLevel').value},null,'./api/practice');busy=false;open(result);}catch(e){msg(e.message);}finally{busy=false;}}
{const level=document.createElement('select');level.id='practiceLevel';level.setAttribute('aria-label','Practice difficulty');for(const [v,t] of [['easy','Easy · no rewards'],['normal','Normal'],['hard','Hard']]){const o=document.createElement('option');o.value=v;o.textContent=t;level.append(o);}level.value='normal';const go=btn('Practice vs AI',practice);go.id='practiceMatch';go.title='Normal and Hard wins count toward daily wins and quests';$('rankedMatch').after(go,level);}
{const cups=document.createElement('a');cups.id='tournamentLobby';cups.href='tournament.html';cups.textContent='Tournaments';cups.className='btn btn-ghost';cups.title='Single-elimination cups with locked decks';$('practiceMatch').after(cups);}

$('cancelQueue').onclick=async()=>{if(!queueTicket||queueBusy)return;queueBusy=true;try{await request('/cancel',{},queueTicket,'./api/queue');stopQueue();msg('Matchmaking cancelled.');}catch(e){msg(e.message);}finally{queueBusy=false;queuePoll();}};
$('surrender').onclick=()=>{if(confirm('Surrender this duel?'))act('surrender');};
$('create').onclick=()=>enter(false);$('join').onclick=()=>enter(true);
$('leave').onclick=async()=>{if(busy)return;if(state?.offer){await act('dismissRematch');if(state?.offer||state?.phase!=='finished')return;}clearInterval(timer);clearInterval(clockTimer);resetView();session=state=null;score.setBattle(false);try{sessionStorage.removeItem('nocturnals-room');}catch{}$('lobby').hidden=false;updateDeck();$('match').hidden=true;$('arena').hidden=true;msg('Local session ended. The room expires automatically.');};
{const sound=btn('',()=>{feel.toggleSound();label();});const label=()=>{sound.textContent=feel.soundOn?'Effects on':'Effects off';sound.setAttribute('aria-pressed',String(feel.soundOn));};label();$('leave').after(sound);score.mount(sound);}
$('copyRoom').onclick=async()=>{try{await navigator.clipboard.writeText(session.room);msg('Room code copied.');}catch{msg('Share room code '+session.room+' manually.');}};
// Live spectating: one read-only watch link per room (docs/REPLAYS.md).
{const label=document.createElement('span');label.id='watchedLabel';label.textContent='Spectators can watch';label.hidden=true;const stop=btn('Stop sharing',stopWatch);stop.id='stopWatch';stop.hidden=true;const share=btn('Share watch link',shareWatch);share.id='shareWatch';$('copyRoom').after(share,stop,label);}
function showWatched(on){$('watchedLabel').hidden=$('stopWatch').hidden=!on;}
async function shareWatch(){if(!session)return;const current=session;try{const w=await request('/'+current.room+'/watch',{});if(current!==session)return;showWatched(true);const url=watchUrl(location.href,w.watch);try{await navigator.clipboard.writeText(url);msg('Watch link copied. Anyone with it can follow this duel (read-only).');}catch{msg('Share this watch link manually: '+url);}}catch(e){msg(e.message);}}
async function stopWatch(){if(!session)return;const current=session;try{const res=await fetch('./api/rooms/'+current.room+'/watch',{method:'DELETE',headers:{authorization:'Bearer '+current.token},cache:'no-store'});let data={};try{data=await res.json();}catch{}if(!res.ok)throw Error(data.error||'Request failed');if(current===session){showWatched(false);msg('Watch link revoked.');}}catch(e){msg(e.message);}}
const swaps=new Set();
function resetView(){
 pending=null;
 swaps.clear();
 $('cardViewer').close();
 $('featuredDetail').replaceChildren();
 $('prevCard').onclick=$('nextCard').onclick=null;
}
$('inspectBattle').onclick=()=>{
 const s=state;
 const entries=s.hand.map((card,i)=>{
  const options=s.actions?.plays[i]||[];
  let status='Waiting';
  if(s.phase==='finished')status='Duel over';
  else if((s.actions&&s.phase==='mulligan')||s.canMulligan)status=swaps.has(i)?'Replace':'Keep';
  else if(s.actions)status=options.length?'Playable from '+Math.min(...options.map(o=>o.cost))+' ☾':'No legal play';
  return {card,where:'Hand '+(i+1)+' · '+status};
 });
 for(const side of [s.seat,1-s.seat]){
  s.players[side].board.forEach((m,i)=>{
   if(!m)return;
   const where=(side===s.seat?'Your':'Enemy')+' slot '+(i+1);
   const live=[m.atk+' attack',m.hp+' health',m.bellBonus&&'Bell +'+m.bellBonus+' max HP',m.mirror&&'Copy · reverts to '+m.mirror.name+' at end of turn',m.huntedOn&&'Hunted · must attack on turn '+m.huntedOn,m.armour&&m.armour+' armour',m.stalk&&'Hidden'].filter(Boolean).join(' · ');
   entries.push({card:m.card,where,live});
  });
 }
 if(!entries.length)return;
 let index=0;
 function browse(step){
  index=(index+step+entries.length)%entries.length;
  const {card,where,live}=entries[index];
  showCard(card,(index+1)+' / '+entries.length+' · '+where,live,{duel:true});
  $('inspectClock').textContent=$('turnClock').hidden?'':$('turnClockLabel').textContent;
 }
 $('prevCard').onclick=()=>browse(-1);
 $('nextCard').onclick=()=>browse(1);
 $('prevCard').disabled=$('nextCard').disabled=entries.length===1;
 browse(0);
};
function renderSeries(s){
 const panel=$('series');
 panel.replaceChildren();
 if(!s.series)return;
 const score=document.createElement('strong');
 score.textContent='Room score · You '+s.series.you+' – '+s.series.opponent+' Opponent · '+s.series.draws+' drawn';
 panel.append(score);
 if(s.phase!=='finished')return;
 if(!s.offer){
  panel.append(btn('Request rematch',()=>act('requestRematch'),'btn btn-blood'));
  return;
 }
 const mine=s.offer.from===s.seat;
 const note=document.createElement('span');
 note.textContent=mine?'Waiting for opponent':'Rematch offered';
 const countdown=document.createElement('span');
 countdown.id='offerTime';
 panel.append(note,countdown,document.createTextNode('Same decks · '+(s.seat===1?'You go first':'Opponent goes first')));
 if(!mine)panel.append(btn('Accept rematch',()=>act('acceptRematch'),'btn btn-blood'));
 panel.append(btn(mine?'Cancel offer':'Decline',()=>act('dismissRematch')));
}
function cancelStrike(){
 if(pending?.kind!=='attack'||busy)return false;
 const {slot}=pending;
 pending=null;
 render();
 $('ownBoard').children[slot]?.focus();
 return true;
}
$('arena').addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!$('cardViewer').open&&cancelStrike())event.preventDefault();
});
function renderStrikeChoices(ch,a,p,e,slot){
 const targets=a.attacks[slot]||[];
 if(!targets.length)return;
 const previews=new Map((a.strikePreviews?.[slot]||[]).map(impact=>[impact.target,impact]));
 const forecast=previews.size>0;
 let list=ch;
 if(forecast){
  ch.classList.add('strike-forecast');
  const header=document.createElement('header'),title=document.createElement('strong'),note=document.createElement('small');
  title.textContent='Strike forecast · '+p.board[slot].card.name;
  note.textContent='Before triggered effects';
  header.append(title,note);
  list=document.createElement('ul');
  ch.append(header,list);
 }
 for(const target of targets){
  const label=target===-1?'Attack enemy god':'Attack '+e.board[target].card.name;
  const action=btn(label,()=>act('attack',{slot,target}));
  if(!forecast){list.append(action);continue;}
  const item=document.createElement('li'),name=document.createElement('strong');
  name.textContent=target===-1?e.god.name:e.board[target].card.name+' · Slot '+(target+1);
  action.replaceChildren(name);
  const impact=previews.get(target);
  if(impact){
   const result=document.createElement('span');
   result.textContent=target===-1?impact.dealt+' to Health'+(impact.kills?' · Nightcaller falls':'')
    :impact.dealt+' dealt · '+impact.back+' back'+(impact.kills&&impact.dies?' · Both fall':impact.kills?' · Target falls':impact.dies?' · Attacker falls':'');
   item.dataset.outcome=impact.kills?(impact.dies?'trade':'kill'):impact.dies?'loss':'hit';
   action.append(result);
  }
  action.setAttribute('aria-label',label+' · '+(target===-1?e.god.name:'slot '+(target+1))+(impact?' · '+action.lastChild.textContent:''));
  item.append(action);list.append(item);
 }
}
score.mount(document.querySelector('main h1'));
function render(){const s=state;if(!s)return;score.setBattle(s.phase==='duel');renderSeries(s);updateClock();if(s.phase==='finished')refreshProfile();$('surrender').hidden=s.phase==='waiting'||s.phase==='finished';$('arena').hidden=s.phase==='waiting';if(s.phase==='waiting'){$('matchStatus').textContent='Waiting for another player. Share your room code.';return;}
 renderRelics($('ownRelics'),s.players[s.seat]);renderRelics($('enemyRelics'),s.players[1-s.seat]);
 const p=s.players[s.seat],e=s.players[1-s.seat],a=s.actions;
 // Mark only legal targets. The forecast buttons still confirm attacks;
 // tapping an enemy card itself continues to inspect it.
 const strikeTargets=pending?.kind==='attack'?(a?.attacks[pending.slot]||[]):[];
 $('arena').toggleAttribute('data-strike-god',strikeTargets.includes(-1));
 $('matchStatus').textContent=(s.ranked?'Ranked · ':'')+(s.practice?'Practice ('+s.practice.level+') · ':'')+(s.phase==='finished'?(s.winner==='draw'?'Draw':s.winner===s.seat?'Victory':'Defeat')+(s.notice?' · '+s.notice:'')+(s.ladder?' · '+describeResult(s.ladder):''):s.active===s.seat?'Your turn':'Opponent’s turn');
 $('arena').dataset.player=p.domain.toLowerCase();$('arena').dataset.enemy=e.domain.toLowerCase();$('arena').dataset.phase=s.moonPhase.name.toLowerCase().replaceAll(' ','-');
 $('moon').textContent=s.moonPhase.icon+' '+s.moonPhase.name+' · Round '+s.round+' · '+s.moonPhase.rule;
 const activeDuel=s.phase==='duel';
 paintMoonForecast($('moonForecast'),s);
 paintTurnRibbon($('turnRibbon'),{phase:s.phase,active:s.active,seat:s.seat});
 paintStageGods($('arena'),{player:p,enemy:e,seat:s.seat,active:activeDuel?s.active:null});
 paintDuelRail($('enemyRail'),e,{seat:1-s.seat,active:activeDuel&&s.active!==s.seat,label:'Opponent',
  handCount:e.handCount,deckCount:e.deckCount,note:s.peek?'Mirror saw: '+(s.peek.cards.join(', ')||'nothing'):''});
 paintDuelRail($('playerRail'),p,{seat:s.seat,active:activeDuel&&s.active===s.seat,label:'You',
  handCount:p.handCount,deckCount:p.deckCount,note:s.seen?'Top of deck: '+s.seen.cards.join(', '):''});
 for(const [id,who] of [['ownBoard',p],['enemyBoard',e]]){
  const el=$(id);el.replaceChildren();
  who.board.forEach((m,i)=>{
   const actionable=id==='ownBoard'&&!!a?.attacks[i]?.length;
   const inspect=()=>{
    const where=(who===p?'Your':'Enemy')+' slot '+(i+1)+' · '+(s.phase==='finished'?'Duel over':'Inspecting');
    const live=[m.atk+' attack',m.hp+' health',m.bellBonus&&'Bell +'+m.bellBonus+' max HP',m.mirror&&'Copy · reverts to '+m.mirror.name+' at end of turn',m.huntedOn&&'Hunted · must attack on turn '+m.huntedOn,m.armour&&m.armour+' armour',m.stalk&&'Hidden'].filter(Boolean).join(' · ');
    $('inspectClock').textContent=$('turnClock').hidden?'':$('turnClockLabel').textContent;
    showCard(m.card,where,live,{duel:true,browse:false});
   };
   const b=btn(m?m.card.name+' · '+m.atk+'⚔ '+m.hp+'♥':'Empty',()=>{
    if(actionable){if(busy)return;pending={kind:'attack',slot:i};render();$('choices').querySelector('button')?.focus();return;}
    if(m)inspect();
   },'slot '+(m?'filled':'empty'));
   if(m){
    b.setAttribute('aria-label',b.textContent);b.replaceChildren(unitFace(m,{attack:m.atk,health:m.hp}));b.dataset.seat=who===p?s.seat:1-s.seat;b.dataset.unit=m.id;
    if(who===e&&strikeTargets.includes(i))b.setAttribute('data-strike-target','');
    if(actionable)b.setAttribute('aria-pressed',String(pending?.kind==='attack'&&pending.slot===i));
    if(!actionable){b.classList.add('inspect-only');b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-label',b.getAttribute('aria-label')+' · Inspect card');}
   }
   b.disabled=!m;el.append(b);
  });
 }
 const opening=(s.phase==='mulligan'&&!!a)||!!s.canMulligan;
 paintHandLabel($('handLabel'),s.hand.length,opening);
 $('inspectBattle').disabled=!s.hand.length&&!p.board.some(Boolean)&&!e.board.some(Boolean);
 $('openingHint').textContent=opening?'Select any number of cards to replace. '+swaps.size+' selected.'+(s.canMulligan?' You can do this until your first turn begins.':''):'';
 $('hand').replaceChildren();
 s.hand.forEach((c,i)=>{
  const marked=swaps.has(i);
  const inspectOnly=!opening&&!a?.plays[i]?.length;
  const b=btn((marked?'Replace · ':'')+c.name+' · '+c.cost+'☾',()=>{
   if(inspectOnly){
    const status=s.phase==='finished'?'Duel over':s.pending?'Waiting for a choice':s.active!==s.seat?'Opponent’s turn':'No legal play right now';
    $('inspectClock').textContent=$('turnClock').hidden?'':$('turnClockLabel').textContent;
    showCard(c,'Hand '+(i+1)+' · '+status,'',{duel:true,browse:false});
    return;
   }
   if(busy)return;
   if(opening){
    if(marked)swaps.delete(i);
    else swaps.add(i);
   }else pending={kind:'play',hand:i};
   render();
   $('hand').children[i]?.focus({preventScroll:true});
  },'hand-card'+(marked||pending?.hand===i?' chosen':''));
  if(opening)b.setAttribute('aria-pressed',String(marked));
  b.setAttribute('aria-label',b.textContent+(c.text?' · '+c.text:''));b.replaceChildren(cardFace(c));b.style.setProperty('--fan',String(i-(s.hand.length-1)/2));
  if(inspectOnly){b.classList.add('inspect-only');b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-label',b.getAttribute('aria-label')+' · Inspect card');}
  b.title=c.text||c.flavour;
  $('hand').append(b);
 });
 const controls=$('actions');controls.replaceChildren();if(s.canMulligan)controls.append(btn(swaps.size?'Replace '+swaps.size+' opening cards':'Keep opening hand',()=>{const chosen=[...swaps];swaps.clear();act('mulligan',{mulligan:chosen});},'btn btn-blood'));if(a){if(s.phase==='mulligan')controls.append(btn(swaps.size?'Replace '+swaps.size+' and begin':'Keep all and begin',()=>act('start',{mulligan:[...swaps]}), 'btn btn-blood'));if(a.rites.length)controls.append(btn(p.god.power+' · '+a.riteCost+'☾',()=>{pending={kind:'rite'};render();}));if(a.offerings.length)controls.append(btn('Eclipse offering',()=>{pending={kind:'offer'};render();}));if(a.relicUses?.length)controls.append(btn('Use Relic',()=>{pending={kind:'relic'};render();}));if(a.shard)controls.append(btn('Eclipse shard',()=>act('shard')));if(a.end)controls.append(btn('End turn',()=>act('end'),'btn btn-blood'));}
 if(pending||swaps.size)controls.append(btn('Cancel selection',()=>{if(cancelStrike()||busy)return;pending=null;swaps.clear();render();}));
 const ch=$('choices');ch.classList.remove('strike-forecast');ch.replaceChildren();if(s.pending){ch.append(document.createTextNode(s.choices.length?(s.pending.kind==='split'?s.pending.card+': assign '+s.pending.left+' more damage.':s.pending.kind==='look'?s.pending.card+': choose a card for them to discard.':s.pending.card+': pay 4 Health or sacrifice a monster.'):'Waiting for '+s.players[s.pending.seat].god.name+' to answer '+s.pending.card+'.'));s.choices.forEach((o,i)=>ch.append(btn(o.label,()=>act('choose',{choice:i}))));return;}if(!a||!pending)return;
 if(pending.kind==='play'){
  const {hand}=pending,c=s.hand[hand];
  ch.append(document.createTextNode(c.text||c.flavour||''));
  a.plays[hand].forEach((o,i)=>{
   const label=(o.label||o.kind)+(o.slot!==undefined?' slot '+(o.slot+1):'')+(o.offering!==undefined?' offer slot '+(o.offering+1):'')+' · '+o.cost+'☾';
   const choice=btn(label,()=>act('play',{hand,choice:i}));
   if(o.kind==='ascend')paintAscend(choice,p.board[o.slot],c);
   ch.append(choice);
  });
 }
 if(pending.kind==='attack')renderStrikeChoices(ch,a,p,e,pending.slot);
 if(pending.kind==='relic')a.relicUses.forEach((o,i)=>ch.append(btn(o.label,()=>act('relic',{choice:i}))));
 if(pending.kind==='rite')a.rites.forEach((o,i)=>ch.append(btn(o.label,()=>act('rite',{choice:i}))));
 if(pending.kind==='offer')a.offerings.forEach(o=>ch.append(btn('Offer '+o.label,()=>act('offer',{slot:o.slot}))));
}
try{const saved=JSON.parse(sessionStorage.getItem('nocturnals-room'));if(saved?.room&&saved?.token)open(saved);else{const ticket=sessionStorage.getItem('nocturnals-queue');if(ticket){rememberQueue(ticket);queueControls(true);queuePoll();queueTimer=setInterval(queuePoll,1500);}}}catch{}
