import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

// SPEC-1 conformance, second half: the §6 keywords not covered by
// core-rules.test.js (Drain, Armoured X, Last Scream timing), the §6
// Evolution rules (Ascend timing and price, kept damage and readiness, the
// Dreadform gate and the Offering) and the §7 card types (Rites are
// discarded, Relics hold at most 2 with durability 3, locked Relics do nothing,
// a Nightmare is once per game). The test cards are vanilla copies of printed
// cards with only the rule under test added, so no card text interferes.
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>load(set+'.json'));
const card=id=>cards.find(c=>c.id===id);
const plain=card('FN-099'),cat=card('FN-097'),zap=card('FN-075'),bleeds=card('FN-032'),vault=card('FN-047'),candle=card('FN-118'),bell=card('FN-030');
assert.deepEqual([plain.keywords,plain.text,cat.keywords,cat.text],[[],'',[],''],'test monsters are vanilla');
const leech={...plain,id:'TEST-DRAIN',keywords:['Drain']},plated={...cat,id:'TEST-ARMOUR',keywords:['Armoured 2']};
// One evolution line, Spawn → Stalker → Dreadform, priced 1 / 3 / 6.
const spawn={...cat,id:'TEST-SPAWN',line:'Test Line',form:'Spawn',cost:1,attack:1,health:2};
const stalker={...plain,id:'TEST-STALKER',line:'Test Line',form:'Stalker',cost:3,attack:3,health:4};
const dread={...plain,id:'TEST-DREAD',line:'Test Line',form:'Dreadform',cost:6,attack:6,health:7};
const other={...spawn,id:'TEST-OTHER',line:'Other Line'};
const fresh=(domain='Ironcrypt',foe='Abyssal')=>game(cards,domain,()=>.5,null,foe);
let serial=5000;
const unit=(c,extra={})=>({card:c,id:serial++,hp:c.health,atk:c.attack,ready:true,attacked:false,born:0,stalk:c.keywords.includes('Stalk'),token:false,armour:Number(c.keywords.find(k=>k.startsWith('Armoured '))?.split(' ')[1]||0),...extra});
// Start a duel and pass to a later own turn of the first player without the Moon phase mattering.
const atTurn=(n,domain,foe)=>{const d=fresh(domain,foe);d.start();for(let i=1;i<n;i++){d.end();d.end();}assert.equal(d.s.players[0].turn,n);return d;};
const ascends=(d,i)=>d.options(i).filter(o=>o.kind==='ascend');
const fullMoon=d=>d.s.moonPhase.name==='Full Moon'?1:0;

// §6 Drain: damage this monster deals heals your Nightcaller by the same amount, on attack and on the strike back.
{const d=atTurn(2);const [a,b]=d.s.players;a.hp=20;a.board[0]=unit(leech);
 assert.ok(d.attack(0,-1));assert.equal(b.hp,30-leech.attack);assert.equal(a.hp,20+leech.attack,'heals by the damage dealt to the Nightcaller');}
{const d=atTurn(2);const [a,b]=d.s.players;a.hp=20;a.board[0]=unit(leech);b.board[0]=unit(cat);
 assert.ok(d.attack(0,0));assert.equal(a.hp,20+leech.attack,'heals by the damage dealt to a monster');}
{const d=atTurn(2);const [a,b]=d.s.players;b.hp=20;a.board[0]=unit(cat);b.board[0]=unit(leech);
 assert.ok(d.attack(0,0));assert.equal(b.hp,20+leech.attack,'the defender heals from its strike back');}
{const d=atTurn(2);const [a]=d.s.players;a.hp=29;a.board[0]=unit(leech);
 assert.ok(d.attack(0,-1));assert.equal(a.hp,30,'healing stops at 30 Health');}
{const d=atTurn(2);const [a,b]=d.s.players;a.hp=20;a.board[0]=unit({...leech,attack:0},{atk:0});b.board[0]=unit(cat);
 assert.deepEqual(d.targets(0),[],'a 0-attack monster has nothing to drain with');assert.equal(a.hp,20);}

// §6 Armoured X: the first X damage this monster takes each turn is prevented.
{const d=atTurn(2);const [a,b]=d.s.players;b.board[0]=unit(plated);a.board[0]=unit(plain);a.board[1]=unit(plain);
 assert.ok(d.attack(0,0));assert.equal(b.board[0].hp,plated.health,'2 damage fully prevented');
 assert.ok(d.attack(1,0));assert.equal(b.board[0]?.hp??0,plated.health-plain.attack,'the shield is spent for this turn');
 b.board[0]=unit(plated,{hp:5,armour:2});a.board[2]=unit({...plain,attack:3},{atk:3});
 assert.ok(d.attack(2,0));assert.equal(b.board[0].hp,4,'only the first 2 of 3 damage are prevented');
 d.end();assert.equal(b.board[0].armour,2,'the shield returns on the next turn');}
{const d=atTurn(2,'Stormhowl');const [a,b]=d.s.players;b.board[0]=unit(plated,{hp:9});a.hand=[zap];a.moon=9;
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.side===1&&o.target===0)));assert.equal(b.board[0].hp,9,'Armoured also prevents Rite damage');}

// §5/§6 Last Scream: a dying monster leaves the frontline and goes to the Mulch at once.
{const d=atTurn(2);const [a,b]=d.s.players;a.board[0]=unit(plain);b.board[3]=unit(cat);
 assert.ok(d.attack(0,3));assert.equal(b.board[3],null);assert.equal(b.discard.at(-1).id,cat.id,'the dead card is in its owner\'s Mulch');}

// §6 Ascend: only onto a monster that has survived a full turn, from hand, paying the difference in cost.
{const d=atTurn(2);const [a]=d.s.players;a.hand=[spawn,stalker];a.moon=9;
 assert.ok(d.play(0));assert.equal(a.board[0].card.id,spawn.id);
 assert.deepEqual(ascends(d,0),[],'not on the turn it was played');
 d.end();d.end();a.moon=9;
 const [o]=ascends(d,0);assert.ok(o,'ascend offered after a full turn');assert.equal(o.slot,0);
 assert.equal(o.cost,Math.max(1,stalker.cost-spawn.cost-fullMoon(d)),'pays only the difference');
 const id=a.board[0].id;assert.ok(d.play(0,d.options(0).findIndex(x=>x.kind==='ascend')));
 assert.equal(a.board[0].card.id,stalker.id);assert.equal(a.board[0].id,id,'the same unit stays on the frontline');assert.equal(a.moon,9-o.cost);
 assert.deepEqual(a.discard.map(c=>c.id),[spawn.id]);}
// Gravepup would put itself back on deck if the replacement were a death.
{const d=atTurn(3,'Gravebloom'),[a]=d.s.players;
 a.board[0]=unit(card('FN-033'));a.hand=[card('FN-034')];a.moon=9;
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='ascend')));
 assert.deepEqual(a.discard.map(c=>c.id),['FN-033'],'no Last Scream on Ascend');
 a.board[0].hp=0;d.end();
 assert.deepEqual(a.discard.map(c=>c.id),['FN-033','FN-034'],'only the current form dies');}
{const d=atTurn(3,'Gravebloom'),[a]=d.s.players;
 a.board[0]=unit(card('FN-036'),{token:true});a.hand=[card('FN-037')];a.moon=9;
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='ascend')));
 assert.equal(a.discard.length,0);assert.equal(a.board[0].token,false);
 a.board[0].hp=0;d.end();
 assert.deepEqual(a.discard.map(c=>c.id),['FN-037'],'the real form survives its token base');}
{const d=atTurn(3);const [a]=d.s.players;a.board[0]=unit(spawn,{born:1});a.board[1]=unit(other,{born:1});a.hand=[dread,stalker];a.moon=9;
 assert.deepEqual(ascends(d,0),[],'Spawn cannot skip straight to Dreadform');
 assert.deepEqual(ascends(d,1).map(o=>o.slot),[0],'only onto the same Line');}
{const d=atTurn(3);const [a]=d.s.players;a.board[0]=unit(spawn,{born:1});a.hand=[stalker];
 const cost=Math.max(1,stalker.cost-spawn.cost-fullMoon(d));a.moon=cost-1;assert.deepEqual(ascends(d,0),[],'needs the Moonlight for the difference');
 a.moon=cost;assert.equal(ascends(d,0).length,1);}

// §6 The evolved monster keeps damage already taken and stays ready if the previous form was ready.
{const d=atTurn(3);const [a]=d.s.players;a.board[0]=unit(spawn,{born:1,hp:1});a.hand=[stalker];a.moon=9;
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='ascend')));
 assert.equal(a.board[0].hp,stalker.health-1,'1 damage carried over');assert.equal(a.board[0].ready,true,'still ready');
 assert.ok(d.targets(0).includes(-1),'it may attack this turn');}
{const d=atTurn(3);const [a]=d.s.players;a.board[0]=unit(spawn,{born:1,attacked:true,ready:false});a.hand=[stalker];a.moon=9;
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='ascend')));
 assert.equal(a.board[0].ready,false,'an exhausted monster stays exhausted');assert.deepEqual(d.targets(0),[]);}

// §6 Dreadform gate: deep night (turn ≥ 6) or the Offering of another friendly monster.
{const d=atTurn(5);const [a]=d.s.players;a.board[0]=unit(stalker,{born:1});a.hand=[dread];a.moon=9;
 assert.deepEqual(ascends(d,0),[],'before deep night with nothing to offer');
 a.board[3]=unit(cat);const opts=ascends(d,0);
 assert.deepEqual(opts.map(o=>o.offering),[3],'the only other friendly monster can be offered');
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='ascend')));
 assert.equal(a.board[0].card.id,dread.id);assert.equal(a.board[3],null,'the Offering dies');assert.deepEqual(a.discard.map(c=>c.id),[stalker.id,cat.id]);}
{const d=atTurn(6);const [a]=d.s.players;a.board[0]=unit(stalker,{born:1});a.hand=[dread];a.moon=9;
 const opts=ascends(d,0);assert.equal(opts.length,1,'deep night needs no Offering');assert.equal(opts[0].offering,undefined);}
{const d=atTurn(5);const [a,b]=d.s.players;a.board[0]=unit(stalker,{born:1});b.board[0]=unit(cat);a.hand=[dread];a.moon=9;
 assert.deepEqual(ascends(d,0),[],'an enemy monster is never an Offering');}

// §7 Rite: a one-shot effect, then discarded.
{const d=atTurn(2,'Stormhowl');const [a,b]=d.s.players;b.board[0]=unit(plain,{hp:9});a.hand=[zap];a.moon=9;
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.side===1&&o.target===0)));
 assert.equal(b.board[0].hp,7);assert.equal(a.hand.length,0);assert.equal(a.discard.at(-1).id,zap.id,'the Rite goes to the Mulch');}

// §7 Nightmare: once per game per player.
{const d=atTurn(5,'Bloodmoon');const [a,b]=d.s.players;a.hand=[bleeds,{...bleeds}];a.moon=9;b.board[0]=unit(plain,{hp:9});
 assert.ok(d.options(0).length);assert.ok(d.play(0));assert.equal(b.board[0].hp,6);assert.equal(a.discard.at(-1).id,bleeds.id);
 assert.deepEqual(d.options(0),[],'a second Nightmare cannot be cast the same turn');
 d.end();d.end();a.moon=9;assert.deepEqual(d.options(0),[],'nor on any later turn');assert.equal(d.play(0),false);}
{const d=atTurn(5,'Bloodmoon','Bloodmoon');const [a,b]=d.s.players;a.hand=[bleeds];a.moon=9;assert.ok(d.play(0));
 d.end();b.hand=[bleeds];b.moon=9;assert.ok(d.options(0).length,'the limit is per player');}

// §7 Relics: at most 2 in play, durability 3, a recurring effect spends 1, destroyed at 0.
{const d=atTurn(3,'Gravebloom');const [a]=d.s.players;a.hand=[vault,{...candle},{...bell}];a.moon=9;
 assert.ok(d.play(0));assert.ok(d.play(0));assert.equal(a.relics.length,2);
 assert.deepEqual(a.relics.map(r=>r.durability),[3,3],'prototype durability is 3');
 assert.deepEqual(d.options(0),[],'a third Relic cannot be played');assert.equal(d.play(0),false);}
{const d=atTurn(3,'Gravebloom');const [a]=d.s.players;a.hand=[vault];a.moon=9;assert.ok(d.play(0));
 const mulch=()=>a.discard.length;
 for(const left of [2,1]){const before=mulch();d.end();d.end();assert.equal(mulch(),before+1,'Seed Vault mills');assert.equal(a.relics[0].durability,left);}
 const before=mulch();d.end();d.end();assert.equal(a.relics.length,0,'destroyed at 0');assert.equal(mulch(),before+2,'the milled card and the broken Relic both reach the Mulch');
 assert.equal(a.discard.at(-1).id,vault.id);}

// §7 A locked Relic does nothing and spends no durability during the lock.
{const d=atTurn(3,'Gravebloom');const [a]=d.s.players;a.hand=[vault];a.moon=9;assert.ok(d.play(0));
 a.relics[0].locked=2;const deck=a.deck.length;
 d.end();d.end();assert.equal(a.deck.length,deck-1,'only the normal draw');assert.equal(a.relics[0].durability,3,'no durability spent while locked');}

console.log('SPEC-1 evolution and card types passed: Drain, Armoured, Last Scream, Ascend, Dreadform gate, Offering, Rites, Nightmares, Relics');
