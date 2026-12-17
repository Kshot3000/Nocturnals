// Hard practice AI looks one reply ahead: before choosing, it lets the foe's
// board attack on a private copy (board only, the foe's hand stays hidden)
// and scores what is left. So it blocks lethal with a Guard instead of
// playing the bigger monster the static score prefers.
import assert from 'node:assert/strict';
import {game, moonPhases} from '../engine.js';
import {runAI, lcg, judge, replyAttacks, score} from '../ai.js';
import {catalog} from '../tools/balance-sim.mjs';

const cards = catalog(), byId = id => cards.find(c => c.id === id);
const unit = (c, n) => ({card: c, id: 90000 + n, hp: c.health, atk: c.attack, armour: 0, ready: true, attacked: false, born: 0});

function position(seed) {
  const d = game(cards, 'Stormhowl', lcg(seed), null, 'Ironcrypt', null);
  d.start([]); d.end();                                  // the AI seat (1) is active
  const [foe, me] = d.s.players;
  for (const p of [foe, me]) { p.board.fill(null); p.relics = []; p.discard = []; }
  foe.board[0] = unit(byId('FN-007'), 1); foe.board[1] = unit(byId('FN-007'), 2);   // two 3/3s: 6 damage next turn
  foe.hp = 30; me.hp = 5;
  me.hand = [byId('FN-058'), byId('FN-056')];           // Old Pressure 5/5 (5) or Bell Diver 1/4 Guard (2)
  me.moon = 5; d.s.moonPhase = moonPhases[3];             // only one of them fits
  return d;
}

for (const seed of [1, 2, 3, 4, 5]) {
  const d = position(seed);
  runAI(d, 'hard', lcg(seed));
  const me = d.s.players[1];
  assert.ok(me.board.some(m => m?.card.id === 'FN-056'), 'seed ' + seed + ': Hard plays the Guard');
  assert.equal(d.s.active, 0, 'and ends its turn');
  // The foe's board alone can no longer kill it.
  const f = d.fork(lcg(9)); replyAttacks(f);
  assert.ok(f.s.players[1].hp > 0, 'seed ' + seed + ': survives the foe\'s attacks');
}

// The static score alone cannot tell the two plays apart (both leave lethal
// "on the board" by its count); the reply sees the Guard.
{
  const play = id => { const d = position(1), f = d.fork(lcg(2)), i = f.s.players[1].hand.findIndex(c => c.id === id); f.play(i, 0); f.end(); return f; };
  const big = play('FN-058'), guard = play('FN-056');
  assert.ok(score(big.s, 1) > score(guard.s, 1), 'static score prefers the 5/5');
  assert.ok(judge(guard, 1) > judge(play('FN-058'), 1), 'reply-aware score prefers the Guard');
}

// The reply never reads or plays the foe's hand.
{
  const d = position(3), f = d.fork(lcg(4)); f.end();
  const hand = JSON.stringify(f.s.players[0].hand.map(c => c.id));
  replyAttacks(f);
  assert.equal(JSON.stringify(f.s.players[0].hand.map(c => c.id)), hand, 'foe hand untouched');
}
console.log('Hard AI reply lookahead: blocks lethal with Guard across seeds; foe hand never used');
