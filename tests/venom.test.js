import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

// SPEC-1 §6 Venom: "Any damage this monster deals to a monster destroys it."
// Engine rule: combat damage (attack or counterattack) a Venom monster deals
// to a monster, after armour, destroys it. Fully prevented damage does not,
// and Nightcallers take normal damage. No printed card has Venom yet, so
// these tests use test-only copies of vanilla monsters.
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>load(set+'.json'));
const card=id=>cards.find(c=>c.id===id);
const skeleton=card('FN-099'),cat=card('FN-097');
assert.deepEqual([skeleton.keywords,cat.keywords],[[],[]],'test monsters are vanilla');
assert.ok(cards.every(c=>!c.keywords.includes('Venom')),'no printed card has Venom yet; update these tests when one does');
const venomCat={...cat,id:'TEST-VC',keywords:['Venom']},venomSkel={...skeleton,id:'TEST-VS',keywords:['Venom']};
const big={...skeleton,id:'TEST-BIG',cost:6,attack:5,health:9};
const fresh=()=>{const d=game(cards,'Ironcrypt',()=>.5,null,'Abyssal');d.start();return d;};
const unit=(c,extra={})=>({card:c,id:1000+Math.floor(Math.random()*1e6),hp:c.health,atk:c.attack,ready:true,attacked:false,born:0,stalk:false,token:false,armour:0,...extra});

// Attacking: any damage destroys the defender, however much Health it has.
{const d=fresh();const [a,b]=d.s.players;
 a.board[0]=unit(venomCat);b.board[0]=unit(big);
 assert.ok(d.attack(0,0));
 assert.equal(b.board[0],null,'a 1-Attack Venom monster destroys a 9-Health monster');
 assert.equal(a.board[0],null,'and still takes the counterattack');}

// The same fight without Venom: the big monster survives (control).
{const d=fresh();const [a,b]=d.s.players;
 a.board[0]=unit(cat);b.board[0]=unit(big);
 assert.ok(d.attack(0,0));assert.ok(b.board[0]&&b.board[0].hp>0);}

// Counterattack: a Venom defender destroys its attacker.
{const d=fresh();const [a,b]=d.s.players;
 a.board[0]=unit(big);b.board[0]=unit(venomCat);
 assert.ok(d.attack(0,0));
 assert.equal(a.board[0],null,'the attacker dies to the Venom counterattack');
 assert.equal(b.board[0],null);}

// Two Venom monsters trade.
{const d=fresh();const [a,b]=d.s.players;
 a.board[1]=unit(venomCat);b.board[2]=unit(venomSkel);
 assert.ok(d.attack(1,2));assert.equal(a.board[1],null);assert.equal(b.board[2],null);}

// Armour that prevents all the damage stops Venom; armour that prevents only part does not.
{const d=fresh();const [a,b]=d.s.players;
 a.board[0]=unit(venomCat);b.board[0]=unit(big,{armour:5});
 assert.ok(d.attack(0,0));
 assert.ok(b.board[0],'fully armoured: no damage dealt, so no Venom');
 assert.equal(b.board[0].hp,big.health);}
{const d=fresh();const [a,b]=d.s.players;
 a.board[0]=unit(venomSkel);b.board[0]=unit(big,{armour:1});
 assert.ok(d.attack(0,0));
 assert.equal(b.board[0],null,'damage got through the armour, so Venom destroys it');}

// Nightcallers take normal damage from Venom monsters.
{const d=fresh();const [a,b]=d.s.players;
 a.board[0]=unit(venomCat);const before=b.hp;
 assert.ok(d.attack(0,-1));
 assert.ok(b.hp>0&&before-b.hp>=1&&before-b.hp<=3,'only its Attack (plus any element bonus) hits the Nightcaller');
 assert.equal(d.s.phase,'duel');}

// The Venom kill is a normal death: it shows up in the public events.
{const d=fresh();const [a,b]=d.s.players;
 a.board[0]=unit(venomCat);b.board[0]=unit(big);const from=d.s.events.length;
 assert.ok(d.attack(0,0));
 const deaths=d.s.events.slice(from).filter(e=>e.type==='death'||e.kind==='death');
 assert.ok(deaths.length>=2,'both deaths are announced');}

// The practice AI knows Venom: it trades a cheap Venom monster into a costly
// one instead of hitting face, and it does not attack into a Venom defender
// with a monster that would otherwise survive.
{const d=fresh();d.end();const [a,b]=d.s.players;
 // Player 2 (the AI's seat) is active now.
 assert.equal(d.s.active,1);
 b.hand=[];b.moon=0;b.shard=false;a.hp=30;
 b.board=[unit(venomCat),null,null,null,null];a.board=[unit(big),null,null,null,null];
 d.ai();
 assert.equal(a.board[0],null,'the AI used Venom to destroy the 6-cost monster');
 assert.equal(a.hp,30,'instead of going face');}
{const d=fresh();d.end();const [a,b]=d.s.players;
 b.hand=[];b.moon=0;b.shard=false;a.hp=30;
 b.board=[unit(big),null,null,null,null];a.board=[unit(venomCat),null,null,null,null];
 d.ai();
 assert.ok(b.board[0],'the AI did not throw its 6-cost monster into a Venom 1/2');}

console.log('Venom: destroys on any combat damage both ways, armour can stop it, Nightcallers unaffected, deaths announced, practice AI aware');
