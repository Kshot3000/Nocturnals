// Simulator of contracts/midnight/dusk-rewards.compact — the full one-asset
// DUSK design (issue #62 slice 2, Kyle's locked direction of 2026-12-17):
// one-time capped genesis (12B), 2.4B developer allocation paid at genesis,
// 9.6B schedule-locked rewards with monthly steps, schedule-gated claims,
// and the decided 50/50 burn/recycle sink. Pure JS with BigInt atomic units,
// no chain, no keys. tests/dusk-one-asset.test.js covers it and checks the
// contract's locked literals against token/config.json (the Compact analogue
// of the Aiken parity tests).
//
// This is the Midnight-only reading of the config: the whole rewards
// allocation lives on Midnight; the superseded rewardsChainSplitBps and
// Cardano network fields are ignored here (removal is issue #62 slice 3).
// One divergence from the contract, flagged: the contract parks the sink's
// burn half in its balance (stdlib 0.36.1 has no unshielded burn), while this
// simulator destroys it, matching the decided design and the mock chain's
// spend() semantics.
import {loadConfig,supply,rewardsSchedule,unlockedAt,isValidSchedule,DAY_MS} from './tokenomics.mjs';

export class MidnightDusk{
 constructor(rawConfig){
  this.c = loadConfig(rawConfig);
  // The contract hardcodes team.mode "unlocked" (T2: the 2.4B goes straight
  // to Kyle's wallet at genesis). A vest/lock config would need a contract
  // change, so refuse it here instead of silently diverging.
  if (this.c.team.mode !== 'unlocked') throw Error('one-asset contract implements team.mode "unlocked" (T2); vest/lock need a contract change');
  const s = supply(this.c);
  this.total = s.total;      // 12B * 10^6 atomic units
  this.devShare = s.team;    // 2.4B * 10^6
  this.pool = s.rewards;     // 9.6B * 10^6 — Midnight-only, no chain split
  this.genesisDone = false;
  this.scheduleSealed = false;
  this.steps = [];           // {at: seconds, unlocked: bigint}, contract Step order
  this.released = 0n;
  this.burned = 0n;
  this.recycled = 0n;
  this.poolRemaining = 0n;
  this.balances = new Map();
 }
 // Contract addStep+sealSchedule rules: times strictly increase, unlocked
 // amounts never decrease and never exceed the pool, the last step equals
 // the pool exactly.
 sealSchedule(steps){
  if (this.scheduleSealed) throw Error('Schedule is sealed');
  if (!steps || !steps.length) throw Error('Empty schedule');
  for (let i = 0; i < steps.length; i++){
   const s = steps[i];
   if (typeof s.at !== 'number' || typeof s.unlocked !== 'bigint') throw Error('Step must be {at: number seconds, unlocked: bigint}');
   if (s.unlocked > this.pool) throw Error('Step exceeds cap');
   if (i > 0){
    if (!(s.at > steps[i - 1].at)) throw Error('Step times must increase');
    if (!(s.unlocked >= steps[i - 1].unlocked)) throw Error('Unlocked amounts must not decrease');
   }
  }
  if (steps.at(-1).unlocked !== this.pool) throw Error('Schedule must end at the pool');
  this.steps = steps;
  this.scheduleSealed = true;
 }
 // Monthly steps (config emission.midnightStepDays) over the full 9.6B decay
 // curve, in seconds — the same shape tokenomics.midnightSteps builds, scaled
 // to the whole Midnight pool instead of the superseded 50/50 share.
 buildSteps(launchMs){
  const curve = rewardsSchedule(this.c, launchMs);
  if (!isValidSchedule(curve, this.pool)) throw Error('Invalid rewards schedule');
  const stepMs = this.c.emission.midnightStepDays * DAY_MS, end = curve.at(-1).at, steps = [];
  for (let t = launchMs + stepMs; ; t += stepMs){
   const at = Math.min(t, end);
   steps.push({at: Math.floor(at / 1000), unlocked: unlockedAt(curve, at)});
   if (at === end) break;
  }
  return steps;
 }
 // One-shot genesis: the whole capped supply exists at once — the developer
 // share is paid to the developer address in this same step (T2, it cannot be
 // redirected) and the pool keeps the rewards share under the sealed schedule.
 genesis({launchMs, developerAddress}){
  if (this.genesisDone) throw Error('Genesis already happened (one-shot)');
  if (!this.scheduleSealed) throw Error('Seal the schedule first');
  if (!developerAddress) throw Error('Developer address required (T2: straight to Kyle\'s wallet)');
  this.developer = developerAddress;
  this.launchMs = launchMs;
  this.poolRemaining = this.pool;
  this.credit(developerAddress, this.devShare);
  this.genesisDone = true;
  return this.audit();
 }
 // Contract release(): schedule-gated, cumulative, unknown steps rejected.
 release(stepIdx, amount, recipient, nowSec){
  if (!this.genesisDone) throw Error('Not minted');
  if (typeof amount !== 'bigint' || amount <= 0n) throw Error('Amount must be a positive bigint');
  const s = this.steps[stepIdx];
  if (!s) throw Error('Unknown step');
  if (nowSec < s.at) throw Error('Step not unlocked yet');
  if (this.released + amount > s.unlocked) throw Error('Exceeds unlocked amount');
  this.released += amount;
  this.poolRemaining -= amount;
  this.credit(recipient, amount);
 }
 // Contract sink(): the spent amount arrives as two halves; the contract
 // enforces the decided floor-50/50 split (recycle == burn or burn + 1,
 // matching floor(n * burnBps / 10000) at sinks 5000/5000) and bounds each
 // half by the total supply before summing. Here the spent tokens leave a
 // balance, the recycle half lands in the recycle-pool account and the burn
 // half is destroyed (see the header note on the contract's parked burn).
 sink(from, burnAmt, recycleAmt){
  if (!this.genesisDone) throw Error('Not minted');
  if (typeof burnAmt !== 'bigint' || typeof recycleAmt !== 'bigint') throw Error('Amounts must be bigints');
  if (burnAmt < 0n || recycleAmt < 0n) throw Error('Amounts must be non-negative');
  if (burnAmt > this.total || recycleAmt > this.total) throw Error('Amount out of range');
  const n = burnAmt + recycleAmt;
  if (n > this.total) throw Error('Spend exceeds total supply');
  if (n <= 0n) throw Error('Nothing to sink');
  if (!(recycleAmt === burnAmt || recycleAmt === burnAmt + 1n)) throw Error('Sink split must be the decided 50/50');
  if (this.balance(from) < n) throw Error('Insufficient balance');
  this.balances.set(from, this.balance(from) - n);
  this.burned += burnAmt;
  this.recycled += recycleAmt;
  this.credit('recycle-pool', recycleAmt);
  return {burned: burnAmt, recycled: recycleAmt};
 }
 credit(who, n){ this.balances.set(who, (this.balances.get(who) ?? 0n) + n); }
 balance(who){ return this.balances.get(who) ?? 0n; }
 // Conservation: everything ever minted is in the pool, a balance, or burned.
 audit(){
  const held = [...this.balances.values()].reduce((a, b) => a + b, 0n);
  const pool = this.genesisDone ? this.poolRemaining : 0n;
  if (pool + held + this.burned !== this.total) throw Error('Supply invariant broken');
  return {total: this.total, pool, held, burned: this.burned, recycled: this.recycled, released: this.released};
 }
}