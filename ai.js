// Practice opponent difficulty. Normal is the engine's own aiSteps(). Easy
// plays loosely; Hard looks ahead by trying each legal action on a private
// copy of the duel, finishing the turn with the Normal policy, and keeping the
// action whose result scores best. Like aiSteps(), each yield is one visible
// action so clients can pace and animate the turn.
//
// Hidden information: the copy reshuffles the AI's own deck, so lookahead
// cannot read its upcoming draws, and the score never reads the opponent's
// hand or deck.

export const levels = Object.freeze(['easy', 'normal', 'hard']);

export const lcg = seed => { let n = seed >>> 0; return () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296); };

export function aiSteps(d, level = 'normal', random = Math.random) {
  if (level === 'easy') return easySteps(d, random);
  if (level === 'hard') return hardSteps(d, random);
  return d.aiSteps();
}

export function runAI(d, level = 'normal', random = Math.random) {
  for (const _ of aiSteps(d, level, random));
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
  const unit = m => m ? m.atk * 1.5 + m.hp + (m.card.keywords?.includes('Guard') ? 1.5 : 0) + (m.stalk ? 1 : 0) + (m.armour || 0) : 0;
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

// Finish the turn on a copy with a simple greedy policy, then score it.
function rollout(f, seat) {
  const {s} = f;
  // Seat 1 is the practice seat, where the engine's Normal policy is available.
  if (seat === 1) { for (const _ of f.aiSteps()); return score(s, seat); }
  f.settle(seat);
  for (let n = 0; n < 30 && s.phase === 'duel' && s.active === seat && !s.pending; n++) {
    const wins = f.winningStrikes();
    if (wins.length) { for (const {slot} of wins) f.attack(slot, -1); break; }
    const plays = actions(f).filter(a => a.kind === 'play').sort((a, b) => b.cost - a.cost);
    if (!plays.length) break;
    apply(f, plays[0]); f.settle(seat);
  }
  for (let i = 0; i < 5 && s.phase === 'duel' && s.active === seat && !s.pending; i++) {
    const t = f.targets(i);
    if (t.length) f.attack(i, t.includes(-1) ? -1 : t[0]);
  }
  if (s.phase === 'duel' && s.active === seat && !s.pending) f.end();
  return score(s, seat);
}

function* hardSteps(d, random) {
  const {s} = d, seat = s.active;
  if (s.phase !== 'duel') return;
  d.settle(seat); yield;
  for (let step = 0; step < 40 && s.phase === 'duel' && s.active === seat && !s.pending; step++) {
    const options = [...actions(d), {kind: 'end'}];
    let best = options.at(-1), bestValue = -Infinity;
    for (const a of options) {
      const rand = lcg(Math.floor(random() * 2 ** 31));
      const f = privateCopy(d, rand);
      if (!apply(f, a)) continue;
      const v = a.kind === 'end' ? score(f.s, seat) : rollout(f, seat);
      if (v > bestValue + 1e-9) { bestValue = v; best = a; }
    }
    apply(d, best);
    d.settle(seat);
    yield;
    if (best.kind === 'end') return;
  }
  if (s.phase === 'duel' && s.active === seat && !s.pending) { d.end(); yield; }
}

function* easySteps(d, random) {
  const {s} = d, seat = s.active;
  if (s.phase !== 'duel') return;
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
