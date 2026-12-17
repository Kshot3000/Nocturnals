// Read-only spectator page for a live room (watch.html#watch=<token>).
// Polls GET ./api/watch/:token and renders the public view only.
import {parseWatchHash,watchModel} from './watch-view.js';
import {cardArtNode} from './card-art.js';
const $=id=>document.getElementById(id);
const POLL=2000,MAX_WAIT=30000;
let watch=null,view=null,receivedAt=0,shown=-1,wait=POLL,timer=null,clockTimer=null,stopped=false;
const status=t=>$('watchStatus').textContent=t;
function stop(text){stopped=true;clearTimeout(timer);clearInterval(clockTimer);status(text);}
async function poll(){
 if(stopped||!watch)return;
 let next=POLL;
 try{
  const res=await fetch('./api/watch/'+watch,{cache:'no-store'});
  if(res.status===404)return stop('This watch link was revoked or the room ended.');
  let data;try{data=await res.json();}catch{throw Error('Match server unavailable on this host.');}
  if(res.status===429){next=Math.min(120,Math.max(1,Number(res.headers.get('retry-after'))||Number(data.retryAfter)||5))*1000;throw Error((data.error||'Too many requests')+' · retrying in '+Math.round(next/1000)+'s');}
  if(!res.ok)throw Error(data.error||'Request failed');
  view=data;receivedAt=Date.now();wait=POLL;
  if(view.revision!==shown||view.phase==='waiting'){shown=view.revision;render();}
  tick();
 }catch(e){
  wait=Math.min(MAX_WAIT,Math.max(next,wait*2));next=wait;
  status(e.message+' · reconnecting');
 }finally{if(!stopped)timer=setTimeout(poll,next);}
}
function tick(){
 if(!view)return;let m;try{m=watchModel(view,Date.now()-receivedAt);}catch{return;}
 $('turnClock').hidden=!m.clock;if(!m.clock)return;
 $('turnClockLabel').textContent=m.clock.text;$('turnClock').classList.toggle('clock-urgent',m.clock.seconds<=15);
 $('watchNotice').textContent=m.notice||'';
}
function hero(el,p,isActive){el.textContent=(isActive?'▶ ':'')+p.name+' · '+p.hp+' HP · '+p.moon+'/'+p.max+'☾ · '+p.handCount+' in hand · '+p.deckCount+' in deck · '+p.discardCount+' discarded';el.dataset.portrait=p.domain.toLowerCase();}
function board(el,p){el.replaceChildren();for(const u of p.board){const b=document.createElement('div');b.className='slot '+(u?'filled':'empty');if(u){b.append(cardArtNode({id:u.cardId}),u.name+' · '+u.atk+'⚔ '+u.hp+'♥'+(u.armour?' · '+u.armour+' armour':'')+(u.stalk?' · Hidden':''));b.title=u.text;}else b.textContent='Empty';el.append(b);}}
function relics(el,p){el.replaceChildren();for(const r of p.relics){const item=document.createElement('div');item.className='relic'+(r.locked?' locked':'');const copy=document.createElement('span'),name=document.createElement('strong'),note=document.createElement('small');name.textContent=r.name;note.textContent=r.locked?'Locked · '+r.locked+' turn'+(r.locked===1?'':'s'):'Durability '+r.durability+'/3';copy.append(name,note);item.append(cardArtNode({id:r.cardId}),copy);el.append(item);}el.hidden=!el.childElementCount;}
function render(){
 let m;try{m=watchModel(view);}catch{return stop('This link did not return a spectator view.');}
 $('watch').hidden=false;status(m.status);
 const series=$('series');series.replaceChildren();
 if(m.series){const s=document.createElement('strong');s.textContent=m.series.text;series.append(s);}
 if(m.rematchOffered){const s=document.createElement('span');s.textContent='Rematch offered';series.append(s);}
 $('arena').hidden=m.waiting;
 if(m.waiting){$('events').replaceChildren();$('turnClock').hidden=true;return;}
 const [top,bottom]=[m.players[1],m.players[0]];
 $('arena').dataset.player=bottom.domain.toLowerCase();$('arena').dataset.enemy=top.domain.toLowerCase();if(m.moon)$('arena').dataset.phase=m.moon.name.toLowerCase().replaceAll(' ','-');
 $('moon').textContent=m.moon?m.moon.icon+' '+m.moon.name+' · Round '+m.round+' · '+m.moon.rule:'Round '+m.round;
 hero($('topHero'),top,m.active===1&&!m.finished);hero($('bottomHero'),bottom,m.active===0&&!m.finished);
 board($('topBoard'),top);board($('bottomBoard'),bottom);relics($('topRelics'),top);relics($('bottomRelics'),bottom);
 $('choice').textContent=m.choice?m.choice.text:'';
 const list=$('events');list.replaceChildren();
 for(const line of m.events.slice(-20).reverse()){const li=document.createElement('li');li.textContent=line.text;list.append(li);}
}
watch=parseWatchHash(location.hash);
if(!watch)status('This page needs a watch link (watch.html#watch=…). Ask a player to share one.');
else{poll();clockTimer=setInterval(tick,250);}
window.addEventListener('hashchange',()=>location.reload());
