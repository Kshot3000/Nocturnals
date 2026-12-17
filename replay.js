// Read-only replay viewer: fetches one timeline, then steps through it.
// All wording and validation lives in replay-view.js.
import {parseReplayHash,timelinePath,profileToken,loadError,missingProfile,validTimeline,frameModel} from './replay-view.js';
const $=id=>document.getElementById(id);
let timeline=null,index=0,timer=null;
const status=t=>$('replayStatus').textContent=t;
const para=t=>{const p=document.createElement('p');p.textContent=t;return p;};

async function load(){
 stop();timeline=null;$('replay').hidden=true;$('replayNotices').replaceChildren();
 const target=parseReplayHash(location.hash);
 if(target.kind==='none')return status('No replay selected. Open one from your match history on the online page.');
 if(target.kind==='invalid')return status(target.error);
 let token=null;
 if(target.kind==='match'){try{token=profileToken(localStorage.getItem('nocturnals-profile'));}catch{}if(!token)return status(missingProfile);}
 status('Loading replay…');
 let res,data;
 try{res=await fetch(timelinePath(target),{headers:token?{authorization:'Bearer '+token}:{},cache:'no-store'});}catch{return status('Replay server unavailable on this host.');}
 if(!res.ok)return status(loadError(res.status,target.kind));
 try{data=await res.json();}catch{return status('Replay server unavailable on this host.');}
 if(!validTimeline(data))return status('This replay could not be read.');
 timeline=data;index=0;$('replay').hidden=false;
 status(target.kind==='shared'?'Shared replay.':'Your saved replay.');
 render();
}

function caller(p,active){return p.label+(active?' · to act':'')+' · '+p.hp+' HP · '+p.moonlight+'/'+p.max+'☾ · '+p.hand+' in hand · '+p.deck+' in deck · '+p.discard+' in discard'+(p.relics.length?' · Relics: '+p.relics.map(r=>r.name+' ('+r.durability+')').join(', '):'');}
function board(units){return units.map(u=>{const c=document.createElement('div');c.className='market-card';c.textContent=u?u.name+' · '+u.attack+'/'+u.hp+(u.armour?' · Armour '+u.armour:'')+(u.stalk?' · Stalk':''):'Empty';return c;});}

function render(){
 if(!timeline)return;
 const m=frameModel(timeline,index);index=m.index;
 $('replayNotices').replaceChildren(...m.notices.map(para));
 $('stepCounter').textContent=m.counter;
 $('replayMoon').textContent=m.moon.icon+' '+m.moon.name+' · Round '+m.round+' · '+m.moon.rule;
 $('stepAction').textContent=m.action;
 $('stepEvents').replaceChildren(...m.events.map(para));
 $('stepResult').hidden=!m.result;$('stepResult').textContent=m.result??'';
 for(const p of m.players){$('seat'+p.seat+'Caller').textContent=caller(p,m.phase!=='finished'&&m.active===p.seat);$('seat'+p.seat+'Board').replaceChildren(...board(p.board));}
 $('firstStep').disabled=$('prevStep').disabled=m.index===0;
 $('nextStep').disabled=$('lastStep').disabled=m.last;
 if(m.last)stop();
}
const go=i=>{if(!timeline)return;index=Math.max(0,Math.min(timeline.frames.length-1,i));render();};
function stop(){clearInterval(timer);timer=null;$('playPause').textContent='▶ Play';}
function play(){if(!timeline)return;if(index>=timeline.frames.length-1)index=0;$('playPause').textContent='⏸ Pause';timer=setInterval(()=>go(index+1),1200);render();}
$('firstStep').onclick=()=>{stop();go(0);};
$('prevStep').onclick=()=>{stop();go(index-1);};
$('nextStep').onclick=()=>{stop();go(index+1);};
$('lastStep').onclick=()=>{stop();go(Infinity);};
$('playPause').onclick=()=>timer?stop():play();
document.addEventListener('keydown',e=>{if(!timeline||e.altKey||e.ctrlKey||e.metaKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return;if(e.key==='ArrowLeft'){e.preventDefault();stop();go(index-1);}else if(e.key==='ArrowRight'){e.preventDefault();stop();go(index+1);}});
addEventListener('hashchange',load);
load();
