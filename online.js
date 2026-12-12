import {gods,domains} from './engine.js';
import {cardArtNode,renderRelics} from './card-art.js';
const $=id=>document.getElementById(id);
const btn=(text,fn,kind='btn btn-ghost')=>{const b=document.createElement('button');b.className=kind;b.textContent=text;b.onclick=fn;return b;};
for(const d of domains){const o=document.createElement('option');o.value=d;o.textContent=gods[d].name;$('faction').append(o);}
let session=null,state=null,busy=false,pending=null,timer=null,queueTicket=null,queueTimer=null,queueBusy=false,clockOffset=0,clockTimer=null,profile=null;
const msg=t=>$('notice').textContent=t;
async function request(path,body,auth=session?.token,base='./api/rooms'){
 const res=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'content-type':'application/json'}),...(auth?{authorization:'Bearer '+auth}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store'});
 let data;try{data=await res.json();}catch{throw Error('Multiplayer server unavailable on this host.');}if(!res.ok)throw Error(data.error||'Request failed');return data;
}
function profileBody(){return {domain:$('faction').value,...(profile?.token?{profileToken:profile.token}:{})};}
async function refreshProfile(){if(!profile)return;try{const record=await request('',undefined,profile.token,'./api/profile');$('profileStats').textContent=record.played+' played · '+record.wins+' wins · '+record.losses+' losses · '+record.draws+' draws';$('profileHistory').replaceChildren();for(const m of record.recent.slice(0,5)){const item=document.createElement('p');item.textContent=(m.winner===-1?'Draw':m.winner===m.seat?'Victory':'Defeat')+' · '+m.first_domain+' vs '+m.second_domain+' · '+m.reason;$('profileHistory').append(item);}$('profileCreate').hidden=true;$('profileRefresh').hidden=false;}catch(e){$('profileStats').textContent='Record unavailable: '+e.message;}}
$('profileCreate').onclick=async()=>{if(profile)return;$('profileCreate').disabled=true;try{profile=await request('',{},null,'./api/profile');try{localStorage.setItem('nocturnals-profile',JSON.stringify(profile));}catch{}await refreshProfile();}catch(e){$('profileStats').textContent=e.message;}finally{$('profileCreate').disabled=false;}};
$('profileRefresh').onclick=refreshProfile;
try{profile=JSON.parse(localStorage.getItem('nocturnals-profile'));if(profile?.token)refreshProfile();else profile=null;}catch{profile=null;}
function storeSession(value){session=value;try{sessionStorage.setItem('nocturnals-room',JSON.stringify(value));}catch{}}
function syncClock(s){if(Number.isFinite(s.serverNow))clockOffset=s.serverNow-Date.now();updateClock();}
function updateClock(){const visible=!!(state?.deadline&&state.phase!=='finished');$('turnClock').hidden=!visible;if(!visible)return;const seconds=Math.max(0,Math.ceil((state.deadline-(Date.now()+clockOffset))/1000));$('turnClockLabel').textContent=(state.active===state.seat?'Your':'Opponent’s')+' clock · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');$('turnClock').classList.toggle('clock-urgent',seconds<=15);$('timeoutNotice').textContent=state.notice||'Two consecutive missed turns cause a forfeit.';}
function open(value){storeSession(value);$('lobby').hidden=true;$('match').hidden=false;$('roomLabel').textContent='Room '+session.room;refresh();clearInterval(timer);timer=setInterval(refresh,1500);clearInterval(clockTimer);clockTimer=setInterval(updateClock,250);}
async function refresh(){if(!session||busy)return;const current=session;try{const next=await request('/'+session.room+'/state');if(current!==session||busy)return;if(!state||next.revision>state.revision){pending=null;state=next;render();}syncClock(next);msg('');}catch(e){if(current===session)msg(e.message+' · reconnecting');}}
async function act(type,args={}){if(!session||!state||busy)return;busy=true;const current=session;try{const next=await request('/'+session.room+'/action',{revision:state.revision,type,...args});if(current===session){state=next;pending=null;render();syncClock(next);msg('');}}catch(e){msg(e.message);}finally{busy=false;refresh();}}
async function enter(join){if(busy)return;busy=true;try{const code=$('room').value.trim().toUpperCase();if(join&&!/^[A-F0-9]{12}$/.test(code))throw Error('Enter a valid room code');const result=await request(join?'/'+code+'/join':'',profileBody(),null);busy=false;open(result);}catch(e){msg(e.message);}finally{busy=false;}}
function queueControls(waiting){for(const id of ['quickMatch','create','join','faction','room'])$(id).disabled=waiting;$('cancelQueue').hidden=!waiting;}
function rememberQueue(ticket){queueTicket=ticket;try{if(ticket)sessionStorage.setItem('nocturnals-queue',ticket);else sessionStorage.removeItem('nocturnals-queue');}catch{}}
function stopQueue(){clearInterval(queueTimer);rememberQueue(null);queueControls(false);}
function matched(match){stopQueue();open(match);}
async function queuePoll(){if(!queueTicket||queueBusy)return;queueBusy=true;const ticket=queueTicket;try{const q=await request('/status',undefined,ticket,'./api/queue');if(ticket!==queueTicket)return;if(q.match)matched(q.match);else msg('Searching for a casual opponent…');}catch(e){if(ticket===queueTicket){msg(e.message);if(e.message.includes('expired'))stopQueue();}}finally{queueBusy=false;}}
$('quickMatch').onclick=async()=>{if(queueBusy||session)return;queueBusy=true;queueControls(true);try{const q=await request('',profileBody(),null,'./api/queue');rememberQueue(q.ticket);if(q.match)matched(q.match);else{msg('Searching for a casual opponent…');queueTimer=setInterval(queuePoll,1500);}}catch(e){stopQueue();msg(e.message);}finally{queueBusy=false;}};
$('cancelQueue').onclick=async()=>{if(!queueTicket||queueBusy)return;queueBusy=true;try{await request('/cancel',{},queueTicket,'./api/queue');stopQueue();msg('Matchmaking cancelled.');}catch(e){msg(e.message);}finally{queueBusy=false;queuePoll();}};
$('surrender').onclick=()=>{if(confirm('Surrender this duel?'))act('surrender');};
$('create').onclick=()=>enter(false);$('join').onclick=()=>enter(true);
$('leave').onclick=()=>{clearInterval(timer);clearInterval(clockTimer);session=state=pending=null;try{sessionStorage.removeItem('nocturnals-room');}catch{}$('lobby').hidden=false;$('match').hidden=true;$('arena').hidden=true;msg('Local session ended. The room expires automatically.');};
$('copyRoom').onclick=async()=>{try{await navigator.clipboard.writeText(session.room);msg('Room code copied.');}catch{msg('Share room code '+session.room+' manually.');}};
function render(){const s=state;if(!s)return;updateClock();if(s.phase==='finished')refreshProfile();$('surrender').hidden=s.phase==='waiting'||s.phase==='finished';$('arena').hidden=s.phase==='waiting';if(s.phase==='waiting'){$('matchStatus').textContent='Waiting for another player. Share your room code.';return;}
 renderRelics($('ownRelics'),s.players[s.seat]);renderRelics($('enemyRelics'),s.players[1-s.seat]);
 const p=s.players[s.seat],e=s.players[1-s.seat],a=s.actions;
 $('matchStatus').textContent=s.phase==='finished'?(s.winner==='draw'?'Draw':s.winner===s.seat?'Victory':'Defeat')+(s.notice?' · '+s.notice:''):s.active===s.seat?'Your turn':'Opponent’s turn';
 $('arena').dataset.player=p.domain.toLowerCase();$('arena').dataset.enemy=e.domain.toLowerCase();$('arena').dataset.phase=s.moonPhase.name.toLowerCase().replaceAll(' ','-');
 $('moon').textContent=s.moonPhase.icon+' '+s.moonPhase.name+' · Round '+s.round+' · '+s.moonPhase.rule;
 $('ownHero').textContent=p.god.name+' · '+p.hp+' HP · '+p.moon+'☾ · '+p.deckCount+' cards left';$('enemyHero').textContent=e.god.name+' · '+e.hp+' HP · '+e.handCount+' cards in hand';
 $('ownHero').dataset.portrait=p.domain.toLowerCase();$('enemyHero').dataset.portrait=e.domain.toLowerCase();
 for(const [id,who] of [['ownBoard',p],['enemyBoard',e]]){const el=$(id);el.replaceChildren();who.board.forEach((m,i)=>{const b=btn(m?m.card.name+' · '+m.atk+'⚔ '+m.hp+'♥':'Empty',()=>{pending={kind:'attack',slot:i};render();},'slot '+(m?'filled':'empty'));if(m)b.prepend(cardArtNode(m.card));b.disabled=id==='enemyBoard'||!a?.attacks[i]?.length;el.append(b);});}
 $('hand').replaceChildren();s.hand.forEach((c,i)=>{const b=btn(c.name+' · '+c.cost+'☾',()=>{pending={kind:'play',hand:i};render();},'hand-card');b.prepend(cardArtNode(c));b.disabled=!a?.plays[i]?.length;b.title=c.text||c.flavour;$('hand').append(b);});
 const controls=$('actions');controls.replaceChildren();if(a){if(s.phase==='mulligan')controls.append(btn('Begin duel',()=>act('start',{mulligan:[]}), 'btn btn-blood'));if(a.rites.length)controls.append(btn(p.god.power+' · '+a.riteCost+'☾',()=>{pending={kind:'rite'};render();}));if(a.offerings.length)controls.append(btn('Eclipse offering',()=>{pending={kind:'offer'};render();}));if(a.shard)controls.append(btn('Eclipse shard',()=>act('shard')));if(a.end)controls.append(btn('End turn',()=>act('end'),'btn btn-blood'));}
 const ch=$('choices');ch.replaceChildren();if(!a||!pending)return;
 if(pending.kind==='play'){const {hand}=pending;const c=s.hand[hand];ch.append(document.createTextNode(c.text||c.flavour||''));a.plays[hand].forEach((o,i)=>ch.append(btn((o.label||o.kind)+(o.slot!==undefined?' slot '+(o.slot+1):'')+(o.offering!==undefined?' offer slot '+(o.offering+1):'')+' · '+o.cost+'☾',()=>act('play',{hand,choice:i}))));}
 if(pending.kind==='attack')for(const target of a.attacks[pending.slot])ch.append(btn(target===-1?'Attack enemy god':'Attack '+e.board[target].card.name,()=>act('attack',{slot:pending.slot,target})));
 if(pending.kind==='rite')a.rites.forEach((o,i)=>ch.append(btn(o.label,()=>act('rite',{choice:i}))));
 if(pending.kind==='offer')a.offerings.forEach(o=>ch.append(btn('Offer '+o.label,()=>act('offer',{slot:o.slot}))));
}
try{const saved=JSON.parse(sessionStorage.getItem('nocturnals-room'));if(saved?.room&&saved?.token)open(saved);else{const ticket=sessionStorage.getItem('nocturnals-queue');if(ticket){rememberQueue(ticket);queueControls(true);queuePoll();queueTimer=setInterval(queuePoll,1500);}}}catch{}
