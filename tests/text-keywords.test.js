import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game, hasKeyword} from '../engine.js';
import {score} from '../ai.js';

// A keyword printed as its own sentence in a card's rules text ("Drain.
// Guard.") must work even when the card's keyword list leaves it out. The
// engine honours such keywords through hasKeyword(); code outside the engine
// (the Hard practice AI's position score) must ask hasKeyword() too, never
// card.keywords directly.
const sets = ['first-night', 'awakening', 'witching-hour', 'long-procession', 'lantern-fair', 'before-dawn'];
const all = sets.flatMap(set => JSON.parse(readFileSync(new URL('../data/' + set + '.json', import.meta.url))).cards);
const keywordNames = [...new Set(all.flatMap(c => c.keywords.map(k => k.split(' ')[0])))].filter(k => k !== 'Last');

// 1. Every text-only keyword in the catalog is recognised by hasKeyword.
const textOnly = [];
for (const c of all) for (const k of keywordNames) {
  const sentence = new RegExp('(^|\\. )' + k + '( \\d+)?\\.');
  if (!sentence.test(c.text) || c.keywords.some(x => x.split(' ')[0] === k)) continue;
  textOnly.push(c.id + ' ' + k);
  assert.ok(hasKeyword({card: c}, k), c.id + ' ' + c.name + ' prints ' + k + ' in its text, so hasKeyword must report it');
}
assert.deepEqual(textOnly, ['FN-026 Guard'], 'only Leech Monk grants a keyword by text alone; a new one needs an engine hook');
assert.equal(hasKeyword(null, 'Guard'), false);
assert.equal(hasKeyword({card: all.find(c => c.id === 'FN-001')}, 'Guard'), all.find(c => c.id === 'FN-001').keywords.includes('Guard'));

// 2. The Hard AI scores Leech Monk as the Guard it is.
const monk = all.find(c => c.id === 'FN-026');
const listed = {...monk, id: 'TEST-MONK', keywords: ['Drain', 'Guard']};
const seeded = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const position = card => {
  const d = game(all, 'Bloodmoon', seeded(3), null, 'Umbral', null);
  d.start([]);
  const [p, e] = d.s.players;
  p.board.fill(null); e.board.fill(null);
  p.board[0] = {card, id: 900, hp: card.health, atk: card.attack, armour: 0, ready: false, attacked: false, born: 0, stalk: false};
  return d.s;
};
assert.equal(score(position(monk), 0), score(position(listed), 0), 'Leech Monk counts as a Guard in the Hard AI score');
assert.ok(score(position(monk), 0) > score(position({...monk, id: 'TEST-PLAIN', text: 'Drain.'}), 0), 'and the Guard bonus is real');

// 3. The engine's own attack rules agree: an enemy must strike Leech Monk first.
{
  const d = game(all, 'Umbral', seeded(5), null, 'Bloodmoon', null);
  d.start([]);
  const [p, e] = d.s.players;
  p.board.fill(null); e.board.fill(null); p.relics = []; e.relics = [];
  p.board[0] = {card: {...all.find(c => c.type === 'Monster' && !c.text && c.attack > 0), id: 'TEST-A'}, id: 901, hp: 5, atk: 2, armour: 0, ready: true, attacked: false, born: 0, stalk: false};
  p.board[0].hp = p.board[0].card.health;
  e.board[2] = {card: monk, id: 902, hp: monk.health, atk: monk.attack, armour: 0, ready: false, attacked: false, born: 0, stalk: false};
  assert.deepEqual(d.targets(0), [2], 'Leech Monk guards its Nightcaller');
}

// 4. The other direction: every keyword the engine plays from a card's
// keyword list is printed on the card, so no rule is hidden from players.
// Keywords print as their own sentence ("Stalk.", "Armoured 1."); Last
// Scream prints as a named ability ("Last Scream: ...").
const unprinted = all.filter(c => c.keywords.some(k => !new RegExp('(^|[.!] )' + k + (k === 'Last Scream' ? ':' : '\\.')).test(c.text)))
  .map(c => c.id + ' ' + c.name);
assert.deepEqual(unprinted, [], 'every listed keyword is printed in the card text');

// 5. The three cards whose text used to leave a keyword out play as printed:
// Vesperfang strikes the turn it lands, Petal Wraith and Gear Ghost arrive hidden.
{
  const byId = id => all.find(c => c.id === id);
  for (const [id, stalk, ready] of [['FN-003', true, true], ['FN-041', true, false], ['FN-090', true, false]]) {
    const c = byId(id);
    const d = game(all, c.domain, seeded(11), null, 'Bloodmoon', null);
    d.start([]);
    const p = d.s.players[d.s.active];
    p.board.fill(null); p.relics = []; p.moon = 9; p.max = 9; p.hand = [c];
    const i = d.options(0).findIndex(o => o.kind === 'summon');
    assert.ok(i >= 0 && d.play(0, i), id + ' can be summoned');
    const m = p.board.find(x => x?.card.id === id);
    assert.equal(m.stalk, stalk, id + ' ' + c.name + ' arrives with Stalk as printed');
    assert.equal(m.ready, ready, id + ' ' + c.name + (ready ? ' has Frenzy as printed' : ' must wait a turn'));
  }
}

console.log('Text-only keywords: ' + textOnly.join(', ') + ' honoured by the engine and the Hard AI score; every listed keyword is printed');
