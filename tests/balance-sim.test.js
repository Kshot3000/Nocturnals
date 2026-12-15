import assert from 'node:assert/strict';
import {domains} from '../engine.js';
import {catalog,simulate,duel,report} from '../tools/balance-sim.mjs';

const cards=catalog();
// Same seed, same duel.
assert.deepEqual(duel(cards,'Umbral','Ironcrypt',42),duel(cards,'Umbral','Ironcrypt',42));
const a=simulate(cards,2,3),b=simulate(cards,2,3);
assert.deepEqual(a,b,'simulation is deterministic');
assert.equal(a.total,domains.length*domains.length*2);
assert.equal(a.unfinished,0,'every duel finishes inside the turn cap');
assert.equal(a.decided+a.draws,a.total);
// Win bookkeeping: every decided cross-domain duel credits exactly one winner.
let credited=0;for(const x of domains)for(const y of domains)credited+=a.wins[x][y];
const mirrors=domains.length*2; // mirror matches have no domain to credit
assert.ok(credited<=a.decided&&credited>=a.decided-mirrors,'wins credited once per decided cross-domain duel');
for(const x of domains)for(const y of domains)if(x!==y)assert.equal(a.played[x][y],a.played[y][x]);
assert.ok(a.firstSeatRate>=0&&a.firstSeatRate<=1);
const text=report(a);
for(const d of domains)assert.ok(text.includes(d));
console.log('Balance simulator is deterministic and its win bookkeeping is consistent');
