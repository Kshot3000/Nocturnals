import {lightArena} from './arena-light.js';
import {phaseForRound} from './engine.js';
// Presentation only. Both clients pass the same authoritative public values;
// the HUD neither calculates legal plays nor inspects an opponent's hand.
export function healthReadout(health) {
 return {value:Math.max(0,health),percent:Math.min(100,Math.max(0,health)/30*100)};
}
export function moonlightReadout(moon,max) {
 const bonus=Math.max(0,moon-max);
 return {text:moon+'/'+max,bonus,pips:Array.from({length:9},(_,i)=>i<Math.min(max,moon)?'available':i<max?'spent':'locked')};
}
const find=(el,part)=>el.querySelector('[data-hud="'+part+'"]');
export function paintDuelRail(rail, player, {seat,active,label,handCount,deckCount,note=''}) {
 const hero=find(rail,'god'), health=healthReadout(player.hp), moon=moonlightReadout(player.moon,player.max);
 hero.dataset.portrait=player.domain.toLowerCase();hero.dataset.hero=seat;
 hero.dataset.active=String(active);
 find(hero,'name').textContent=player.god.name;
 find(hero,'identity').textContent=label+' · '+player.domain+(active?' · Active':'');
 find(hero,'health').textContent=health.value;
 find(hero,'healthBar').style.setProperty('--health',health.percent+'%');
 find(rail,'zones').textContent=deckCount+' in deck · '+handCount+' in hand';
 const extra=find(rail,'note');extra.textContent=note;extra.hidden=!note;
 const meter=find(rail,'moonMeter');
 meter.setAttribute('aria-label','Moonlight: '+player.moon+' available, '+player.max+' base capacity'+(moon.bonus?', '+moon.bonus+' above capacity':''));
 find(meter,'moonLabel').textContent=moon.text;
 const bonus=find(meter,'bonus');bonus.textContent='+'+moon.bonus+' bonus';bonus.hidden=!moon.bonus;
 const pips=find(meter,'pips');
 if(!pips.childElementCount)for(let i=0;i<9;i++)pips.append(document.createElement('i'));
 moon.pips.forEach((state,i)=>{pips.children[i].dataset.state=state;});
}
export function paintHandLabel(label,count,opening=false) {
 label.textContent=(opening?'Opening hand':'Your hand')+' · '+count+(count===1?' card':' cards');
}

// Read-only forecast from the engine's public cycle, never from either hand.
export function paintMoonForecast(panel,{phase,round}) {
 panel.hidden=phase!=='duel';
 if(panel.hidden){panel.open=false;return;}
 const next=phaseForRound(round+1),name=panel.querySelector('[data-next-phase]');
 if(name.textContent===next.name)return;
 name.textContent=next.name;
 panel.querySelector('[data-next-rule]').textContent=next.rule;
 panel.dataset.next=next.name.toLowerCase().replaceAll(' ','-');
}

// Turn ownership stays readable and comes from current duel state, even after
// a reconnect with no animation events. The existing live status still announces turns.
export function paintTurnRibbon(ribbon,{phase,active,seat,hotseatDomain=''}) {
 const side=phase!=='duel'?'still':hotseatDomain?'handoff':active===seat?'local':'remote';
 const text=phase==='finished'?'Duel complete':phase!=='duel'?'Opening hands':
  hotseatDomain?hotseatDomain+'’s turn':active===seat?'Your turn':'Opponent’s turn';
 ribbon.dataset.turn=side;
 if(ribbon.textContent!==text)ribbon.textContent=text;
}

// The arena shows short titles; accessible identity, targeting and health stay in the rails.
export function paintStageGods(table, {player,enemy,seat,active}) {
 lightArena(table);
 const zoom=table.querySelector('.hand-zoom');
 if(zoom && !zoom.onclick)zoom.onclick=()=>{
  const large=table.classList.toggle('large-hand');
  zoom.setAttribute('aria-pressed',String(large));
  const hand=table.querySelector('.hud-hand');
  const choice=hand.querySelector('.chosen');
  hand.scrollLeft=choice ? hand.scrollLeft+choice.getBoundingClientRect().left-hand.getBoundingClientRect().left-8 : 0;
 };
 for(const [side,view,playerSeat] of [['player',player,seat],['enemy',enemy,1-seat]]) {
  const god=table.querySelector('[data-stage-side="'+side+'"]');
  god.dataset.stageGod=String(playerSeat);
  god.dataset.portrait=view.domain.toLowerCase();
  god.dataset.active=String(active===playerSeat);
  god.dataset.sigil=view.god.sigil;
  god.dataset.power=view.god.power;
  // Leave the orbit intact across renders and hotseat changes.
  const dial=god.querySelector('.stage-god-sigil');
  if(!dial.childElementCount){
   for(let i=0;i<6;i++){
    const spark=document.createElement('span');
    spark.className='shrine-spark';
    spark.style.setProperty('--bearing',(i*60+30)+'deg');
    spark.style.animationDelay=(-i*.71)+'s';
    dial.append(spark);
   }
  }
  const name=god.querySelector('.stage-god-name');
  const title=view.god.name.split(',',1)[0];
  if(name&&name.textContent!==title)name.textContent=title;
 }
}
