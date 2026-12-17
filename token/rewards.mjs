// Turns ranked results into daily DUSK reward claims (GODS-style daily
// play-and-earn): wins earn Embers, each UTC day's pool is shared pro rata by
// Embers, with a per-account cap. Off-chain and deterministic; the output is
// a Merkle root a claims contract can pay against later. No wallets here.
import {tagged} from '../fairplay/fairplay.mjs';

const BPS = 10_000n;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class RewardsBook{
 constructor(config){
  this.r = config.rewards; this.days = new Map(); this.seen = new Set();
 }
 // One ranked result per (match, account), as NightLadder.rankedResults rows
 // plus the fair-play guarantee joined by matchId. Returns embers earned.
 add({matchId, accountId, day, tier, won, guarantee = 'server'}){
  if (typeof matchId !== 'string' || typeof accountId !== 'string' || !DAY.test(day)) throw Error('Invalid result');
  const mult = this.r.tierMultiplierBps[tier]; if (mult === undefined) throw Error('Unknown tier: ' + tier);
  const key = matchId + '|' + accountId; if (this.seen.has(key)) return 0; this.seen.add(key);
  if (!this.r.acceptedFairPlay.includes(guarantee)) return 0;
  const accounts = this.days.get(day) ?? new Map(); this.days.set(day, accounts);
  const a = accounts.get(accountId) ?? {games: 0, wins: 0, embers: 0}; accounts.set(accountId, a);
  if (a.games >= this.r.eligibleGamesPerDay) return 0;   // only the first N games a day count
  a.games++;
  if (!won) return 0;
  a.wins++;
  const bonus = a.wins <= this.r.bonusWinsPerDay ? this.r.bonusWinBps : 10_000;
  const embers = Math.floor(this.r.emberPerWin * mult * bonus / 1e8);
  a.embers += embers;
  return embers;
 }
 // Split `pool` atomic units for `day`. Floor shares, then cap each account;
 // anything not paid (cap overflow and rounding dust) stays in the vault.
 settle(day, pool){
  const accounts = [...(this.days.get(day) ?? new Map())].filter(([, a]) => a.embers > 0).sort(([x], [y]) => x < y ? -1 : 1);
  const total = accounts.reduce((s, [, a]) => s + BigInt(a.embers), 0n);
  const cap = pool * BigInt(this.r.accountDailyCapBps) / BPS;
  const payouts = total === 0n ? [] : accounts.map(([account, a]) => {
   const share = pool * BigInt(a.embers) / total;
   return {account, embers: a.embers, amount: share > cap ? cap : share};
  }).filter(p => p.amount > 0n);
  const paid = payouts.reduce((s, p) => s + p.amount, 0n);
  return {day, pool, paid, unpaid: pool - paid, payouts};
 }
}

// ---------- Merkle claims ----------
const leaf = (epoch, p) => tagged('reward-leaf', {epoch, account: p.account, amount: p.amount.toString()});
const node = (a, b) => tagged('reward-node', a < b ? [a, b] : [b, a]);
export function claimTree(epoch, payouts){
 const leaves = payouts.map(p => leaf(epoch, p));
 const levels = [leaves.length ? leaves : [tagged('reward-empty', epoch)]];
 while (levels.at(-1).length > 1) { const l = levels.at(-1), next = []; for (let i = 0; i < l.length; i += 2) next.push(i + 1 < l.length ? node(l[i], l[i + 1]) : l[i]); levels.push(next); }
 return {
  root: levels.at(-1)[0],
  proof(index){ const out = []; for (let lvl = 0, i = index; lvl < levels.length - 1; lvl++, i >>= 1) { const sib = i ^ 1; if (sib < levels[lvl].length) out.push(levels[lvl][sib]); } return out; }
 };
}
export function verifyClaim(root, epoch, payout, proof){
 let h = leaf(epoch, payout);
 for (const sib of proof) h = node(h, sib);
 return h === root;
}

// Adapter for the ranked ladder (server/ladder.mjs on the rewards branch).
export const fromLadderRows = (rows, guaranteeByMatch = new Map()) => rows.map(r => ({...r, guarantee: guaranteeByMatch.get(r.matchId) ?? 'server'}));
