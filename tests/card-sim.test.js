import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {domains,validateDeck} from '../engine.js';
import {fullCatalog,randomDeck,cardDuel,wilson,simulateCards,outliers,cardReport,parseCardArgs} from '../tools/card-sim.mjs';
import {lcg} from '../tools/balance-sim.mjs';
import {completeDeck} from '../deck-tools.js';

const cards=fullCatalog();
assert.equal(cards.length,600,'card sim covers the whole catalog');

// Random decks are legal and reproducible for every domain.
for(const d of domains){
 const a=randomDeck(cards,d,lcg(7)),b=randomDeck(cards,d,lcg(7));
 assert.deepEqual(a,b);
 assert.doesNotThrow(()=>validateDeck(cards,d,a));
}

// A card that draws on summon keeps the hand the same size, but it was still
// played: the sim must count it from the engine's play counter.
const wisp=cards.find(c=>c.id==='BD-076');
assert.equal(wisp.effect?.do,'draw');
const deck=completeDeck(cards,'Gravebloom',Array(wisp.maxCopies).fill('BD-076'),{random:lcg(3)});
let sawWisp=false;
for(let seed=1;seed<=20&&!sawWisp;seed++){
 const r=cardDuel(cards,{domain:'Gravebloom',deck},{domain:'Umbral',deck:randomDeck(cards,'Umbral',lcg(seed))},seed);
 sawWisp=r.played[0].includes('BD-076');
}
assert.ok(sawWisp,'Paperboy Wisp counts as played even though it refills the hand');

// Same seed, same duel.
const sides=[{domain:'Bloodmoon',deck:randomDeck(cards,'Bloodmoon',lcg(1))},{domain:'Abyssal',deck:randomDeck(cards,'Abyssal',lcg(2))}];
assert.deepEqual(cardDuel(cards,...sides,9),cardDuel(cards,...sides,9));
const r=cardDuel(cards,...sides,9);
assert.ok([0,1,'draw',null].includes(r.winner));
// Played cards come from that seat's own deck.
for(const seat of [0,1])for(const id of r.played[seat])assert.ok(sides[seat].deck.includes(id),id);

// Wilson interval sanity.
assert.deepEqual(wilson(0,0),[0,1]);
const [lo,hi]=wilson(50,100);assert.ok(lo<.5&&hi>.5&&Math.abs(lo+hi-1)<1e-9);
const [lo2,hi2]=wilson(500,1000);assert.ok(hi2-lo2<hi-lo,'more games, tighter interval');

// A small run is deterministic and its bookkeeping adds up.
const a=simulateCards(cards,30,4),b=simulateCards(cards,30,4);
assert.deepEqual(a,b);
assert.equal(a.decided+a.draws+a.unfinished,a.games);
for(const row of a.rows){
 assert.ok(row.deckWins<=row.decks&&row.playedWins<=row.played&&row.played<=row.decks,row.id);
 assert.equal(Object.values(row.byDomain).reduce((x,y)=>x+y,0),row.decks,row.id);
}
const decided=domains.reduce((n,d)=>n+a.domains[d].wins,0);
assert.equal(decided,a.decided,'each decided duel credits exactly one winning deck');
assert.ok(cardReport(a).includes('Strong outliers'));

// Outliers are judged against the domains that actually ran the card.
const fake={domains:{Gravebloom:{games:1000,wins:400},Bloodmoon:{games:1000,wins:600}},rows:[
 {id:'X-1',name:'Hot',domain:'Gravebloom',decks:1000,deckRate:.5,interval:wilson(500,1000),byDomain:{Gravebloom:1000}},
 {id:'X-2',name:'Plain',domain:'Moonless',decks:1000,deckRate:.5,interval:wilson(500,1000),byDomain:{Gravebloom:500,Bloodmoon:500}},
 {id:'X-3',name:'Cold',domain:'Bloodmoon',decks:1000,deckRate:.5,interval:wilson(500,1000),byDomain:{Bloodmoon:1000}},
 {id:'X-4',name:'Rare',domain:'Bloodmoon',decks:20,deckRate:0,interval:wilson(0,20),byDomain:{Bloodmoon:20}}]};
const o=outliers(fake);
assert.deepEqual(o.hot.map(c=>c.id),['X-1']);
assert.deepEqual(o.cold.map(c=>c.id),['X-3']);

// Bad CLI input is refused.
assert.deepEqual(parseCardArgs([]),{games:3000,seed:1,json:false});
assert.deepEqual(parseCardArgs(['10','2','--json']),{games:10,seed:2,json:true});
for(const bad of [['abc'],['0'],['1.5'],['10','0'],['1','2','3']])assert.throws(()=>parseCardArgs(bad),RangeError,JSON.stringify(bad));
const cli=spawnSync(process.execPath,[fileURLToPath(new URL('../tools/card-sim.mjs',import.meta.url)),'-3']);
assert.equal(cli.status,2);
console.log('Card self-play sim: legal random decks, played-card tracking, deterministic bookkeeping and outlier rules passed');
