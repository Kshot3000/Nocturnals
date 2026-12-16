import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {effectText} from '../effects.js';

// Card text conformance: every card with a data-driven `effect` (Witching
// Hour, Long Procession, Lantern Fair, Before Dawn) is played through the
// real engine actions (summon, cast, attack, end turn, death) and the result
// is checked against what its printed text promises. One assertion group per
// card, so a failure names the card.
const sets=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'];
const all=sets.flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const byId=id=>all.find(c=>c.id===id);
const effectCards=all.filter(c=>c.effect);
assert.ok(effectCards.length>=390,'data-driven cards found: '+effectCards.length);

// A vanilla 3/3 with no keywords and no text: a safe target and attacker.
// It carries no elements here, so the element wheel adds nothing either way.
const wraith={...byId('FN-007'),elements:[]};
assert.equal(wraith.text,'');assert.equal(wraith.keywords.length,0);
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
let serial=9000;
const unit=(c,extra={})=>({card:c,id:++serial,hp:c.health,atk:c.attack,armour:0,ready:false,attacked:false,born:0,...extra});
const max=m=>m.card.health;

function table(c,seed=7){
  const domain=c.domain==='Moonless'?'Umbral':c.domain;
  const d=game(all,domain,seeded(seed));d.start();
  const [p,e]=d.s.players;
  p.board.fill(null);e.board.fill(null);p.relics=[];e.relics=[];p.moon=9;p.max=9;p.hp=20;e.hp=25;
  // Plenty of cards to draw and a known Mulch.
  p.deck=Array.from({length:10},()=>wraith);e.deck=Array.from({length:10},()=>wraith);
  p.discard=[];e.discard=[];p.hand=[];e.hand=[];
  return {d,p,e};
}
const tough=(extra={})=>unit(wraith,{hp:20,...extra});
const has=(m,k)=>m.card.keywords.includes(k);
const tokens=p=>p.board.filter(m=>m?.token);

// Expectations shared by every trigger. `before` is a snapshot taken right
// before the trigger; `extra` describes what else happened to the same
// numbers (attack damage, the turn's draw) so each check is exact.
function snapshot(p,e,watch){
  return {php:p.hp,ehp:e.hp,hand:p.hand.length,
    foe:watch.foe&&{hp:watch.foe.hp,atk:watch.foe.atk,stalk:watch.foe.stalk},
    foe2:watch.foe2&&{hp:watch.foe2.hp,stalk:watch.foe2.stalk},
    ally:watch.ally&&{hp:watch.ally.hp,armour:watch.ally.armour,atk:watch.ally.atk},
    ally2:watch.ally2&&{hp:watch.ally2.hp,armour:watch.ally2.armour,atk:watch.ally2.atk},
    self:watch.self&&{atk:watch.self.atk},tokens:tokens(p).length};
}
function expect(c,f,b,p,e,watch,extra={}){
  const n=f.amount,name=c.id+' '+c.name+' ('+f.do+')';
  const ehp=b.ehp-(extra.heroDamage||0),php=b.php+(extra.heal||0),hand=b.hand+(extra.draws||0);
  const foeHp=b.foe&&b.foe.hp-(extra.foeDamage||0);
  switch(f.do){
    case 'ping':assert.equal(watch.foe.hp,foeHp-n,name);break;
    case 'shock':assert.equal(e.hp,ehp-n,name);break;
    case 'drain':assert.equal(e.hp,ehp-n,name);assert.equal(p.hp,Math.min(30,php+n),name);break;
    case 'draw':assert.equal(p.hand.length,hand+n,name);if(f.selfDamage)assert.equal(p.hp,php-f.selfDamage,name);break;
    case 'heal':assert.equal(p.hp,Math.min(30,php+n),name);break;
    case 'mend':
      assert.equal(watch.ally.hp,Math.min(max(watch.ally),b.ally.hp+n),name);
      assert.equal(watch.ally2.hp,Math.min(max(watch.ally2),b.ally2.hp+n),name+' mends every friendly monster');break;
    case 'weaken':assert.equal(watch.foe.atk,Math.max(0,b.foe.atk-n),name);break;
    case 'sweep':
      assert.equal(watch.foe.hp,foeHp-n,name);
      assert.equal(watch.foe2.hp,b.foe2.hp-n,name+' hits every enemy monster, hidden included');break;
    case 'grow':assert.equal(watch.self.atk,b.self.atk+n,name);break;
    case 'fortify':
      assert.equal(watch.ally.armour,n,name);
      assert.equal(watch.ally2.armour,n,name+' armours every friendly monster');break;
    case 'reveal':
      assert.equal(watch.foe.stalk,false,name);
      assert.equal(watch.foe2.stalk,false,name+' reveals every enemy monster');break;
    case 'rally':
      assert.equal(watch.ally.atk,b.ally.atk+f.attack,name);
      assert.equal(watch.ally2.atk,b.ally2.atk+f.attack,name+' rallies every friendly monster');break;
    case 'spawn':{
      const t=tokens(p);assert.equal(t.length,b.tokens+1,name);const k=t.at(-1);
      assert.equal(k.card.name,f.token.name,name);assert.equal(k.atk,f.token.attack,name);assert.equal(k.hp,f.token.health,name);
      assert.deepEqual(k.card.keywords,f.token.keywords||[],name);break;
    }
    default:assert.fail('no check for '+name);
  }
}
// The board each trigger needs to show its effect: one visible enemy (hidden
// for reveal), one wounded ally, room for a token. Effects whose text says
// every/each get a second unit on that side, so a first-unit-only regression
// cannot pass; the second enemy is hidden, because sweeps and reveals are
// not random targets and Stalk does not spare it.
function setup(f,p,e){
  const foe=tough({atk:3,stalk:f.do==='reveal'});e.board[0]=foe;
  const ally=unit(wraith,{hp:1,ready:false});p.board[4]=ally;
  const watch={foe,ally};
  if(['sweep','reveal'].includes(f.do)){watch.foe2=tough({atk:3,stalk:true});e.board[1]=watch.foe2;}
  if(['mend','fortify','rally'].includes(f.do)){watch.ally2=unit(wraith,{hp:1,ready:false});p.board[3]=watch.ally2;}
  return watch;
}

let checked=0;
const dawnChecks=[];
for(const c of effectCards){
  const f=c.effect;
  // Printed text always ends with the generated rules line.
  assert.ok(c.text.endsWith(effectText(c)),c.id+' text matches effect');
  const {d,p,e}=table(c);

  if(c.type==='Monster'){
    const when=f.when||'summon';
    if(when==='summon'){
      const watch=setup(f,p,e);p.hand=[c];
      const b=snapshot(p,e,watch);
      const i=d.options(0).findIndex(o=>o.kind==='summon');assert.ok(i>=0,c.id+' can be summoned');
      assert.ok(d.play(0,i),c.id+' summons');
      expect(c,f,b,p,e,watch,{draws:-1});
    }else if(when==='death'){
      // On the enemy's turn a big enemy attacks it and it dies in the trade.
      const watch=setup(f,p,e);watch.foe.atk=40;
      const self=unit(c,{hp:1});p.board[0]=self;
      assert.ok(d.end(),c.id+' passes');
      const b=snapshot(p,e,watch);
      assert.ok(d.attack(0,0),c.id+' is attacked');
      assert.notEqual(p.board[0],self,c.id+' died');
      assert.ok(p.discard.includes(c),c.id+' in the Mulch');
      const back=Math.max(0,self.atk);
      expect(c,f,b,p,e,watch,{foeDamage:back,heal:has(self,'Drain')?back:0});
    }else if(when==='dawn'){
      dawnChecks.push(c);checked++;continue;
    }else if(when==='strike'){
      const watch=setup(f,p,e);const self=unit(c,{hp:c.health,ready:true});p.board[0]=self;watch.self=self;
      const b=snapshot(p,e,watch);
      const dealt=d.attackValue(0,0);
      assert.ok(d.attack(0,-1),c.id+' attacks the Nightcaller');
      expect(c,f,b,p,e,watch,{heroDamage:dealt,heal:has(self,'Drain')?dealt:0});
    }else assert.fail(c.id+' has an unknown monster trigger: '+when);
  }else if(c.type==='Relic'){
    dawnChecks.push(c);checked++;continue;
  }else if(c.type==='Rite'||c.type==='Nightmare'){
    // Rites and Nightmares: cast from hand with every legal choice tried
    // once on a fresh table.
    const run=pickOption=>{
      const t=table(c),{d,p,e}=t;
      const foe=tough({atk:3});e.board[0]=foe;
      const cheap=unit(wraith,{hp:3});e.board[1]=cheap;
      const ally=unit(wraith,{hp:1});p.board[0]=ally;
      p.discard=[byId('FN-020')];p.hand=[c];
      const opts=d.options(0);const i=opts.findIndex(pickOption);
      return {...t,foe,cheap,ally,opts,i};
    };
    const n=f.amount,name=c.id+' '+c.name+' ('+f.do+')';
    const cast=(t)=>{assert.ok(t.i>=0,name+' has the option');assert.ok(t.d.play(0,t.i),name+' resolves');};
    switch(f.do){
      case 'damage':{
        const t=run(o=>o.side===1&&o.target===0);cast(t);assert.equal(t.foe.hp,20-n,name);
        const h=run(o=>o.target===-1);
        if(f.hero){cast(h);assert.equal(h.e.hp,25-n,name);}else assert.equal(h.i,-1,name+' cannot hit the Nightcaller');
        break;
      }
      case 'destroy':case 'bounce':{
        // Only enemies at or under the cost cap are offered.
        const t=run(()=>true);
        for(const o of t.opts)assert.ok(t.e.board[o.target].card.cost<=f.maxCost&&o.side===1,name);
        const target=run(o=>o.side===1&&o.target===1);cast(target);
        assert.equal(target.e.board[1],null,name);
        if(f.do==='bounce')assert.ok(target.e.hand.includes(wraith),name+' back in hand');
        else assert.ok(target.e.discard.includes(wraith),name+' in the Mulch');
        break;
      }
      case 'buff':{const t=run(o=>o.side===0);cast(t);assert.equal(t.ally.atk,3+f.attack,name);t.d.end();assert.equal(t.ally.atk,3,name+' wears off');break;}
      case 'rally':{
        const t=run(()=>true);const second=unit(wraith);t.p.board[1]=second;cast(t);
        assert.equal(t.ally.atk,3+f.attack,name);assert.equal(second.atk,3+f.attack,name+' rallies every friendly monster');
        t.d.end();assert.equal(t.ally.atk,3,name+' wears off');assert.equal(second.atk,3,name+' wears off for every monster');break;
      }
      case 'mend':{const t=run(o=>o.side===0);cast(t);assert.equal(t.ally.hp,Math.min(3,1+n),name);break;}
      case 'armour':{
        const t=run(o=>o.side===0);cast(t);assert.equal(t.ally.armour,n,name);
        t.d.end();assert.equal(t.ally.armour,n,name+' lasts through the enemy turn');
        t.d.end();assert.equal(t.ally.armour,0,name+' ends on your next turn');break;
      }
      case 'stalk':{
        const t=run(o=>o.side===0);cast(t);assert.equal(t.ally.stalk,true,name);
        t.d.end();assert.equal(t.ally.stalk,true,name+' hidden on the enemy turn');
        t.d.end();assert.equal(t.ally.stalk,false,name+' ends on your next turn');break;
      }
      case 'draw':{const t=run(()=>true);cast(t);assert.equal(t.p.hand.length,n,name);assert.equal(t.p.hp,20-(f.selfDamage||0),name);break;}
      case 'heal':{const t=run(()=>true);cast(t);assert.equal(t.p.hp,Math.min(30,20+n),name);break;}
      case 'drain':{const t=run(()=>true);cast(t);assert.equal(t.e.hp,25-n,name);assert.equal(t.p.hp,Math.min(30,20+n),name);break;}
      case 'sweep':{
        const t=run(()=>true);t.cheap.stalk=true;cast(t);assert.equal(t.foe.hp,20-n,name);
        assert.equal(t.cheap.hp,3-n,name+' hits every enemy monster, hidden included');
        assert.equal(t.e.board[1],n>=3?null:t.cheap,name+' removes a swept monster at 0 Health');
        if(f.side==='all')assert.equal(t.p.board[0],n>=1?null:t.ally,name+' hits your own');
        else assert.equal(t.p.board[0],t.ally,name+' spares your own');
        break;
      }
      case 'raise':{const t=run(o=>o.target===0);cast(t);assert.deepEqual(t.p.hand.map(x=>x.id),['FN-020'],name);assert.equal(t.p.discard.includes(byId('FN-020')),false,name);break;}
      default:assert.fail('no check for '+name);
    }
  }else assert.fail(c.id+' has an unknown card type: '+c.type);
  checked++;
}

// Dawn monsters and Relics: re-run with a snapshot taken just before the
// owner's turn starts, by replaying the same set-up up to the enemy's end.
for(const c of dawnChecks){
  const f=c.effect;
  const {d,p,e}=table(c);
  const watch=setup(f,p,e);let self=null,relic=null;
  if(c.type==='Relic'){p.hand=[c];assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='relic')));relic=p.relics[0];}
  else{self=unit(c);p.board[0]=self;watch.self=self;}
  d.end();e.hand=[];
  // Snapshot at the very end of the enemy turn, then let it pass.
  const b=snapshot(p,e,watch);const durability=relic?.durability;
  d.end();
  assert.equal(d.s.active,0);
  expect(c,f,b,p,e,watch,{draws:1});
  if(relic)assert.equal(relic.durability,durability-1,c.id+' spends 1 durability');
}
assert.equal(checked,effectCards.length);

// Relics only spend durability when their upkeep affects something: no
// visible enemy for ping, no wounded ally for mend, full Health for heal.
for(const c of effectCards.filter(c=>c.type==='Relic'&&['ping','mend','heal'].includes(c.effect.do))){
  const {d,p,e}=table(c);p.hand=[c];
  assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='relic')));
  const relic=p.relics[0],durability=relic.durability;
  e.board[0]=tough({stalk:true});p.board[0]=unit(wraith);p.hp=30;
  d.end();e.hand=[];e.board[0].stalk=true;d.end();
  assert.equal(relic.durability,durability,c.id+' keeps its durability with nothing to affect');
  assert.equal(e.board[0].hp,20,c.id+' cannot find a hidden enemy');
}
// Random enemy targets skip Stalk, and a full board stops tokens.
{
  const c=effectCards.find(c=>c.type==='Monster'&&(c.effect.when||'summon')==='summon'&&c.effect.do==='ping');
  const {d,p,e}=table(c);const hidden=tough({stalk:true});e.board[0]=hidden;p.hand=[c];
  assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='summon')));assert.equal(hidden.hp,20,'ping skips Stalk');
}
{
  const c=effectCards.find(c=>c.type==='Monster'&&c.effect.when==='death'&&c.effect.do==='spawn');
  const {d,p,e}=table(c);const self=unit(c,{hp:1});p.board.fill(null).forEach((_,i)=>p.board[i]=unit(wraith));p.board[0]=self;
  e.board[0]=tough({atk:40});d.end();assert.ok(d.attack(0,0));
  assert.equal(p.board[0]?.token,true,c.id+' token takes the freed slot');
}
console.log('card text conformance: '+checked+' cards checked');
