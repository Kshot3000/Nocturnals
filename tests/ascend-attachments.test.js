import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

// SPEC-1 §6 Ascend: "The evolved monster keeps damage already taken and any
// attachments." Temporary attachments that last "until your next turn"
// (armour from Seal the Tomb, the Ironcrypt Moonrite or a fortify ability,
// and Stalk from Behind You or the Umbral Moonrite) must survive the form
// change for the rest of the turn, without being refreshed if already spent.
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>load(set+'.json'));
const card=id=>cards.find(c=>c.id===id);
const plain=card('FN-099'),cat=card('FN-097'),seal=card('FN-091'),behind=card('FN-011');
assert.deepEqual([plain.keywords,plain.text,cat.keywords,cat.text],[[],'',[],''],'test monsters are vanilla');
assert.match(seal.text,/Armoured 2 until your next turn/);assert.match(behind.text,/Stalk until your next turn/);
const spawn={...cat,id:'TEST-SPAWN',line:'Test Line',form:'Spawn',cost:1,attack:1,health:2,elements:[]};
const stalker={...plain,id:'TEST-STALKER',line:'Test Line',form:'Stalker',cost:3,attack:3,health:6,elements:[]};
const platedStalker={...stalker,id:'TEST-PLATED',keywords:['Armoured 1']};
const foe={...plain,id:'TEST-FOE',attack:2,health:9,elements:[]};
let serial=7000;
const unit=(c,extra={})=>({card:c,id:serial++,hp:c.health,atk:c.attack,ready:true,attacked:false,born:0,stalk:false,token:false,armour:Number(c.keywords.find(k=>k.startsWith('Armoured '))?.split(' ')[1]||0),...extra});
const atTurn=(n,domain)=>{const d=game(cards,domain,()=>.5,null,'Abyssal');d.start();for(let i=1;i<n;i++){d.end();d.end();}d.s.players.forEach(p=>{p.board.fill(null);p.relics=[];});return d;};
const ascend=d=>assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='ascend')),'ascend');
const onSlot0=(d,i=0)=>assert.ok(d.play(i,d.options(i).findIndex(o=>o.kind!=='ascend'&&o.target===0&&!o.side)),'cast on own slot 0');

// Seal the Tomb, then Ascend: the Armoured 2 stays, so the strike back is absorbed.
{const d=atTurn(3,'Ironcrypt'),[a,b]=d.s.players;a.board[0]=unit(spawn);b.board[0]=unit(foe);a.hand=[seal,stalker];a.moon=9;
 onSlot0(d);assert.equal(a.board[0].armour,2);
 ascend(d);assert.equal(a.board[0].card.id,stalker.id);assert.equal(a.board[0].armour,2,'the attachment survives Ascend');
 assert.ok(d.attack(0,0));assert.equal(a.board[0].hp,stalker.health,'the strike back is absorbed');assert.equal(a.board[0].armour,0);
 d.end();assert.equal(a.board[0].armour,2,'still armoured on the opponent\'s turn');
 d.end();assert.equal(a.board[0].armour,0,'gone at the start of the next own turn');}

// A spent attachment is not refreshed by the form change.
{const d=atTurn(3,'Ironcrypt'),[a,b]=d.s.players;a.board[0]=unit(spawn,{hp:2});b.board[0]=unit(foe);a.hand=[seal,stalker];a.moon=9;
 onSlot0(d);assert.ok(d.attack(0,0));assert.equal(a.board[0].armour,0,'spent on the strike back');
 ascend(d);assert.equal(a.board[0].armour,0,'not refreshed by Ascend');}

// The new form's own Armoured value still applies, and the larger value wins.
{const d=atTurn(3,'Ironcrypt'),[a]=d.s.players;a.board[0]=unit(spawn);a.hand=[platedStalker];a.moon=9;
 ascend(d);assert.equal(a.board[0].armour,1,'Armoured 1 from the new form');}
{const d=atTurn(3,'Ironcrypt'),[a]=d.s.players;a.board[0]=unit(spawn);a.hand=[seal,platedStalker];a.moon=9;
 onSlot0(d);ascend(d);assert.equal(a.board[0].armour,2,'the attachment is larger than the printed armour');}

// The Ironcrypt Moonrite's armour also survives Ascend.
{const d=atTurn(3,'Ironcrypt'),[a]=d.s.players;a.board[0]=unit(spawn);a.hand=[stalker];a.moon=9;
 assert.equal(d.riteOptions().length,1);assert.ok(d.rite(0),'Moonrite on slot 0');assert.equal(a.board[0].armour,1);
 ascend(d);assert.equal(a.board[0].armour,1,'Moonrite armour kept');}

// Behind You, then Ascend: the granted Stalk stays until the owner's next turn.
{const d=atTurn(3,'Umbral'),[a]=d.s.players;a.board[0]=unit(spawn);a.hand=[behind,stalker];a.moon=9;
 onSlot0(d);assert.equal(a.board[0].stalk,true);
 ascend(d);assert.equal(a.board[0].stalk,true,'granted Stalk survives Ascend');
 d.end();assert.equal(a.board[0].stalk,true);d.end();assert.equal(a.board[0].stalk,false,'and ends on schedule');}

// A Stalk the old form had from its own keyword is not an attachment.
{const d=atTurn(3,'Umbral'),[a]=d.s.players;a.board[0]=unit({...spawn,keywords:['Stalk']},{stalk:true});a.hand=[stalker];a.moon=9;
 ascend(d);assert.equal(a.board[0].stalk,false,'a form without Stalk is visible');}

console.log('Ascend keeps temporary armour and Stalk attachments (spent armour stays spent)');
