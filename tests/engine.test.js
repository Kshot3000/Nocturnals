import assert from 'node:assert/strict';
import fs from 'node:fs';
import {game,starter,domains} from '../engine.js';
const cards=JSON.parse(fs.readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
for(const domain of domains){
 const deck=starter(cards,domain);assert.equal(deck.length,30);
 for(const c of deck){assert.ok(c.domain===domain||c.domain==='Moonless');assert.ok(deck.filter(x=>x.id===c.id).length<=c.maxCopies);}
}
for(let seed=1;seed<=100;seed++){
 let n=seed; const rng=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const d=game(cards,domains[seed%domains.length],rng);assert.equal(d.s.players[0].hand.length,3);assert.equal(d.s.players[1].hand.length,4);assert.equal(d.play(0),false);assert.ok(d.start([0,0]));assert.equal(d.start(),false);
 let rounds=0;
 while(d.s.phase==='duel'&&rounds++<100){
  const p=d.s.players[0];for(let i=0;i<p.hand.length;i++){if(d.options(i).length){d.play(i);i=-1;if(d.s.phase!=='duel')break;}}
  for(let i=0;i<5;i++){const t=d.targets(i);if(t.length)d.attack(i,t.includes(-1)?-1:t[0]);}
  if(d.s.phase==='duel'){d.end();d.ai();}
  for(const x of d.s.players){assert.equal(x.board.length,5);assert.ok(x.moon>=0);assert.ok(x.hp<=30);}
 }
 assert.equal(d.s.phase,'finished','match must terminate');assert.equal(d.end(),false);assert.equal(d.play(0),false);
}
console.log('100 seeded complete duels, deck legality and terminal-state checks passed');
// Exercise distinct Rite behavior and custom-deck validation, beyond simulation.
const {validateDeck,deckWeight}=await import('../engine.js');
const base=starter(cards,'Gravebloom').map(c=>c.id);
assert.equal(validateDeck(cards,'Gravebloom',base).length,30);
assert.equal(deckWeight(validateDeck(cards,'Gravebloom',base)),30);
assert.throws(()=>validateDeck(cards,'Gravebloom',Array(30).fill('FN-033')));
assert.throws(()=>validateDeck(cards,'Gravebloom',[...base.slice(0,29),'FN-027']));
function setup(domain,id){
 const d=game(cards,domain,()=>.5);d.start();const p=d.s.players[0],enemy=d.s.players[1];
 p.hand=[cards.find(c=>c.id===id)];p.moon=9;return {d,p,enemy};
}
{
 const {d,p,enemy}=setup('Bloodmoon','FN-028');const target=cards.find(c=>c.id==='FN-033');enemy.board[0]={card:target,hp:2,atk:1,stalk:false,ready:false};assert.ok(d.play(0,0));assert.equal(enemy.board[0],null);assert.equal(p.moon,7);assert.equal(p.hand.length,1);
}
{
 const {d,p}=setup('Gravebloom','FN-043');p.hp=20;const card=cards.find(c=>c.id==='FN-033');p.deck=[card,card,card];assert.ok(d.play(0));assert.equal(p.hp,23);assert.equal(p.deck.length,0);
}
{
 const {d,p}=setup('Bloodmoon','FN-027');const card=cards.find(c=>c.id==='FN-024');p.board[0]={card,hp:1,atk:5,ready:true,stalk:false};assert.ok(d.play(0));assert.equal(p.board[0].atk,7);d.end();assert.equal(p.board[0].atk,5);
}
console.log('Targeted Rites, temporary effects and custom deck checks passed');
const {freeStarters}=await import('../engine.js');
assert.equal(freeStarters.length,6);
for(const entry of freeStarters){const free=starter(cards,entry.domain);assert.equal(free.length,30);assert.ok(free.some(c=>c.type==='Rite'));const duel=game(cards,entry.domain,()=>.5);assert.ok(duel.start());assert.equal(duel.s.phase,'duel');}
console.log('All six free starter decks launch without wallet or NFT ownership');
for(const faction of domains)for(const opponent of domains){
 const d=game(cards,faction,()=>.42,null,opponent);assert.equal(d.s.players[1].domain,opponent);d.start();
 let rounds=0;while(d.s.phase==='duel'&&rounds++<100){
 const p=d.s.players[0];for(let i=0;i<p.hand.length;i++){if(d.options(i).length){d.play(i);i=-1;if(d.s.phase!=='duel')break;}}
 for(let i=0;i<5;i++){const t=d.targets(i);if(t.length)d.attack(i,t.includes(-1)?-1:t[0]);}
 if(d.s.phase==='duel'){d.end();d.ai();}
 }
 assert.equal(d.s.phase,'finished',faction+' vs '+opponent);
}
console.log('All 36 ordered faction matchups terminate');
const {gods,cardPatron}=await import('../engine.js');
assert.equal(Object.keys(gods).length,6);
assert.equal(cardPatron(cards.find(c=>c.domain==='Moonless')),null);
for(const faction of domains){
 const d=game(cards,faction,()=>.4);d.start();const p=d.s.players[0],e=d.s.players[1];
 assert.equal(p.god,gods[faction]);p.moon=2;p.hp=20;
 const card=cards.find(c=>c.id==='FN-033'),monster=()=>({card,hp:1,atk:1,ready:true,stalk:false,armour:0,born:0});
 p.board[0]=monster();e.board[0]=monster();p.deck.push(card);
 const opts=d.riteOptions();assert.ok(opts.length);
 assert.equal(d.rite(999),false);
 assert.ok(d.rite(0));assert.equal(p.moon,0);assert.equal(d.riteOptions().length,0);
 if(faction==='Gravebloom')assert.equal(p.hp,21);
 if(faction==='Bloodmoon'){assert.equal(e.board[0],null);assert.equal(p.hp,22);}
 if(faction==='Umbral')assert.ok(p.board[0].stalk);
 if(faction==='Abyssal')assert.equal(e.board[0],null);
 if(faction==='Stormhowl')assert.equal(e.board[0],null);
 if(faction==='Ironcrypt')assert.equal(p.board[0].armour,1);
 for(const c of starter(cards,faction))assert.ok(!cardPatron(c)||cardPatron(c)===gods[faction]);
}
console.log('Six deity powers, target legality, once-per-turn and patron restrictions passed');
const {phaseForRound}=await import('../engine.js');
assert.deepEqual([1,2,3,4,5].map(i=>phaseForRound(i).name),['Waxing Moon','Full Moon','Eclipse','New Moon','Waxing Moon']);
{
 const d=game(cards,'Gravebloom',()=>.5);d.start();const p=d.s.players[0],card=cards.find(c=>c.id==='FN-033');
 assert.equal(d.s.moonPhase.name,'Waxing Moon');d.end();assert.equal(d.s.moonPhase.name,'Waxing Moon');d.end();assert.equal(d.s.moonPhase.name,'Full Moon');
 p.hand=[cards.find(c=>c.id==='FN-034')];p.board[0]={card,hp:card.health,atk:card.attack,born:1,ready:true,armour:0};p.moon=9;
 const asc=d.options(0).find(o=>o.kind==='ascend');assert.equal(asc.cost,1);
 d.end();d.end();assert.equal(d.s.moonPhase.name,'Eclipse');p.moon=3;assert.ok(d.offer(0));assert.equal(p.moon,5);assert.equal(p.board[0],null);assert.equal(d.offer(0),false);
 d.end();d.end();assert.equal(d.riteCost(),1);
}
console.log('Shared Moonwheel, ascension discount, Eclipse offering and New Moon power tests passed');
const {trainingHint}=await import('../engine.js');
const lesson=game(cards,'Gravebloom',()=>.5);
assert.equal(trainingHint(lesson).title,'Prepare your hand');
lesson.start();
assert.ok(trainingHint(lesson).hint.length);
lesson.s.players[0].hp=0;lesson.s.phase='finished';
assert.equal(trainingHint(lesson).title,'Duel complete');
console.log('Guided training state checks passed');
const expansion=JSON.parse(fs.readFileSync(new URL('../data/awakening.json',import.meta.url))).cards;
const all=[...cards,...expansion];const {supported}=await import('../engine.js');
assert.equal(all.length,156);assert.equal(all.filter(supported).length,156);
for(const faction of domains){
 const deck=starter(all,faction);assert.ok(deck.every(c=>c.set==='First Night'));
 const ids=deck.map(c=>c.id);const added=expansion.find(c=>c.domain===faction);ids[0]=added.id;
 assert.equal(validateDeck(all,faction,ids).length,30);
}
for(const c of expansion){
 const d=game(all,c.domain,()=>.5);d.start();const p=d.s.players[0],e=d.s.players[1];p.moon=9;p.hand=[c];
 const target=cards.find(c=>c.id==='FN-033');p.board[0]={card:target,hp:1,atk:1,armour:0,born:0};e.board[0]={card:target,hp:1,atk:1,armour:0,born:0};p.discard=[target];
 const opts=d.options(0);assert.ok(opts.length,c.name);assert.ok(d.play(0,0));assert.ok(!p.hand.includes(c),c.name);
}
{
 const d=game(all,'Umbral',()=>.5);d.start();const p=d.s.players[0],e=d.s.players[1];const card=id=>all.find(c=>c.id===id),m=id=>({card:card(id),atk:card(id).attack,hp:card(id).health,armour:0,ready:true});p.board[0]=m('FN-001');p.board[1]=m('FN-003');assert.equal(d.attackValue(0,0),p.board[0].atk+1);e.board[0]=m('FN-071');d.s.active=1;assert.equal(d.attackValue(0,0),p.board[0].atk);d.s.active=0;e.board[1]=m('FN-005');p.hand=[card('FN-013')];p.moon=2;assert.equal(d.options(0).length,0);p.moon=3;assert.equal(d.options(0)[0].cost,3);
}
console.log('156-card catalog, 156 playable cards, all 36 expansion cards and aura/tax checks passed');
{
 const card=id=>all.find(c=>c.id===id),body=id=>({card:card(id),atk:card(id).attack,hp:card(id).health,armour:0,ready:true,attacked:false,born:0,stalk:false});
 const d=game(all,'Ironcrypt',()=>.5);d.start();const p=d.s.players[0],e=d.s.players[1];p.moon=9;p.hand=[card('FN-094')];e.board[0]=body('FN-051');
 assert.equal(d.options(0)[0].kind,'relic');assert.equal(d.options(0)[0].cost,4,'monster-only tax does not affect Relics');e.board[0]=null;assert.ok(d.play(0));assert.equal(p.relics[0].durability,3);
 p.relics.push({card:card('FN-095'),durability:3,locked:0});p.hand=[card('FN-095')];assert.deepEqual(d.options(0),[],'at most two Relics may be controlled');p.relics.pop();p.hand=[];
 p.board[0]=body('FN-089');p.board[1]=body('FN-081');e.board[0]=body('FN-026');const deckBefore=p.deck.length;
 for(let use=0;use<3;use++){p.keyUsed=false;p.board[1].ready=true;assert.ok(d.targets(1).includes(-1));assert.ok(d.attack(1,-1));}
 assert.equal(p.relics.length,0);assert.equal(p.discard.at(-1).id,'FN-094');assert.equal(p.deck.length,deckBefore-1,'Bronze Mourner draws when the Key breaks');
}
{
 const card=id=>all.find(c=>c.id===id);const d=game(all,'Ironcrypt',()=>.5);d.start();const p=d.s.players[0],e=d.s.players[1];
 p.relics=[{card:card('FN-095'),durability:3,locked:0}];p.board[0]={card:card('FN-100'),atk:4,hp:4,armour:0,ready:false,born:0,stalk:false};const hp=e.hp;
 d.end();d.end();assert.equal(p.relics[0].durability,2);assert.equal(p.moon,p.max+1);assert.equal(e.hp,hp-1);
 p.relics[0].durability=1;p.hand=[card('FN-092')];p.moon=9;const repair=d.options(0).findIndex(o=>o.relic);assert.ok(repair>=0);assert.ok(d.play(0,repair));assert.equal(p.relics[0].durability,3);
 e.relics=[{card:card('FN-094'),durability:3,locked:0}];p.hand=[card('FN-093')];p.moon=9;const rust=d.options(0).findIndex(o=>o.relic);assert.ok(rust>=0);assert.ok(d.play(0,rust));assert.equal(e.relics.length,0);
}
{
 const card=id=>all.find(c=>c.id===id);const d=game(all,'Ironcrypt',()=>.5);d.start();const p=d.s.players[0],e=d.s.players[1];e.relics=[{card:card('FN-094'),durability:3,locked:0},{card:card('FN-095'),durability:3,locked:0}];p.hand=[card('FN-086')];p.moon=9;
 assert.ok(d.play(0,1));assert.equal(e.relics[0].locked,0);assert.equal(e.relics[1].locked,2);const durability=e.relics[1].durability;d.end();assert.equal(e.moon,e.max,'locked Heart does not activate');assert.equal(e.relics[1].durability,durability);d.end();d.end();d.end();assert.equal(e.relics[1].locked,0);assert.equal(e.relics[1].durability,durability,'lock lasts two owner upkeeps');
}
console.log('Relic durability, repair, destruction, Guard bypass, upkeep and lock tests passed');
{
 const nightmare=all.find(c=>c.id==='FN-048'),weighted=[...starter(all,'Gravebloom').slice(0,28).map(c=>c.id),nightmare.id];
 const deck=validateDeck(all,'Gravebloom',weighted);assert.equal(deck.length,29);assert.equal(deckWeight(deck),30);assert.throws(()=>validateDeck(all,'Gravebloom',[...weighted,'FN-033']));
}
{
 const card=id=>all.find(c=>c.id===id),unit=(id,hp=card(id).health)=>({card:card(id),atk:card(id).attack,hp,armour:0,ready:true,attacked:false,born:0,stalk:false});
 const cast=(domain,id,prepare=()=>{},choice=0)=>{const d=game(all,domain,()=>.5);d.start();const p=d.s.players[0],e=d.s.players[1];p.hand=[card(id)];p.moon=9;prepare(d,p,e);assert.equal(d.options(0)[choice].kind,'nightmare');assert.ok(d.play(0,choice));assert.equal(p.nightmareUsed,true);p.hand.unshift(card(id));p.moon=9;assert.deepEqual(d.options(0),[],'only one Nightmare per player per game');p.hand.shift();return {d,p,e};};
 const dark=cast('Umbral','FN-016',(_d,p,e)=>{p.hand.push(card('FN-001'));e.hand=[card('FN-017')];});assert.equal(dark.p.hand.length,2);assert.equal(dark.e.hand.length,2);assert.ok(dark.p.discard.some(c=>c.id==='FN-001'));assert.ok(dark.e.discard.some(c=>c.id==='FN-017'));
 const bleed=cast('Bloodmoon','FN-032',(_d,p,e)=>{p.board[0]=unit('FN-017',4);e.board[0]=unit('FN-033',2);});assert.equal(bleed.p.board[0].hp,1);assert.equal(bleed.e.board[0],null);
 const garden=cast('Gravebloom','FN-048',(_d,p,e)=>{p.board[0]=unit('FN-017');e.board[0]=unit('FN-033');p.board[1]=unit('FN-035');});assert.equal(garden.p.board.filter(Boolean).length,2);assert.equal(garden.e.board.filter(Boolean).length,1);assert.ok(garden.p.board.some(m=>m?.token));assert.ok(garden.e.board.some(m=>m?.token));
 const ocean=cast('Abyssal','FN-064',(_d,p,e)=>{p.board[0]=unit('FN-001');p.board[0].stalk=true;e.board[0]=unit('FN-017');e.board[0].stalk=true;});assert.equal(ocean.p.board[0],null);assert.equal(ocean.e.board[0],null);assert.ok(ocean.p.hand.some(c=>c.id==='FN-001'));assert.ok(ocean.e.hand.some(c=>c.id==='FN-017'));
 const sky=cast('Stormhowl','FN-080',(_d,p,e)=>{p.board[0]=unit('FN-065',5);e.board[0]=unit('FN-033',4);});assert.equal(sky.p.board[0].hp,5);assert.equal(sky.e.board[0].hp,1);assert.equal(sky.e.hp,27);
 const lock=cast('Ironcrypt','FN-096',(_d,p,e)=>{e.board[0]=unit('FN-017');});lock.d.end();assert.equal(lock.d.s.active,1);assert.deepEqual(lock.d.targets(0),[]);lock.d.end();assert.equal(lock.e.attackLocked,false);
 // It Knows Your Name shows the hand only once cast: a pending choice for the caster.
 const named=cast('Gravebloom','FN-119',(_d,_p,e)=>{e.hand=[card('FN-017'),card('FN-018')];});assert.equal(named.d.s.pending.kind,'look');assert.deepEqual(named.d.pendingOptions().map(o=>o.label),['Discard '+card('FN-017').name,'Discard '+card('FN-018').name]);assert.ok(named.d.choose(1));assert.equal(named.d.s.pending,null);assert.equal(named.e.hand.length,1);assert.equal(named.e.hand[0].id,'FN-017');assert.equal(named.e.discard.at(-1).id,'FN-018');
}
console.log('Seven Nightmares, two-slot decks, once-per-game gate and deterministic effects passed');

// Academy and AI use the same legal, shield-aware direct attack plan.
{
 const {d,p,enemy}=setup('Bloodmoon','FN-027');
 const unit=atk=>({card:cards.find(c=>c.id==='FN-024'),hp:4,atk,ready:true});
 p.board[0]=unit(2);p.board[2]=unit(5);
 enemy.hp=5;enemy.shield=2;
 const before=JSON.stringify(d.s);
 assert.equal(trainingHint(d).title,'Win in 2 strikes');
 assert.match(trainingHint(d).hint,/slot 3/);
 assert.equal(JSON.stringify(d.s),before);
 enemy.shield=3;assert.deepEqual(d.winningStrikes(),[]);
 enemy.shield=0;enemy.immune=true;assert.deepEqual(d.winningStrikes(),[]);
 enemy.immune=false;p.attackLocked=true;assert.deepEqual(d.winningStrikes(),[]);
 p.attackLocked=false;enemy.board[0]={...unit(2),card:cards.find(c=>c.id==='FN-026')};
 assert.deepEqual(d.winningStrikes(),[]);
 enemy.board[0]=null;
 d.s.active=1;d.s.players.reverse();
 const hand=p.hand.slice();
 d.ai();
 assert.equal(d.s.winner,1);
 assert.equal(p.board[0].ready,true);
 assert.deepEqual(p.hand,hand);
}

for(const c of expansion.slice(24)){
 const deck=starter(all,c.domain).map(x=>x.id);
 deck[0]=c.id;
 assert.equal(validateDeck(all,c.domain,deck)[0].id,c.id);
 const {d,p,enemy}=setup(c.domain,'FN-027');
 p.hand=[c];
 assert.ok(d.play(0),c.name);
 const m=p.board[0];
 assert.equal(m.ready,c.keywords.includes('Frenzy'));
 assert.equal(m.stalk,c.keywords.includes('Stalk'));
 assert.equal(m.armour,Number(c.text.match(/Armoured (\d)/)?.[1]||0));
 if(c.keywords.includes('Drain')){
   p.hp=10;m.ready=true;
   assert.ok(d.attack(0,-1));
   assert.equal(p.hp,10+c.attack);
 }
 if(c.keywords.includes('Guard')){
   enemy.board[0]={...m,ready:true,card:cards.find(x=>x.id==='FN-024')};
   d.s.active=1;
   assert.deepEqual(d.targets(0),[0]);
 }
}

// Forge Relics use the same rules for either seat.
{
 const get=id=>all.find(c=>c.id===id);
 const equip=(p,id)=>{const r={card:get(id),durability:3,locked:0};p.relics.push(r);return r;};
 for(const id of ['FN-014','FN-030','FN-031','FN-047','FN-063','FN-118']){
  const c=get(id),domain=c.domain==='Moonless'?'Umbral':c.domain;
  const ids=starter(all,domain).map(x=>x.id);
  assert.ok(!ids.includes(id));
  ids[0]=id;
  validateDeck(all,domain,ids);
  const {d,p}=setup(domain,id);
  assert.equal(trainingHint(d).title,'Equip a Relic');
  assert.ok(d.play(0));
  assert.equal(p.relics[0].card.id,id);
 }
 {
  const {d,p}=setup('Umbral','AW-003');
  p.hand=[get('AW-003')];
  const r=equip(p,'FN-014');
  assert.equal(d.options(0)[0].cost,3);
  assert.equal(r.durability,3);
  r.locked=1;
  assert.equal(d.options(0)[0].cost,4);
  r.locked=0;
  d.play(0);
  assert.equal(r.durability,2);
 }
 {
  const {d,p,enemy}=setup('Bloodmoon','FN-032');
  const bell=equip(p,'FN-030');
  for(const player of [p,enemy])player.board[0]={card:get('FN-017'),hp:1,armour:0};
  d.play(0);
  assert.deepEqual([p.hp,enemy.hp,bell.durability],[29,29,1]);
 }
 {
  const {d,p}=setup('Bloodmoon','AW-028');
  const cup=equip(p,'FN-031');
  p.hp=10;p.hand=[get('AW-028')];
  d.play(0);assert.ok(d.attack(0,-1));
  assert.equal(p.hp,18);assert.equal(cup.durability,2);
 }
 {
  const {d,p}=setup('Gravebloom','FN-047');
  d.play(0);const top=p.deck.at(-1);
  d.end();d.end();
  assert.equal(p.discard.at(-1),top);
  assert.equal(p.relics[0].durability,2);
 }
 {
  const {d,p,enemy}=setup('Bloodmoon','FN-029');
  const chain=equip(enemy,'FN-063');
  p.hand.unshift(get('AW-004'));
  d.play(0);d.play(0);
  assert.deepEqual(d.targets(0),[]);
  assert.equal(chain.durability,2);
  d.end();d.end();
  assert.ok(d.targets(0).includes(-1));
 }
 {
  const {d,p,enemy}=setup('Bloodmoon','FN-027');
  enemy.hp=2;enemy.shield=1;
  equip(enemy,'FN-118');
  const unit=()=>({card:get('FN-017'),atk:3,hp:2,ready:true});
  p.board[0]=unit();
  assert.deepEqual(d.winningStrikes(),[]);
  p.board[1]=unit();
  assert.equal(d.winningStrikes().length,2);
  d.attack(0,-1);
  assert.equal(enemy.hp,2);assert.equal(enemy.relics.length,0);
  assert.equal(enemy.discard.at(-1).id,'FN-118');
  d.attack(1,-1);assert.equal(d.s.winner,0);
 }
}
console.log('Six additional Forge Relics passed');
