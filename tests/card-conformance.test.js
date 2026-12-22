import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {effectText} from '../effects.js';

// Every expansion card does what its printed ability says.
//
// later-waves.test.js checks that each card resolves; this checks the result.
// Each card with a data-driven `effect` is put into one fixed position and
// fired through the real rules path for its trigger:
//   Rite / Nightmare   cast from hand
//   Relic              played, then its owner's next turn starts (upkeep)
//   Monster summon     summoned from hand
//   Monster death      it attacks a bigger monster and dies
//   Monster dawn       its owner's next turn starts
//   Monster strike     it attacks
// A twin duel with the same seed and a copy of the card with no ability does
// the same steps, so draws, combat and turn passing cancel out, and only the
// ability's own change is left. That change is checked against the card's
// effect data, which also generates its printed text.
const load=set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards;
const all=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(load);
const withEffect=all.filter(c=>c.effect);
assert.ok(withEffect.length>=300,'expansion abilities found: '+withEffect.length);
for(const c of withEffect)assert.ok(c.text.endsWith(effectText(c)),c.id+' prints its generated ability');

const skeleton=all.find(c=>c.id==='FN-099');
assert.deepEqual([skeleton.keywords,skeleton.text],[[],''],'test monster is vanilla');
const dummy=(id,extra={})=>({...skeleton,id:'TEST-'+id,name:'Test '+id,cost:1,attack:3,health:30,elements:['Shadow'],...extra});
const E1=dummy('E1'),E2=dummy('E2'),HIDDEN=dummy('HIDDEN'),FRIEND=dummy('FRIEND'),BIG=dummy('BIG',{cost:9});
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const unit=(c,id,extra={})=>({card:c,id,hp:c.health,atk:c.attack,armour:0,ready:true,attacked:false,born:0,stalk:false,token:false,...extra});
const when=c=>c.type==='Monster'?c.effect.when||'summon':c.type;
// The same card with no ability, for the twin duel.
const plain=c=>{const {effect,...rest}=c;return {...rest,text:c.keywords.map(k=>k+'.').join(' ')};};

// One fixed position. Seat 0 owns the card and is active.
//   enemy:  E1 and E2 (3/30, cost 1), a hidden HIDDEN (Stalk), BIG (cost 9)
//   friend: FRIEND (3/30) at 6 Health in slot 4
function table(c){
  const d=game(all,c.domain==='Moonless'?'Umbral':c.domain,seeded(11),null,'Ironcrypt');d.start();
  const [p,e]=d.s.players;
  p.board.fill(null);e.board.fill(null);p.relics=[];e.relics=[];
  p.moon=p.maxMoon=9;p.hp=e.hp=20;p.hand=[];p.discard=[];e.discard=[];
  e.board[0]=unit(E1,101);e.board[1]=unit(E2,102);e.board[2]=unit(HIDDEN,103,{stalk:true});e.board[3]=unit(BIG,104);
  p.board[4]=unit(FRIEND,201,{hp:6});
  return {d,p,e};
}
const snap=d=>d.s.players.map(x=>({
  hp:x.hp,hand:x.hand.length,discard:x.discard.length,
  units:Object.fromEntries(x.board.filter(Boolean).map(m=>[m.id,{card:m.card,hp:m.hp,atk:m.atk,armour:m.armour||0,stalk:!!m.stalk,token:!!m.token}]))
}));

// Fire the trigger in one duel. `spell` is the option to cast for targeted spells.
function fire(c,pickOption){
  const {d,p}=table(c);
  const kind=when(c);
  if(kind==='Rite'||kind==='Nightmare'){
    p.hand=[c];
    if(c.effect.do==='raise')p.discard=[FRIEND];
    const before=snap(d),opts=d.options(0),i=pickOption(opts);
    assert.ok(i>=0,c.id+' has the option it needs');
    assert.ok(d.play(0,i),c.id+' casts');
    return {d,before,after:snap(d)};
  }
  if(kind==='Relic'){
    p.hand=[c];
    const twin=table(c);twin.p.hand=[c];
    // Play it in one duel only; then both pass a full round.
    assert.ok(d.play(0,0),c.id+' is played');
    assert.equal(p.relics.length,1);
    const durability=p.relics[0].durability;
    for(const x of [d,twin.d]){x.end();x.end();}
    assert.equal(d.s.active,0);
    const after=snap(d),before=snap(twin.d);
    return {d,before,after,relicSpent:durability-(p.relics[0]?.durability??0)};
  }
  return null;
}

// A monster's ability: the twin duel does the same steps with plain(c).
function monster(c){
  const run=card=>{
    const {d,p}=table(card);
    const k=when(c);
    if(k==='summon'){
      p.hand=[card];
      const i=d.options(0).findIndex(o=>o.kind==='summon');
      assert.ok(i>=0&&d.play(0,i),c.id+' is summoned');
    }else{
      // Mortal for death (1 Health into a 3 Attack monster), sturdy otherwise.
      p.board[0]=unit(card,301,{hp:k==='death'?1:30,atk:Math.max(1,card.attack)});
      if(k==='dawn'){d.end();d.end();assert.equal(d.s.active,0);}
      else assert.ok(d.attack(0,0),c.id+' attacks');
    }
    return d;
  };
  const d=run(c),twin=run(plain(c));
  return {d,before:snap(twin),after:snap(d)};
}

const changed=(before,after,side)=>Object.keys(before[side].units).filter(id=>after[side].units[id]&&JSON.stringify(before[side].units[id])!==JSON.stringify(after[side].units[id]));
const hpLoss=(b,a,side,id)=>b[side].units[id].hp-(a[side].units[id]?.hp??0);
const seen=new Map();
for(const c of withEffect){
  const f=c.effect,n=f.amount,k=when(c),tag=c.id+' '+c.name+' ('+k+' '+f.do+')';
  seen.set(k+' '+f.do,(seen.get(k+' '+f.do)||0)+1);
  const spellPick=opts=>{
    switch(f.do){
      case 'damage': case 'destroy': case 'bounce': return opts.findIndex(o=>o.side===1&&o.target===0);
      case 'buff': case 'armour': case 'stalk': case 'mend': return opts.findIndex(o=>o.side===0&&o.target===4);
      default: return 0;
    }
  };
  const r=c.type==='Monster'?monster(c):fire(c,spellPick);
  const {before:b,after:a}=r;
  const self=c.type==='Monster'&&k!=='summon'&&k!=='death'?'301':null;
  // Combat leaves both twins alike, so the card's own unit only differs by its ability.
  switch(f.do){
    case 'draw':
      assert.equal(a[0].hand-b[0].hand,n-(c.type==='Monster'?0:1),tag+' draws '+n+' (the played card leaves the hand)');
      assert.equal(b[0].hp-a[0].hp,f.selfDamage||0,tag+' self-damage');
      break;
    case 'heal': assert.equal(a[0].hp-b[0].hp,n,tag+' heals '+n);assert.equal(a[1].hp,b[1].hp,tag);break;
    case 'shock': assert.equal(b[1].hp-a[1].hp,n,tag+' hits the enemy Nightcaller for '+n);assert.equal(a[0].hp,b[0].hp,tag);break;
    case 'drain': assert.deepEqual([b[1].hp-a[1].hp,a[0].hp-b[0].hp],[n,n],tag+' drains '+n);break;
    case 'ping': {
      const hit=changed(b,a,1);
      assert.equal(hit.length,1,tag+' hits one enemy');
      assert.notEqual(hit[0],'103',tag+' never hits a hidden monster');
      assert.equal(hpLoss(b,a,1,hit[0]),n,tag+' deals '+n);
      assert.equal(a[1].hp,b[1].hp,tag+' spares the Nightcaller');
      break;
    }
    case 'weaken': {
      const hit=changed(b,a,1);
      assert.equal(hit.length,1,tag+' weakens one enemy');
      assert.notEqual(hit[0],'103',tag+' never picks a hidden monster');
      assert.equal(b[1].units[hit[0]].atk-a[1].units[hit[0]].atk,Math.min(n,3),tag+' takes '+n+' Attack');
      assert.equal(a[1].units[hit[0]].hp,b[1].units[hit[0]].hp,tag);
      break;
    }
    case 'sweep':
      for(const id of ['101','102','103','104'])assert.equal(hpLoss(b,a,1,id),n,tag+' hits every enemy, hidden too: '+id);
      assert.equal(hpLoss(b,a,0,'201'),f.side==='all'?n:0,tag+(f.side==='all'?' hits friends':' spares friends'));
      assert.deepEqual([a[0].hp,a[1].hp],[b[0].hp,b[1].hp],tag+' spares both Nightcallers');
      break;
    case 'mend': assert.equal(a[0].units['201'].hp-b[0].units['201'].hp,n,tag+' mends '+n);break;
    case 'spawn': {
      const tokens=Object.values(a[0].units).filter(u=>u.token);
      assert.equal(tokens.length-Object.values(b[0].units).filter(u=>u.token).length,1,tag+' summons one token');
      const t=tokens.at(-1).card;
      assert.deepEqual([t.name,t.attack,t.health,t.keywords],[f.token.name,f.token.attack,f.token.health,f.token.keywords||[]],tag+' token as printed');
      break;
    }
    case 'fortify': assert.equal(a[0].units['201'].armour,n,tag+' gives Armoured '+n);if(self)assert.ok(a[0].units[self].armour>=n,tag+' itself');break;
    case 'armour': assert.equal(a[0].units['201'].armour,n,tag+' gives Armoured '+n);break;
    case 'reveal': assert.deepEqual([b[1].units['103'].stalk,a[1].units['103'].stalk],[true,false],tag+' reveals');break;
    case 'rally': assert.equal(a[0].units['201'].atk-b[0].units['201'].atk,f.attack,tag+' rallies +'+f.attack);break;
    case 'buff': assert.equal(a[0].units['201'].atk-b[0].units['201'].atk,f.attack,tag+' buffs +'+f.attack);break;
    case 'grow': assert.equal(a[0].units[self].atk-b[0].units[self].atk,n,tag+' grows +'+n);break;
    case 'stalk': assert.deepEqual([b[0].units['201'].stalk,a[0].units['201'].stalk],[false,true],tag+' hides');break;
    case 'damage': assert.equal(hpLoss(b,a,1,'101'),n,tag+' deals '+n);break;
    case 'destroy': assert.equal(a[1].units['101'],undefined,tag+' destroys');assert.equal(a[1].discard-b[1].discard,1,tag+' to the Mulch');break;
    case 'bounce': assert.equal(a[1].units['101'],undefined,tag+' returns');assert.equal(a[1].hand-b[1].hand,1,tag+' to its owner’s hand');break;
    case 'raise': assert.deepEqual([a[0].hand-b[0].hand,a[0].discard-b[0].discard],[0,0],tag+' swaps the Rite for the monster');assert.ok(r.d.s.players[0].hand.includes(FRIEND),tag+' returns the monster from the Mulch');break;
    default: assert.fail('no check for '+tag);
  }
  // Relics spend 1 durability each time the ability does something.
  if(k==='Relic')assert.equal(r.relicSpent,1,tag+' spends 1 durability');
  // Targeted spells offer exactly the targets their text allows.
  if(k==='Rite'||k==='Nightmare'){
    const {d,p}=table(c);p.hand=[c];if(f.do==='raise')p.discard=[FRIEND,all.find(x=>x.type==='Rite')];
    const t=d.options(0).map(o=>o.side+':'+o.target).sort();
    const expect={
      damage:['1:0','1:1','1:3',...(f.hero?['1:-1']:[])],
      destroy:['1:0','1:1',...(f.maxCost>=9?['1:3']:[])],
      bounce:['1:0','1:1',...(f.maxCost>=9?['1:3']:[])],
      buff:['0:4'],armour:['0:4'],stalk:['0:4'],mend:['0:4'],raise:['null:0']
    }[f.do];
    if(expect)assert.deepEqual(t,expect.sort(),tag+' targets: '+t);
  }
}

// Count what was checked, by trigger and kind.
console.log('Card conformance: '+withEffect.length+' abilities checked ('+[...seen].map(([k,v])=>k+' '+v).join(', ')+')');
