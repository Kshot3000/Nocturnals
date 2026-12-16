import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

// Card text conformance for the hand-coded First Night and Awakening cards
// that had no test of their own: on-summon effects, static auras, death
// watchers, end-of-turn effects, Rites and every printed keyword. Each card
// is played through the real engine actions (play, attack, end turn) and
// checked against what its printed text promises. card-text.test.js does
// the same for the data-driven cards of the later waves.
const sets=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'];
const all=sets.flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const byId=id=>{const c=all.find(x=>x.id===id);assert.ok(c,'card '+id);return c;};
// A vanilla 3/3 with no keywords, no text and no elements: a neutral attacker,
// target and draw, so the element wheel never adds damage.
const wraith={...byId('FN-007'),elements:[]};
assert.equal(wraith.text,'');assert.equal(wraith.keywords.length,0);
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
let serial=50000;
const unit=(c,extra={})=>({card:c,id:++serial,hp:c.health,atk:c.attack,armour:0,ready:false,attacked:false,born:0,...extra});
const tough=(extra={})=>unit(wraith,{hp:20,...extra});

function table(domain='Umbral',foe=null,seed=11){
  const d=game(all,domain,seeded(seed),null,foe);d.start();
  const [p,e]=d.s.players;
  for(const x of [p,e]){x.board.fill(null);x.relics=[];x.hand=[];x.discard=[];x.deck=Array.from({length:10},()=>wraith);x.hp=20;x.moon=9;x.max=9;x.shield=0;}
  return {d,p,e};
}
// Summon from hand through play(), so on-summon text and auras fire.
function summon(d,c,pick=o=>o.kind==='summon'){
  const p=d.s.players[d.s.active];p.hand.push(c);const i=p.hand.length-1;
  const k=d.options(i).findIndex(pick);assert.ok(k>=0,c.id+' '+c.name+' can be summoned');
  assert.ok(d.play(i,k),c.id+' resolves');
  return p.board.filter(m=>m&&m.card.id===c.id).sort((a,b)=>b.id-a.id)[0];
}
function cast(d,c,pick=()=>true){
  const p=d.s.players[d.s.active];p.hand.push(c);const i=p.hand.length-1;
  const k=d.options(i).findIndex(pick);assert.ok(k>=0,c.id+' '+c.name+' has a legal target');
  assert.ok(d.play(i,k),c.id+' resolves');
}
// Pass a full round: our turn ends, the enemy turn passes, ours begins.
const round=d=>{assert.ok(d.end());assert.ok(d.end());};
const ready=m=>{m.ready=true;m.attacked=false;return m;};

const checked=new Set();
function card(id,fn){fn(byId(id));checked.add(id);}

// ---- On-summon effects -------------------------------------------------
card('FN-004',c=>{ // Dustmoth: When played, look at the top card of your deck.
  const {d,p}=table('Umbral');p.deck.push(byId('FN-001'));
  summon(d,c);
  assert.ok(d.s.log.includes('Dustmoth sees Murkling'),'Dustmoth names the top card');
  assert.equal(p.deck.at(-1).id,'FN-001','looking does not move the card');
  assert.deepEqual(p.seen,{turn:p.turn,cards:['Murkling']},'its controller is shown the card');
  assert.equal(d.s.events.some(e=>JSON.stringify(e).includes('Murkling')),false,'the public event stream stays silent');
  round(d);assert.equal(p.seen,undefined,'the glimpse is cleared when the turn ends');
  // Drawing the glimpsed card the same turn ends the glimpse: the panel must
  // never name a card that is no longer on top.
  const t=table('Umbral');t.p.deck.push(byId('FN-001'));summon(t.d,c);
  assert.deepEqual(t.p.seen.cards,['Murkling']);cast(t.d,byId('FN-013'));
  assert.ok(t.p.hand.some(x=>x.id==='FN-001'),'Borrowed Shadow drew it');
  assert.equal(t.p.seen,undefined,'the glimpse does not outlive its card');
});
card('FN-008',c=>{ // Mirror Imp: flavour only, no rules effect.
  const {d,e}=table('Umbral');const foe=e.board[0]=unit(byId('FN-017'));const before={...foe};
  const imp=summon(d,c);
  assert.ok(d.s.log.includes('Mirror Imp echoes: '+foe.card.flavour));
  assert.equal(foe.hp,before.hp);assert.equal(foe.atk,before.atk);
  assert.equal(imp.atk,c.attack);assert.equal(imp.hp,c.health);
});
card('FN-010',c=>{ // Lantern Thief: Enemy monsters lose Stalk.
  const {d,e}=table('Umbral','Umbral');const hidden=e.board[0]=unit(byId('FN-001'),{stalk:true});
  summon(d,c);assert.equal(hidden.stalk,false,'a hidden enemy is revealed on summon');
  // The aura lasts while the Thief stands: Stalk the enemy gains later is lost too.
  assert.ok(d.end());
  const later=summon(d,byId('FN-001'));assert.equal(later.stalk,false,'an enemy Stalk monster enters revealed');
  const k=d.riteOptions().findIndex(o=>o.side===0);assert.ok(k>=0);assert.ok(d.rite(k));
  assert.equal(e.board.some(m=>m?.stalk),false,'Veil of Silence cannot hide an enemy while the Thief stands');
});
card('FN-054',c=>{ // The Pressure King: opponent draws one fewer card on their next turn.
  const {d,e}=table('Abyssal');summon(d,c);const hand=e.hand.length;
  assert.ok(d.end());assert.equal(e.hand.length,hand,'the enemy skips its next draw');
  assert.ok(d.end());assert.ok(d.end());assert.equal(e.hand.length,hand+1,'and draws again the turn after');
});
card('FN-068',c=>{ // Illfeather: When played, deal 1 damage to a random enemy monster.
  const {d,e}=table('Stormhowl');const foe=e.board[0]=tough();
  summon(d,c);assert.equal(foe.hp,19);assert.equal(e.hp,20,'never the Nightcaller');
});
card('FN-070',c=>{ // The Ninth Thunder: 2 damage to all enemy monsters with cost 3 or less.
  const {d,p,e}=table('Stormhowl');
  const cheap=e.board[0]=unit(byId('FN-069')),hidden=e.board[1]=unit(byId('FN-001'),{stalk:true,hp:5}),big=e.board[2]=unit(byId('FN-042'));
  const mine=p.board[0]=unit(byId('FN-068'));
  summon(d,c);
  assert.equal(cheap.hp,2,'cost 3 enemy takes 2');assert.equal(hidden.hp,3,'hidden enemies are hit too: no target is chosen');
  assert.equal(big.hp,6,'cost 5 enemy untouched');assert.equal(mine.hp,1,'friendly monsters untouched');
});

// Online, only Dustmoth's controller is told the top card.
{
  const rooms=new MatchRooms(all);
  const a=rooms.create({domain:'Umbral'}),b=rooms.join(a.room,{domain:'Bloodmoon'});
  const state=x=>rooms.state(x.room,x.token);
  const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
  act(a,'start',{mulligan:[]});
  const [me]=rooms.rooms.get(a.room).duel.s.players;
  me.hand=[byId('FN-004')];me.moon=9;me.deck.push(byId('FN-001'));
  act(a,'play',{hand:0,choice:0});
  assert.deepEqual(state(a).seen.cards,['Murkling'],'the controller sees the top card');
  assert.equal(state(b).seen,null,'the opponent does not');
  assert.equal(JSON.stringify(state(b)).includes('Murkling'),false,'nothing in the opponent view names it');
  act(a,'end');assert.equal(state(a).seen,null,'cleared at end of turn');
}

// ---- Static auras --------------------------------------------------------
card('FN-022',c=>{ // Crimson Matriarch: Drain. Your other Blood monsters have Drain.
  const {d,p,e}=table('Bloodmoon');p.hp=10;
  p.board[0]=ready(unit(byId('FN-017')));const queen=p.board[1]=unit(c);
  assert.ok(d.attack(0,-1));assert.equal(p.hp,12,'a Blood ally drains');
  ready(queen);e.board[0]=tough();assert.ok(d.attack(1,0));assert.equal(p.hp,17,'the Matriarch drains herself');
});
card('FN-074',c=>{ // Omen Shepherdess: Your Storm damage is increased by 1.
  const {d,p,e}=table('Stormhowl');p.board[0]=unit(c);const foe=e.board[0]=tough();
  cast(d,byId('FN-075'),o=>o.side===1);assert.equal(foe.hp,17,'First Thunder deals 3');
  summon(d,byId('FN-068'));assert.equal(foe.hp,15,'Illfeather deals 2');
});
card('FN-083',c=>{ // The Iron Saint: Armoured 2. Guard. Your other monsters have Armoured 1.
  const {d,p,e}=table('Ironcrypt');const ally=p.board[0]=unit(wraith);
  const saint=summon(d,c);assert.equal(saint.armour,2);assert.equal(ally.armour,1,'an ally already on the board');
  const late=summon(d,wraith);assert.equal(late.armour,1,'an ally summoned later');
  assert.ok(d.end());e.board[0]=ready(tough({atk:3}));
  assert.deepEqual(d.targets(0),[p.board.indexOf(saint)],'the Saint guards');
  assert.ok(d.attack(0,p.board.indexOf(saint)));assert.equal(saint.hp,9,'Armoured 2 prevents 2 of 3');
});

// ---- Turn-start and end-of-turn effects ----------------------------------
card('FN-006',c=>{ // Mother Eclipse: At the start of your turn, give a friendly monster Stalk.
  const {d,p,e}=table('Umbral');const ally=p.board[1]=unit(wraith);p.board[0]=unit(c);
  round(d);assert.equal(ally.stalk,true,'an ally is hidden at turn start');
  assert.ok(d.end());e.board[0]=ready(tough());
  assert.equal(d.targets(0).includes(1),false,'the hidden ally cannot be attacked');
});
card('FN-057',c=>{ // Tidemourner: end of your turn, both players mill one.
  const {d,p,e}=table('Abyssal');p.board[0]=unit(c);const [pd,ed]=[p.deck.length,e.deck.length];
  assert.ok(d.end());assert.equal(p.discard.length,1);assert.equal(p.deck.length,pd-1);
  assert.equal(e.discard.length,1);assert.equal(e.deck.length,ed-2,'enemy milled one, then drew one');
});

// ---- Death watchers -------------------------------------------------------
card('FN-036',c=>{ // Rotling: Last Scream: gain 1 Health.
  const {d,p,e}=table('Gravebloom');p.board[0]=ready(unit(c));e.board[0]=tough();
  assert.ok(d.attack(0,0));assert.equal(p.board[0],null);assert.equal(p.hp,21);
});
card('FN-040',c=>{ // Widow's Gardener: When a friendly monster dies, draw a card.
  const {d,p,e}=table('Gravebloom');p.board[0]=unit(c);p.board[1]=ready(unit(wraith));e.board[0]=tough();
  const hand=p.hand.length;assert.ok(d.attack(1,0));assert.equal(p.board[1],null);assert.equal(p.hand.length,hand+1);
  e.board[1]=unit(wraith,{hp:1});p.board[2]=ready(tough());assert.ok(d.attack(2,1));assert.equal(p.hand.length,hand+1,'an enemy death draws nothing');
});
card('FN-069',c=>{ // Carrion Prophet: When an enemy monster dies, draw a card.
  const {d,p,e}=table('Stormhowl');p.board[0]=unit(c);p.board[1]=ready(unit(byId('FN-042')));e.board[0]=unit(wraith);
  const hand=p.hand.length;assert.ok(d.attack(1,0));assert.equal(e.board[0],null);assert.equal(p.hand.length,hand+1);
});
card('FN-037',c=>{ // Corpsebloom: Enemy monsters that attack this lose 1 Attack.
  const {d,p,e}=table('Gravebloom');p.board[0]=unit(c,{hp:10});assert.ok(d.end());
  const foe=e.board[0]=ready(unit(wraith));assert.ok(d.attack(0,0));assert.equal(foe.atk,2);
  round(d);assert.equal(foe.atk,2,'the loss lasts');
});

// ---- Storm triggers ---------------------------------------------------------
card('FN-067',c=>{ // The Storm Shepherd: When you play a Storm card, deal 1 damage to a random enemy.
  const {d,p,e}=table('Stormhowl');p.board[0]=unit(c);const foe=e.board[0]=tough();
  cast(d,byId('FN-075'),o=>o.side===1);assert.equal(foe.hp,17,'First Thunder 2 + Shepherd 1');
  summon(d,wraith);assert.equal(foe.hp,17,'a non-Storm card does not trigger it');
});

// ---- Rites -------------------------------------------------------------------
card('FN-011',c=>{ // Behind You: Give a friendly monster Stalk until your next turn.
  const {d,p,e}=table('Umbral');const ally=p.board[0]=unit(wraith);e.board[0]=unit(wraith);
  p.hand.push(c);assert.equal(d.options(p.hand.length-1).some(o=>o.side===1),false,'friendly only');p.hand.pop();
  cast(d,c);assert.equal(ally.stalk,true);
  assert.ok(d.end());assert.equal(ally.stalk,true,'hidden through the enemy turn');
  assert.ok(d.end());assert.equal(ally.stalk,false,'ends on your next turn');
});
card('FN-012',c=>{ // Lights Out: Destroy a monster with Attack 2 or less.
  const {d,p,e}=table('Umbral');const small=e.board[0]=unit(byId('FN-017')),big=e.board[1]=unit(wraith);
  p.hand.push(c);const opts=d.options(p.hand.length-1);p.hand.pop();
  assert.deepEqual(opts.map(o=>o.target),[0],'only Attack 2 or less');
  cast(d,c);assert.equal(e.board[0],null);assert.equal(big.hp,3);
  assert.ok(small.hp<=0);
});
card('FN-044',c=>{ // What Grows in Dark: Return a monster from your Mulch to your hand.
  const {d,p}=table('Gravebloom');p.discard=[byId('FN-075'),byId('FN-042')];
  p.hand.push(c);assert.equal(d.options(p.hand.length-1).length,1,'monsters only');p.hand.pop();
  cast(d,c);assert.ok(p.hand.some(x=>x.id==='FN-042'));assert.equal(p.discard.some(x=>x.id==='FN-042'),false);
});
card('FN-045',c=>{ // Second Spring: Summon a Spawn from your Mulch.
  const {d,p}=table('Gravebloom');p.discard=[byId('FN-042'),byId('FN-036')];
  p.hand.push(c);assert.equal(d.options(p.hand.length-1).length,1,'Spawn only');p.hand.pop();
  cast(d,c);assert.ok(p.board.some(m=>m?.card.id==='FN-036'));assert.equal(p.discard.some(x=>x.id==='FN-036'),false);
  p.board.fill(null);for(let i=0;i<5;i++)p.board[i]=unit(wraith);p.discard.push(byId('FN-036'));
  p.hand.push(c);assert.equal(d.options(p.hand.length-1).length,0,'needs an open slot');p.hand.pop();
});
card('FN-059',c=>{ // Drag Under: Return a monster to its owner's hand.
  const {d,p,e}=table('Abyssal');e.board[0]=unit(wraith);e.board[1]=unit(byId('FN-001'),{stalk:true});
  p.hand.push(c);assert.deepEqual(d.options(p.hand.length-1).map(o=>o.target),[0],'hidden enemies cannot be chosen');p.hand.pop();
  cast(d,c);assert.equal(e.board[0],null);assert.ok(e.hand.some(x=>x.id==='FN-007'),'back to its owner');
  assert.equal(p.hand.some(x=>x.id==='FN-007'),false);
});
card('FN-075',c=>{ // First Thunder: Deal 2 damage to a monster.
  const {d,e}=table('Stormhowl');const foe=e.board[0]=tough();cast(d,c);assert.equal(foe.hp,18);assert.equal(e.hp,20);
});
card('FN-076',c=>{ // Conductive: 1 damage to a monster and 1 to its controller.
  const {d,p,e}=table('Stormhowl');const foe=e.board[0]=tough(),ally=p.board[0]=tough();
  cast(d,c,o=>o.side===1);assert.equal(foe.hp,19);assert.equal(e.hp,19);
  cast(d,c,o=>o.side===0);assert.equal(ally.hp,19);assert.equal(p.hp,19,'a friendly target hurts its own controller');
});
card('FN-091',c=>{ // Seal the Tomb: Give a monster Armoured 2 until your next turn.
  const {d,p,e}=table('Ironcrypt');const ally=p.board[0]=tough();cast(d,c);assert.equal(ally.armour,2);
  assert.ok(d.end());e.board[0]=ready(unit(wraith));assert.ok(d.attack(0,0));assert.equal(ally.hp,19,'2 of 3 prevented');
  assert.ok(d.end());assert.equal(ally.armour,0,'gone on your next turn');
});

// ---- Moonless and the rest: no rules test anywhere before this file ----------
// These names appeared in card-art.test.js, which is an art list, not a rules
// test, so the coverage guard below no longer counts it.
card('FN-072',c=>{ // Rain Drummer: end of your turn, 1 damage to a random enemy monster.
  const {d,p,e}=table('Stormhowl');p.board[0]=unit(c);const foe=e.board[0]=tough();
  assert.ok(d.end());assert.equal(foe.hp,19);assert.equal(e.hp,20,'never the Nightcaller');
});
card('FN-098',c=>{ // Nameless Guest: When played, both players draw a card.
  const {d,p,e}=table('Umbral');summon(d,c);
  assert.equal(p.hand.length,1);assert.equal(e.hand.length,1);
});
card('FN-102',c=>{ // Seventh Child: Your Moonrites cost 1 less.
  const {d,p}=table('Umbral');const before=d.riteCost();p.board[0]=unit(c);
  assert.equal(d.riteCost(),Math.max(0,before-1));
});
card('FN-103',c=>{ // Blank Page Imp: When played, discard a card, then draw a card.
  const {d,p}=table('Umbral');p.hand.push(byId('FN-001'));const deck=p.deck.length;summon(d,c);
  assert.deepEqual(p.discard.map(x=>x.id),['FN-001']);assert.equal(p.hand.length,1);assert.equal(p.deck.length,deck-1);
});
card('FN-104',c=>{ // Cold Spot: Guard (0 Attack, so the keyword helper cannot swing it).
  const {d,p,e}=table('Umbral');const m=summon(d,c),slot=p.board.indexOf(m);p.board[(slot+1)%5]=unit(wraith);
  assert.ok(d.end());e.board[0]=ready(tough());assert.deepEqual(d.targets(0),[slot],'must be attacked first');
});
card('FN-108',c=>{ // Janitor of the Dark: Guard. End of your turn, restore 1 to all friendly monsters.
  const {d,p,e}=table('Umbral');const janitor=p.board[0]=unit(c,{hp:5}),hurt=p.board[1]=unit(wraith,{hp:2}),full=p.board[2]=unit(wraith),foe=e.board[0]=unit(wraith,{hp:2});
  assert.ok(d.end());assert.equal(janitor.hp,6,'itself included');assert.equal(hurt.hp,3);
  assert.equal(full.hp,full.card.health,'never past printed Health');assert.equal(foe.hp,2,'enemies untouched');
});
card('FN-109',c=>{ // Salt Line: Prevent all damage to your Nightcaller this turn.
  const {d,p}=table('Umbral');cast(d,c);cast(d,byId('FN-013'));
  assert.equal(p.hp,20,'Borrowed Shadow\'s self-damage is prevented');assert.equal(p.hand.length,1,'its draw still happens');
});
card('FN-110',c=>{ // Knock Twice: Draw 2 cards, then discard 1.
  const {d,p}=table('Umbral');const deck=p.deck.length;cast(d,c);
  assert.equal(p.deck.length,deck-2);assert.equal(p.hand.length,1);assert.equal(p.discard.length,2,'the discarded card plus the Rite itself');
});
card('FN-111',c=>{ // Leave a Light On: 1 damage to a monster, or restore 2 to your Nightcaller.
  const {d,p,e}=table('Umbral');const foe=e.board[0]=tough();cast(d,c,o=>o.side===1);assert.equal(foe.hp,19);
  cast(d,c,o=>o.side===null);assert.equal(p.hp,22);
});
card('FN-113',c=>{ // Borrowed Time: Gain 2 Moonlight this turn only. At end of turn, take 2 damage.
  const {d,p}=table('Umbral');cast(d,c);assert.equal(p.moon,9-c.cost+2);
  assert.ok(d.end());assert.equal(p.hp,18);
});
card('FN-114',c=>{ // Small Hours: Both players draw a card.
  const {d,p,e}=table('Umbral');cast(d,c);assert.equal(p.hand.length,1);assert.equal(e.hand.length,1);
});
card('FN-115',c=>{ // Rule of Three: only as the third card played this turn, draw 3.
  const {d,p}=table('Umbral');p.hand.push(c);assert.equal(d.options(0).length,0,'not first');p.hand.pop();
  summon(d,wraith);cast(d,byId('FN-114'));p.hand.length=0;cast(d,c);assert.equal(p.hand.length,3);
});

// ---- Keyword-only monsters: every printed keyword behaves --------------------
function keywords(c){
  const {d,p,e}=table(c.domain==='Moonless'?'Umbral':c.domain);
  const kw=c.keywords,armoured=Number(kw.find(k=>k.startsWith('Armoured '))?.split(' ')[1]||0),tag=c.id+' '+c.name;
  const m=summon(d,c),slot=p.board.indexOf(m);p.board[(slot+1)%5]=unit(wraith);
  assert.equal(m.ready,kw.includes('Frenzy'),tag+' Frenzy: can attack the turn it is played');
  assert.equal(m.stalk,kw.includes('Stalk'),tag+' Stalk on entry');
  assert.equal(m.armour,armoured,tag+' Armoured '+armoured);
  // Enemy turn: an attacker with 4 Attack looks for targets.
  assert.ok(d.end());e.board[0]=ready(tough({atk:4}));
  if(kw.includes('Stalk'))assert.equal(d.targets(0).includes(slot),false,tag+' Stalk: cannot be attacked');
  else{
    if(kw.includes('Guard'))assert.deepEqual(d.targets(0),[slot],tag+' Guard: must be attacked first');
    m.hp=20;assert.ok(d.attack(0,slot));assert.equal(20-m.hp,4-armoured,tag+' Armoured '+armoured+' prevents the first '+armoured+' damage');
  }
  // Our turn: attack the enemy Nightcaller.
  assert.ok(d.end());e.board.fill(null);const hp=p.hp,dealt=d.attackValue(0,slot);
  assert.ok(d.attack(slot,-1),tag+' attacks');
  assert.equal(p.hp,kw.includes('Drain')?Math.min(30,hp+dealt):hp,tag+' Drain heals by the damage dealt');
  assert.equal(m.stalk,false,tag+' Stalk ends when it attacks');
}
for(const id of ['FN-009','FN-101','FN-021','FN-023','FN-042','FN-056','FN-066','FN-073','FN-082','FN-085','FN-088','AW-025','AW-026','AW-027','AW-029','AW-030','AW-031','AW-032','AW-033','AW-034','AW-035','AW-036'])card(id,keywords);

// Every First Night and Awakening card with rules text is now covered here or by its own test.
// card-art.test.js is excluded: naming a card in an art list is not a rules test.
const tests=(await import('node:fs')).readdirSync(new URL('.',import.meta.url)).filter(f=>f.endsWith('.test.js')&&f!=='first-night-text.test.js'&&f!=='card-art.test.js').map(f=>readFileSync(new URL(f,import.meta.url),'utf8')).join('\n');
const missing=all.filter(c=>(c.set==='First Night'||c.set==='Awakening')&&c.text&&!checked.has(c.id)&&!tests.includes(c.id)&&!tests.includes(c.name));
assert.deepEqual(missing.map(c=>c.id),[],'First Night and Awakening cards with text but no test');
console.log('First Night text: '+checked.size+' hand-coded cards behave as printed');
