// tools/mulligan-sim.mjs: opening-hand evidence for Sol (no rule changes).
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {domains} from '../engine.js';
import {cards,policies,duel,simulate,report,parseArgs} from '../tools/mulligan-sim.mjs';

const pairings=domains.length*(domains.length-1);
// Same seed and policies, same duel.
assert.deepEqual(duel('Umbral','Ironcrypt',7,policies['replace cost 4+']),duel('Umbral','Ironcrypt',7,policies['replace cost 4+']));
// Policies pick only valid, distinct opening-hand slots.
const byId=new Map(cards.map(c=>[c.id,c]));
for(const seed of [1,2,3]){const {dealt}=duel('Gravebloom','Stormhowl',seed);
  for(const hand of dealt)for(const [name,pick] of Object.entries(policies)){
    const idx=pick(hand);assert.equal(new Set(idx).size,idx.length,name);
    assert.ok(idx.every(i=>Number.isInteger(i)&&i>=0&&i<hand.length),name);
    if(name==='keep')assert.deepEqual(idx,[]);
    if(name==='replace cost 4+')assert.deepEqual(idx.map(i=>hand[i].cost>=4),idx.map(()=>true));
    assert.ok(hand.every(c=>byId.has(c.id)));
  }}
// The mulligan really happens: replacing cost 3+ changes a hand that holds one.
{let changed=false;for(let seed=1;seed<=10&&!changed;seed++){
  const kept=duel('Abyssal','Bloodmoon',seed),swapped=duel('Abyssal','Bloodmoon',seed,policies['replace cost 3+']);
  assert.deepEqual(kept.dealt,swapped.dealt,'policies see the same dealt hands');
  if(kept.dealt[0].some(c=>c.cost>=3))changed=true;}
  assert.ok(changed);}
const r=simulate(1,5),again=simulate(1,5);
assert.deepEqual(r,again,'simulation is deterministic');
for(const p of Object.values(r.policies)){assert.equal(p.games,pairings*2);assert.ok(p.points>=0&&p.points<=p.games);}
assert.equal(r.policies.keep.points,pairings,'keep against keep is exactly even');
assert.equal(r.duels,pairings*(1+2*(Object.keys(policies).length-1)));
for(const pair of [['has a 1-2 cost monster','no 1-2 cost monster'],['no card cost 5+','one card cost 5+','two or more cards cost 5+']])
  assert.equal(pair.reduce((n,k)=>n+(r.hands[k]?.games??0),0),pairings*2,'every opening hand counted once per grouping');
const text=report(r);for(const name of Object.keys(policies))assert.ok(text.includes(name));
// Bad CLI input is rejected.
assert.deepEqual(parseArgs([]),{games:30,seed:1});
assert.deepEqual(parseArgs(['200','7']),{games:200,seed:7});
for(const bad of [['abc'],['0'],['-1'],['2.5'],['1e3'],['10','x'],['10','1','junk'],['']])assert.throws(()=>parseArgs(bad),RangeError,JSON.stringify(bad));
for(const [g,s] of [[0,1],[NaN,1],[2,0],[1.5,1]])assert.throws(()=>simulate(g,s),RangeError);
const cli=spawnSync(process.execPath,[fileURLToPath(new URL('../tools/mulligan-sim.mjs',import.meta.url)),'abc']);
assert.equal(cli.status,2);assert.match(String(cli.stderr),/positive whole number/);
console.log('Mulligan simulation is deterministic, counts every hand and rejects bad input');
