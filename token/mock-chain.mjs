// In-memory stand-in for the DUSK contracts, enforcing the same rules as
// contracts/midnight/dusk-rewards.compact (capped share, step releases) and
// the one-shot genesis / schedule-vault / burn-only design of the retired
// Cardano contracts (git history; issue #62 slice 3).
// Lets the game, tests and the rewards service run with no chain at all.
import {loadConfig,supply,rewardsSchedule,teamSchedule,midnightSteps,unlockedAt,isValidSchedule} from './tokenomics.mjs';
import {claimTree,verifyClaim} from './rewards.mjs';

const BPS = 10_000n;

export class MockTokenChain{
 constructor(rawConfig){ this.c = loadConfig(rawConfig); this.genesisDone = false; this.balances = new Map(); this.vaults = new Map(); this.burned = 0n; this.recycled = 0n; this.roots = new Map(); this.claimed = new Set(); }
 // One-shot genesis: the whole fixed supply, split exactly once.
 genesis({launchMs, team = 'team'}){  // `team` = the developer's wallet (Kyle)
  if (this.genesisDone) throw Error('Genesis already happened (one-shot)');
  const s = supply(this.c), cardanoCurve = rewardsSchedule(this.c, launchMs, s.cardanoRewards), teamCurve = teamSchedule(this.c, launchMs);
  if (!isValidSchedule(cardanoCurve, s.cardanoRewards)) throw Error('Invalid rewards schedule');
  this.vaults.set('cardano-rewards', {chain: 'cardano', total: s.cardanoRewards, released: 0n, schedule: cardanoCurve, unit: 'ms'});
  const steps = midnightSteps(this.c, launchMs);
  this.vaults.set('midnight-rewards', {chain: 'midnight', total: s.midnightRewards, released: 0n, steps, unit: 's'});
  if (teamCurve.length) this.vaults.set('team', {chain: 'cardano', total: s.team, released: 0n, schedule: teamCurve, unit: 'ms'});
  else this.credit(team, s.team);
  this.genesisDone = true; this.launchMs = launchMs;
  return this.audit();
 }
 unlocked(vaultId, nowMs){
  const v = this.vaults.get(vaultId); if (!v) throw Error('Unknown vault');
  if (v.steps) { let u = 0n; for (const s of v.steps) if (s.at * 1000 <= nowMs) u = s.unlocked; return u; }
  return unlockedAt(v.schedule, nowMs);
 }
 release(vaultId, amount, to, nowMs){
  const v = this.vaults.get(vaultId); if (!v) throw Error('Unknown vault');
  if (typeof amount !== 'bigint' || amount <= 0n) throw Error('Amount must be a positive bigint');
  if (v.released + amount > this.unlocked(vaultId, nowMs)) throw Error('Exceeds unlocked amount');
  v.released += amount; this.credit(to, amount);
 }
 credit(who, n){ this.balances.set(who, (this.balances.get(who) ?? 0n) + n); }
 balance(who){ return this.balances.get(who) ?? 0n; }
 transfer(from, to, n){ if (n <= 0n || this.balance(from) < n) throw Error('Insufficient balance'); this.balances.set(from, this.balance(from) - n); this.credit(to, n); }
 // Spending sink (e.g. a fuse/forge fee): part burned, part recycled into
 // the rewards pool account that funds future seasons.
 spend(from, n, pool = 'rewards-recycle'){
  if (n <= 0n || this.balance(from) < n) throw Error('Insufficient balance');
  const burn = n * BigInt(this.c.sinks.burnBps) / BPS;
  this.balances.set(from, this.balance(from) - n); this.burned += burn; this.recycled += n - burn; this.credit(pool, n - burn);
  return {burned: burn, recycled: n - burn};
 }
 // Claims: the rewards service posts a day's root after funding the
 // distributor from a vault; players claim with a Merkle proof, once.
 postRoot(epoch, settlement){
  if (this.roots.has(epoch)) throw Error('Root already posted');
  const tree = claimTree(epoch, settlement.payouts);
  this.roots.set(epoch, {root: tree.root, remaining: settlement.paid});
  return tree;
 }
 claim(epoch, payout, proof){
  const r = this.roots.get(epoch); if (!r) throw Error('Unknown epoch');
  const key = epoch + '|' + payout.account; if (this.claimed.has(key)) throw Error('Already claimed');
  if (!verifyClaim(r.root, epoch, payout, proof)) throw Error('Invalid proof');
  if (payout.amount > r.remaining || this.balance('distributor') < payout.amount) throw Error('Distributor underfunded');
  this.claimed.add(key); r.remaining -= payout.amount; this.transfer('distributor', payout.account, payout.amount);
 }
 // Conservation: everything ever minted is in a vault, a balance, or burned.
 audit(){
  const {total} = supply(this.c);
  const vaulted = [...this.vaults.values()].reduce((s, v) => s + v.total - v.released, 0n);
  const held = [...this.balances.values()].reduce((s, n) => s + n, 0n);
  if (vaulted + held + this.burned !== total) throw Error('Supply invariant broken');
  return {total, vaulted, held, burned: this.burned, circulating: held};
 }
}
