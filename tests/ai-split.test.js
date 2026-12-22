// Skysplit (FN-077): "Deal 4 damage split between any targets." The caster
// spends the points one at a time. When the practice AI (or a turn timeout)
// spends them, it now counts armour (each point is 1 damage, so armour soaks
// one point per point of armour), takes the win when the points reach the
// enemy Nightcaller, and kills the most valuable set of enemy monsters the
// points can finish before aiming the rest at the Nightcaller (aiChoice in
// engine.js). Before, it compared Health alone with the points left, hit the
// lowest-Health monster first and never checked for lethal.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';

const cards = JSON.parse(readFileSync(new URL('../data/first-night.json', import.meta.url))).cards;
const byId = id => cards.find(c => c.id === id);
let ids = 7000;
const unit = (id, extra = {}) => {
  const c = byId(id);
  return {card: c, id: ids++, hp: c.health, atk: c.attack, ready: true, attacked: false, born: 0, stalk: false, armour: 0, ...extra};
};
// Seat 0 (Stormhowl) has Skysplit's points pending against seat 1's board.
function split({enemy = [], hp = 30, left = 4, relics = []}) {
  const d = game(cards, 'Stormhowl', () => .5, null, 'Umbral', null); d.start([]);
  const [p, e] = d.s.players;
  for (const x of [p, e]) { x.board.fill(null); x.relics = []; }
  enemy.forEach((m, i) => { e.board[i] = m; });
  e.hp = hp; e.relics = relics;
  d.s.pending = {seat: 0, kind: 'split', left, card: 'Skysplit'};
  d.settle(0);
  assert.equal(d.s.pending, null, 'all points spent');
  return {d, e};
}
const cheap = 'FN-097';  // Doorstep Cat, 1 Moonlight 1/2
const big = 'FN-058';    // Old Pressure, 5 Moonlight 5/5

// Armour soaks a point each: 4 points can't kill a 4-Health monster with
// 1 armour, so they all go to the Nightcaller instead of being wasted.
{
  const {e} = split({enemy: [unit(big, {hp: 4, armour: 1})]});
  assert.equal(e.hp, 26, 'points go face');
  assert.equal(e.board[0].hp, 4, 'armoured monster untouched');
}
// Armour counted the other way too: 3 Health + 1 armour dies to 4 points.
{
  const {e} = split({enemy: [unit(big, {hp: 3, armour: 1})]});
  assert.equal(e.board[0], null, 'armoured monster killed');
  assert.equal(e.hp, 30);
}
// Lethal beats a kill.
{
  const {d, e} = split({enemy: [unit(cheap, {hp: 1})], hp: 3});
  assert.ok(e.hp <= 0); assert.equal(d.s.winner, 0, 'Skysplit wins the duel');
}
// A shield soaks points first, so 3 Health behind 2 shield is not lethal for 4.
{
  const d0 = game(cards, 'Stormhowl', () => .5, null, 'Umbral', null); d0.start([]);
  const {e} = (() => {
    const d = d0, [p, e] = d.s.players;
    for (const x of [p, e]) { x.board.fill(null); x.relics = []; }
    e.board[0] = unit(cheap, {hp: 1}); e.hp = 3; e.shield = 2;
    d.s.pending = {seat: 0, kind: 'split', left: 4, card: 'Skysplit'}; d.settle(0);
    return {e};
  })();
  assert.equal(e.board[0], null, 'takes the kill when lethal is out of reach');
  assert.equal(d0.s.winner, null);
}
// Last Candle saves the Nightcaller once, so 4 points need Health 3 or less.
{
  const candle = {card: byId('FN-118'), durability: byId('FN-118').durability ?? 1};
  const {d, e} = split({enemy: [unit(cheap, {hp: 1})], hp: 4, relics: [candle]});
  assert.equal(e.board[0], null, 'kills instead of hitting into the candle');
  assert.equal(d.s.winner, null);
  const won = split({enemy: [], hp: 3, relics: [{card: byId('FN-118'), durability: 1}]});
  assert.equal(won.d.s.winner, 0, '3 Health + candle falls to 4 points');
}
// Most valuable kill: a 3-Health 5-cost monster over a 1-Health 1-cost one.
{
  const {e} = split({enemy: [unit(cheap, {hp: 1}), unit(big, {hp: 3})], left: 3});
  assert.equal(e.board[1], null, 'the big monster falls');
  assert.ok(e.board[0], 'the small one stays');
}
// Two kills when the points cover both.
{
  const {e} = split({enemy: [unit(cheap, {hp: 1}), unit(big, {hp: 3})]});
  assert.deepEqual(e.board.slice(0, 2), [null, null]);
}
// Hidden (Stalk) monsters can't be chosen at all.
{
  const {e} = split({enemy: [unit(cheap, {hp: 1, stalk: true})]});
  assert.ok(e.board[0]); assert.equal(e.hp, 26);
}
console.log('Skysplit AI counts armour, takes lethal and picks the most valuable kills');
