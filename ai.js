// Practice opponent difficulty. Normal is the engine's own aiSteps(). Easy
// plays loosely; Hard looks ahead by trying each legal action on a private
// copy of the duel, finishing the turn with the Normal policy, and keeping the
// action whose result scores best. Like aiSteps(), each yield is one visible
// action so clients can pace and animate the turn.
//
// Hidden information: the copy reshuffles the AI's own deck, so lookahead
// cannot read its upcoming draws, and the score never reads the opponent's
// hand or deck.

import {hasKeyword} from './engine.js';

export const levels = Object.freeze(['easy', 'normal', 'hard']);

export const lcg = seed => { let n = seed >>> 0; return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296); };

// `seat` is the practice seat (1) unless a simulation tool lets the AI play
// both sides; every level only ever acts on that seat's own turn.
export function aiSteps(d, level = 'normal', random = Math.random, seat = 1) {
  if (level === 'easy') return easySteps(d, random, seat);
  if (level === 'hard') return hardSteps(d, random, seat);
  return d.aiSteps(seat);
}

export function runAI(d, level = 'normal', random = Math.random, seat = 1) {
  for (const _ of aiSteps(d, level, random, seat));
}

// Every legal action for the active seat, as replayable descriptions.
export function actions(d) {
  const {s} = d, me = s.players[s.active];
  if (s.phase !== 'duel' || s.pending) return [];
  const out = [];
  me.hand.forEach((c, i) => d.options(i).forEach((o, j) => out.push({kind: 'play', i, j, cost: c.cost})));
  me.board.forEach((m, slot) => { if (m) for (const target of d.targets(slot)) out.push({kind: 'attack', slot, target}); });
  d.riteOptions().forEach((_, j) => out.push({kind: 'rite', j}));
  d.relicActions().forEach((_, j) => out.push({kind: 'relic', j}));
  d.offeringOptions().forEach(o => out.push({kind: 'offer', slot: o.slot}));
  if (me.shard) out.push({kind: 'shard'});
  return out;
}

export function apply(d, a) {
  switch (a.kind) {
    case 'play': return d.play(a.i, a.j);
    case 'attack': return d.attack(a.slot, a.target);
    case 'rite': return d.rite(a.j);
    case 'relic': return d.useRelic(a.j);
    case 'offer': return d.offer(a.slot);
    case 'shard': return d.shard();
    case 'end': return d.end();
  }
  return false;
}

// How good a position is for `seat`. Only public facts and the seat's own hand.
export function score(s, seat) {
  const me = s.players[seat], foe = s.players[1 - seat];
  if (s.phase === 'finished') return s.winner === seat ? 1e6 : s.winner === 'draw' ? 0 : -1e6;
  const unit = m => m ? m.atk * 1.5 + m.hp + (hasKeyword(m, 'Guard') ? 1.5 : 0) + (m.stalk ? 1 : 0) + (m.armour || 0) : 0;
  const side = p => p.board.reduce((n, m) => n + unit(m), 0);
  const reach = p => p.board.reduce((n, m) => n + (m ? m.atk : 0), 0);
  let v = (me.hp - foe.hp) * 2 + side(me) - side(foe) * 1.2 + me.hand.length * 1.5 - (foe.handCount ?? foe.hand.length) * 0.5;
  v += (me.relics?.length || 0) * 2 - (foe.relics?.length || 0) * 2;
  if (reach(foe) >= me.hp) v -= 400;                       // the foe threatens lethal next turn
  if (reach(me) >= foe.hp) v += 60;                        // we threaten lethal
  v += Math.max(0, 10 - foe.hp) * 4;                       // pressure on a low Nightcaller
  return v;
}

// A private copy that cannot see the AI's own next draws.
function privateCopy(d, rand) {
  const f = d.fork(rand), me = f.s.players[f.s.active];
  me.deck.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));   // forget the real order first
  for (let i = me.deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [me.deck[i], me.deck[j]] = [me.deck[j], me.deck[i]]; }
  return f;
}

// Finish the turn on a copy with the engine's Normal policy, then score it.
function rollout(f, seat) {
  for (const _ of f.aiSteps(seat));
  return judge(f, seat);
}

// Score the position after the foe's likely answer. Only its board can be
// simulated: its hand is hidden, so the copy plays no cards for it and just
// attacks with what is already on the table (a lethal swing at the
// Nightcaller, otherwise a clean kill, otherwise face), then the result is
// scored for `seat`. Through targets() and strikePreview() this sees Guard,
// Stalk, armour, the element wheel and Venom the way the real attack rules
// do, which the static lethal check in score() cannot.
export function judge(f, seat) {
  if (f.s.phase !== 'duel' || f.s.active === seat) return score(f.s, seat);
  replyAttacks(f);
  return score(f.s, seat);
}

export function replyAttacks(f) {
  const {s} = f;
  f.settle();
  if (s.phase !== 'duel' || s.pending) return;
  const foe = s.active, me = s.players[foe], them = s.players[1 - foe];
  const ready = () => me.board.flatMap((m, slot) => m && f.targets(slot).length ? [slot] : []);
  for (let n = 0; n < 5 && s.phase === 'duel' && !s.pending; n++) {
    const slots = ready();
    if (!slots.length) return;
    const reach = slots.reduce((t, slot) => t + (f.targets(slot).includes(-1) ? f.attackValue(foe, slot) : 0), 0);
    const slot = slots[0], t = f.targets(slot);
    let target = t.includes(-1) && reach >= them.hp ? -1 : null;
    if (target === null) {
      const kill = t.filter(i => i >= 0).find(i => f.strikePreview(slot, i).kills);
      target = kill ?? (t.includes(-1) ? -1 : t[0]);
    }
    if (!f.attack(slot, target)) return;
  }
}

function* hardSteps(d, random, seat) {
  const {s} = d;
  if (s.active !== seat || s.phase !== 'duel') return;   // never play the human's turn
  d.settle(seat); yield;
  for (let step = 0; step < 40 && s.phase === 'duel' && s.active === seat && !s.pending; step++) {
    const options = [...actions(d), {kind: 'end'}];
    let best = options.at(-1), bestValue = -Infinity;
    for (const a of options) {
      const rand = lcg(Math.floor(random() * 2 ** 31));
      const f = privateCopy(d, rand);
      if (!apply(f, a)) continue;
      const v = a.kind === 'end' ? judge(f, seat) : rollout(f, seat);
      if (v > bestValue + 1e-9) { bestValue = v; best = a; }
    }
    apply(d, best);
    d.settle(seat);
    yield;
    if (best.kind === 'end') return;
  }
  if (s.phase === 'duel' && s.active === seat && !s.pending) { d.end(); yield; }
}

function* easySteps(d, random, seat) {
  const {s} = d;
  if (s.active !== seat || s.phase !== 'duel') return;   // never play the human's turn
  d.settle(seat); yield;
  const pick = list => list[Math.floor(random() * list.length)];
  for (let n = 0; n < 12 && s.phase === 'duel' && s.active === seat && !s.pending; n++) {
    const plays = actions(d).filter(a => a.kind === 'play');
    if (random() < 0.5) { const wins = d.winningStrikes(); if (wins.length) { for (const {slot} of wins) { d.attack(slot, -1); yield; } return; } }
    if (!plays.length || random() < 0.08) break;            // sometimes holds cards back
    plays.sort((a, b) => b.cost - a.cost);
    apply(d, random() < 0.7 ? plays[0] : pick(plays)); d.settle(seat); yield;
  }
  for (let slot = 0; slot < 5 && s.phase === 'duel' && s.active === seat && !s.pending; slot++) {
    const t = d.targets(slot);
    if (!t.length || random() < 0.08) continue;             // sometimes forgets to attack
    d.attack(slot, t.includes(-1) && random() < 0.6 ? -1 : pick(t)); d.settle(seat); yield;
  }
  if (s.phase === 'duel' && s.active === seat && !s.pending) { d.end(); yield; }
}
