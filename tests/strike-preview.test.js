import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

// Element wheel (DATA-1 "Element weakness wheel") and strikePreview().
// A monster deals +1 damage to the next element on the ring and takes +1 from
// the previous one. strikePreview(slot,target) reports what attack() would do
// with the same math, without changing anything; the practice AI and the Hard
// AI's reply model use it to judge trades.
const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>load(set+'.json'));
const card=id=>cards.find(c=>c.id===id);
const ring=['Shadow','Spirit','Bone','Iron','Frost','Moon','Ember','Venom','Grave','Abyss','Storm','Blood'];
const skeleton=card('FN-099');
assert.deepEqual([skeleton.keywords,skeleton.text],[[],''],'test monster is vanilla');
// Test-only vanilla monsters: 2 Attack, 9 Health, chosen elements.
const mon=(elements,extra={})=>({...skeleton,id:'TEST-'+elements.join('-'),elements,attack:2,health:9,...extra});
const fresh=()=>{const d=game(cards,'Ironcrypt',()=>.5,null,'Abyssal');d.start();return d;};
let uid=5000;
const unit=(c,extra={})=>({card:c,id:uid++,hp:c.health,atk:c.attack,ready:true,attacked:false,born:0,stalk:false,token:false,armour:0,...extra});
const fight=(ae,be,opts={})=>{
 const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(ae,opts.a));b.board[0]=unit(mon(be,opts.b));
 const preview=d.strikePreview(0,0);
 const before=[a.board[0].hp,b.board[0].hp];
 assert.ok(d.attack(0,0));
 return {preview,dealt:before[1]-(b.board[0]?.hp??0),back:before[0]-(a.board[0]?.hp??0),a:a.board[0],b:b.board[0]};
};

// Every edge of the ring, in both directions, through real attacks.
for(const [i,el] of ring.entries()){
 const next=ring[(i+1)%ring.length],prev=ring[(i+ring.length-1)%ring.length];
 const down=fight([el],[next]);
 assert.equal(down.dealt,3,el+' deals +1 to '+next);
 assert.equal(down.back,2,next+' strikes back at '+el+' with no bonus');
 assert.deepEqual([down.preview.dealt,down.preview.back],[3,2],'preview matches '+el+' -> '+next);
 const up=fight([el],[prev]);
 assert.equal(up.dealt,2,el+' gets no bonus against '+prev);
 assert.equal(up.back,3,prev+' counterattacks '+el+' for +1');
 const same=fight([el],[el]);
 assert.deepEqual([same.dealt,same.back],[2,2],el+' mirror: no bonus');
 // Two steps away: no bonus either way.
 const far=fight([el],[ring[(i+2)%ring.length]]);
 assert.deepEqual([far.dealt,far.back],[2,2],el+' two steps away: no bonus');
}

// Zero Attack bars initiation, but a defender still has its elemental edge.
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow'],{attack:0}));b.board[0]=unit(mon(['Spirit']));
 assert.deepEqual(d.targets(0),[]);assert.equal(d.strikePreview(0,0),null);}
{const r=fight(['Spirit'],['Shadow'],{b:{attack:0}});
 assert.deepEqual([r.preview.back,r.back],[1,1]);}
{const r=fight(['Spirit'],['Iron'],{b:{attack:0}});
 assert.deepEqual([r.preview.back,r.back],[0,0]);}

// Dual elements: the bonus applies once, whichever element matches, and the
// defender's second element can open a weakness.
{const r=fight(['Shadow','Frost'],['Spirit','Moon']);assert.deepEqual([r.dealt,r.back],[3,2],'two matching edges still add +1 once');}
{const r=fight(['Iron'],['Frost','Abyss']);assert.deepEqual([r.dealt,r.back],[3,2],'second element is a weakness too');}

// Armour soaks after the element bonus; the preview says so.
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow']));b.board[0]=unit(mon(['Spirit']),{armour:2});
 assert.deepEqual(d.strikePreview(0,0),{target:0,dealt:1,back:2,kills:false,dies:false},'3 damage minus 2 armour');
 d.attack(0,0);assert.equal(b.board[0].hp,8);assert.equal(b.board[0].armour,0);}

// Kills and deaths, including Venom through the element bonus.
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow']),{hp:2});b.board[0]=unit(mon(['Spirit']),{hp:3});
 assert.deepEqual(d.strikePreview(0,0),{target:0,dealt:3,back:2,kills:true,dies:true},'the element bonus makes the kill');
 d.attack(0,0);assert.deepEqual([a.board[0],b.board[0]],[null,null]);}
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow'],{keywords:['Venom']}),{atk:1});b.board[0]=unit(mon(['Spirit']),{armour:1});
 assert.equal(d.strikePreview(0,0).kills,true,'1 Attack +1 element gets past 1 armour, and Venom kills');
 d.attack(0,0);assert.equal(b.board[0],null);}
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Spirit'],{keywords:['Venom']}),{atk:1});b.board[0]=unit(mon(['Shadow']),{armour:1});
 assert.equal(d.strikePreview(0,0).kills,false,'no bonus: armour stops all of it, so Venom does nothing');
 d.attack(0,0);assert.ok(b.board[0]);}

// The Nightcaller: shield, Lightning Rod Halo, Last Candle, immunity.
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow']));b.shield=1;
 assert.deepEqual(d.strikePreview(0,-1),{target:-1,dealt:1,back:0,kills:false,dies:false},'shield absorbs first');
 const hp=b.hp;d.attack(0,-1);assert.equal(b.hp,hp-1);}
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow']));b.hp=2;
 assert.equal(d.strikePreview(0,-1).kills,true,'lethal swing');
 b.relics.push({card:card('FN-118'),durability:1,locked:false});
 assert.deepEqual(d.strikePreview(0,-1),{target:-1,dealt:0,back:0,kills:false,dies:false},'Last Candle prevents it');
 d.attack(0,-1);assert.equal(b.hp,2);assert.equal(d.s.phase,'duel');}
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow']));b.board[1]=unit(mon(['Bone']));
 b.relics.push({card:card('FN-078'),durability:2,locked:false,bearer:b.board[1].id});
 assert.equal(d.strikePreview(0,-1).dealt,0,'Lightning Rod Halo takes the hit');
 const hp=b.hp;d.attack(0,-1);assert.equal(b.hp,hp);assert.equal(b.board[1].hp,7);}
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow']));b.immune=true;
 assert.equal(d.strikePreview(0,-1).dealt,0,'immune Nightcaller');}

// Illegal attacks have no preview, and a preview changes nothing.
{const d=fresh(),[a,b]=d.s.players;
 a.board[0]=unit(mon(['Shadow']));a.board[1]=unit(mon(['Shadow']),{ready:false});
 b.board[0]=unit(mon(['Spirit'],{keywords:['Guard']}));b.board[1]=unit(mon(['Spirit']));
 assert.equal(d.strikePreview(0,1),null,'Guard shelters slot 1');
 assert.equal(d.strikePreview(0,-1),null,'and the Nightcaller');
 assert.equal(d.strikePreview(1,0),null,'exhausted attacker');
 assert.equal(d.strikePreview(4,0),null,'empty slot');
 const snap=JSON.stringify(d.s.players.map(p=>[p.hp,p.shield,p.board.map(m=>m&&[m.hp,m.armour,m.atk,m.ready,m.stalk])]));
 d.strikePreview(0,0);
 assert.equal(JSON.stringify(d.s.players.map(p=>[p.hp,p.shield,p.board.map(m=>m&&[m.hp,m.armour,m.atk,m.ready,m.stalk])])),snap,'preview is read-only');}

// Real duels: before every attack the practice AI considers, the preview of
// each legal blow between two text-free monsters (and every blow at a
// Nightcaller by one) matches what attack() then does on a fork.
// The AI plays seat 1; seat 0 plays by mirroring the state (as tools/balance.mjs does).
const swap=s=>{[s.players[0],s.players[1]]=[s.players[1],s.players[0]];s.active^=1;if(s.pending)s.pending.seat^=1;if(s.winner===0||s.winner===1)s.winner^=1;};
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const domains=['Umbral','Bloodmoon','Gravebloom','Abyssal','Stormhowl','Ironcrypt'];
let compared=0,elementBonus=0;
const seeds=Number(process.env.PREVIEW_SEEDS||24);
for(let seed=1;seed<=seeds;seed++){
 const d=game(cards,domains[seed%6],lcg(seed),null,domains[(seed*5+1)%6]);d.start();
 for(let turn=0;turn<160&&d.s.phase==='duel';turn++){
  if(d.s.pending){d.settle();continue;}
  const mirrored=d.s.active===0;if(mirrored)swap(d.s);
  for(const _ of d.aiSteps()){
   if(d.s.phase!=='duel'||d.s.pending)continue;
   const p=d.s.players[d.s.active],e=d.s.players[1-d.s.active];
   for(let slot=0;slot<5;slot++)for(const target of d.targets(slot)){
    const a=p.board[slot],b=target>=0?e.board[target]:null;
    if(a.card.text||(b&&b.card.text))continue;
    const pv=d.strikePreview(slot,target);assert.ok(pv,'legal target has a preview');
    const f=d.fork(lcg(seed*977+turn)),fp=f.s.players[f.s.active],fe=f.s.players[1-f.s.active];
    if(target===-1){
     const hp=fe.hp;assert.ok(f.attack(slot,-1));
     if(fe.relics.some(r=>r.card.id==='FN-078'))continue;
     assert.equal(hp-fe.hp,pv.dealt,'seed '+seed+': Nightcaller damage');
     assert.equal(f.s.phase==='finished',pv.kills,'seed '+seed+': lethal');
    }else{
     const ahp=a.hp,bhp=b.hp,bonus=pv.dealt+pv.back-Math.max(0,d.attackValue(d.s.active,slot)-(b.armour??0))-Math.max(0,b.atk-(a.armour??0));
     if(bonus>0)elementBonus++;
     assert.ok(f.attack(slot,target));
     const fa=fp.board[slot],fb=fe.board[target];
     const killed=!fb||fb.id!==b.id,died=!fa||fa.id!==a.id;
     assert.equal(killed,pv.kills,'seed '+seed+': '+a.card.name+' vs '+b.card.name+' kills');
     assert.equal(died,pv.dies,'seed '+seed+': '+a.card.name+' vs '+b.card.name+' dies');
     if(!killed)assert.equal(bhp-fb.hp,pv.dealt,'seed '+seed+': damage dealt');
     if(!died)assert.equal(ahp-fa.hp,pv.back,'seed '+seed+': damage back');
    }
    compared++;
   }
  }
  if(mirrored)swap(d.s);
 }
}
assert.ok(compared>200,'compared enough real blows ('+compared+')');
assert.ok(elementBonus>0,'some compared blows used the element wheel');
console.log('Element wheel and strike preview tests passed ('+compared+' real blows compared, '+elementBonus+' with an element bonus)');
