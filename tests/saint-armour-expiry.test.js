import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

// The Iron Saint (FN-083): "Your other monsters have Armoured 1." Rites that
// give "Armoured N until your next turn" (Seal the Tomb FN-091, and the
// data-driven Bolted Shut LP-103 / Bar the Door BD-069) must not take the
// Saint's aura away when they expire. Before the fix, the turn the Rite ran
// out its monster had no armour at all, though the Saint still stood beside it.
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>load(set+'.json'));
const card=id=>cards.find(c=>c.id===id);
const saint=card('FN-083'),plain=card('FN-099'),wall=card('FN-097');
assert.deepEqual([plain.keywords,plain.text,wall.keywords,wall.text],[[],'',[],''],'test monsters are vanilla');
// Test-only targets: a 3/20 foe that hits back, so armour is visible as damage taken.
const foe={...wall,id:'TEST-FOE',attack:3,health:20};
let uid=7000;
const unit=(c,extra={})=>({card:c,id:uid++,hp:c.health,atk:c.attack,ready:true,attacked:false,born:0,stalk:false,token:false,armour:0,...extra});

// Seat 0 (Ironcrypt) casts the Rite on slot 1, both seats pass, and seat 0's
// monster attacks the foe at the start of its next turn.
function scene(riteId,withSaint){
  const d=game(cards,'Ironcrypt',()=>.5,null,'Abyssal');d.start();
  const [p,e]=d.s.players;p.board.fill(null);e.board.fill(null);p.relics=[];e.relics=[];
  if(withSaint)p.board[0]=unit(saint);
  p.board[1]=unit(plain,{hp:9,armour:withSaint?1:0});
  e.board[2]=unit(foe);
  p.moon=9;p.hand=[card(riteId)];
  const i=d.options(0).findIndex(o=>o.side===0&&o.target===1);
  assert.ok(i>=0,riteId+' can target the friendly monster');
  assert.ok(d.play(0,i),riteId+' resolves');
  const rite=Number(card(riteId).text.match(/Armoured (\d)/)[1]);
  assert.equal(p.board[1].armour,Math.max(rite,withSaint?1:0),riteId+' raises armour');
  assert.ok(d.end());assert.equal(p.board[1].armour,Math.max(rite,withSaint?1:0),riteId+' lasts through the enemy turn');
  assert.ok(d.end());assert.equal(d.s.active,0);
  const armour=p.board[1].armour;
  const before=p.board[1].hp;p.board[1].ready=true;
  assert.ok(d.attack(1,2));
  return {armour,taken:before-p.board[1].hp};
}

for(const id of ['FN-091','LP-103','BD-069']){
  // With the Saint: the Rite's armour ends, the aura's Armoured 1 stays.
  assert.deepEqual(scene(id,true),{armour:1,taken:2},card(id).name+' expiry keeps the Iron Saint aura');
  // Without the Saint: nothing is left once the Rite ends.
  assert.deepEqual(scene(id,false),{armour:0,taken:3},card(id).name+' expires to no armour');
}

// The Saint's own Armoured 2 is untouched when a Rite on it expires.
{const d=game(cards,'Ironcrypt',()=>.5,null,'Abyssal');d.start();
 const [p,e]=d.s.players;p.board.fill(null);e.board.fill(null);
 p.board[0]=unit(saint,{armour:2});p.moon=9;p.hand=[card('LF-105')];
 assert.ok(d.play(0,d.options(0).findIndex(o=>o.side===0&&o.target===0)));
 assert.equal(p.board[0].armour,4);
 assert.ok(d.end());assert.ok(d.end());
 assert.equal(p.board[0].armour,2,'Steel Coffin ends; the Saint keeps Armoured 2');}

console.log('Iron Saint aura survives Rite armour expiry (Seal the Tomb, Bolted Shut, Bar the Door, Steel Coffin)');
