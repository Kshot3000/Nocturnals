import {paintDuelRail,paintHandLabel,paintStageGods,paintMoonForecast,paintTurnRibbon} from './duel-hud.js';
import {findCards} from './codex.js';
import {encodeDeck,decodeDeck} from './deck-code.js';
import {deckStats,completeDeck,CURVE_BUCKETS} from './deck-tools.js';
import {game,supported,starter,validateDeck,deckWeight,freeStarters,gods,cardPatron,trainingHint} from './engine.js';
import {createAcademyVoice} from './academy-voice.js';
import {cardArt,cardArtNode,cardFace,unitFace,renderRelics,paintAscend,showCard} from './card-art.js';
import {chapters, createCampaign} from './campaign.js';
import {aiSteps as levelSteps} from './ai.js';
import {createScore} from './night-score.js';
import {createFeel} from './feel.js';
const $=id=>document.getElementById(id);
const narrator=createAcademyVoice(globalThis,t=>$('voiceStatus').textContent=t);let currentLesson=null;
function voiceControls(){ $('voiceToggle').textContent=narrator.enabled?'Mute guide':'Enable voice';$('voiceToggle').setAttribute('aria-pressed',String(narrator.enabled));$('voiceToggle').disabled=!narrator.supported;$('voiceReplay').disabled=!narrator.enabled; }
const cards=(await Promise.all(['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].map(set=>fetch('./data/'+set+'.json').then(r=>{if(!r.ok)throw Error('Card data unavailable');return r.json();})))).flatMap(set=>set.cards);
let customDeck=null, deckDraft=[], deckDomain='Gravebloom';
let duel, selected=null, pending=null, swaps=new Set(), mode='ai', milestones=new Set();
let storyRun = null;
// Game feel: animations, banners and sound play from the engine's event stream.
// busy is true while the opponent's turn plays out step by step.
const score=createScore(document);
const feel=createFeel();let busy=false;
const since=seq=>duel.s.events.filter(e=>e.seq>seq);
const viewSeat=()=>mode==='hotseat'?duel.s.active:0;
const feelOptions=()=>({you:mode==='hotseat'?null:0,names:duel.s.players.map(x=>mode==='hotseat'?x.domain:x.god.name)});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function animated(fn){const before=feel.capture(),seq=duel.s.eventSeq,ok=fn();if(ok){render();await feel.play(since(seq),before,feelOptions());}return ok;}
// The practice AI plays one action at a time so each move can be seen.
// Practice difficulty applies to free play against the AI; story and training stay Normal.
const difficulty=()=>{const v=$('difficulty')?.value;return ['easy','normal','hard'].includes(v)?v:'normal';};
async function runAI(){if(mode==='hotseat'||busy)return;const current=duel,steps=levelSteps(duel,mode==='ai'?difficulty():'normal');busy=true;render();try{for(;;){if(duel!==current)return;const before=feel.capture(),seq=duel.s.eventSeq,step=steps.next();const events=since(seq);if(events.length){render();await feel.play(events,before,feelOptions());await pause(220);}if(step.done)break;}}finally{if(duel===current){busy=false;selected=pending=null;render();}}}
let storyPhase = null;
let storyStorage;
try { storyStorage = window.localStorage; } catch { /* Session-only play is available. */ }
const campaign = createCampaign(cards, storyStorage);
const button=(label,fn,cls='btn btn-ghost')=>{const b=document.createElement('button');b.className=cls;b.textContent=label;b.onclick=fn;return b;};
function cardNode(c,stats,fn,cls,face){const b=button('',fn,cls);b.append(face||cardFace(c));b.setAttribute('aria-label',c.name+' · '+c.domain+' · '+(c.form||c.type)+' · '+stats+(c.text?' · '+c.text:''));b.title=c.text||c.flavour;return b;}
function beginDuel(nextMode, nextDuel) {
  narrator.stop();
  mode = nextMode;
  duel = nextDuel;
  storyPhase = null;
  selected = pending = null;
  swaps = new Set();
  milestones = new Set();
  render();
}
function fresh() {
  const domain = $('domain').value;
  storyRun = null;
  beginDuel($('mode').value, game(cards, domain, Math.random, customDeck?.domain === domain ? customDeck.ids : null, $('opponent').value || null));
}
function showChapter() {
  const index = Number($('storyChapter').value);
  const chapter = chapters[index];
  $('storyPortrait').dataset.portrait = chapter.domain.toLowerCase();
  $('storyOpponent').textContent = gods[chapter.domain].name + ' · ' + chapter.domain;
  $('storyTitle').textContent = chapter.title;
  $('storyOpening').textContent = chapter.opening;
  $('storyStart').textContent = index < campaign.completed() ? 'Replay chapter' : 'Play chapter';
}
function refreshChapters(index = Math.min(campaign.completed(), chapters.length - 1)) {
  const cleared = campaign.completed();
  const menu = $('storyChapter');
  menu.replaceChildren();
  chapters.forEach((chapter, i) => {
    const status = i < cleared ? ' · Cleared' : i > cleared ? ' · Locked' : '';
    const option = new Option((i + 1) + '. ' + chapter.title + status, String(i));
    option.disabled = i > cleared;
    menu.add(option);
  });
  menu.value = String(index);
  $('storyProgress').textContent = cleared + ' of ' + chapters.length + ' chapters cleared. ' +
    (campaign.savedOnDevice ? 'Victories are saved on this device.' : 'Progress is available for this session.');
  showChapter();
}
function playChapter(index, domain) {
  storyRun = campaign.start(index, domain);
  beginDuel('story', storyRun.duel);
  $('coachTitle').focus();
}
function renderStory() {
  if (storyPhase === duel.s.phase) return;
  storyPhase = duel.s.phase;
  const {chapter, index} = storyRun;
  const done = storyPhase === 'finished';
  const won = done && duel.s.winner === 0;
  let title = chapter.title;
  let hint = storyPhase === 'mulligan' ? chapter.opening : chapter.tactic;
  if (done) {
    storyRun.recordVictory();
    refreshChapters();
    title = won ? (index === chapters.length - 1 ? 'The Missing Hour is complete' : 'Chapter cleared') :
      duel.s.winner === 'draw' ? 'A drawn duel' : 'The chapter is still open';
    hint = won ? chapter.ending : 'Face ' + gods[chapter.domain].name + ' again with this deck, or choose another free starter in the chapter menu.';
  }
  $('coachSection').textContent = 'The Missing Hour · Chapter ' + (index + 1) + ' of ' + chapters.length;
  $('coachTitle').textContent = title;
  $('coachHint').textContent = hint;
  $('coachProgress').textContent = done ? $('storyProgress').textContent : 'Defeat ' + gods[chapter.domain].name + ' with your ' + storyRun.domain + ' starter.';
  $('storyContinue').hidden = !done;
  $('storyContinue').textContent = won ? (index < chapters.length - 1 ? 'Play next chapter' : 'Replay finale') : 'Retry chapter';
  currentLesson = {title, hint};
  narrator.speak(currentLesson);
  voiceControls();
  if (done) $('coachTitle').focus();
}
function act(fn,lesson){if(busy)return;const before=feel.capture(),seq=duel.s.eventSeq;if(fn()){if(lesson)milestones.add(lesson);selected=pending=null;render();feel.play(since(seq),before,feelOptions());}}
// Engine previews are read-only and only include currently legal targets.
function showStrikeForecast(attacker,enemy,previews){
 const panel=$('strikeForecast'),list=$('strikeForecastTargets');
 panel.hidden=!previews.size;
 $('strikeForecastTitle').textContent=attacker?'Strike forecast · '+attacker.card.name:'Strike forecast';
 list.replaceChildren(...Array.from(previews,([target,impact])=>{
  const li=document.createElement('li'),title=document.createElement('strong'),result=document.createElement('span');
  li.dataset.strikeTarget=target;
  title.textContent=target<0?enemy.god.name:enemy.board[target].card.name+' · Slot '+(target+1);
  result.textContent=strikeImpact(impact,target);
  const slot=selected;
  const action=button('',()=>{
   if(selected!==slot||duel.s.players[viewSeat()].board[slot]!==attacker)return;
   act(()=>duel.attack(slot,target),'Attack');
  },'btn btn-ghost');
  action.setAttribute('aria-label','Strike '+title.textContent+' · '+result.textContent);
  action.append(title,result);
  li.dataset.outcome=impact.kills?(impact.dies?'trade':'kill'):impact.dies?'loss':'hit';
  li.append(action);
  return li;
 }));
}
function strikeImpact(impact,target){
 if(target<0)return impact.dealt+' to Health'+(impact.kills?' · Nightcaller falls':'');
 return impact.dealt+' dealt · '+impact.back+' back'+(impact.kills&&impact.dies?' · Both fall':impact.kills?' · Target falls':impact.dies?' · Attacker falls':'');
}
function render(){const {s}=duel;const view=viewSeat();const p=s.players[view],e=s.players[1-view];const mull=s.phase==='mulligan',done=s.phase==='finished';
score.setBattle(s.phase==='duel');
// The engine fills the first vacant slot; show that destination without
// inventing placement choices or bypassing additional summon targets.
const handOptions=Number.isInteger(pending)?duel.options(pending):[];
const summonChoice=handOptions.length===1&&handOptions[0].kind==='summon'&&!handOptions[0].label?handOptions[0]:null;
const summonSlot=summonChoice&&s.active===view&&!busy?p.board.indexOf(null):-1;
const focusSource=i=>$('hand').children[i]?.focus({preventScroll:true});
const previews=new Map();
if(!busy&&selected!==null&&s.active===view){
 for(const target of duel.targets(selected)){
  const impact=duel.strikePreview(selected,target);
  if(impact)previews.set(target,impact);
 }
}
showStrikeForecast(p.board[selected],e,previews);
$('inspectBattle').textContent=summonSlot>=0?'Inspect '+p.hand[pending].name:'Inspect cards';
$('inspectBattle').disabled=!p.hand.length&&!p.board.some(Boolean)&&!e.board.some(Boolean);
$('cancelWrap').hidden=selected===null&&pending===null&&!swaps.size;
$('cancelMove').textContent=mull?'Keep all cards':'Cancel selection';
renderRelics($('playerRelics'),p);renderRelics($('enemyRelics'),e);
$('practiceSetup').hidden = mode === 'story';
$('storyActions').hidden = mode !== 'story';
$('trainingCoach').hidden = mode !== 'training' && mode !== 'story';
if (mode === 'story') renderStory();
if(mode==='training'){$('coachSection').textContent='Nightcaller Academy';const h=pending==='offer'?{title:'Choose an offering',hint:'Select one of your friendly monsters. It is sacrificed for Moonlight.'}:pending==='relic'?{title:'Use a Relic',hint:'House Key to Nowhere returns a friendly Spawn to your hand once per turn.'}:pending==='rite'?{title:'Choose a divine target',hint:p.god.description}:Number.isInteger(pending)&&!mull?{title:'Choose how to play '+p.hand[pending].name,hint:'Review the available summon, ascension, Relic, Rite or once-per-game Nightmare choice.'}:busy?{title:'Opponent’s turn',hint:'Watch how '+e.god.name+' answers. The turn indicator tells you when it is your move.'}:selected!==null?{title:'Choose an attack target',hint:'Select a highlighted enemy monster, or the enemy god when Guard allows.'}:trainingHint(duel);currentLesson=h;narrator.speak(h);voiceControls();$('coachTitle').textContent=h.title;$('coachHint').textContent=h.hint;$('coachProgress').textContent='Practiced: '+(Array.from(milestones).join(' · ')||'none yet')+' | Round '+s.round+' · '+s.moonPhase.name;}
$('table').dataset.player=p.domain.toLowerCase();$('table').dataset.enemy=e.domain.toLowerCase();$('table').dataset.phase=s.moonPhase.name.toLowerCase().replaceAll(' ','-');$('moonPhase').textContent=s.moonPhase.icon+' '+s.moonPhase.name;$('moonRule').textContent=s.moonPhase.rule;$('offerBtn').disabled=!duel.offeringOptions().length;$('offerBtn').hidden=s.moonPhase.name!=='Eclipse';$('roundLabel').textContent=s.round;
const activeDuel=!mull&&!done;
paintMoonForecast($('moonForecast'),s);
paintTurnRibbon($('turnRibbon'),{phase:s.phase,active:s.active,seat:0,hotseatDomain:mode==='hotseat'?p.domain:''});
paintStageGods($('table'),{player:p,enemy:e,seat:view,active:activeDuel?s.active:null});
 paintDuelRail($('enemyRail'),e,{seat:1-view,active:activeDuel&&s.active!==view,label:'Opponent',
  handCount:e.hand.length,deckCount:e.deck.length,note:p.peek?'Mirror saw: '+(p.peek.cards.join(', ')||'nothing'):''});
paintDuelRail($('playerRail'),p,{seat:view,active:activeDuel&&s.active===view,label:'You',
  handCount:p.hand.length,deckCount:p.deck.length});
paintHandLabel($('handLabel'),p.hand.length,mull);
$('logLine').textContent=done?s.log.at(-1):mull?'Choose cards to replace, then enter the Long Night.':pending==='offer'?'Choose a friendly monster to offer.':pending==='relic'?'Choose a friendly Spawn to return to your hand.':pending==='rite'?'Choose a target for '+p.god.power+'.':selected!==null?'Choose a highlighted enemy or Nightcaller.':summonSlot>=0?'Summon '+p.hand[pending].name+' for '+summonChoice.cost+' Moonlight.':s.log.at(-1)||'Choose an action.';
$('history').textContent=s.log.slice(-6).reverse().join('\n');$('endTurnBtn').disabled=mull||done||summonSlot>=0;$('endTurnBtn').textContent='End turn ☾';
$('startBtn').hidden=!mull;$('riteBtn').textContent=p.god.power+' · '+duel.riteCost()+'☾';$('riteBtn').title=p.god.description;$('riteBtn').disabled=!duel.riteOptions().length;$('shardBtn').hidden=!p.shard||mull||done;$('relicBtn').hidden=!duel.relicActions().length||mull||done;
$('enemyHero').disabled=!previews.has(-1);
if($('enemyHero').disabled)$('enemyHero').removeAttribute('aria-label');
else $('enemyHero').setAttribute('aria-label','Attack '+e.god.name+' · '+Math.max(0,e.hp)+' Health · '+strikeImpact(previews.get(-1),-1));
for(const [id,player,enemy] of [['playerLine',p,false],['enemyLine',e,true]]){
 $(id).replaceChildren();
 player.board.forEach((m,i)=>{
  if(!m){
   if(!enemy&&i===summonSlot){const target=button('＋ Place',()=>{act(()=>duel.play(pending,0),'Summon');$('endTurnBtn').focus({preventScroll:true});},'slot summon-target');target.setAttribute('aria-label','Place '+p.hand[pending].name+' in slot '+(i+1)+' for '+summonChoice.cost+' Moonlight');$(id).append(target);return;}
   const x=document.createElement('span');x.className='slot empty';x.textContent='◇';$(id).append(x);return;
  }
  const attack=duel.attackValue(enemy?1-view:view,i);
  const legal=!busy&&(enemy?previews.has(i):duel.targets(i).length>0);
  const inspect=()=>{
   const where=(enemy?'Enemy':'Your')+' slot '+(i+1)+' · '+(done?'Duel over':'Inspecting');
   const live=[attack+' attack',m.hp+' health',m.bellBonus&&'Bell +'+m.bellBonus+' max HP',m.mirror&&'Copy · reverts to '+m.mirror.name+' at end of turn',m.huntedOn&&'Hunted · must attack on turn '+m.huntedOn,m.armour&&m.armour+' armour',m.stalk&&'Hidden'].filter(Boolean).join(' · ');
   showCard(m.card,where,live,{duel:true,browse:false});
  };
  const b=cardNode(m.card,attack+' ⚔ · '+m.hp+' ♥'+(m.armour?' · Armour '+m.armour:'')+(m.stalk?' · Hidden':''),()=>{
   if(!legal){inspect();return;}
   if(enemy)act(()=>duel.attack(selected,i),'Attack');
   else{selected=i;pending=null;render();$('playerLine').children[i]?.focus({preventScroll:true});}
  },'slot filled '+(legal?'ready ':'')+(!enemy&&selected===i?'chosen':''),unitFace(m,{attack,health:m.hp}));
  b.dataset.seat=enemy?1-view:view;b.dataset.unit=m.id;b.disabled=false;
  if(!legal){b.classList.add('inspect-only');b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-label',b.getAttribute('aria-label')+' · Inspect card');}
  if(enemy&&legal)b.setAttribute('aria-label','Attack '+b.getAttribute('aria-label')+' · '+strikeImpact(previews.get(i),i));
  $(id).append(b);
 });
}
$('hand').replaceChildren();
p.hand.forEach((c,i)=>{
 const opts=duel.options(i);
 const inspectOnly=!mull&&(busy||done||!opts.length);
 const b=cardNode(c,c.cost+' ☾ · '+(c.type==='Monster'?c.attack+' ⚔ · '+c.health+' ♥':c.type),()=>{
  if(inspectOnly){
   const status=done?'Duel over':busy?'Opponent’s turn':'No legal play right now';
   showCard(c,'Hand '+(i+1)+' · '+status,'',{duel:true,browse:false});
   return;
  }
  if(mull){swaps.has(i)?swaps.delete(i):swaps.add(i);render();return;}
  pending=i;selected=null;render();
  const target=$('playerLine').querySelector('.summon-target');
  if(target)target.focus({preventScroll:true});else focusSource(i);
 },'hand-card '+(swaps.has(i)||pending===i?'chosen':''),cardFace(c,{cost:opts.find(o=>o.kind==='summon')?.cost??c.cost}));
 if(inspectOnly){
  b.classList.add('inspect-only');
  b.setAttribute('aria-haspopup','dialog');
  b.setAttribute('aria-label',b.getAttribute('aria-label')+' · Inspect card');
 }
 b.style.setProperty('--fan',String(i-(p.hand.length-1)/2));
 $('hand').append(b);
});
$('choices').replaceChildren();
if(s.pending&&s.phase==='duel'){const q=s.pending,who=s.players[q.seat];$('choices').append(document.createTextNode(who.god.name+' · '+(q.kind==='split'?q.card+': assign '+q.left+' more damage. ':q.kind==='look'?q.card+': choose a card for them to discard. ':q.card+': pay 4 Health or sacrifice a monster. ')));duel.pendingOptions().forEach((o,j)=>$('choices').append(button(o.label,()=>act(()=>{const ok=duel.choose(j);if(ok&&mode!=='hotseat'){duel.settle(1);setTimeout(runAI);}return ok;},'Choice'))));}
if(pending==='offer')duel.offeringOptions().forEach(o=>$('choices').append(button('Offer '+o.label+' · +2☾',()=>act(()=>duel.offer(o.slot),'Eclipse offering'))));
if(pending==='relic')duel.relicActions().forEach((o,j)=>$('choices').append(button(o.label,()=>act(()=>duel.useRelic(j),'Relic'))));
if(pending==='rite'){$('choices').append(document.createTextNode(p.god.description+' '));duel.riteOptions().forEach((o,j)=>$('choices').append(button(o.label,()=>act(()=>duel.rite(j),'Divine power'))));}
if(Number.isInteger(pending)&&summonSlot<0){
 const c=p.hand[pending];$('choices').append(document.createTextNode(c.name+' — '+(c.text||c.flavour)+' '));
 handOptions.forEach((o,j)=>{
  const label=o.kind==='rite'||o.kind==='nightmare'?o.label+' · '+o.cost+' ☾':o.kind==='summon'?(o.label||'Summon')+' · '+o.cost+' ☾':o.kind==='relic'?(o.label||'Equip Relic')+' · '+o.cost+' ☾':'Ascend slot '+(o.slot+1)+' · '+o.cost+' ☾'+(o.offering===undefined?'':' · Offer slot '+(o.offering+1));
  const lesson=o.kind==='ascend'?'Evolution':o.kind==='nightmare'?'Nightmare':o.kind==='rite'?'Rite':o.kind==='relic'?'Relic':'Summon';
  const choice=button(label,()=>act(()=>duel.play(pending,j),lesson));
  if(o.kind==='ascend')paintAscend(choice,p.board[o.slot],c);
  $('choices').append(choice);
 });
}
$('table').inert=busy;$('table').setAttribute('aria-busy',String(busy));if(busy)$('choices').replaceChildren();
}
$('newBtn').onclick=fresh;$('trainingStart').onclick=()=>{$('mode').value='training';customDeck=null;narrator.setEnabled(true);fresh();$('startBtn').focus();};$('startBtn').onclick=()=>act(()=>duel.start([...swaps]),'Opening hand');$('enemyHero').onclick=()=>act(()=>duel.attack(selected,-1),'Attack');$('offerBtn').onclick=()=>{pending='offer';selected=null;render();};$('riteBtn').onclick=()=>{pending='rite';selected=null;render();};$('relicBtn').onclick=()=>{pending='relic';selected=null;render();};$('shardBtn').onclick=()=>act(()=>duel.shard());$('endTurnBtn').onclick=async()=>{if(busy)return;selected=pending=null;if(mode==='hotseat'){await animated(()=>duel.end());return;}busy=true;let ended=false;try{ended=await animated(()=>duel.end());}finally{busy=false;}if(ended){milestones.add('Turn cycle');await runAI();}else render();};
{const sound=button('',()=>{feel.toggleSound();sound.textContent=feel.soundOn?'Effects on':'Effects off';sound.setAttribute('aria-pressed',String(feel.soundOn));});sound.id='soundToggle';sound.textContent=feel.soundOn?'Effects on':'Effects off';sound.setAttribute('aria-pressed',String(feel.soundOn));$('newBtn').after(sound);score.mount(sound);}
$('voiceToggle').onclick=()=>{narrator.setEnabled(!narrator.enabled);voiceControls();if(narrator.enabled)narrator.speak(currentLesson,{force:true});};
$('voiceReplay').onclick=()=>narrator.speak(currentLesson,{force:true});
for (const deck of freeStarters) $('storyDeck').add(new Option(deck.name + ' · ' + deck.domain, deck.domain));
refreshChapters();
$('storyChapter').onchange = showChapter;
$('storyStart').onclick = () => playChapter(Number($('storyChapter').value), $('storyDeck').value);
$('storyContinue').onclick = () => {
  if (!storyRun || duel.s.phase !== 'finished') return;
  const next = duel.s.winner === 0 ? Math.min(storyRun.index + 1, chapters.length - 1) : storyRun.index;
  playChapter(next, storyRun.domain);
};
$('storyLeave').onclick = () => {
  fresh();
  refreshChapters();
  $('storyChapter').focus();
};
window.addEventListener('storage', event => {
  if (event.storageArea !== storyStorage) return;
  campaign.refresh();
  refreshChapters(Number($('storyChapter').value));
});
window.addEventListener('pagehide',()=>narrator.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)narrator.stop();});
const drafts=new Map();
const deckKey=()=> 'nocturnals.deck.v1.'+deckDomain;
function loadDeck(){
 const raw=localStorage.getItem(deckKey());
 if(raw===null)return null;
 const ids=JSON.parse(raw);
 validateDeck(cards,deckDomain,ids);
 return ids;
}
function switchDeck(){
 deckDomain=$('deckDomain').value;
 $('deckSearch').value='';
 $('ownedOnly').checked=false;
 let message='';
 deckDraft=drafts.get(deckDomain);
 if(!deckDraft){
  try{
   deckDraft=loadDeck();
   if(deckDraft)message='Loaded your saved '+deckDomain+' deck.';
  }catch{message='Could not read this saved deck. Showing the starter.';}
 }
 deckDraft??=starter(cards,deckDomain).map(c=>c.id);
 $('deckMessage').textContent=message;
 deckRender();
}
function deckRender(){
 drafts.set(deckDomain,deckDraft);
 const query=$('deckSearch').value.trim().toLowerCase();
 const pool=cards.filter(c=>supported(c)&&(c.domain===deckDomain||c.domain==='Moonless')
  && (!$('ownedOnly').checked||deckDraft.includes(c.id))
  && [c.name,c.type,c.text,c.domain].join(' ').toLowerCase().includes(query));
 const selected=deckDraft.map(id=>cards.find(c=>c.id===id)),weight=deckWeight(selected);
 $('deckCount').textContent=weight+' / 30 deck slots · '+deckDraft.length+' cards · '+gods[deckDomain].name;
 $('deckPool').replaceChildren();
 if(!pool.length)$('deckPool').textContent='No matching cards. Try another search or show all cards.';
 for(const c of pool){
  const count=deckDraft.filter(id=>id===c.id).length,slots=c.type==='Nightmare'?2:1;
  const row=document.createElement('div');
  row.className='deck-row';
  const name=button('',()=>showCard(c),'forge-card');
  name.append(cardArtNode(c),c.name+' · '+c.cost+' ☾ · '+c.type+(slots===2?' · 2 slots':''));
  const sub=button('−',()=>edit(-1)),add=button('+',()=>edit(1));
  function edit(delta){
   if(delta===1)deckDraft.push(c.id);
   else deckDraft.splice(deckDraft.indexOf(c.id),1);
   $('deckMessage').textContent='Unsaved changes for '+deckDomain+'.';
   deckRender();
  }
  sub.disabled=count===0;
  sub.ariaLabel='Remove '+c.name;
  add.disabled=count>=c.maxCopies||weight+slots>30;
  add.ariaLabel='Add '+c.name;
  const qty=document.createElement('span');
  qty.textContent=count+'/'+c.maxCopies;
  row.append(name,sub,qty,add);
  $('deckPool').append(row);
 }
 $('deckSave').disabled=$('deckApply').disabled=weight!==30;
 $('deckComplete').disabled=weight>=30;
 $('deckClear').disabled=!deckDraft.length;
 const stats=deckStats(cards,deckDraft);
 $('deckCurve').textContent='Curve: '+stats.curve.map((n,i)=>(i===CURVE_BUCKETS-1?i+'+':i)+'☾ '+n).join(' · ')
  +' · average '+stats.avgCost+' ☾'+(stats.cards?' · '+Object.entries(stats.byType).map(([t,n])=>n+' '+t+(n===1?'':'s')).join(', '):'');
}
$('deckDomain').onchange=switchDeck;
$('deckSearch').oninput=deckRender;
$('ownedOnly').onchange=deckRender;
$('deckReset').onclick=()=>{
 deckDraft=starter(cards,deckDomain).map(c=>c.id);
 deckRender();
 $('deckMessage').textContent='Starter restored. Your saved deck is unchanged.';
};
$('deckSave').onclick=()=>{
 try{
  validateDeck(cards,deckDomain,deckDraft);
  localStorage.setItem(deckKey(),JSON.stringify(deckDraft));
  $('deckMessage').textContent=deckDomain+' deck saved on this device.';
 }catch{$('deckMessage').textContent='Save failed. Check device storage. Your draft is still available here.';}
};
$('deckComplete').onclick=()=>{
 try{
  const before=deckDraft.length;
  deckDraft=completeDeck(cards,deckDomain,deckDraft);
  deckRender();
  $('deckMessage').textContent='Added '+(deckDraft.length-before)+' cards along a balanced mana curve. Unsaved changes for '+deckDomain+'.';
 }catch(e){$('deckMessage').textContent='Could not complete this deck: '+e.message;}
};
$('deckClear').onclick=()=>{
 deckDraft=[];
 deckRender();
 $('deckMessage').textContent='Deck emptied. Add cards or press Complete my deck. Your saved deck is unchanged.';
};
$('deckLoad').onclick=()=>{
 try{
  const ids=loadDeck();
  if(!ids){$('deckMessage').textContent='No saved deck for '+deckDomain+'.';return;}
  deckDraft=ids;
  deckRender();
  $('deckMessage').textContent='Loaded your saved '+deckDomain+' deck.';
 }catch{$('deckMessage').textContent='Could not load this deck. Your draft is unchanged.';}
};
$('deckCopy').onclick=async()=>{
 try{
  const code=encodeDeck(cards,deckDomain,deckDraft);
  $('deckCode').value=code;
  $('deckCode').select();
  try{await navigator.clipboard.writeText(code);$('deckMessage').textContent='Deck code copied. Anyone can paste it into their Deck Forge.';}
  catch{$('deckMessage').textContent='Deck code ready in the box above. Copy it to share.';}
 }catch(e){$('deckMessage').textContent='Finish a legal 30-slot deck before sharing: '+e.message;}
};
$('deckImport').onclick=()=>{
 try{
  const {domain,ids}=decodeDeck(cards,$('deckCode').value);
  deckDomain=domain;
  $('deckDomain').value=domain;
  $('deckSearch').value='';
  $('ownedOnly').checked=false;
  deckDraft=ids;
  deckRender();
  $('deckMessage').textContent='Imported a '+domain+' deck. Save it to keep it on this device.';
 }catch(e){$('deckMessage').textContent='Could not import: '+e.message;}
};
$('deckApply').onclick=()=>{
 try{
  validateDeck(cards,deckDomain,deckDraft);
  customDeck={domain:deckDomain,ids:[...deckDraft]};
  $('domain').value=deckDomain;
  fresh();
  $('battle').scrollIntoView({block:'start'});
  $('startBtn').focus({preventScroll:true});
 }catch(e){$('deckMessage').textContent=e.message;}
};
for(const id of ['domain','opponent','deckDomain'])for(const o of $(id).options){const d=o.value;if(gods[d]){o.value=d;o.textContent=gods[d].name+' · '+d;}}
switchDeck();
$('inspectBattle').onclick=()=>{
 if(Number.isInteger(pending)){
  const card=duel.s.players[viewSeat()].hand[pending], costs=duel.options(pending).map(o=>o.cost);
  if(card&&costs.length){showCard(card,'Selected in hand · Playable from '+Math.min(...costs)+' Moonlight','',{duel:true,browse:false});return;}
 }
 const {active,players,phase}=duel.s;
 const entries=players[active].hand.map((card,i)=>{
  const costs=duel.options(i).map(o=>o.cost);
  const status=phase==='mulligan'?(swaps.has(i)?'Replace':'Keep'):
   phase==='finished'?'Duel over':costs.length?'Playable from '+Math.min(...costs)+' ☾':'No legal play';
  return {card,where:'Hand '+(i+1)+' · '+status};
 });
 for(const side of [active,1-active]){
  players[side].board.forEach((m,i)=>{
   if(!m)return;
   const where=(side===active?'Your':'Enemy')+' slot '+(i+1);
   const live=[duel.attackValue(side,i)+' attack',m.hp+' health',m.bellBonus&&'Bell +'+m.bellBonus+' max HP',m.mirror&&'Copy · reverts to '+m.mirror.name+' at end of turn',m.huntedOn&&'Hunted · must attack on turn '+m.huntedOn,m.armour&&m.armour+' armour',m.stalk&&'Hidden'].filter(Boolean).join(' · ');
   entries.push({card:m.card,where,live});
  });
 }
 if(!entries.length)return;
 let index=0;
 function browse(step){
  index=(index+step+entries.length)%entries.length;
  const {card,where,live}=entries[index];
  showCard(card,(index+1)+' / '+entries.length+' · '+where,live,{duel:true});
 }
 $('prevCard').onclick=()=>browse(-1);
 $('nextCard').onclick=()=>browse(1);
 $('prevCard').disabled=$('nextCard').disabled=entries.length===1;
 browse(0);
};
$('cancelMove').onclick=()=>{
 const source=Number.isInteger(pending)?pending:null;
 selected=pending=null;
 swaps.clear();
 render();
 const restore=source===null?$('inspectBattle'):$('hand').children[source];
 restore?.focus({preventScroll:true});
};
$('table').addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!$('cancelWrap').hidden&&!$('cardViewer').open){
  event.preventDefault();$('cancelMove').click();
 }
});
function previewCard(card){
 const item=button('',()=>showCard(card),'preview-card');
 item.dataset.portrait=card.domain.toLowerCase();
 item.setAttribute('aria-label','Inspect '+card.name);
 const name=document.createElement('strong');
 name.textContent=card.name;
 const cost=document.createElement('span');
 cost.className='preview-cost';
 cost.textContent=card.cost+'☾';
 item.append(cardArtNode(card),name,cost);
 return item;
}
for(const id of ['FN-003','FN-019','FN-067']){
 $('featuredCards').append(previewCard(cards.find(card=>card.id===id)));
}
score.mount(document.querySelector('.hero-note'));
function setupNightSky(){
 const menu=$('nightMenu'), nav=menu.closest('nav');
 const compact=matchMedia('(max-width: 960px)'), primary=[...nav.querySelectorAll(':scope > a')];
 function arrangeLinks(){
  menu.open=false;
  menu.querySelector('span').textContent=compact.matches?'Menu':'More';
  if(compact.matches)menu.querySelector('div').prepend(...primary);
  else menu.before(...primary);
 }
 compact.addEventListener('change',arrangeLinks);
 arrangeLinks();
 document.addEventListener('click',event=>{
  if(menu.open&&(!nav.contains(event.target)||event.target.closest('a')))menu.open=false;
 });
 nav.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&menu.open){
   menu.open=false;
   menu.querySelector('summary').focus();
  }
 });
 nav.addEventListener('focusout',event=>{
  if(event.relatedTarget&&!nav.contains(event.relatedTarget))menu.open=false;
 });
 const toggle=$('skyMotion'), sky=toggle.closest('.night-sky'), sparks=sky.querySelector('.embers');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=reduced.matches;
 function updateMotion(){
  sky.classList.toggle('moving',!paused);
  toggle.setAttribute('aria-label',paused?'Play sky animation':'Pause sky animation');
 }
 for(let i=0;i<28;i++){
  const spark=document.createElement('i');
  spark.style.left=(i*37%100)+'%';
  spark.style.bottom=(i*17%48)+'%';
  spark.style.animationDuration=(8+i%7)+'s';
  spark.style.animationDelay=-(i*2.71%10)+'s';
  sparks.append(spark);
 }
 toggle.hidden=reduced.matches;
 toggle.onclick=()=>{paused=!paused;updateMotion()};
 reduced.addEventListener('change',()=>{toggle.hidden=reduced.matches;paused=reduced.matches;updateMotion()});
 if('IntersectionObserver' in window){
  new IntersectionObserver(([entry])=>sky.classList.toggle('offscreen',!entry.isIntersecting)).observe(sky);
 }
 updateMotion();
}
setupNightSky();
// Show real Codex entries and their playable card frames, not mockup art.
const vaultForms=['BD-061','BD-062','BD-063'].map(id=>cards.find(c=>c.id===id));
const playableIllustrations=cards.filter(c=>supported(c)&&cardArt(c.id)).length;
if(vaultForms.every(c=>c&&cardArt(c.id))){
 $('cardShowcaseCount').textContent=playableIllustrations+' illustrated cards · Before Dawn';
 $('cardShowcaseForms').replaceChildren(...vaultForms.map(c=>{
  const item=document.createElement('li');
  const inspect=button('',()=>showCard(c,'','',{codex:true}),'showcase-card');
  inspect.setAttribute('aria-label','Inspect '+c.name);
  inspect.setAttribute('aria-haspopup','dialog');
  inspect.append(cardFace(c));
  const form=document.createElement('span');
  form.className='showcase-card-form';
  form.textContent=c.form;
  item.append(inspect,form);
  return item;
 }));
 $('card-showcase').hidden=false;
}
function prepareStarterPractice(domain){
 customDeck=null;
 $('domain').value=domain;
 $('mode').value='ai';
 fresh();
 $('battle').scrollIntoView({block:'start'});
 $('startBtn').focus({preventScroll:true});
}
for(const practice of $('arenas').querySelectorAll('[data-practice-domain]')){
 practice.onclick=()=>prepareStarterPractice(practice.dataset.practiceDomain);
}
function renderStarters(){
 $('starterDecks').replaceChildren();
 for(const entry of freeStarters){
  const deck=starter(cards,entry.domain),a=document.createElement('article');a.className='starter-choice '+entry.domain.toLowerCase();
  const eyebrow=document.createElement('p');eyebrow.className='kicker';eyebrow.textContent=entry.domain+' · FREE';
  const deity=gods[entry.domain],sigil=document.createElement('div');sigil.className='god-portrait';sigil.dataset.portrait=entry.domain.toLowerCase();sigil.setAttribute('aria-hidden','true');const h=document.createElement('h3');h.textContent=deity.name;const subtitle=document.createElement('p');subtitle.className='god-title';subtitle.textContent=deity.title;const starterName=document.createElement('strong');starterName.textContent=entry.name;const power=document.createElement('p');power.className='god-power';power.textContent=deity.power+' · 2☾ — '+deity.description;
  const description=document.createElement('p');description.textContent=entry.style;
  const counts=document.createElement('p');counts.textContent=deck.length+' cards · '+deck.filter(c=>c.type==='Monster').length+' monsters · '+deck.filter(c=>c.type==='Rite').length+' Rites';
  const play=button('Play free →',()=>prepareStarterPractice(entry.domain),'btn btn-blood');
  const samples=document.createElement("div");
  samples.className="deck-samples";
  const monsters=deck.filter(c=>c.type==="Monster" && c.domain===entry.domain);
  for(const card of [...new Set(monsters.map(c=>c.id))].slice(0,3)){
   samples.append(previewCard(monsters.find(c=>c.id===card)));
  }
  a.append(eyebrow,sigil,h,subtitle,samples,starterName,description,power,counts,play);$('starterDecks').append(a);
 }
}
renderStarters();
const codexFields=['search','filter','codexType','codexStatus'];
for(const type of new Set(cards.map(c=>c.type))) $('codexType').add(new Option(type,type));
let previousScroll=0, previousCard='';
function catalog(line=''){
 const grid=$('catalog');
 const matches=findCards(cards,{query:$('search').value,domain:$('filter').value,
   type:$('codexType').value,status:$('codexStatus').value,line});
 $('lineView').hidden=!line;
 $('lineTitle').textContent=line;
 $('lineArt').replaceChildren();
 if(line){
   for(const card of matches){
     const tile=button('',()=>showCard(card,'','',{codex:true}),'line-portrait');
     tile.setAttribute('aria-label','View '+card.form+' artwork and rules for '+card.name);
     tile.setAttribute('aria-haspopup','dialog');
     tile.dataset.portrait=card.domain.toLowerCase();
     const title=document.createElement('strong');
     title.textContent=card.form;
     tile.append(cardArtNode(card),title);
     $('lineArt').append(tile);
   }
 }
 $('count').textContent=line ? line+' · '+matches.length+' forms' : matches.length+' / '+cards.length+' cards';
 grid.replaceChildren();
 if(!matches.length) grid.textContent='No matching cards. Try resetting the filters.';
 for(const c of matches){
   const n=document.createElement('article');
   n.className='catalog-card';
   grid.append(n);
   function add(tag,text){
     const el=document.createElement(tag);
     el.textContent=text;
     n.append(el);
     return el;
   }
   const inspect=button('',()=>{
     inspect.focus({preventScroll:true});
     showCard(c,'','',{codex:true});
   },'codex-inspect');
   inspect.setAttribute('aria-label','Inspect '+c.name);
   inspect.setAttribute('aria-haspopup','dialog');
   const inspectLabel=document.createElement('span');
   inspectLabel.className='codex-inspect-label';
   inspectLabel.textContent='Inspect card';
   inspectLabel.setAttribute('aria-hidden','true');
   inspect.append(cardFace(c),inspectLabel);
   n.append(inspect);
   add('h3',c.name+' · '+c.cost+' ☾').className='visually-hidden';
   add('small',(cardPatron(c)?.name||'Moonless · All gods')+' / '+c.rarity+' / '+c.type);
   if(c.text&&c.flavour) add('p',c.flavour).className='codex-flavour';
   add('small',c.id+' · '+(supported(c)?'Duel enabled':'Collection preview'));
   if(c.line && !line){
     const button=add('button','Compare '+c.line);
     button.id='compare-'+c.id;
     button.onclick=()=>{
       previousScroll=grid.scrollTop;
       previousCard=button.id;
       catalog(c.line);
       $('backCodex').focus();
     };
   }
 }
 grid.scrollTop=0;
}
$('backCodex').onclick=()=>{
 catalog();
 $('catalog').scrollTop=previousScroll;
 $(previousCard)?.focus({preventScroll:true});
};
$('clearCodex').onclick=()=>{
 for(const id of codexFields) $(id).value='';
 catalog();
 $('search').focus();
};
for(const id of codexFields) $(id).oninput=()=>catalog();
catalog();
fresh();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);

// Catalog previews are never presented as active sale listings.
const marketRegistry=await fetch('./ownership/registry.json').then(r=>{if(!r.ok)throw Error('Registry unavailable');return r.json();}).catch(()=>null);
for(const [id,key] of [['marketDomain','domain'],['marketRarity','rarity']])for(const value of [...new Set(cards.map(c=>c[key]))].sort()){const o=document.createElement('option');o.value=value;o.textContent=value;$(id).append(o);}
function marketRender(){
 const q=$('marketSearch').value.trim().toLowerCase(),rarity=$('marketRarity').value,domain=$('marketDomain').value,chain=$('marketChain').value,registered=$('marketView').value==='registered';
 const matches=cards.filter(c=>(!q||(c.name+' '+c.domain).toLowerCase().includes(q))&&(!rarity||c.rarity===rarity)&&(!domain||c.domain===domain)&&(!registered||marketRegistry?.assets.some(a=>a.cardId===c.id&&(a.chain==='cardano'?['preprod','preview','testnet']:a.chain==='midnight'?['preview','preprod']:[]).includes(a.network)&&(!chain||a.chain===chain))));
 $('marketCount').textContent=registered&&!marketRegistry?'Registry unavailable':matches.length+' '+(registered?'registered card types · not sale listings':'catalog previews · not minted or listed')+(chain&&!registered?' · network filter applies to registered NFTs only':'');
 $('marketCatalog').replaceChildren();
 for(const c of matches){const a=document.createElement('article');a.className='market-card';const h=document.createElement('h3');h.textContent=c.name;const meta=document.createElement('p');meta.textContent=c.domain+' · '+c.rarity+' · '+c.type;const desc=document.createElement('p');desc.textContent=c.text||c.flavour;const b=button('Not for sale',()=>{});b.disabled=true;a.append(cardArtNode(c),h,meta,desc,b);$('marketCatalog').append(a);}
}
for(const id of ['marketSearch','marketRarity','marketDomain','marketChain','marketView'])$(id).addEventListener('input',marketRender);marketRender();
