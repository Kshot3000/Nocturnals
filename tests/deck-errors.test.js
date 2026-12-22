import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {starter} from '../engine.js';

// A refused deck says why, so a player whose saved deck went stale can fix it.
// Rooms, joins and both match queues share the one check in seat().
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn']
 .flatMap(n=>JSON.parse(readFileSync(new URL('../data/'+n+'.json',import.meta.url))).cards);
const rooms=new MatchRooms(cards);
const refused=(fn,pattern)=>{try{fn();}catch(e){assert.equal(e.status,400,e.message);assert.match(e.message,/^Illegal deck: /);assert.match(e.message,pattern);return e.message;}assert.fail('deck should be refused');};
const deck=starter(cards,'Umbral').map(c=>c.id);
const mythic=cards.find(c=>c.rarity==='Mythic'&&c.domain==='Umbral'&&c.type==='Monster'&&c.maxCopies===1);
const offDomain=cards.find(c=>c.domain==='Bloodmoon'&&c.type==='Monster');

refused(()=>rooms.create({domain:'Umbral',deck:deck.slice(1)}),/exactly 30 deck slots/);
refused(()=>rooms.create({domain:'Umbral',deck:[...deck.slice(2),mythic.id,mythic.id]}),new RegExp('Too many copies of '+mythic.name));
refused(()=>rooms.create({domain:'Umbral',deck:[...deck.slice(1),offDomain.id]}),new RegExp('Invalid card for this domain: '+offDomain.id));
const host=rooms.create({domain:'Bloodmoon'});
refused(()=>rooms.join(host.room,{domain:'Umbral',deck:[...deck.slice(1),offDomain.id]}),/Domain|domain/);
refused(()=>rooms.enqueue({domain:'Umbral',deck:'not a list'}),/exactly 30 deck slots/);
// The reason echoes a card id the player sent, but never at any length.
const long=refused(()=>rooms.create({domain:'Umbral',deck:[...deck.slice(1),'X'.repeat(5000)]}),/Invalid card/);
assert.ok(long.length<='Illegal deck: '.length+120,'reason is capped');
// A legal deck is still seated, and the room is usable.
assert.equal(rooms.join(host.room,{domain:'Umbral',deck}).seat,1);
console.log('Deck errors: refused decks name the reason (slots, copies, Domain lock), capped length');
