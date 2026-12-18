// Eclipse Shard timing: the Normal practice AI and the balance bot spend the
// second player's one-use Eclipse Shard only on a turn where its extra
// Moonlight lets the hand (plus the Moonrite) use more Moonlight than it could
// without it (aiShard in engine.js). Before, both spent it on their first
// action of the game, even with nothing to buy.
import assert from 'node:assert/strict';
import {game, moonPhases} from '../engine.js';
import {catalog, playTurn} from '../tools/balance-sim.mjs';

const cards = catalog(), byId = id => cards.find(c => c.id === id);
const cat = 'FN-097';        // Doorstep Cat, 1 Moonlight, no text
const skeleton = 'FN-099';   // Polite Skeleton, 2 Moonlight, no text

// The AI seat (1) to move on its first turn, empty boards, a chosen hand.
// Full Moon by default, so summons cost their printed price. Gravebloom's
// Moonrite needs no target, so it is always an option at 2; Umbral's needs a
// friendly monster.
const phase = name => moonPhases.find(m => m.name === name);
function table(hand, moon, domain = 'Umbral', moonPhase = 'Full Moon') {
  const d = game(cards, 'Umbral', () => .5, null, domain, null); d.start([]); d.end();
  d.s.moonPhase = phase(moonPhase);
  const [h, ai] = d.s.players;
  for (const p of [h, ai]) { p.board.fill(null); p.relics = []; }
  ai.hand = hand.map(byId); ai.moon = moon; ai.max = moon; ai.rite = false;
  assert.equal(d.s.active, 1); assert.equal(ai.shard, true, 'the second player holds the Eclipse Shard');
  return {d, ai};
}
const board = p => p.board.filter(Boolean).map(m => m.card.id).sort();

// Nothing to buy: one Moonlight, one 1-cost card, and Umbral's Moonrite has
// no friendly monster to target yet. The shard is kept.
{
  const {d, ai} = table([cat], 1);
  assert.equal(d.riteOptions().length, 0);
  const before = JSON.stringify(d.s);
  assert.equal(d.aiShard(), false, 'a second Moonlight buys nothing with one 1-cost card');
  assert.equal(JSON.stringify(d.s), before, 'aiShard works on a copy');
  d.ai();
  assert.equal(ai.shard, true, 'Normal AI keeps the shard');
  assert.deepEqual(board(ai), [cat], 'and still plays its Cat');
}
// The shard turns one Moonlight into a Polite Skeleton.
{
  const {d, ai} = table([skeleton], 1);
  assert.equal(d.aiShard(), true);
  d.ai();
  assert.equal(ai.shard, false, 'shard spent');
  assert.deepEqual(board(ai), [skeleton]);
}
// Two cheap cards: 3 Moonlight plays one Skeleton, 4 plays both.
{
  const {d, ai} = table([skeleton, skeleton], 3);
  assert.equal(d.aiShard(), true, 'the shard makes room for the second Skeleton');
  d.ai();
  assert.deepEqual(board(ai), [skeleton, skeleton]);
}
// The Moonrite counts as something to buy: a Cat plus Gravebloom's 2-cost
// Moonrite needs 3 Moonlight.
{
  const {d} = table([cat], 2, 'Gravebloom');
  assert.equal(d.riteOptions().length > 0, true);
  assert.equal(d.aiShard(), true, 'Cat + Moonrite fits only with the shard');
  d.s.players[1].rite = true;
  assert.equal(d.aiShard(), false, 'not once the Moonrite is used this turn');
}
// Waxing Moon takes 1 off the first summon only: at 3 Moonlight one Skeleton
// costs 1 and the second 2, so both fit without the shard; at 2 they need it.
{
  assert.equal(table([skeleton, skeleton], 3, 'Umbral', 'Waxing Moon').d.aiShard(), false, 'Waxing: 1 + 2 fits in 3');
  assert.equal(table([skeleton, skeleton], 2, 'Umbral', 'Waxing Moon').d.aiShard(), true, 'Waxing: 1 + 2 needs the shard at 2');
  assert.equal(table([skeleton], 1, 'Umbral', 'Waxing Moon').d.aiShard(), false, 'Waxing: one Skeleton costs 1');
  const {d, ai} = table([skeleton, skeleton], 2, 'Umbral', 'Waxing Moon');
  d.ai();
  assert.deepEqual(board(ai), [skeleton, skeleton], 'Waxing: shard spent, both Skeletons summoned');
}
// Already enough Moonlight for everything: keep it.
{
  const {d} = table([cat, skeleton], 9);
  assert.equal(d.aiShard(), false);
}
// No shard, no spend; and the first seat never has one.
{
  const {d, ai} = table([skeleton], 1);
  ai.shard = false;
  assert.equal(d.aiShard(), false);
}
// The balance bot uses the same rule.
{
  const {d, ai} = table([cat], 1);
  playTurn(d);
  assert.equal(ai.shard, true, 'balance bot keeps the shard when it buys nothing');
  const t = table([skeleton], 1);
  playTurn(t.d);
  assert.equal(t.ai.shard, false, 'balance bot spends it for the Skeleton');
  assert.deepEqual(board(t.ai), [skeleton]);
}
console.log('AI Eclipse Shard timing: kept when it buys nothing, spent when it adds a play');
