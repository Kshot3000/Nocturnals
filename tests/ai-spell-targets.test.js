// The Normal practice AI and the balance bots aim spells with aiOption():
// friendly targets are listed first, but damage and bounce Rites must go to
// the enemy, buffs to a friend, and a spell that only hurts the caster is held.
import assert from 'node:assert/strict';
import {game} from '../engine.js';
import {catalog, playTurn} from '../tools/balance-sim.mjs';

const cards = catalog(), byId = id => cards.find(c => c.id === id);
let n = 0;
const unit = (c, extra = {}) => ({card: c, id: 70000 + (++n), hp: c.health, atk: c.attack, armour: 0, ready: false, attacked: false, born: 99, ...extra});
const wraith = byId('FN-007');

// The AI seat (1) to move, both boards holding one Alley Wraith.
function table(domain, hand, moon = 9) {
  const d = game(cards, 'Abyssal', () => .5, null, domain, null); d.start([]); d.end();
  const [h, ai] = d.s.players;
  for (const p of [h, ai]) { p.board.fill(null); p.relics = []; }
  h.board[0] = unit(wraith); ai.board[0] = unit(wraith);
  ai.hand = hand.map(byId); ai.moon = moon;
  return {d, h, ai};
}

// First Thunder (2 damage): enemy monster, never its own.
{
  const {d, h, ai} = table('Stormhowl', ['FN-075'], 1);
  assert.equal(ai.hand.length, 1);
  const j = d.aiOption(0);
  assert.equal(d.options(0)[j].side, 1, 'aiOption picks the enemy target');
  d.ai();
  assert.equal(ai.board[0].hp, 3, 'own monster untouched');
  assert.equal(h.board[0].hp, 1, 'enemy monster hit');
}
// Drag Under (return a monster to its owner's hand): bounces the enemy.
{
  const {d, h, ai} = table('Abyssal', ['FN-059'], 2);
  d.ai();
  assert.ok(ai.board[0], 'keeps its own monster on the board');
  assert.equal(h.board[0], null, 'returns the enemy monster');
}
// Seal the Tomb (friendly only): still cast on its own monster.
{
  const {d, ai} = table('Ironcrypt', ['FN-091'], 2);
  d.ai();
  assert.equal(ai.board[0].armour, 2, 'buff lands on a friend');
}
// A spell with no good option is held: The Garden Takes All destroys every
// cost-2-or-less monster on both sides, so with three of its own cheap
// monsters against one of the enemy's, casting it only hurts.
{
  const {d, h, ai} = table('Gravebloom', ['FN-048'], 9);
  ai.board[1] = unit(wraith); ai.board[2] = unit(wraith);
  assert.equal(d.aiOption(0), -1, 'every option is worse than holding it');
  d.ai();
  assert.ok(ai.hand.some(c => c.id === 'FN-048'), 'kept in hand');
  assert.equal(ai.board.filter(Boolean).length, 3);
  void h;
}
// The balance bot uses the same choice (it plays whichever seat is active).
{
  const {d, h, ai} = table('Stormhowl', ['FN-075'], 1);
  ai.board[0].ready = false; h.board[0].hp = 2;
  playTurn(d);
  assert.equal(ai.board[0].hp, 3, 'balance bot spares its own monster');
  assert.equal(h.board[0], null, 'and kills the enemy one');
}
// aiOption leaves the real duel untouched.
{
  const {d} = table('Stormhowl', ['FN-075'], 1);
  const before = JSON.stringify(d.s);
  d.aiOption(0);
  assert.equal(JSON.stringify(d.s), before);
}
console.log('AI spell targets: damage and bounce at the enemy, buffs at a friend, self-harming spells held, balance bot agrees');
