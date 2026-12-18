// Attack before a sweeper: the Normal practice AI and the balance bots hold a
// Rite or Nightmare that would kill one of their own ready attackers until
// after the attacks, keep its Moonlight back, and then cast it on the
// post-combat board (aiHoldsFire in engine.js).
import assert from 'node:assert/strict';
import {game} from '../engine.js';
import {catalog, playTurn} from '../tools/balance-sim.mjs';

const cards = catalog(), byId = id => cards.find(c => c.id === id);
let n = 0;
const unit = (c, extra = {}) => ({card: c, id: 80000 + (++n), hp: c.health, atk: c.attack, armour: 0, ready: true, attacked: false, born: 0, ...extra});
const wraith = byId('FN-007');     // Alley Wraith, 3/3, no text
const bleeds = 'FN-032';           // Everyone Bleeds: deal 3 damage to every monster (5 Moonlight)

// The AI seat (1) to move. The enemy has three Alley Wraiths at 30 Health; the
// AI has one ready Alley Wraith (dies to Everyone Bleeds) and holds the spell.
function table(hand, moon) {
  const d = game(cards, 'Umbral', () => .5, null, 'Bloodmoon', null); d.start([]); d.end();
  const [h, ai] = d.s.players;
  for (const p of [h, ai]) { p.board.fill(null); p.relics = []; }
  h.board[0] = unit(wraith); h.board[1] = unit(wraith); h.board[2] = unit(wraith);
  ai.board[0] = unit(wraith);
  ai.hand = hand.map(byId); ai.moon = moon; ai.max = moon;
  h.hp = 30; ai.hp = 30;
  return {d, h, ai};
}

// aiHoldsFire flags the sweeper while the own Wraith can still attack, and
// leaves the real duel untouched.
{
  const {d, ai} = table([bleeds], 5);
  const j = d.aiOption(0);
  assert.ok(j >= 0, 'Everyone Bleeds is worth casting into three enemy Wraiths');
  const before = JSON.stringify(d.s);
  assert.equal(d.aiHoldsFire(0, j), true, 'held: it would kill a ready attacker');
  assert.equal(JSON.stringify(d.s), before, 'aiHoldsFire works on a copy');
  ai.board[0].ready = false;
  assert.equal(d.aiHoldsFire(0, j), false, 'not held once the Wraith cannot attack');
}
// Normal AI: the Wraith attacks first, then Everyone Bleeds clears the board.
{
  const {d, h, ai} = table([bleeds], 5);
  d.ai();
  assert.ok(!ai.hand.some(c => c.id === bleeds), 'Everyone Bleeds was cast');
  assert.ok(ai.discard.some(c => c.id === bleeds));
  assert.equal(h.board.filter(Boolean).length, 0, 'enemy board cleared');
  // The Wraith struck before dying: its attack event comes before the cast.
  const ev = d.s.events, cast = ev.findIndex(e => e.type === 'play' && e.card?.id === bleeds);
  assert.ok(cast > 0, 'the cast is in the event stream');
  assert.ok(ev.slice(0, cast).some(e => e.type === 'attack' && e.seat === 1), 'the Wraith attacked before the sweeper');
  assert.ok(ai.board[0] === null, 'own Wraith gone too');
}
// The held spell's Moonlight is kept: with 7 Moonlight and a 6-cost monster
// in hand, the AI does not spend it before attacking, so it can still cast
// Everyone Bleeds (5) afterwards.
{
  const big = cards.find(c => c.type === 'Monster' && c.cost === 6 && c.domain === 'Moonless');
  assert.ok(big, 'a 6-cost Moonless monster exists');
  const {d, h, ai} = table([bleeds, big.id], 7);
  d.ai();
  assert.ok(ai.discard.some(c => c.id === bleeds), 'Everyone Bleeds still cast after the attacks');
  assert.equal(h.board.filter(Boolean).length, 0);
}
// Every held spell keeps its own Moonlight back (the sum, not the costliest).
// Two copies of Everyone Bleeds stand in for two held sweepers: with 12
// Moonlight (11 plus the Moon Shard), 10 is kept, so a 4-cost monster waits until after the attacks.
{
  const three = cards.find(c => c.type === 'Monster' && c.cost === 4 && !c.text);
  assert.ok(three, 'a plain 4-cost monster exists');
  const {d, ai} = table([bleeds, bleeds, three.id], 11);
  // Both copies are the same catalog object, as in a real deck: each hand slot still reserves.
  const steps = d.aiSteps(); let firstCast = null;
  for (const _ of steps) { if (firstCast === null && ai.discard.some(c => c.id === bleeds)) firstCast = ai.board.some(m => m?.card.id === three.id); }
  assert.equal(firstCast, false, 'the monster was not played before the held sweepers');
}
// With nothing ready to attack there is nothing to wait for: cast at once.
{
  const {d, h, ai} = table([bleeds], 5);
  ai.board[0].ready = false;
  const steps = [];
  for (const _ of d.aiSteps()) steps.push(ai.discard.some(c => c.id === bleeds));
  assert.ok(ai.discard.some(c => c.id === bleeds));
  assert.equal(h.board.filter(Boolean).length, 0);
}
// The balance bot (both seats of card-sim and balance-sim) does the same:
// its Wraith hits the enemy Nightcaller, then the sweeper lands.
{
  const {d, h, ai} = table([bleeds], 5);
  playTurn(d);
  assert.equal(h.hp, 27, 'balance bot attacks face with the Wraith first');
  assert.ok(ai.discard.some(c => c.id === bleeds), 'then casts Everyone Bleeds');
  assert.equal(h.board.filter(Boolean).length, 0);
}
console.log('AI hold fire: sweepers wait for the own attackers, Moonlight kept back, balance bot agrees');
