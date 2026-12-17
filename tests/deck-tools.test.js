// Deck Forge helpers: curve stats and "complete my deck".
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {domains,starter,validateDeck,deckWeight} from '../engine.js';
import {deckStats,completeDeck,DEFAULT_CURVE,CURVE_BUCKETS} from '../deck-tools.js';
import {encodeDeck} from '../deck-code.js';

const cards=(await Promise.all(['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].map(async s=>JSON.parse(await readFile(new URL('../data/'+s+'.json',import.meta.url)))))).flatMap(s=>s.cards);
const seeded=seed=>()=>{seed=(Math.imul(seed,1103515245)+12345)>>>0;return seed/2**32;};
assert.equal(DEFAULT_CURVE.reduce((a,b)=>a+b,0),30);

// Stats on a known deck.
{
  const ids=starter(cards,'Umbral').map(c=>c.id),s=deckStats(cards,ids);
  assert.equal(s.cards,ids.length);assert.equal(s.slots,30);assert.equal(s.curve.length,CURVE_BUCKETS);
  assert.equal(s.curve.reduce((a,b)=>a+b,0),ids.length);
  assert.equal(Object.values(s.byType).reduce((a,b)=>a+b,0),ids.length);
  const byId=new Map(cards.map(c=>[c.id,c]));
  assert.equal(s.avgCost,Math.round(10*ids.reduce((t,id)=>t+byId.get(id).cost,0)/ids.length)/10);
  assert.deepEqual(deckStats(cards,[]),{cards:0,slots:0,curve:Array(CURVE_BUCKETS).fill(0),byType:{},avgCost:0});
  assert.throws(()=>deckStats(cards,['ZZ-999']),/Unknown card/);
}
let worst=0;
for(const domain of domains){
  // From empty: legal, deterministic for a seed, close to the target curve, mostly Monsters.
  const a=completeDeck(cards,domain,[],{random:seeded(7)}),b=completeDeck(cards,domain,[],{random:seeded(7)});
  assert.deepEqual(a,b,domain+': same seed, same deck');
  validateDeck(cards,domain,a);encodeDeck(cards,domain,a);
  const s=deckStats(cards,a);assert.equal(s.slots,30);
  for(let i=0;i<CURVE_BUCKETS;i++)worst=Math.max(worst,Math.abs(s.curve[i]-DEFAULT_CURVE[i]));
  for(let i=0;i<CURVE_BUCKETS;i++)assert.ok(Math.abs(s.curve[i]-DEFAULT_CURVE[i])<=3,domain+' bucket '+i+': '+s.curve.join(','));
  assert.ok((s.byType.Monster||0)>=18,domain+' monsters '+s.byType.Monster);
  // From a partial draft: every drafted card stays, the copy limits hold.
  const draft=starter(cards,domain).slice(0,11).map(c=>c.id);
  const full=completeDeck(cards,domain,draft,{random:seeded(3)});
  assert.deepEqual(full.slice(0,draft.length),draft);validateDeck(cards,domain,full);
  // A full deck comes back unchanged.
  const done=starter(cards,domain).map(c=>c.id);assert.deepEqual(completeDeck(cards,domain,done),done);
  // Different seeds can give different decks, but always legal ones.
  for(let k=0;k<5;k++)validateDeck(cards,domain,completeDeck(cards,domain,draft.slice(0,k*2),{random:seeded(100+k)}));
}
// Illegal drafts are refused rather than silently fixed.
{
  const umbral=cards.find(c=>c.domain==='Umbral'&&c.type==='Monster'&&c.maxCopies===2);
  const other=cards.find(c=>c.domain==='Bloodmoon'&&c.type==='Monster');
  assert.throws(()=>completeDeck(cards,'Umbral',[other.id]),/Invalid card/);
  assert.throws(()=>completeDeck(cards,'Umbral',[umbral.id,umbral.id,umbral.id]),/Too many copies/);
  assert.throws(()=>completeDeck(cards,'Umbral',[...starter(cards,'Umbral').map(c=>c.id),umbral.id]),/over 30|Too many/);
  assert.throws(()=>completeDeck(cards,'Nowhere',[]),/Unknown patron/);
  assert.throws(()=>completeDeck(cards,'Umbral',[],{curve:[1,2]}),/buckets/);
  // A bucket count that is not a whole, non-negative number must be refused:
  // NaN scores never win a comparison (an all-NaN curve used to crash on an
  // undefined pick) and Infinity silently skewed every pick to one bucket.
  for(const bad of [NaN,Infinity,-1,1.5,'3'])assert.throws(()=>completeDeck(cards,'Umbral',[],{curve:[0,4,6,6,5,4,3,bad]}),/buckets/,String(bad));
  assert.throws(()=>completeDeck(cards,'Umbral',[],{random:7}),/random must be a function/);
  for(const bad of [NaN,Infinity,-0.5,2.5])assert.throws(()=>completeDeck(cards,'Umbral',[],{random:()=>bad}),/random must return/,String(bad));
  validateDeck(cards,'Umbral',completeDeck(cards,'Umbral',[],{random:()=>1}));
  assert.throws(()=>deckStats(cards,'FN-001'),/list of card ids/);
}
// The Deck Forge ships deck-tools.js to players: the page must load it, the
// offline cache must hold it, and the match server and client stager must serve it.
{
 const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
 const [app,index,sw,server,stage]=await Promise.all(['app.js','index.html','sw.js','server/multiplayer.mjs','tools/stage-client.mjs'].map(read));
 assert.match(app,/from '\.\/deck-tools\.js'/);
 for(const id of ['deckComplete','deckClear','deckCurve'])assert.match(index,new RegExp('id="'+id+'"'),id);
 assert.match(sw,/'\.\/deck-tools\.js'/);
 assert.match(server,/'deck-tools\.js'/);
 assert.match(stage,/'deck-tools\.js'/);
}
console.log('Deck tools: curve stats, complete-my-deck for all '+domains.length+' gods (legal, seeded, keeps drafts, worst bucket off target by '+worst+'), illegal drafts refused');
