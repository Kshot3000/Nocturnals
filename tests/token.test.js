import assert from 'node:assert/strict';
import {readFileSync, existsSync, readdirSync} from 'node:fs';
import {loadConfig,supply,yearlyEmission,rewardsSchedule,teamSchedule,midnightSteps,unlockedAt,isValidSchedule,dailyPool,toTokens,YEAR_MS,MONTH_MS,DAY_MS} from '../token/tokenomics.mjs';
import {RewardsBook,claimTree,verifyClaim,fromLadderRows} from '../token/rewards.mjs';
import {MockTokenChain} from '../token/mock-chain.mjs';

const raw = JSON.parse(readFileSync(new URL('../token/config.json', import.meta.url)));
const c = loadConfig(raw);
const launch = Date.UTC(2027, 0, 1);

// Config guards: never mainnet, totals must add up.
assert.throws(() => loadConfig({...raw, mainnetEnabled: true}), /mainnetEnabled/);
assert.throws(() => loadConfig({...raw, networks: {midnight: 'mainnet'}}), /network/);
assert.throws(() => loadConfig({...raw, networks: {cardano: 'preprod', midnight: 'preprod'}}), /Midnight-only/);
assert.throws(() => loadConfig({...raw, rewardsChainSplitBps: {cardano: 5000, midnight: 5000}}), /Midnight-only/);
assert.throws(() => loadConfig({...raw, networks: {}}), /Midnight-only/);
assert.throws(() => loadConfig({...raw, allocationBps: {team: 2000, rewards: 7000}}), /100%/);
assert.throws(() => loadConfig({...raw, maxSupply: '99999999999999999'}), /maxSupply|int64/);
assert.throws(() => loadConfig({...raw, decimals: 9, maxSupply: '12000000000'}), /decimals/);

// Kyle's decisions: 12B supply, 20% developer, 80% rewards, 6 decimals; Midnight-only (17 Dec 2026), so all rewards are on Midnight.
const s = supply(c);
assert.equal(s.total, 12_000_000_000n * 10n ** 6n);
assert.equal(s.team, 2_400_000_000n * 10n ** 6n);
assert.equal(s.rewards, 9_600_000_000n * 10n ** 6n);
assert.deepEqual(Object.keys(s).sort(), ['rewards', 'team', 'total'], 'no per-chain shares');
assert.equal(c.emission.years, 10);
assert.deepEqual([c.tradable, c.tokenSale, c.midnightPayouts, c.releaseSigner], [false, false, 'public', 'Kyle']);
assert.ok(s.total < 2n ** 63n);
console.log('Supply: ' + toTokens(s.total, c) + ' DUSK; team ' + toTokens(s.team, c) + '; rewards ' + toTokens(s.rewards, c));

// Emission: 10 decaying years, exact sum, strictly decreasing.
const years = yearlyEmission(c);
assert.equal(years.length, 10);
assert.equal(years.reduce((a, b) => a + b, 0n), s.rewards);
for (let k = 1; k < years.length; k++) assert.ok(years[k] < years[k - 1]);
const firstYearPct = Number(years[0] * 10000n / s.rewards) / 100;
assert.ok(firstYearPct > 22 && firstYearPct < 23, 'year 1 is ~22.3% of rewards, got ' + firstYearPct);
assert.equal(yearlyEmission(loadConfig({...raw, emission: {...raw.emission, yearlyDecayBps: 10000}})).reduce((a, b) => a + b, 0n), s.rewards);

// Unlock-curve semantics: piecewise-linear between schedule steps (the retired
// Aiken fixtures pinned the same curve; issue #62 slice 3).
const year = 31_536_000_000; assert.equal(YEAR_MS, year);
const sample = [{at: 0, unlocked: 0n}, {at: year, unlocked: 600n}, {at: 2 * year, unlocked: 1000n}];
assert.deepEqual([-5, year / 2, year, year + year / 4, 50 * year].map(t => unlockedAt(sample, t)), [0n, 300n, 600n, 700n, 1000n]);
const cliff = [{at: 0, unlocked: 0n}, {at: year - 1, unlocked: 0n}, {at: year, unlocked: 250n}, {at: 4 * year, unlocked: 1000n}];
assert.deepEqual([year - 2, year, 4 * year].map(t => unlockedAt(cliff, t)), [0n, 250n, 1000n]);

// Vault schedules are valid and end exactly at their amounts.
const rs = rewardsSchedule(c, launch);
assert.ok(isValidSchedule(rs, s.rewards));
assert.equal(unlockedAt(rs, launch), 0n);
assert.equal(unlockedAt(rs, launch + 10 * YEAR_MS), s.rewards);

// Daily pools telescope to exactly the whole rewards supply.
let poolSum = 0n, firstDay = dailyPool(c, launch, 0), lastDay;
for (let d = 0; d < 3650; d++) { lastDay = dailyPool(c, launch, d); poolSum += lastDay; }
assert.equal(poolSum, s.rewards);
assert.equal(dailyPool(c, launch, 3650), 0n);
assert.ok(firstDay > lastDay);
console.log('Daily player pool: day 1 ' + toTokens(firstDay, c) + ' DUSK, final day ' + toTokens(lastDay, c) + ' DUSK; 3,650 days sum to the 80% exactly');

// Team modes.
assert.equal(c.team.mode, 'unlocked', "Kyle's decision: the 20% goes straight to his wallet");
assert.deepEqual(teamSchedule(c, launch), []);
const vest = teamSchedule(loadConfig({...raw, team: {...raw.team, mode: 'vest'}}), launch);
assert.ok(isValidSchedule(vest, s.team));
assert.equal(unlockedAt(vest, launch + 12 * MONTH_MS - 2), 0n);
assert.equal(unlockedAt(vest, launch + 12 * MONTH_MS), s.team / 4n);
assert.equal(unlockedAt(vest, launch + 48 * MONTH_MS), s.team);
const lock = teamSchedule(loadConfig({...raw, team: {...raw.team, mode: 'lock'}}), launch);
assert.deepEqual([unlockedAt(lock, launch + 12 * MONTH_MS - 1), unlockedAt(lock, launch + 12 * MONTH_MS)], [0n, s.team]);

// Midnight steps fit the Compact contract: increasing, capped, Uint<64>.
const steps = midnightSteps(c, launch);
for (let i = 1; i < steps.length; i++) { assert.ok(steps[i].at > steps[i - 1].at); assert.ok(steps[i].unlocked >= steps[i - 1].unlocked); }
assert.equal(steps.at(-1).unlocked, s.rewards);
assert.ok(steps.length > 100 && steps.length < 130);
console.log('Schedules: ' + steps.length + ' Midnight monthly steps cover all 9.6B rewards; developer share unlocked (vest/lock still supported)');

// Rewards book: first 10 games/day, bonus on first 3 wins, tiers, fair-play filter.
const book = new RewardsBook(c);
const day = '2027-01-01';
let e = [];
for (let i = 0; i < 12; i++) e.push(book.add({matchId: 'm' + i, accountId: 'alice', day, tier: 'Gloam', won: true}));
assert.deepEqual(e, [150, 150, 150, 100, 100, 100, 100, 100, 100, 100, 0, 0]);
assert.equal(book.add({matchId: 'm0', accountId: 'alice', day, tier: 'Gloam', won: true}), 0, 'duplicate ignored');
assert.equal(book.add({matchId: 'x1', accountId: 'bob', day, tier: 'Long Night', won: true}), 330);
assert.equal(book.add({matchId: 'x2', accountId: 'bob', day, tier: 'Long Night', won: false}), 0);
assert.throws(() => book.add({matchId: 'x3', accountId: 'bob', day, tier: 'Platinum', won: true}), /tier/);
const strict = new RewardsBook(loadConfig({...raw, rewards: {...raw.rewards, acceptedFairPlay: ['mutual']}}));
assert.equal(strict.add({matchId: 'z', accountId: 'eve', day, tier: 'Dusk', won: true, guarantee: 'server'}), 0);
assert.equal(strict.add({matchId: 'z2', accountId: 'eve', day, tier: 'Dusk', won: true, guarantee: 'mutual'}), 165);
assert.deepEqual(fromLadderRows([{matchId: 'q', accountId: 'a', day, tier: 'Dusk', won: true}], new Map([['q', 'mutual']]))[0].guarantee, 'mutual');

// Settlement respects the pool and the per-account cap (0.5% of the pool).
for (let i = 0; i < 400; i++) book.add({matchId: 'n' + i, accountId: 'p' + i, day, tier: 'Dusk', won: true});
const pool = dailyPool(c, launch, 0), settled = book.settle(day, pool);
assert.equal(settled.paid + settled.unpaid, pool);
assert.ok(settled.unpaid >= 0n);
const cap = pool * 50n / 10000n;
assert.ok(settled.payouts.every(p => p.amount <= cap));
assert.equal(settled.payouts.find(p => p.account === 'alice').amount, cap, 'heaviest earner is capped');
assert.deepEqual(book.settle(day, pool), settled, 'deterministic');
assert.equal(book.settle('2027-01-02', pool).paid, 0n);

// Merkle claims for odd and even sizes; tampering fails.
for (const n of [1, 2, 3, 7, 8, 9]) {
 const payouts = settled.payouts.slice(0, n), tree = claimTree(day, payouts);
 payouts.forEach((p, i) => assert.ok(verifyClaim(tree.root, day, p, tree.proof(i))));
 assert.equal(verifyClaim(tree.root, day, {...payouts[0], amount: payouts[0].amount + 1n}, tree.proof(0)), false);
 assert.equal(verifyClaim(tree.root, '2027-01-02', payouts[0], tree.proof(0)), false);
}
console.log('Rewards: game caps, win bonus, tiers, fair-play filter, account cap, Merkle claims passed');

// Mock chain: one-shot genesis, schedule-limited releases, claims, sinks, conservation.
const chain = new MockTokenChain(raw);
chain.genesis({launchMs: launch});
assert.throws(() => chain.genesis({launchMs: launch}), /one-shot/);
assert.throws(() => chain.release('midnight-rewards', 1n, 'distributor', launch - 1), /unlocked/);
assert.deepEqual([...chain.vaults.keys()], ['midnight-rewards'], 'one rewards vault, on Midnight');
assert.equal(chain.balance('team'), s.team, 'developer share paid at genesis');
assert.equal(chain.vaults.has('team'), false);
// Each month unlocks at its start, so launch-day rewards can be paid on launch day.
assert.ok(chain.unlocked('midnight-rewards', launch) >= settled.paid, 'the first monthly step covers launch-day payouts');
let monthSum = 0n; for (let d = 0; d < 30; d++) monthSum += dailyPool(c, launch, d);
assert.equal(chain.unlocked('midnight-rewards', launch), monthSum, 'step 1 = exactly the first 30 daily pools');
assert.equal(chain.unlocked('midnight-rewards', launch - 1), 0n, 'nothing before launch');
chain.release('midnight-rewards', settled.paid, 'distributor', launch);
const tree = chain.postRoot(day, settled);
settled.payouts.slice(0, 5).forEach((p, i) => chain.claim(day, p, tree.proof(i)));
assert.throws(() => chain.claim(day, settled.payouts[0], tree.proof(0)), /Already/);
assert.throws(() => chain.claim(day, {...settled.payouts[5], amount: settled.payouts[5].amount * 2n}, tree.proof(5)), /proof/);
const alice = settled.payouts.findIndex(p => p.account === 'alice');
if (alice >= 5) chain.claim(day, settled.payouts[alice], tree.proof(alice));
assert.equal(c.packs.acceptsDusk, true);
assert.equal(c.packs.duskOnly, true); assert.equal(c.nfts.duskOnly, true);
assert.equal(c.nfts.duskPrice, '625', 'Kshot set 625 DUSK per NFT forge (17 Dec 2026, issue #62)');
assert.equal(c.packs.duskPrice, '5000', 'Kyle set 5,000 DUSK per pack (17 Dec 2026)');
assert.equal(BigInt(c.packs.duskPrice) / 8n, BigInt(c.nfts.duskPrice), 'forge price matches one pack card');
assert.throws(() => loadConfig({...c, packs: {...c.packs, duskPrice: '-1'}}), /duskPrice/);
assert.throws(() => loadConfig({...c, packs: {...c.packs, duskPrice: 5000}}), /duskPrice/);
assert.throws(() => loadConfig({...c, nfts: {...c.nfts, duskPrice: '-1'}}), /duskPrice/);
assert.throws(() => loadConfig({...c, nfts: {...c.nfts, duskPrice: 625}}), /duskPrice/);
const before = chain.balance('alice'), spent = chain.spend('alice', 1_000_000n);
assert.equal(spent.burned + spent.recycled, 1_000_000n);
assert.equal(chain.balance('alice'), before - 1_000_000n);
assert.equal(chain.unlocked('midnight-rewards', launch + 29 * DAY_MS), chain.unlocked('midnight-rewards', launch), 'one step per month');
assert.ok(chain.unlocked('midnight-rewards', launch + 31 * DAY_MS) > chain.unlocked('midnight-rewards', launch));
chain.release('midnight-rewards', 1n, 'bob', launch + 31 * DAY_MS);
const audit = chain.audit();
assert.equal(audit.vaulted + audit.held + audit.burned, s.total);
const vested = new MockTokenChain({...raw, team: {...raw.team, mode: 'vest'}}); vested.genesis({launchMs: launch});
assert.throws(() => vested.release('team', 1n, 'team', launch + 11 * MONTH_MS), /unlocked/);
assert.equal(vested.unlocked('team', launch + 48 * MONTH_MS), s.team);
console.log('Mock chain: one-shot genesis, vault limits, claims, burn/recycle sink and supply conservation passed');

// Midnight-only direction guard (issue #62 slice 3, 2026-12-17): the Cardano
// Aiken contracts, their CI workflow and the parity generator are retired;
// git history preserves them. Fail loudly if any of them silently returns,
// and keep the Midnight Compact set — the replacement on-chain path — present.
// Literal-level parity between the Compact contracts and token/config.json
// lives with the Midnight contract's own tests, not here.
assert.ok(!existsSync(new URL('../contracts/cardano', import.meta.url)), 'contracts/cardano is retired (issue #62 slice 3); git history preserves it');
assert.ok(!existsSync(new URL('../tools/generate-token-parity.mjs', import.meta.url)), 'the Aiken parity generator is retired with the Cardano contracts');
for (const wf of readdirSync(new URL('../.github/workflows', import.meta.url))) {
 if (wf.endsWith('.yml') || wf.endsWith('.yaml')) {
  assert.ok(!readFileSync(new URL('../.github/workflows/' + wf, import.meta.url), 'utf8').includes('aiken'), 'workflow ' + wf + ' must not run Aiken again (issue #62)');
 }
}
for (const f of ['card-issuer.compact', 'dusk-rewards.compact', 'match-ledger.compact']) {
 assert.ok(existsSync(new URL('../contracts/midnight/' + f, import.meta.url)), 'Midnight contract ' + f + ' must exist — it is the replacement on-chain path');
}
console.log('Midnight-only direction guard: Cardano/Aiken runtime retired, Midnight Compact set intact');
