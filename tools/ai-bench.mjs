// Strength check for the practice opponent's difficulty levels.
//   node tools/ai-bench.mjs [gamesPerMatchup=6] [seed=1]
// Each level plays the second seat against the simple greedy baseline from
// tools/balance-sim.mjs in the first seat, across every starter matchup.
// Reports win rate and average thinking time per AI turn.
import {pathToFileURL} from 'node:url';
import {game, domains} from '../engine.js';
import {catalog, checkCount, lcg, playTurn} from './balance-sim.mjs';
import {levels, runAI} from '../ai.js';

export function bench(cards, level, games = 6, seed = 1, maxTurns = 200) {
  checkCount('games', games); checkCount('seed', seed); checkCount('maxTurns', maxTurns);
  let wins = 0, decided = 0, turns = 0, ms = 0;
  for (const a of domains) for (const b of domains) for (let g = 0; g < games; g++) {
    const rng = lcg(seed * 1000003 + domains.indexOf(a) * 7919 + domains.indexOf(b) * 104729 + g);
    const d = game(cards, a, rng, null, b, null);
    d.start([]);
    for (let t = 0; d.s.phase === 'duel' && t < maxTurns; t++) {
      d.settle();   // a pending choice for either seat blocks every action; answer it instead of stalling to the cap
      if (d.s.phase !== 'duel') break;
      if (d.s.active === 0) { playTurn(d); continue; }
      const t0 = performance.now();
      runAI(d, level, rng);
      ms += performance.now() - t0; turns++;
    }
    if (d.s.phase !== 'finished' || d.s.winner === 'draw') continue;
    decided++;
    if (d.s.winner === 1) wins++;
  }
  return {level, wins, decided, rate: decided ? wins / decided : 0, msPerTurn: turns ? ms / turns : 0};
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const games = Number(process.argv[2] ?? 6), seed = Number(process.argv[3] ?? 1);
  const cards = catalog();
  for (const level of levels) {
    const r = bench(cards, level, games, seed);
    console.log(`${level.padEnd(6)} wins ${(r.rate * 100).toFixed(1)}% of ${r.decided} decided duels vs greedy baseline · ${r.msPerTurn.toFixed(1)} ms per turn`);
  }
}
