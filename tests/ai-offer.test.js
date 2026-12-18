// Eclipse Offering: under the Eclipse, the Normal practice AI and the balance
// bot offer a monster for 2 Moonlight only when that Moonlight lets the hand
// (plus the Moonrite) use more than it could without it, and the monster's
// cost is below that gain in Moonlight used (a token counts as 0; aiOffer in
// engine.js). Before, the AI offered only at 2 Moonlight or less, which the
// Eclipse rounds almost never reach, so it effectively never offered.
import assert from 'node:assert/strict';
import {game, moonPhases} from '../engine.js';
import {catalog, playTurn} from '../tools/balance-sim.mjs';

const cards = catalog(), byId = id => cards.find(c => c.id === id);
const cat = 'FN-097';        // Doorstep Cat, 1 Moonlight 1/2, no text
const skeleton = 'FN-099';   // Polite Skeleton, 2 Moonlight 2/3, no text
const pressure = 'FN-058';   // Old Pressure, Abyssal, 5 Moonlight 5/5, no text

const phase = name => moonPhases.find(m => m.name === name);
let ids = 9000;
const unit = (id, {ready = true, token = false} = {}) => {
  const c = byId(id);
  return {card: c, id: ids++, hp: c.health, atk: c.attack, ready, attacked: false, born: 0, stalk: false, armour: 0, ...(token ? {token: true} : {})};
};
// The Abyssal AI seat (1) to move under the Eclipse, with its Moonrite
// already used so only the hand counts.
function table({hand, board, moon, moonPhase = 'Eclipse'}) {
  const d = game(cards, 'Umbral', () => .5, null, 'Abyssal', null); d.start([]); d.end();
  d.s.moonPhase = phase(moonPhase);
  const [h, ai] = d.s.players;
  for (const p of [h, ai]) { p.board.fill(null); p.relics = []; }
  board.forEach((m, i) => { ai.board[i] = m; });
  ai.hand = hand.map(byId); ai.moon = moon; ai.max = moon; ai.rite = true; ai.shard = false;
  assert.equal(d.s.active, 1);
  return {d, ai};
}
const onBoard = p => p.board.filter(Boolean).map(m => m.card.id).sort();

// A Cat turns 3 Moonlight into 5: Old Pressure comes down.
{
  const {d, ai} = table({hand: [pressure], board: [unit(cat)], moon: 3});
  const before = JSON.stringify(d.s);
  assert.equal(d.aiOffer(), 0, 'offer the Cat for Old Pressure');
  assert.equal(JSON.stringify(d.s), before, 'aiOffer works on a copy');
  d.ai();
  assert.equal(ai.offered, true, 'Normal AI offers');
  assert.deepEqual(onBoard(ai), [pressure], 'and summons Old Pressure with the Moonlight');
}
// The gain is the extra Moonlight the hand can use. Two Skeletons in hand at
// 3 Moonlight: offering lifts use from 2 to 4, a gain of 2. A Cat (cost 1) is
// worth giving up for that; a Skeleton on the board (cost 2) is not.
{
  const {d, ai} = table({hand: [skeleton, skeleton], board: [unit(skeleton)], moon: 3});
  assert.equal(d.aiOffer(), -1, 'a 2-cost monster is not traded for 2 more Moonlight used');
  d.ai();
  assert.equal(ai.offered, false);
  assert.deepEqual(onBoard(ai), [skeleton, skeleton], 'one Skeleton played, the board one kept');
  assert.equal(table({hand: [skeleton, skeleton], board: [unit(cat)], moon: 3}).d.aiOffer(), 0, 'a Cat is');
}
// Old Pressure at 3 Moonlight uses 5 instead of 0, so even a Skeleton goes.
{
  const {d, ai} = table({hand: [pressure], board: [unit(skeleton)], moon: 3});
  assert.equal(d.aiOffer(), 0);
  d.ai();
  assert.deepEqual(onBoard(ai), [pressure]);
}
// A token is worth nothing, so it goes even when a monster would not.
{
  const {d} = table({hand: [pressure], board: [unit(skeleton, {token: true})], moon: 3});
  assert.equal(d.aiOffer(), 0, 'a token is offered');
}
// Nothing to buy: the hand is already affordable, or still unaffordable.
{
  assert.equal(table({hand: [skeleton], board: [unit(cat)], moon: 3}).d.aiOffer(), -1, 'Skeleton already fits in 3');
  assert.equal(table({hand: [pressure], board: [unit(cat)], moon: 2}).d.aiOffer(), -1, '2 + 2 still cannot pay 5');
  assert.equal(table({hand: [], board: [unit(cat)], moon: 3}).d.aiOffer(), -1, 'empty hand');
}
// Only under the Eclipse, and only once a turn.
{
  assert.equal(table({hand: [pressure], board: [unit(cat)], moon: 3, moonPhase: 'Full Moon'}).d.aiOffer(), -1, 'no Offering outside the Eclipse');
  const {d, ai} = table({hand: [pressure], board: [unit(cat)], moon: 3});
  ai.offered = true;
  assert.equal(d.aiOffer(), -1, 'already offered this turn');
}
// A full board blocks every summon; offering a Cat frees a slot and pays for
// a Polite Skeleton.
{
  const {d, ai} = table({hand: [skeleton], board: [cat, cat, cat, cat, cat].map(id => unit(id)), moon: 1});
  assert.equal(d.options(0).length, 0, 'no free slot');
  assert.notEqual(d.aiOffer(), -1, 'the Offering makes room and pays');
  d.ai();
  assert.equal(onBoard(ai).filter(id => id === skeleton).length, 1, 'Skeleton summoned into the freed slot');
}
// Choice of victim: the token first, then a monster that cannot attack this
// turn before one that can.
{
  const {d} = table({hand: [pressure], board: [unit(cat), unit(skeleton, {token: true}), unit(cat, {ready: false})], moon: 3});
  assert.equal(d.aiOffer(), 1, 'the token goes first');
  const t = table({hand: [pressure], board: [unit(cat), unit(cat, {ready: false})], moon: 3});
  assert.equal(t.d.targets(0).length > 0, true); assert.equal(t.d.targets(1).length, 0);
  assert.equal(t.d.aiOffer(), 1, 'the Cat that cannot attack yet is offered, not the ready one');
}
// The balance bot uses the same rule.
{
  const {d, ai} = table({hand: [pressure], board: [unit(cat)], moon: 3});
  playTurn(d);
  assert.equal(ai.offered, true, 'balance bot offers');
  assert.deepEqual(onBoard(ai), [pressure]);
  const k = table({hand: [skeleton, skeleton], board: [unit(skeleton)], moon: 3});
  playTurn(k.d);
  assert.equal(k.ai.offered, false, 'balance bot keeps the Skeleton');
}
console.log('AI Eclipse Offering: offers a token or cheaper monster only when the Moonlight buys a play');
