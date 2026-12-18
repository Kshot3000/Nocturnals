// The Ocean Notices You (FN-064): "Return all Stalker monsters to their owners'
// hands." Stalker is the middle evolution Form (SPEC-1 §6: Spawn → Stalker →
// Dreadform), not the Stalk keyword (FN-014 says "Stalk monsters" for that).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const card=id=>cards.find(c=>c.id===id);
const ocean=card('FN-064');
assert.equal(ocean.type,'Nightmare');
assert.match(ocean.text,/Stalker monsters/);
let serial=500;
const unit=(id,extra={})=>({card:card(id),id:++serial,atk:card(id).attack,hp:card(id).health,armour:0,ready:true,attacked:false,born:0,stalk:card(id).keywords.includes('Stalk'),...extra});

// Board of every kind: Stalker forms (with and without Stalk, either side),
// Stalk-keyword Spawns and Dreadforms, formless Stalk monsters, a damaged
// Stalker, a token and a Mirror Twin wearing a Stalker's form.
{
 const d=game(cards,'Abyssal',()=>.5,null,'Umbral');d.start();
 const [p,e]=d.s.players;
 p.board=[unit('FN-050'),unit('FN-001'),unit('FN-051'),unit('FN-053',{hp:2}),null];
 e.board=[unit('FN-002'),unit('FN-003'),unit('FN-009'),unit('FN-005'),unit('FN-002',{token:true})];
 const twin=unit('FN-005',{mirror:card('FN-106')});p.board[4]=twin;
 p.hand=[ocean];p.moon=9;
 const handBefore=e.hand.length;
 const opt=d.options(0).findIndex(o=>o.kind==='nightmare');
 assert.ok(opt>=0,'Ocean is castable');
 assert.ok(d.play(0,opt));
 assert.deepEqual(p.board.map(m=>m?.card.id??null),[null,'FN-001','FN-051',null,null],'friendly Stalkers return; Spawn with Stalk and Dreadform stay');
 assert.deepEqual(e.board.map(m=>m?.card.id??null),[null,'FN-003','FN-009',null,null],'enemy Stalkers return even while hidden by Stalk; Stalk Dreadform and formless Stalk stay');
 assert.deepEqual(p.hand.map(c=>c.id).sort(),['FN-050','FN-053','FN-106'],'own Stalkers go to own hand; a Mirror Twin returns as itself');
 assert.equal(e.hand.length,handBefore+2,'two enemy Stalkers to their owner; the token vanishes');
 assert.deepEqual(e.hand.slice(-2).map(c=>c.id),['FN-002','FN-005']);
}

// A Spawn that ascended to its Stalker form in play is a Stalker monster.
{
 const d=game(cards,'Umbral',()=>.5,null,'Abyssal');d.start();
 const [p,e]=d.s.players;
 p.board[0]=unit('FN-001',{born:0});p.turn=3;p.hand=[card('FN-002')];p.moon=9;
 const asc=d.options(0).findIndex(o=>o.kind==='ascend');
 assert.ok(asc>=0,'Murkling can ascend');
 assert.ok(d.play(0,asc));
 assert.equal(p.board[0].card.id,'FN-002');
 d.end();
 e.hand=[ocean];e.moon=9;
 const opt=d.options(0).findIndex(o=>o.kind==='nightmare');
 assert.ok(d.play(0,opt));
 assert.equal(p.board[0],null,'the ascended Stalkshade is returned');
 assert.ok(p.hand.some(c=>c.id==='FN-002'));
}

// With no Stalker form on either board, nothing moves, Stalk or not.
{
 const d=game(cards,'Abyssal',()=>.5,null,'Umbral');d.start();
 const [p,e]=d.s.players;
 p.board=[unit('FN-049'),null,null,null,null];e.board=[unit('FN-001'),unit('FN-009'),null,null,null];
 p.hand=[ocean];p.moon=9;
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='nightmare')));
 assert.equal(p.board.filter(Boolean).length,1);assert.equal(e.board.filter(Boolean).length,2);
}
console.log('The Ocean Notices You returns Stalker-form monsters (ascended, hidden, copied), never Spawns, Dreadforms or Stalk-only monsters');
