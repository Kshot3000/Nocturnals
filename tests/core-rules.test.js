import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,validateDeck,starter,phaseForRound} from '../engine.js';

// SPEC-1 core rules conformance: the base rules every card builds on, checked
// directly against the text of docs/SPEC-1.md §2-§6 (hands, mulligan,
// Moonlight growth and cap, Eclipse Shard, Moonrite, fatigue, summoning dusk,
// Frenzy, Guard, Stalk, the five-slot frontline, deck building and how a duel
// ends). Card-specific behaviour lives in the per-card tests.
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>load(set+'.json'));
const card=id=>cards.find(c=>c.id===id);
const plain=card('FN-099'),cat=card('FN-097'),wraith=card('FN-041'),zap=card('FN-075');
assert.deepEqual([plain.keywords,plain.text,cat.keywords,cat.text],[[],'',[],''],'test monsters are vanilla');
assert.deepEqual(wraith.keywords,['Stalk']);assert.equal(wraith.text,'Stalk.');
const frenzied={...plain,id:'TEST-F',keywords:['Frenzy']},guard={...cat,id:'TEST-G',keywords:['Guard']};
const fresh=(domain='Ironcrypt',foe='Abyssal')=>game(cards,domain,()=>.5,null,foe);
const unit=(c,extra={})=>({card:c,id:1000+Math.floor(Math.random()*1e6),hp:c.health,atk:c.attack,ready:true,attacked:false,born:0,stalk:c.keywords.includes('Stalk'),token:false,armour:0,...extra});
// Pass whole turns without doing anything else.
const pass=(d,n=1)=>{for(let i=0;i<n;i++)assert.ok(d.end());};

// §2 Starting hands: 3 cards first, 4 cards second; the second player holds the Eclipse Shard.
{const d=fresh();const [a,b]=d.s.players;
 assert.equal(d.s.phase,'mulligan');assert.equal(a.hand.length,3);assert.equal(b.hand.length,4);
 assert.equal(a.deck.length,27);assert.equal(b.deck.length,26);
 assert.equal(a.shard,false);assert.equal(b.shard,true);
 assert.deepEqual([a.hp,b.hp],[30,30],'Nightcallers start at 30 Health');
 assert.equal(d.play(0),false,'nothing is played before the duel starts');}

// §2 Mulligan: any number back, the same number drawn, once; the deck keeps its size.
{const d=fresh();const a=d.s.players[0],before=a.hand.map(c=>c.id);
 assert.ok(d.start([0,1,2]));
 assert.equal(a.hand.length,4,'three replaced plus the turn-one draw');assert.equal(a.deck.length,26);
 assert.equal(d.start([0]),false,'only one mulligan');
 assert.equal([...a.hand,...a.deck].length,30,'no card is lost or duplicated');
 assert.ok(before.every(id=>[...a.hand,...a.deck].some(c=>c.id===id)),'returned cards go back into the deck');}
{const d=fresh();d.start();const b=d.s.players[1];
 assert.ok(d.mulligan([0,3]),'the second player replaces off-turn before its first turn');
 assert.equal(b.hand.length,4);assert.equal(b.deck.length,26);
 assert.equal(d.mulligan([1]),false,'only once');}
{const d=fresh();d.start();d.end();assert.equal(d.mulligan([0]),false,'not after its first turn has begun');}

// §3 Moonlight: starts at 1, +1 maximum each own turn, refills fully, caps at 9.
{const d=fresh();d.start();const [a,b]=d.s.players;
 assert.deepEqual([a.max,a.moon],[1,1]);
 d.end();assert.deepEqual([b.max,b.moon],[1,1],'the second player also starts at 1');
 for(let turn=2;turn<=12;turn++){a.moon=0;d.end();assert.equal(a.turn,turn);assert.deepEqual([a.max,a.moon],[Math.min(9,turn),Math.min(9,turn)],'turn '+turn);d.end();}}

// §3 Eclipse Shard: second player only, one use, +1 Moonlight for that turn only.
{const d=fresh();d.start();const [a,b]=d.s.players;
 assert.equal(d.shard(),false,'the first player has no Shard');
 d.end();assert.ok(d.shard());assert.equal(b.moon,2);assert.equal(d.shard(),false,'one use');
 d.end();d.end();assert.deepEqual([b.max,b.moon],[2,2],'the extra Moonlight does not carry over');}

// §2 Moonrite: costs 2 (1 under the New Moon) and is usable once per turn.
{const d=fresh('Stormhowl');d.start();const a=d.s.players[0];
 for(let i=0;i<8;i++)d.end();
 assert.equal(d.s.active,0);a.moon=9;
 const cost=d.riteCost();assert.equal(cost,d.s.moonPhase.name==='New Moon'?1:2);
 assert.ok(d.riteOptions().length,'Moonrite available');
 assert.ok(d.rite(d.riteOptions().findIndex(o=>o.side===1&&o.slot===-1)));assert.equal(a.moon,9-cost);
 assert.equal(d.riteOptions().length,0,'once per turn');}
{let round=1;while(phaseForRound(round).name!=='New Moon')round++;
 const d=fresh();d.start();pass(d,2*round-2);assert.equal(d.s.moonPhase.name,'New Moon');assert.equal(d.riteCost(),1);}

// §2 Fatigue: drawing from an empty deck deals 1, then 2, then 3 damage.
{const d=fresh();d.start();const [a]=d.s.players;a.deck=[];
 const hp=[];for(let i=0;i<3;i++){d.end();d.end();hp.push(a.hp);}
 assert.deepEqual(hp,[29,27,24]);assert.equal(a.fatigue,3);}
{const d=fresh();d.start();const [a]=d.s.players;a.deck=[];a.hp=1;a.fatigue=0;
 d.end();d.end();assert.equal(d.s.phase,'finished');assert.equal(d.s.winner,1,'fatigue can end the duel');}

// §4 Summoning dusk: a played monster waits a turn; Frenzy attacks at once.
{const d=fresh();d.start();const [a]=d.s.players;
 a.hand=[plain,frenzied];a.moon=9;
 assert.ok(d.play(0));assert.equal(a.board[0].ready,false);assert.deepEqual(d.targets(0),[]);
 assert.ok(d.play(0));assert.equal(a.board[1].ready,true);assert.ok(d.targets(1).includes(-1),'Frenzy can hit the Nightcaller now');
 d.end();d.end();assert.ok(d.targets(0).includes(-1),'ready on its next turn');}

// §4 A monster attacks once per turn; an attack trades damage both ways.
{const d=fresh();d.start();const [a,b]=d.s.players;
 a.board[0]=unit(plain);b.board[0]=unit(cat);
 assert.ok(d.attack(0,0));assert.equal(b.board[0],null,'2 damage kills the 1/2');assert.equal(a.board[0].hp,plain.health-cat.attack,'the defender strikes back');
 assert.equal(d.attack(0,-1),false,'no second attack');assert.deepEqual(d.targets(0),[]);}
{const d=fresh();d.start();const [a,b]=d.s.players;a.board[2]=unit(plain);
 assert.ok(d.attack(2,-1));assert.equal(b.hp,30-plain.attack);assert.equal(a.board[2].hp,plain.health,'the Nightcaller does not strike back');}

// §4 Guard on the enemy frontline must be attacked first.
{const d=fresh();d.start();const [a,b]=d.s.players;
 a.board[0]=unit(plain);b.board[1]=unit(guard);b.board[3]=unit(cat);
 assert.deepEqual(d.targets(0),[1]);assert.equal(d.attack(0,-1),false);assert.equal(d.attack(0,3),false);
 assert.ok(d.attack(0,1));assert.equal(b.board[1],null);
 a.board[4]=unit(plain);assert.deepEqual(d.targets(4).sort(),[-1,3].sort(),'free once the Guard falls');}

// §6 Stalk: not targetable by attacks or enemy effects until it attacks.
{const d=fresh('Stormhowl');d.start();const [a,b]=d.s.players;
 a.board[0]=unit(plain);b.board[0]=unit(wraith);
 assert.deepEqual(d.targets(0),[-1],'cannot be attacked');
 a.hand=[zap];a.moon=9;assert.ok(!d.options(0).some(o=>o.side===1&&o.target===0),'cannot be targeted by an enemy Rite');
 d.end();assert.ok(d.attack(0,-1)||d.attack(0,0));assert.equal(b.board[0].stalk,false,'attacking reveals it');
 d.end();assert.ok(d.targets(0).includes(0),'targetable after it attacked');}
{const d=fresh('Umbral');d.start();const [a]=d.s.players;a.hand=[wraith,{...zap,domain:'Umbral'}];a.moon=9;
 assert.ok(d.play(0));assert.equal(a.board[0].stalk,true);
 assert.ok(d.options(0).some(o=>o.side===0&&o.target===0),'its owner may still target it');}

// §5 The frontline has 5 slots; a full board cannot summon.
{const d=fresh();d.start();const [a]=d.s.players;
 for(let i=0;i<5;i++)a.board[i]=unit(cat);a.hand=[plain];a.moon=9;
 assert.ok(!d.options(0).some(o=>o.kind==='summon'),'no summon with a full frontline');assert.equal(d.play(0),false);
 a.board[2]=null;assert.ok(d.play(0));assert.equal(a.board[2].card.id,plain.id,'fills the open slot');}

// §2 Deck building: 30 slots, at most 2 copies, 1 of a Mythic, own Domain plus Moonless.
{const deck=starter(cards,'Ironcrypt').map(c=>c.id);assert.equal(validateDeck(cards,'Ironcrypt',deck).length,deck.length);
 const swap=(i,id)=>deck.map((x,j)=>j===i?id:x);
 assert.throws(()=>validateDeck(cards,'Ironcrypt',deck.slice(1)),/30/,'too few slots');
 assert.throws(()=>validateDeck(cards,'Ironcrypt',[...deck,deck[0]]),/30/,'too many slots');
 const offDomain=cards.find(c=>c.domain==='Umbral'&&c.type==='Monster').id;
 assert.throws(()=>validateDeck(cards,'Ironcrypt',swap(0,offDomain)),/domain/,'Domain lock');
 const moonless=cards.find(c=>c.domain==='Moonless'&&c.type==='Monster'&&c.maxCopies===2&&!deck.includes(c.id)).id;
 assert.equal(validateDeck(cards,'Ironcrypt',swap(0,moonless)).length,deck.length,'Moonless cards are allowed');
 const common=cards.find(c=>c.domain==='Ironcrypt'&&c.type!=='Nightmare'&&c.maxCopies===2).id;
 const three=deck.map((x,j)=>j<3?common:x);assert.throws(()=>validateDeck(cards,'Ironcrypt',three),/copies/,'2-copy limit');
 const mythic=cards.find(c=>c.domain==='Ironcrypt'&&c.rarity==='Mythic'&&c.type==='Monster').id;
 assert.throws(()=>validateDeck(cards,'Ironcrypt',deck.map((x,j)=>j<2?mythic:x)),/copies/,'1 copy of a Mythic');
 assert.ok(cards.every(c=>c.maxCopies===(c.rarity==='Mythic'?1:2)),'every card prints its legal copy count');}

// §2 A duel ends when a Nightcaller reaches 0.
{const d=fresh();d.start();const [a,b]=d.s.players;a.board[0]=unit(plain);b.hp=plain.attack;
 assert.ok(d.attack(0,-1));assert.equal(d.s.phase,'finished');assert.equal(d.s.winner,0);
 assert.equal(d.end(),false,'nothing happens after the end');}
{const d=fresh();d.start();const [,b]=d.s.players;b.deck=[];b.hp=1;
 d.end();assert.equal(d.s.phase,'finished');assert.equal(d.s.winner,0,'the second player falls to fatigue on its own draw');}

console.log('SPEC-1 core rules passed: hands, mulligan, Moonlight, Shard, Moonrite, fatigue, dusk, Frenzy, Guard, Stalk, slots, deck building, ending');
