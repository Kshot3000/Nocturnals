import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {effectText,tokenCard} from '../effects.js';

// Every Witching Hour, Long Procession, Lantern Fair and Before Dawn card with
// a data-driven effect is played through the real engine actions (play,
// attack, end turn) and checked against its own printed text. Monster and
// Relic triggers are compared with the same scene where the card has no
// effect, so only what the text adds is measured. card-text.test.js already
// checks these cards on main; this file's added value is the differential
// scenes plus the Omen Shepherdess / Grandmother Mulch auras, ascension not
// firing summon text, and death/dawn/strike text staying quiet on summon.
const load=set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards;
const all=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(load);
const effectCards=all.filter(c=>/^(WH|LP|LF|BD)-/.test(c.id)&&c.effect);
assert.ok(effectCards.length>300,'later waves carry data-driven effects');

const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
// Plain test monsters: no text, no elements (so the element wheel adds
// nothing), cost 1 (so destroy and bounce limits always allow them).
const dummy=(name,attack,health,keywords=[])=>({id:'TEST-'+name,name,set:'Test',type:'Monster',domain:'Moonless',elements:[],cost:1,rarity:'Common',keywords,text:'',flavour:'',maxCopies:0,attack,health});
const byId=new Map(all.map(c=>[c.id,c])),Shepherdess=byId.get('FN-074'),Grandmother={...byId.get('FN-038'),keywords:[]};
// Guard is dropped from the Grandmother so the enemy can attack the dying card beside her.
const Foe=dummy('Foe',3,9),Ally=dummy('Ally',1,8),Second=dummy('Second',2,8),Hider=dummy('Hider',2,9,['Stalk']),Corpse=dummy('Corpse',2,2);
let serial=10000;
const unit=(c,extra={})=>({card:c,id:++serial,hp:c.health,atk:c.attack,armour:0,ready:false,attacked:false,born:0,stalk:false,...extra});
const home=c=>c.domain==='Moonless'?'Umbral':c.domain;

// A fresh duel on turn 1: seat 0 has 9 Moonlight, 20 Health, two wounded
// allies (so every/each text cannot pass first-unit-only), a Monster in the
// Mulch, and faces two visible foes plus two Stalk monsters.
// `extra` puts one more card in friendly slot 4 (an aura under test).
function table(c,extra=null){
  const d=game(all,home(c),seeded(7));d.start();
  const [p,e]=d.s.players;p.board.fill(null);e.board.fill(null);p.relics=[];e.relics=[];
  p.moon=9;p.hp=20;e.hp=30;p.hand=[];p.discard=[Corpse];
  p.board[1]=unit(Ally,{hp:3});p.board[4]=unit(Second,{hp:3});if(extra)p.board[3]=unit(extra);
  e.board[0]=unit(Foe);e.board[1]=unit(Foe);e.board[2]=unit(Hider,{stalk:true});e.board[3]=unit(Hider,{stalk:true});
  return {d,p,e};
}
const snap=({p,e})=>({php:p.hp,ehp:e.hp,hand:p.hand.length,ehand:e.hand.length,discard:p.discard.length,
  allies:p.board.map(m=>m&&{name:m.card.name,hp:m.hp,atk:m.atk,armour:m.armour||0,stalk:!!m.stalk,token:!!m.token,keywords:m.card.keywords}),
  foes:e.board.map(m=>m&&{name:m.card.name,hp:m.hp,atk:m.atk,stalk:!!m.stalk}),
  relics:p.relics.map(r=>r.durability)});
const sum=(list,key)=>list.reduce((t,m)=>t+(m?m[key]:0),0);
const plain=c=>{const {effect,...rest}=c;return rest;};

// Runs one scene for a card and returns the state after its trigger.
function scene(c,timing,extra=null){
  const t=table(c,extra),{d,p,e}=t;
  if(timing==='summon'){p.hand=[c];const i=d.options(0).findIndex(o=>o.kind==='summon');assert.ok(i>=0,c.name+' can be summoned');assert.ok(d.play(0,i),c.name);}
  else if(timing==='strike'){p.board[0]=unit(c,{ready:true,hp:20});assert.ok(d.targets(0).includes(-1),c.name+' can attack');assert.ok(d.attack(0,-1),c.name);}
  else if(timing==='death'){
    // The enemy attacks it on its own turn; it hits back for 0.
    p.board[0]=unit(c,{hp:1,atk:0});d.s.active=1;e.board[0].ready=true;
    assert.ok(d.attack(0,0),c.name+' is attacked');assert.ok(!p.board.some(m=>m?.card===c),c.name+' died');d.s.active=0;
  }else if(timing==='dawn'){p.board[0]=unit(c,{hp:20});assert.ok(d.end());assert.ok(d.end());assert.equal(d.s.active,0);}
  else if(timing==='relic'){p.hand=[c];assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='relic')),c.name);assert.ok(d.end());assert.ok(d.end());}
  return snap(t);
}

// How much a trigger did, in the units its text counts.
function measure(c,got,base){
  const f=c.effect;
  switch(f.do){
    case 'ping':return got.foes.reduce((t,m,i)=>t+(base.foes[i]?.hp??0)-(m?.hp??0),0);
    case 'shock':case 'drain':return base.ehp-got.ehp;
    case 'draw':return got.hand-base.hand;
    case 'heal':return got.php-base.php;
    case 'mend':return got.allies[1].hp-base.allies[1].hp;
    case 'grow':return got.allies.find(m=>m?.name===c.name).atk-base.allies.find(m=>m?.name===c.name).atk;
    case 'weaken':return sum(base.foes.slice(0,2),'atk')-sum(got.foes.slice(0,2),'atk');
    case 'sweep':return base.foes[0].hp-got.foes[0].hp;
    case 'rally':return got.allies[1].atk-base.allies[1].atk;
    case 'spawn':return got.allies.filter(m=>m?.token).length-base.allies.filter(m=>m?.token).length;
    case 'fortify':return Math.min(...got.allies.filter(Boolean).map(m=>m.armour));
    case 'reveal':return base.foes[2].stalk&&!got.foes[2].stalk?1:0;
  }
  assert.fail('untested effect '+f.do+' on '+c.name);
}

function checkTrigger(c,timing){
  const f=c.effect,n=f.amount,got=scene(c,timing),base=scene(plain(c),timing),amount=measure(c,got,base);
  const label=c.name+' ('+timing+' '+f.do+'): '+c.text;
  switch(f.do){
    case 'ping':{
      const lost=got.foes.map((m,i)=>(base.foes[i]?.hp??0)-(m?.hp??0));
      assert.equal(amount,n,label);assert.equal(lost.filter(Boolean).length,1,label+' hits one monster');
      assert.equal(got.foes[2].hp,base.foes[2].hp,label+' never hits a hidden monster');assert.equal(got.ehp,base.ehp,label);break;}
    case 'drain':assert.equal(amount,n,label);assert.equal(got.php-base.php,n,label);break;
    case 'heal':assert.equal(amount,Math.min(n,30-base.php),label);break;
    case 'mend':assert.equal(amount,Math.min(n,Ally.health-base.allies[1].hp),label);assert.equal(got.allies[4].hp-base.allies[4].hp,Math.min(n,Second.health-base.allies[4].hp),label+' mends each friendly monster');break;
    case 'weaken':assert.equal(amount,Math.min(n,Foe.attack),label);assert.equal(got.foes[2].atk,base.foes[2].atk,label+' never hits a hidden monster');break;
    case 'sweep':for(const i of [0,1,2,3])assert.equal(base.foes[i].hp-got.foes[i].hp,n,label+' hits every enemy monster, hidden included');assert.equal(got.allies[1].hp,base.allies[1].hp,label+' spares friends');break;
    case 'fortify':assert.equal(amount,n,label);for(const i of [1,4])assert.equal(got.allies[i].armour,n,label+' exact Armoured on every friendly monster');break;
    case 'reveal':assert.equal(amount,1,label);assert.equal(got.foes[3].stalk,false,label+' reveals every enemy monster');break;
    case 'rally':assert.equal(amount,f.attack,label);assert.equal(got.allies[4].atk-base.allies[4].atk,f.attack,label+' rallies every friendly monster');break;
    case 'spawn':{
      const tok=tokenCard(c,f.token),m=got.allies.find(x=>x?.token&&x.name===tok.name);
      assert.equal(amount,1,label);assert.ok(m,label);
      assert.equal(m.hp,tok.health,label);assert.equal(m.atk,tok.attack,label);assert.deepEqual(m.keywords,tok.keywords,label);break;}
    default:assert.equal(amount,n,label);
  }
  if(timing==='relic'){assert.equal(got.relics[0],base.relics[0]-1,label+' spends 1 durability');}
  // Omen Shepherdess: "Your Storm damage is increased by 1" covers Stormhowl
  // damage effects (docs/LONG-PROCESSION.md).
  if(c.domain==='Stormhowl'&&['ping','shock','drain','sweep'].includes(f.do))
    assert.equal(measure(c,scene(c,timing,Shepherdess),scene(plain(c),timing,Shepherdess)),n+1,label+' with Omen Shepherdess');
  // Grandmother Mulch: "When this dies" is a Last Scream, so it triggers twice.
  if(timing==='death'&&['ping','shock','drain','draw','spawn','sweep','heal'].includes(f.do))
    assert.equal(measure(c,scene(c,timing,Grandmother),scene(plain(c),timing,Grandmother)),f.do==='spawn'?2:2*n,label+' with Grandmother Mulch');
}

// Rites and Nightmares: cast on the matching target and check the result.
function checkSpell(c){
  const f=c.effect,n=f.amount,label=c.name+' ('+c.type+' '+f.do+'): '+c.text;
  const cast=(pick,extra=null)=>{const t=table(c,extra),{d,p}=t;p.hand=[c];const opts=d.options(0),i=opts.findIndex(pick);assert.ok(i>=0,label+' has the option');const before=snap(t);assert.ok(d.play(0,i),label);return {t,before,after:snap(t),o:opts[i]};};
  const enemy=o=>o.side===1&&o.target===0,friend=o=>o.side===0&&o.target===1,any=()=>true;
  switch(f.do){
    case 'damage':{
      const {before,after}=cast(enemy);assert.equal(before.foes[0].hp-after.foes[0].hp,n,label);
      const t=table(c);t.p.hand=[c];assert.equal(t.d.options(0).some(o=>o.target===-1),!!f.hero,label+' Nightcaller option');
      assert.ok(!t.d.options(0).some(o=>o.side===1&&[2,3].includes(o.target)),label+' cannot target a hidden monster');
      if(f.hero){const r=cast(o=>o.target===-1);assert.equal(r.before.ehp-r.after.ehp,n,label);}
      if(c.domain==='Stormhowl'){const r=cast(enemy,Shepherdess);assert.equal(r.before.foes[0].hp-r.after.foes[0].hp,n+1,label+' with Omen Shepherdess');}
      break;}
    case 'destroy':case 'bounce':{
      const {before,after}=cast(enemy);assert.equal(after.foes[0],null,label);
      if(f.do==='bounce')assert.equal(after.ehand-before.ehand,1,label);
      const t=table(c);t.p.hand=[c];
      assert.ok(!t.d.options(0).some(o=>o.side===1&&[2,3].includes(o.target)),label+' cannot target a hidden monster');
      t.e.board[0]=unit({...Foe,cost:f.maxCost+1});
      assert.ok(!t.d.options(0).some(enemy),label+' respects the cost limit');break;}
    case 'buff':{const {before,after}=cast(friend);assert.equal(after.allies[1].atk-before.allies[1].atk,f.attack,label);break;}
    case 'rally':{const {before,after}=cast(any);for(const i of [1,4])assert.equal(after.allies[i].atk-before.allies[i].atk,f.attack,label+' rallies every friendly monster');break;}
    case 'mend':{const {before,after}=cast(friend);assert.equal(after.allies[1].hp-before.allies[1].hp,Math.min(n,Ally.health-before.allies[1].hp),label);break;}
    case 'armour':{const {after}=cast(friend);assert.equal(after.allies[1].armour,n,label+' exact Armoured');break;}
    case 'stalk':{const {after}=cast(friend);assert.equal(after.allies[1].stalk,true,label);break;}
    case 'draw':{const {before,after}=cast(any);assert.equal(after.hand-(before.hand-1),n,label);assert.equal(before.php-after.php,f.selfDamage||0,label);break;}
    case 'heal':{const {before,after}=cast(any);assert.equal(after.php-before.php,n,label);break;}
    case 'drain':{const {before,after}=cast(any);assert.equal(before.ehp-after.ehp,n,label);assert.equal(after.php-before.php,n,label);break;}
    case 'sweep':{
      const {before,after}=cast(any);
      for(const i of [0,1,2,3])assert.equal(before.foes[i].hp-after.foes[i].hp,n,label+' hits every enemy monster, hidden included');
      assert.equal(before.allies[1].hp-(after.allies[1]?.hp??0),f.side==='all'?Math.min(n,before.allies[1].hp):0,label);
      if(c.domain==='Stormhowl'){const r=cast(any,Shepherdess);assert.equal(r.before.foes[0].hp-r.after.foes[0].hp,n+1,label+' with Omen Shepherdess');}
      break;}
    case 'raise':{const {before,after}=cast(o=>o.side===null);assert.equal(after.hand-(before.hand-1),1,label);assert.equal(after.discard,before.discard-1+1,label);break;}
    default:assert.fail('untested effect '+f.do+' on '+c.name);
  }
}

// A Relic does not spend durability when its trigger has nothing to affect:
// full Health, no wounded ally, no visible enemy monster.
const idle={heal:t=>{t.p.hp=30;},mend:t=>{t.p.board[1].hp=Ally.health;t.p.board[4].hp=Second.health;},ping:t=>{t.e.board[0]=t.e.board[1]=null;}};
let idleRelics=0;
for(const c of effectCards.filter(c=>c.type==='Relic'&&idle[c.effect.do])){
  const equip=()=>{const t=table(c);idle[c.effect.do](t);t.p.hand=[c];assert.ok(t.d.play(0,t.d.options(0).findIndex(o=>o.kind==='relic')),c.name);return t;};
  const t=equip(),full=t.p.relics[0].durability;
  assert.ok(t.d.end());idle[c.effect.do](t);assert.ok(t.d.end());assert.equal(t.d.s.active,0);
  assert.equal(t.p.relics[0].durability,full,c.name+' keeps its durability when idle');
  assert.equal(t.e.board[2].hp,Hider.health,c.name+' never hits a hidden monster');idleRelics++;
}
assert.ok(idleRelics>=10);

// "When summoned" means from hand: ascending into a form keeps the unit and
// does not fire it (docs/LONG-PROCESSION.md).
const forms=['Spawn','Stalker','Dreadform'];
let ascended=0;
for(const c of effectCards.filter(c=>c.line&&c.form!=='Spawn'&&(c.effect.when||'summon')==='summon')){
  const lower=all.find(x=>x.line===c.line&&x.form===forms[forms.indexOf(c.form)-1]);
  const run=card=>{const t=table(c);t.p.turn=6;t.p.board[0]=unit(lower,{hp:lower.health});t.p.hand=[card];
    const i=t.d.options(0).findIndex(o=>o.kind==='ascend');assert.ok(i>=0,c.name+' can ascend');assert.ok(t.d.play(0,i));return snap(t);};
  assert.deepEqual(run(c),run(plain(c)),c.name+' does not fire on ascension');ascended++;
}
assert.ok(ascended>=10);

// Death, dawn and strike abilities do nothing when the card is summoned.
let quiet=0;
for(const c of effectCards.filter(c=>c.type==='Monster'&&(c.effect.when||'summon')!=='summon')){
  assert.deepEqual(scene(c,'summon'),scene(plain(c),'summon'),c.name+' does not fire when summoned');quiet++;
}

const counts={};
for(const c of effectCards){
  assert.ok(c.text.endsWith(effectText(c)),c.name+' text matches its effect');
  const timing=c.type==='Monster'?(c.effect.when||'summon'):c.type==='Relic'?'relic':'spell';
  if(timing==='spell')checkSpell(c);else checkTrigger(c,timing);
  counts[timing]=(counts[timing]||0)+1;
}
console.log('later-wave card text: '+effectCards.length+' cards checked ('+Object.entries(counts).map(([k,v])=>v+' '+k).join(', ')+'), '+idleRelics+' idle relics, '+ascended+' ascensions, '+quiet+' quiet summons');
