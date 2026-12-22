import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {effectText,tokenCard} from '../effects.js';

// Every data-driven card does what its printed text says, with the printed
// number. later-waves.test.js and long-procession.test.js check that each card
// resolves; this checks the outcome of each one: the right target, side and
// amount, from the right trigger (cast, summon, death, dawn, strike, relic
// upkeep). Each card is measured on a quiet table with one visible enemy
// monster, one wounded ally and nothing else that changes damage or healing.
const load=set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards;
const all=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(load);
const byId=id=>all.find(c=>c.id===id);
const effectCards=all.filter(c=>c.effect);
assert.ok(effectCards.length>=399,'every data-driven card is covered');

// Plain bodies: no keywords, no ability, and not a First Night or Awakening
// card (those can carry hand-written rules keyed to their id).
const plain=all.filter(c=>c.type==='Monster'&&!c.effect&&!c.keywords.length&&!/^(FN|AW)-/.test(c.id));
const cheap=plain.find(c=>c.cost<=2),sturdy=plain.find(c=>c.health>=5),spare=plain.find(c=>c!==cheap&&c!==sturdy);
assert.ok(cheap&&sturdy&&spare,'plain monsters exist for the table');
const damageRite=effectCards.find(c=>c.type==='Rite'&&c.effect.do==='damage'&&c.effect.amount>=3&&c.domain!=='Stormhowl');

const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
let serial=9000;
const unit=(c,extra={})=>({card:c,id:++serial,hp:c.health,atk:c.attack,armour:0,ready:false,attacked:false,born:0,stalk:false,token:false,...extra});

// One quiet table. Seat `owner` holds the card under test; the other seat is
// "the enemy". Both Nightcallers start at 20 so healing is never capped.
function table(card,owner=0){
  const domain=card.domain==='Moonless'?'Umbral':card.domain;
  const d=game(all,domain,seeded(11),null,domain==='Abyssal'?'Ironcrypt':'Abyssal');d.start();
  const p=d.s.players[owner],e=d.s.players[1-owner];
  for(const x of d.s.players){x.board.fill(null);x.relics=[];x.hp=20;x.shield=0;x.moon=9;x.max=9;}
  const ally=unit(sturdy,{hp:1});
  const foe=unit(cheap,{hp:20,atk:3});
  const hidden=unit(spare,{hp:20,stalk:true});
  p.board[1]=ally;e.board[0]=foe;e.board[2]=hidden;
  p.discard=[spare];p.hand=[];
  return {d,p,e,ally,foe,hidden};
}
const snap=({p,e,ally,foe,hidden})=>({php:p.hp,ehp:e.hp,hand:p.hand.length,ehand:e.hand.length,allyHp:ally.hp,allyAtk:ally.atk,allyArmour:ally.armour,foeHp:foe.hp,foeAtk:foe.atk,hiddenStalk:hidden.stalk,board:p.board.filter(Boolean).length});

// What the card's effect must have changed, given the table before and after.
// `extraHand` counts cards the trigger's timing adds or removes on its own
// (the card leaving hand, the natural draw at dawn).
function check(c,t,before,{extraHand=0,self=null,foeTaken=0,enemyHeroTaken=0,ownHeroHealed=0}={}){
  const f=c.effect,n=f.amount,{p,e,ally,foe,hidden}=t,why=c.id+' '+c.name+': '+effectText(c);
  const foeNow=e.board.includes(foe)?foe.hp:null;
  switch(f.do){
    case 'damage': case 'ping': assert.equal(foeNow,before.foeHp-foeTaken-n,why);break;
    case 'destroy': assert.ok(!e.board.includes(foe),why);assert.ok(e.discard.includes(foe.card),why);break;
    case 'bounce': assert.ok(!e.board.includes(foe),why);assert.equal(e.hand.at(-1),foe.card,why);break;
    case 'buff': case 'rally': assert.equal(ally.atk,before.allyAtk+f.attack,why);if(f.do==='rally'&&self)assert.equal(self.atk,self.card.attack+f.attack,why);break;
    case 'mend': assert.equal(ally.hp,Math.min(sturdy.health,before.allyHp+n),why);break;
    case 'armour': case 'fortify': assert.equal(ally.armour,n,why);assert.equal(ally.armourUntil,p.turn+1,why);break;
    case 'stalk': assert.equal(ally.stalk,true,why);assert.equal(ally.stalkUntil,p.turn+1,why);break;
    case 'draw': assert.equal(p.hand.length,before.hand+n+extraHand,why);assert.equal(p.hp,before.php+ownHeroHealed-(f.selfDamage||0),why);break;
    case 'heal': assert.equal(p.hp,before.php+ownHeroHealed+n,why);break;
    case 'drain': assert.equal(e.hp,before.ehp-enemyHeroTaken-n,why);assert.equal(p.hp,before.php+ownHeroHealed+n,why);break;
    case 'shock': assert.equal(e.hp,before.ehp-enemyHeroTaken-n,why);break;
    case 'sweep':
      assert.equal(foeNow,before.foeHp-foeTaken-n,why);assert.equal(hidden.hp,20-n,why+' (Stalk does not dodge a sweep)');
      if(f.side==='all')assert.ok(!p.board.includes(ally)||ally.hp===before.allyHp-n,why);else assert.equal(ally.hp,before.allyHp,why+' (own side untouched)');
      break;
    case 'raise': assert.equal(p.hand.at(-1),spare,why);assert.ok(!p.discard.includes(spare),why);break;
    case 'spawn': {
      const token=p.board.find(m=>m?.token&&m.card.id===c.id+'-token'),want=tokenCard(c,f.token);
      assert.ok(token,why);assert.equal(token.atk,want.attack,why);assert.equal(token.hp,want.health,why);assert.deepEqual(token.card.keywords,want.keywords,why);
      break;
    }
    case 'reveal': assert.equal(hidden.stalk,false,why);break;
    case 'grow': assert.equal(self.atk,self.card.attack+n,why);break;
    case 'weaken': assert.equal(e.board.includes(foe)?foe.atk:Math.max(0,before.foeAtk-n),Math.max(0,before.foeAtk-n),why);assert.equal(hidden.atk,spare.attack,why+' (hidden monsters are not picked)');break;
    default: assert.fail('No outcome check for '+f.do+' ('+c.id+')');
  }
  for(const x of t.d.s.players)assert.ok(x.board.every(m=>!m||m.hp>0),why+' leaves no corpse');
}

const pickOption=(d,c,f)=>{
  const opts=d.options(0),i=opts.findIndex(o=>o.kind!=='ascend'&&(c.type==='Monster'?o.kind==='summon':true)&&f(o));
  assert.ok(i>=0,c.id+' has the option to test');return i;
};
const counts={};
for(const c of effectCards){
  const f=c.effect,trigger=c.type==='Monster'?(f.when||'summon'):c.type==='Relic'?'upkeep':'cast';
  counts[trigger]=(counts[trigger]||0)+1;

  if(trigger==='cast'||trigger==='summon'){
    const t=table(c),{d,p,ally,foe}=t;
    if(f.do==='destroy'||f.do==='bounce')assert.ok(cheap.cost<=f.maxCost,c.id);
    p.hand=[c];
    const before=snap(t);
    const i=pickOption(d,c,o=>{
      if(['damage','destroy','bounce'].includes(f.do))return o.side===1&&o.target===e0(t);
      if(['buff','armour','stalk','mend'].includes(f.do)&&c.type!=='Monster')return o.side===0&&o.target===1;
      if(f.do==='raise')return o.target===0;
      return true;
    });
    assert.ok(d.play(0,i),c.id+' resolves');
    const self=c.type==='Monster'?p.board.find(m=>m&&m.card===c):null;
    if(c.type==='Monster')assert.ok(self,c.id+' is on the board');
    check(c,t,before,{extraHand:-1,self});
    continue;
  }

  if(trigger==='death'){
    // The card sits on seat 1 and dies to a damage Rite cast by seat 0.
    const t=table(c,1),{d,p,e}=t;
    const dying=unit(c,{hp:1});p.board[3]=dying;
    e.hand=[damageRite];
    const before=snap(t);
    const i=d.options(0).findIndex(o=>o.side===1&&o.target===3);
    assert.ok(i>=0&&d.play(0,i),c.id+' is struck down');
    assert.ok(!p.board.includes(dying),c.id+' died');
    check(c,t,before,{self:dying});
    continue;
  }

  if(trigger==='dawn'||trigger==='upkeep'){
    const t=table(c),{d,p}=t;
    let self=null;
    if(trigger==='dawn'){self=unit(c,{hp:c.health});p.board[3]=self;}
    else p.relics=[{card:c,durability:c.durability??3,locked:0}];
    const before=snap(t);
    assert.ok(d.end());assert.ok(d.end());
    assert.equal(d.s.active,0);
    check(c,t,before,{extraHand:1,self});
    if(trigger==='upkeep'){const r=p.relics.find(r=>r.card===c);if(r)assert.equal(r.durability,(c.durability??3)-1,c.id+' spends 1 durability');}
    continue;
  }

  if(trigger==='strike'){
    // It attacks the enemy Nightcaller, so the enemy monster is untouched by combat.
    const t=table(c),{d,p}=t;
    const self=unit(c,{hp:c.health,ready:true,born:-1});p.board[3]=self;
    const before=snap(t);
    const dealt=d.attackValue(0,3);
    assert.ok(d.attack(3,-1),c.id+' attacks');
    const drain=c.keywords.includes('Drain')?dealt:0;
    check(c,t,before,{self,enemyHeroTaken:dealt,ownHeroHealed:drain});
    continue;
  }
  assert.fail('Unknown trigger '+trigger);
}
function e0(t){return t.e.board.indexOf(t.foe);}

console.log('Effect outcomes: '+effectCards.length+' data-driven cards do what their text says ('+Object.entries(counts).map(([k,v])=>k+' '+v).join(', ')+')');
