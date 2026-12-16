import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {domains,game} from '../engine.js';
import {catalog,simulate,duel,report,parseArgs,playTurn,lcg} from '../tools/balance-sim.mjs';

const cards=catalog();
// Same seed, same duel.
assert.deepEqual(duel(cards,'Umbral','Ironcrypt',42),duel(cards,'Umbral','Ironcrypt',42));
const a=simulate(cards,2,3),b=simulate(cards,2,3);
assert.deepEqual(a,b,'simulation is deterministic');
assert.equal(a.total,domains.length*domains.length*2);
assert.equal(a.unfinished,0,'every duel finishes inside the turn cap');
assert.equal(a.decided+a.draws+a.unfinished,a.total,'unfinished duels are not also counted as draws');
// Win bookkeeping: every decided cross-domain duel credits exactly one winner.
let credited=0;for(const x of domains)for(const y of domains)credited+=a.wins[x][y];
const mirrors=domains.length*2; // mirror matches have no domain to credit
assert.ok(credited<=a.decided&&credited>=a.decided-mirrors,'wins credited once per decided cross-domain duel');
for(const x of domains)for(const y of domains)if(x!==y)assert.equal(a.played[x][y],a.played[y][x]);
assert.ok(a.firstSeatRate>=0&&a.firstSeatRate<=1);
const text=report(a);
for(const d of domains)assert.ok(text.includes(d));
// Bad CLI input is rejected instead of producing a plausible empty or degenerate report.
assert.deepEqual(parseArgs([]),{games:50,seed:1});
assert.deepEqual(parseArgs(['200','7']),{games:200,seed:7});
for(const bad of [['abc'],['-5'],['0'],['50.7'],['1e3'],['10','xyz'],['10','0'],['10','-1'],[''],['10',''],['10','1','junk']])assert.throws(()=>parseArgs(bad),RangeError,'rejects '+JSON.stringify(bad));
for(const [g,s] of [[NaN,1],[0,1],[2.5,1],[2,NaN],[2,0]])assert.throws(()=>simulate(cards,g,s),RangeError);
// The CLI exits non-zero on bad input.
const cli=spawnSync(process.execPath,[fileURLToPath(new URL('../tools/balance-sim.mjs',import.meta.url)),'abc']);
assert.equal(cli.status,2);assert.match(String(cli.stderr),/positive whole number/);
// A pending choice blocks end(): the bot must answer Skysplit's split damage
// and pass the turn, not stall the duel to the turn cap as unfinished.
{
 const d=game(cards,'Stormhowl',lcg(5),null,'Ironcrypt',null);
 d.start([]);
 const p=d.s.players[0];
 p.hand=[cards.find(c=>c.id==='FN-077')];p.moon=9;p.max=9;p.board=Array(5).fill(null);
 playTurn(d);
 assert.equal(d.s.pending??null,null,'pending choice answered');
 assert.equal(d.s.active,1,'turn passed after the pending choice');
 assert.ok(d.s.players[1].hp<30,'split damage actually landed');
}
console.log('Balance simulator is deterministic and its win bookkeeping is consistent');
