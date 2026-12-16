import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {domains,starter,validateDeck,supported} from '../engine.js';
import {encodeDeck,decodeDeck} from '../deck-code.js';
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>
 JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const sorted=a=>[...a].sort();

for(const domain of domains){
 const ids=starter(cards,domain).map(c=>c.id);
 const code=encodeDeck(cards,domain,ids);
 assert.match(code,/^NM1-[A-Za-z]+-[A-Z0-9x.]+-[0-9A-F]{4}$/);
 const back=decodeDeck(cards,code);
 assert.equal(back.domain,domain);
 assert.deepEqual(sorted(back.ids),sorted(ids));
 // Order-independent and stable.
 assert.equal(encodeDeck(cards,domain,[...ids].reverse()),code);
 // Tolerant of pasted whitespace, line breaks and lower case.
 assert.deepEqual(sorted(decodeDeck(cards,'  '+code.toLowerCase().replace(/\./g,'.\n')+' ').ids),sorted(ids));
}

// Custom decks with Nightmares (2 slots) round-trip too.
const nightmare=cards.find(c=>c.type==='Nightmare'&&supported(c));
if(nightmare){
 const domain=nightmare.domain==='Moonless'?'Gravebloom':nightmare.domain;
 const base=starter(cards,domain).map(c=>c.id);
 const swap=[...base];
 const drop=swap.findIndex(id=>cards.find(c=>c.id===id).type==='Monster');
 swap.splice(drop,1);swap.splice(swap.findIndex(id=>cards.find(c=>c.id===id).type==='Monster'),1);
 swap.push(nightmare.id);
 validateDeck(cards,domain,swap);
 assert.deepEqual(sorted(decodeDeck(cards,encodeDeck(cards,domain,swap)).ids),sorted(swap));
}

let waves=0;
// New-wave cards (Witching Hour onward) round-trip as well.
for(const domain of domains){
 const extra=cards.find(c=>!/^(FN|AW)-/.test(c.id)&&supported(c)&&c.type==='Monster'&&c.domain===domain&&c.maxCopies>=1);
 if(!extra)continue;
 const deck=starter(cards,domain).map(c=>c.id);
 deck.splice(deck.findIndex(id=>cards.find(c=>c.id===id).type==='Monster'),1,extra.id);
 validateDeck(cards,domain,deck);
 assert.deepEqual(sorted(decodeDeck(cards,encodeDeck(cards,domain,deck)).ids),sorted(deck));
 waves++;
}
assert.ok(waves>0,'expected at least one playable new-wave monster');

// Rejections: wrong prefix, bad checksum, unknown domain, off-domain card, too many copies, incomplete deck.
const ids=starter(cards,'Umbral').map(c=>c.id);
const code=encodeDeck(cards,'Umbral',ids);
assert.throws(()=>decodeDeck(cards,''),/Paste a deck code/);
assert.throws(()=>decodeDeck(cards,code.replace('NM1','NM9')),/Not a Nocturnals deck code/);
assert.throws(()=>decodeDeck(cards,code.slice(0,-1)+(code.endsWith('0')?'1':'0')),/checksum/);
assert.throws(()=>decodeDeck(cards,code.replace('Umbral','Sunlit')),/Unknown patron domain/);
const forge=(domain,entries)=>{const body='NM1-'+domain+'-'+entries.toUpperCase();let h=0x811c9dc5;for(let i=0;i<body.length;i++){h^=body.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return 'NM1-'+domain+'-'+entries+'-'+(h&0xffff).toString(16).padStart(4,'0').toUpperCase();};
// Same body as a valid code but checksummed under another domain is still caught by checksum.
assert.throws(()=>decodeDeck(cards,code.replace('Umbral','Bloodmoon')),/checksum/);
// A correctly checksummed but illegal deck is rejected by the engine's own validator.
const entries=code.split('-')[2];
assert.throws(()=>decodeDeck(cards,forge('Bloodmoon',entries)),/Invalid card for this domain/);
const first=entries.split('.')[0].replace(/x\d+$/,'');
assert.throws(()=>decodeDeck(cards,forge('Umbral',entries.replace(/^[A-Z0-9]+x\d+/,first+'x9'))),/Too many copies|exactly 30/);
assert.throws(()=>decodeDeck(cards,forge('Umbral',entries.split('.').slice(1).join('.'))),/exactly 30/);
assert.throws(()=>decodeDeck(cards,forge('Umbral','ZZ999x2')),/Invalid card/);
assert.throws(()=>decodeDeck(cards,forge('Umbral','FN001')),/Unreadable deck entry/);
assert.throws(()=>encodeDeck(cards,'Umbral',ids.slice(1)),/exactly 30/);
// Huge pastes are refused before entries expand; whitespace padding is not counted.
assert.throws(()=>decodeDeck(cards,forge('Umbral',Array(1000).fill('FN001x99').join('.'))),/too long/);
assert.deepEqual(sorted(decodeDeck(cards,code.split('').join(' \n')).ids),sorted(ids));
console.log('Deck codes round-trip for all six starters and reject tampered or illegal decks');
