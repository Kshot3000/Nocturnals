// DUSK tokenomics: supply split, emission schedule and daily reward pools.
// Pure JavaScript with BigInt atomic units so every number here matches what
// the Midnight Compact contracts enforce. No keys, wallets or network calls.

export const DAY_MS = 86_400_000;
export const YEAR_MS = 365 * DAY_MS;   // must equal `year` in tests/token.test.js
export const MONTH_MS = 30 * DAY_MS;
const BPS = 10_000n;

const isInt = (n, lo = 0) => Number.isSafeInteger(n) && n >= lo;
const bps = n => { if (!isInt(n) || n > 10_000) throw Error('Basis points must be 0..10000'); return BigInt(n); };

// Validates the config and refuses anything that could reach mainnet.
export function loadConfig(raw){
 const c = structuredClone(raw);
 if (c.mainnetEnabled !== false) throw Error('mainnetEnabled must stay false in this build');
 for (const [chain, net] of Object.entries(c.networks ?? {})) if (!['preprod', 'preview', 'mock'].includes(net)) throw Error(chain + ' network must be preprod, preview or mock, not ' + net);
 if (!/^[1-9][0-9]{0,15}$/.test(c.maxSupply)) throw Error('maxSupply must be a whole-token integer string');
 if (!isInt(c.decimals) || c.decimals > 8) throw Error('decimals must be 0..8');
 if (bps(c.allocationBps.team) + bps(c.allocationBps.rewards) !== BPS) throw Error('Allocation must sum to 100%');
 // Midnight-only (issue #62): one asset, one chain, no rewards split.
 if ('rewardsChainSplitBps' in c || Object.keys(c.networks ?? {}).some(k => k !== 'midnight') || !c.networks?.midnight) throw Error('DUSK is Midnight-only: networks must be {midnight} and there is no chain split');
 if (c.tokenSale !== false) throw Error('tokenSale must stay false: DUSK is play-to-earn only');
 if (c.packs?.duskPrice != null && !(typeof c.packs.duskPrice === 'string' && /^[1-9][0-9]*$/.test(c.packs.duskPrice))) throw Error('packs.duskPrice must be a whole-token decimal string');
 if (c.nfts?.duskPrice != null && !(typeof c.nfts.duskPrice === 'string' && /^[1-9][0-9]*$/.test(c.nfts.duskPrice))) throw Error('nfts.duskPrice must be a whole-token decimal string');
 if (!['unlocked', 'lock', 'vest'].includes(c.team.mode)) throw Error('team.mode must be unlocked, lock or vest');
 if (!isInt(c.emission.years, 1) || c.emission.years > 50) throw Error('emission.years must be 1..50');
 bps(c.emission.yearlyDecayBps);
 const atomic = BigInt(c.maxSupply) * 10n ** BigInt(c.decimals);
 // Midnight mintUnshieldedToken takes Uint<64>; stay under 2^63 for headroom.
 if (atomic >= 2n ** 63n) throw Error('Supply in atomic units exceeds the 2^63 safety limit');
 return c;
}

export function supply(c){
 const total = BigInt(c.maxSupply) * 10n ** BigInt(c.decimals);
 const team = total * BigInt(c.allocationBps.team) / BPS;
 const rewards = total - team;
 return {total, team, rewards};   // all rewards are paid on Midnight
}

// Year k receives rewards * d^k * (1-d) / (1-d^years), d = decay. Computed in
// exact integer arithmetic; the last year absorbs rounding so the sum is exact.
export function yearlyEmission(c){
 const {rewards} = supply(c), n = c.emission.years, d = BigInt(c.emission.yearlyDecayBps);
 if (d === BPS) { const each = rewards / BigInt(n); return Array.from({length: n}, (_, k) => k === n - 1 ? rewards - each * BigInt(n - 1) : each); }
 const pow = k => BPS ** BigInt(n - k) * d ** BigInt(k);          // d^k scaled by BPS^n
 const weights = Array.from({length: n}, (_, k) => pow(k)), sum = weights.reduce((a, b) => a + b, 0n);
 const out = weights.map(w => rewards * w / sum);
 out[n - 1] += rewards - out.reduce((a, b) => a + b, 0n);
 return out;
}

// Breakpoints {at, unlocked} for a total curve, scaled to `amount` — the shape
// the contract schedules (midnightSteps) are cut from.
export function rewardsSchedule(c, launchMs, amount = supply(c).rewards){
 const {rewards} = supply(c), years = yearlyEmission(c);
 let cum = 0n; const steps = [{at: launchMs, unlocked: 0n}];
 years.forEach((y, k) => { cum += y; steps.push({at: launchMs + (k + 1) * YEAR_MS, unlocked: cum * amount / rewards}); });
 steps.at(-1).unlocked = amount;
 return steps;
}

// Team share: unlocked (no schedule, paid at genesis), lock (all at the
// cliff) or vest (cliffBps at the cliff, then linear to vestMonths).
export function teamSchedule(c, launchMs){
 const {team} = supply(c), t = c.team;
 if (t.mode === 'unlocked' || team === 0n) return [];
 const cliff = launchMs + t.cliffMonths * MONTH_MS;
 if (t.mode === 'lock') return [{at: launchMs, unlocked: 0n}, {at: cliff - 1, unlocked: 0n}, {at: cliff, unlocked: team}];
 const atCliff = team * BigInt(t.cliffBps) / BPS;
 return [{at: launchMs, unlocked: 0n}, {at: cliff - 1, unlocked: 0n}, {at: cliff, unlocked: atCliff}, {at: launchMs + t.vestMonths * MONTH_MS, unlocked: team}];
}

// Floor-division piecewise-linear unlock (the same maths as the retired Aiken
// schedule.unlocked_at; all operands are non-negative so BigInt truncation
// equals the floor).
export function unlockedAt(schedule, now){
 if (!schedule.length) return 0n;
 if (now <= schedule[0].at) return schedule[0].unlocked;
 for (let i = 0; i + 1 < schedule.length; i++) {
  const a = schedule[i], b = schedule[i + 1];
  if (now < b.at) return a.unlocked + (b.unlocked - a.unlocked) * BigInt(now - a.at) / BigInt(b.at - a.at);
 }
 return schedule.at(-1).unlocked;
}

export function isValidSchedule(schedule, total){
 if (!schedule.length || schedule[0].unlocked < 0n) return false;
 for (let i = 0; i + 1 < schedule.length; i++) if (!(schedule[i].at < schedule[i + 1].at && schedule[i].unlocked <= schedule[i + 1].unlocked)) return false;
 return schedule.at(-1).unlocked === total;
}

// Midnight uses monthly steps (each step is one addStep transaction), in
// seconds. Each step unlocks its whole month at the START of the month, so
// daily rewards can be claimed from launch day (players return daily). The
// curve still bounds every step: step k unlocks what the curve reaches at the
// end of month k, never more, and the last step ends exactly at the pool.
export function midnightSteps(c, launchMs, amount = supply(c).rewards){
 const curve = rewardsSchedule(c, launchMs, amount);
 const stepMs = c.emission.midnightStepDays * DAY_MS, end = curve.at(-1).at, steps = [];
 for (let start = launchMs; start < end; start += stepMs) {
  const monthEnd = Math.min(start + stepMs, end);
  steps.push({at: Math.floor(start / 1000), unlocked: unlockedAt(curve, monthEnd)});
 }
 return steps;
}

// The player-rewards pool for UTC day `day` (0 = launch day): what the vault
// curve unlocks during that day. Telescopes to exactly the rewards supply.
export function dailyPool(c, launchMs, day, amount = supply(c).rewards){
 const s = rewardsSchedule(c, launchMs, amount);
 return unlockedAt(s, launchMs + (day + 1) * DAY_MS) - unlockedAt(s, launchMs + day * DAY_MS);
}

export const toTokens = (atomic, c) => {
 const d = 10n ** BigInt(c.decimals), whole = atomic / d, frac = (atomic % d).toString().padStart(c.decimals, '0').replace(/0+$/, '');
 return whole.toLocaleString('en-US') + (frac ? '.' + frac : '');
};
