import assert from 'node:assert/strict';
import {game, domains} from '../engine.js';
import {aiSteps, actions, levels, lcg, runAI, score} from '../ai.js';
import {catalog} from '../tools/balance-sim.mjs';
import {bench} from '../tools/ai-bench.mjs';

const cards = catalog();
const fresh = (a = 'Abyssal', b = 'Stormhowl', seed = 7) => { const d = game(cards, a, lcg(seed), null, b, null); d.start([]); return d; };

// fork() is a private copy: identical at the start, independent afterwards.
{
  const d = fresh();
  const before = JSON.stringify(d.s);
  const f = d.fork(lcg(1));
  assert.equal(JSON.stringify(f.s), before);
  for (const a of actions(f)) if (a.kind === 'play') { f.play(a.i, a.j); break; }
  f.end();
  assert.equal(JSON.stringify(d.s), before, 'changes to the copy never reach the duel');
}

// Every level finishes the AI seat's turn and hands it back, for every god.
for (const level of levels) for (const a of domains) {
  const d = fresh(domains[(domains.indexOf(a) + 2) % 6], a, 11);
  d.end();                                       // pass the first turn to the AI seat
  assert.equal(d.s.active, 1);
  let steps = 0;
  for (const _ of aiSteps(d, level, lcg(3))) steps++;
  assert.ok(steps > 0, level + ' ' + a + ' yields visible steps');
  assert.ok(d.s.phase === 'finished' || d.s.active === 0, level + ' ' + a + ' ends its turn');
}

// No level ever plays the human's turn. The app reschedules the AI after the
// human answers a pending choice, which can still be the human's own turn
// (split damage, The Rent Is Due), so Easy and Hard must no-op on seat 0
// exactly like the engine's Normal policy.
for (const level of levels) {
  const d = fresh();
  assert.equal(d.s.active, 0);
  const before = JSON.stringify(d.s);
  let steps = 0;
  for (const _ of aiSteps(d, level, lcg(3))) steps++;
  assert.equal(steps, 0, level + ' yields nothing on the human turn');
  assert.equal(JSON.stringify(d.s), before, level + ' leaves the human turn untouched');
}

// Simulation tools may let a level play seat 0 instead (card-sim --bot).
// Asked for seat 0, every level plays only seat 0's turn and leaves seat 1's
// alone, and the same seed gives the same turn.
for (const level of levels) {
  const turn = () => { const d = fresh('Ironcrypt', 'Umbral', 13); for (const _ of aiSteps(d, level, lcg(9), 0)); return d; };
  const d = turn();
  assert.ok(d.s.phase === 'finished' || d.s.active === 1, level + ' plays and ends seat 0\'s turn when asked');
  assert.equal(JSON.stringify(turn().s), JSON.stringify(d.s), level + ' on seat 0 is reproducible');
  if (d.s.phase !== 'duel') continue;
  const before = JSON.stringify(d.s);
  let steps = 0;
  for (const _ of aiSteps(d, level, lcg(3), 0)) steps++;
  assert.equal(steps, 0, level + ' for seat 0 yields nothing on seat 1\'s turn');
  assert.equal(JSON.stringify(d.s), before, level + ' for seat 0 leaves seat 1\'s turn untouched');
}

// The benchmark refuses vacuous counts instead of printing 0.0% of 0 duels.
for (const bad of [0, -1, 1.5, NaN]) assert.throws(() => bench(cards, 'easy', bad), RangeError);
assert.throws(() => bench(cards, 'easy', 1, NaN), RangeError);

// Hard's lookahead cannot read its own upcoming draws: the same position with
// the AI's deck in a different order leads to the same choices.
{
  const pick = reverse => {
    const d = fresh('Gravebloom', 'Bloodmoon', 21);
    d.end();
    if (reverse) d.s.players[1].deck.reverse();
    const it = aiSteps(d, 'hard', lcg(5));
    it.next(); it.next();                        // settle, then the first real action
    return JSON.stringify(d.s.players.map(p => p.board.map(m => m?.card.id ?? null)).concat([d.s.players[0].hp]));
  };
  assert.equal(pick(false), pick(true));
}

// Scores favour winning and punish an open lethal.
{
  const d = fresh();
  const s = structuredClone(d.s);
  s.phase = 'finished'; s.winner = 0;
  assert.ok(score(s, 0) > 1e5 && score(s, 1) < -1e5);
}

// Strength order holds on a fixed sample: Easy < Normal < Hard.
const [easy, normal, hard] = levels.map(level => bench(cards, level, 1, 3));
assert.ok(easy.rate < normal.rate && normal.rate < hard.rate, JSON.stringify({easy: easy.rate, normal: normal.rate, hard: hard.rate}));
assert.ok(hard.msPerTurn < 250, 'Hard thinks fast enough for the browser: ' + hard.msPerTurn.toFixed(1) + ' ms');

console.log(`AI difficulty passed: easy ${(easy.rate * 100).toFixed(0)}%, normal ${(normal.rate * 100).toFixed(0)}%, hard ${(hard.rate * 100).toFixed(0)}% vs greedy baseline`);
