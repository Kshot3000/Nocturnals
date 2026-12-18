import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,supported,starter} from '../engine.js';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
const spade=card('046');assert.ok(supported(spade));assert.match(spade.text,/Mulch has 5 or more/);
assert.ok(!starter(cards,'Gravebloom').some(c=>c.id==='FN-046'));
function setup(mulch,hp=20){
  const d=game(cards,'Gravebloom',()=>.5);d.start();
  const [me]=d.s.players;me.hand=[spade];me.moon=9;assert.ok(d.play(0));
  me.discard=Array(mulch).fill(card('033'));me.hp=hp;return {d,me};
}
{const {d,me}=setup(5);d.end();assert.equal(me.hp,21);assert.equal(me.relics[0].durability,2);}
{const {d,me}=setup(4);d.end();assert.equal(me.hp,20);assert.equal(me.relics[0].durability,3);}
{const {d,me}=setup(4);
 me.hand=[card('033'),card('034')];me.moon=9;
 assert.ok(d.play(0));d.end();d.end();me.moon=9;
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='ascend')));
 assert.equal(me.discard.length,5,'Gravepup becomes the fifth card without firing Last Scream');
 d.end();assert.equal(me.hp,21);assert.equal(me.relics[0].durability,2);}
{const {d,me}=setup(9,30);d.end();assert.equal(me.hp,30);assert.equal(me.relics[0].durability,3,'no heal at full Health');}
{const {d,me}=setup(9);me.relics[0].locked=2;d.end();assert.equal(me.hp,20);}
{const {d,me}=setup(9);me.relics[0].durability=1;d.end();assert.equal(me.hp,21);assert.equal(me.relics.length,0);assert.equal(me.discard.at(-1).id,'FN-046');}
{const {d,me}=setup(9);d.end();const [,foe]=d.s.players;foe.hp=20;d.end();assert.equal(foe.hp,20,'only on its owner\'s turn');}
{const {d,me}=setup(9);me.relics.push({card:spade,durability:3,locked:0});d.end();assert.equal(me.hp,22,'each Spade heals');assert.deepEqual(me.relics.map(r=>r.durability),[2,2]);}
console.log('Spade of the Patient Mulch threshold, full Health, locks, durability and owner turn passed');
