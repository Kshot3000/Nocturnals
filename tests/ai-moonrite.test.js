import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

// The practice AI aims its god's Moonrite instead of always taking the first
// listed target: damage powers take kills, then chip (Storm: the enemy
// Nightcaller); Undertow never returns its own monster; Veil skips Guards;
// Benediction covers the strongest friendly monster.
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening'].flatMap(f=>load(f+'.json'));
const by=id=>cards.find(c=>c.id===id);
const vanilla=by('FN-007'),guard=by('FN-042');
let serial=1000;
const unit=(card,over={})=>({card,id:++serial,hp:card.health,atk:card.attack,ready:false,stalk:false,born:0,...over});

// AI seat 1 with the given god, an empty hand and only Moonlight for its power.
function setup(domain,mine=[],theirs=[]){
 const d=game(cards,'Gravebloom',()=>.5,null,domain,null);d.start();
 for(const p of d.s.players){p.board=[null,null,null,null,null];p.hand=[];}
 d.end();
 const ai=d.s.players[1],foe=d.s.players[0];ai.hand=[];
 mine.forEach((m,i)=>ai.board[i]=m);theirs.forEach((m,i)=>foe.board[i]=m);
 for(const m of ai.board)if(m)m.ready=false; // keep the attack step out of the way
 ai.moon=d.riteCost();ai.shard=false;
 return {d,ai,foe};
}
const run=d=>{const before=d.s.players[1].moon;d.ai();return before;};

// Bloodmoon: confess the monster it can kill, not the first one listed.
{
 const big=unit(vanilla,{hp:5}),weak=unit(vanilla,{hp:1});
 const {d,ai,foe}=setup('Bloodmoon',[],[big,weak]);
 ai.hp=20;assert.equal(d.riteOptions()[0].slot,0,'first listed target is the healthy one');
 run(d);
 assert.equal(foe.board[1],null,'killed the 1-health monster');
 assert.equal(foe.board[0].hp,5,'left the healthy one alone');
 assert.ok(ai.hp>=22,'healed 2 for the kill');
}
// Bloodmoon: with no kill, chip the strongest monster it can actually damage.
{
 const small=unit(vanilla,{hp:3,atk:1}),strong=unit(vanilla,{hp:3,atk:4}),armoured=unit(vanilla,{hp:3,atk:9,armour:1});
 const {d,foe}=setup('Bloodmoon',[],[small,armoured,strong]);
 run(d);
 assert.deepEqual(foe.board.slice(0,3).map(m=>m.hp),[3,3,2],'chipped the strongest unarmoured monster');
}
// Stormhowl: kill first, otherwise the enemy Nightcaller; never its own side.
{
 const healthy=unit(vanilla,{hp:4}),dying=unit(vanilla,{hp:1});
 const {d,foe}=setup('Stormhowl',[],[healthy,dying]);
 run(d);assert.equal(foe.board[1],null,'Storm power killed the 1-health monster');
}
{
 const mine=unit(vanilla,{hp:1});
 const {d,ai,foe}=setup('Stormhowl',[mine],[unit(vanilla,{hp:4})]);
 const hp=foe.hp;run(d);
 assert.equal(foe.hp,hp-1,'no kill: Storm power hits the enemy Nightcaller');
 assert.ok(ai.board[0],'own 1-health monster untouched');
}
// Abyssal: return the strongest cheap enemy; never bounce its own monster.
{
 const cheapEnemy=c=>cards.find(x=>x.type==='Monster'&&x.cost<=2&&x.attack>=c&&!x.text);
 const lo=unit(cheapEnemy(1),{atk:1}),hi=unit(cheapEnemy(2));hi.atk=Math.max(hi.atk,3);
 const own=unit(cards.find(x=>x.type==='Monster'&&x.cost<=2&&!x.text));
 const {d,ai,foe}=setup('Abyssal',[own],[lo,hi]);
 run(d);
 assert.ok(foe.board[0]&&!foe.board[1],'returned the stronger enemy');
 assert.ok(foe.hand.includes(hi.card),'it went back to its owner\'s hand');assert.ok(ai.board[0],'own monster stays');
}
{
 const own=unit(cards.find(x=>x.type==='Monster'&&x.cost<=2&&!x.text));
 const {d,ai}=setup('Abyssal',[own],[]);
 const moon=ai.moon;run(d);
 assert.ok(ai.board[0],'only own targets: Undertow is not used on itself');
 assert.equal(ai.rite,false);assert.equal(ai.moon,moon);
}
// Umbral: veil the strongest monster that has no Guard.
{
 const wall=unit(guard,{atk:9}),weak=unit(vanilla,{atk:1}),star=unit(vanilla,{atk:5});
 const {d,ai}=setup('Umbral',[wall,weak,star]);
 run(d);
 assert.deepEqual(ai.board.slice(0,3).map(m=>m.stalk),[false,false,true],'Stalk went to the strongest non-Guard monster');
}
// Leech Monk (FN-026) is a Guard by text, not keyword — has() knows, Veil must too.
{
 const monk=unit(by('FN-026'),{atk:9}),star=unit(vanilla,{atk:5});
 const {d,ai}=setup('Umbral',[monk,star]);
 run(d);
 assert.deepEqual(ai.board.slice(0,2).map(m=>m.stalk),[false,true],'Stalk skipped the text-Guard Leech Monk');
}
// Ironcrypt: bless the strongest friendly monster.
{
 const weak=unit(vanilla,{atk:1}),star=unit(vanilla,{atk:5});
 const {d,ai}=setup('Ironcrypt',[weak,star]);
 run(d);
 assert.equal(ai.board[1].extraArmour,1,'Armoured 1 on the strongest');
 assert.ok(!ai.board[0].extraArmour);
}
// Gravebloom keeps its single option.
{
 const {d,ai}=setup('Gravebloom');const deck=ai.deck.length;run(d);
 assert.equal(ai.deck.length,deck-1,'Garden Remembers mills the top card');
}
console.log('Practice AI Moonrite targeting: kills, chip, Nightcaller, no self-bounce, Veil skips Guards, Benediction on the strongest');
