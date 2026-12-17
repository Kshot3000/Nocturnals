import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadConfig, supply, rewardsSchedule, isValidSchedule} from '../token/tokenomics.mjs';
import {MidnightDusk} from '../token/midnight-dusk.mjs';

const raw = JSON.parse(readFileSync(new URL('../token/config.json', import.meta.url)));
const c = loadConfig(raw);
const src = readFileSync(new URL('../contracts/midnight/dusk-rewards.compact', import.meta.url), 'utf8');
const launch = Date.UTC(2027, 0, 1);

// 1. Contract/config parity: the contract's locked literals must equal the
// config-derived atomic values (the Compact analogue of the Aiken parity tests).
const total = BigInt(c.maxSupply) * 10n ** BigInt(c.decimals);
const dev = total * BigInt(c.allocationBps.team) / 10000n;
const pool = total - dev;
const lit = name => {
 const m = src.match(new RegExp(name + '\\s*=\\s*(\\d+)\\s*;'));
 assert.ok(m, name + ' literal not found in the contract');
 return BigInt(m[1]);
};
assert.equal(lit('maxTotal'), total);
assert.equal(lit('devShare'), dev);
assert.equal(lit('rewardsPool'), pool);
assert.equal(total, 12_000_000_000n * 10n ** 6n);
assert.equal(dev, 2_400_000_000n * 10n ** 6n);
assert.equal(pool, 9_600_000_000n * 10n ** 6n);
// Uint<64> bounds: inside Uint<64> and inside int64 like the rest of the repo.
assert.ok(total < 2n ** 64n && dev < 2n ** 64n && pool < 2n ** 64n);
assert.ok(total < 2n ** 63n);
// The contract hardcodes the decided 50/50 sink ratio: config must still say 5000/5000.
assert.equal(c.sinks.burnBps, 5000);
assert.equal(c.sinks.recycleBps, 5000);
// The one-time and ordering guards are present in the contract source.
assert.ok(/assert\(!minted/.test(src), 'one-time minting guard');
assert.ok(/assert\(scheduleSealed/.test(src), 'genesis-after-seal guard');
assert.ok(/receiveUnshielded/.test(src), 'sink validates the incoming transfer');
console.log('Parity: contract literals match config (12B / 2.4B / 9.6B at 6 decimals, Uint<64>-safe)');

// 2. Schedule: monthly steps over the full pool satisfy every contract rule.
const chain = new MidnightDusk(raw);
assert.equal(chain.total, total);
assert.equal(chain.devShare, dev);
assert.equal(chain.pool, pool);
const steps = chain.buildSteps(launch);
assert.equal(steps.length, 122, '10 years of 30-day steps');
for (let i = 1; i < steps.length; i++){
 assert.ok(steps[i].at > steps[i - 1].at);
 assert.ok(steps[i].unlocked >= steps[i - 1].unlocked);
}
assert.equal(steps.at(-1).unlocked, pool);
assert.ok(isValidSchedule(rewardsSchedule(c, launch), pool));
chain.sealSchedule(steps);
assert.throws(() => chain.sealSchedule(steps), /sealed/);
// Bad schedules are rejected exactly like the contract's addStep/sealSchedule.
const bad = new MidnightDusk(raw);
assert.throws(() => bad.sealSchedule([]), /Empty/);
assert.throws(() => bad.sealSchedule([{at: 100, unlocked: pool + 1n}]), /cap/);
assert.throws(() => bad.sealSchedule([{at: 100, unlocked: 0n}, {at: 50, unlocked: 1n}]), /increase/);
assert.throws(() => bad.sealSchedule([{at: 100, unlocked: 0n}, {at: 200, unlocked: 5n}, {at: 150, unlocked: 6n}]), /increase/);
assert.throws(() => bad.sealSchedule([{at: 100, unlocked: 5n}, {at: 200, unlocked: 4n}]), /decrease/);
assert.throws(() => bad.sealSchedule([{at: 100, unlocked: 0n}, {at: 200, unlocked: pool - 1n}]), /end at the pool/);
console.log('Schedule: 122 monthly steps, strictly increasing times, non-decreasing unlocks, ends at the 9.6B pool');

// 3. Genesis: one-shot; the developer share is paid exactly once; the pool
// keeps exactly the rewards share; the schedule must be sealed first.
const pre = new MidnightDusk(raw);
assert.throws(() => pre.genesis({launchMs: launch, developerAddress: 'dev'}), /Seal the schedule/);
chain.genesis({launchMs: launch, developerAddress: 'dev'});
assert.throws(() => chain.genesis({launchMs: launch, developerAddress: 'dev'}), /one-shot/);
assert.equal(chain.balance('dev'), dev);
assert.equal(chain.poolRemaining, pool);
const aud0 = chain.audit();
assert.equal(aud0.pool + aud0.held + aud0.burned, aud0.total);
assert.equal(aud0.held, dev);
// The vest/lock team modes are not what the contract implements (T2 is unlocked).
assert.throws(() => new MidnightDusk({...raw, team: {...raw.team, mode: 'vest'}}), /unlocked/);
console.log('Genesis: one-shot, 2.4B paid to the developer address, 9.6B kept as the pool');

// 4. Claims: releases are time-gated, cumulative and bounded by the step.
assert.throws(() => chain.release(0, 1n, 'alice', 0), /not unlocked/);
assert.throws(() => chain.release(999, 1n, 'alice', steps[0].at), /Unknown step/);
chain.release(0, 1n, 'alice', steps[0].at);
assert.throws(() => chain.release(0, steps[0].unlocked + 1n, 'alice', steps[0].at), /Exceeds/);
assert.throws(() => chain.release(0, 1n, 'alice', steps[0].at - 1), /not unlocked/);
// Releasing a later step before its own time fails even when earlier steps are open.
assert.throws(() => chain.release(steps.length - 1, 1n, 'x', steps[0].at), /not unlocked/);
// The full curve: releasing each step's increment pays out exactly the pool.
const full = new MidnightDusk(raw);
full.sealSchedule(full.buildSteps(launch));
full.genesis({launchMs: launch, developerAddress: 'dev'});
let cum = 0n;
for (let i = 0; i < full.steps.length; i++){
 const inc = full.steps[i].unlocked - cum;
 if (inc > 0n){
  full.release(i, inc, 'p' + i, full.steps[i].at);
  cum = full.steps[i].unlocked;
 }
}
assert.equal(full.released, pool);
assert.equal(full.poolRemaining, 0n);
assert.throws(() => full.release(full.steps.length - 1, 1n, 'x', full.steps.at(-1).at), /Exceeds/);
const audF = full.audit();
assert.equal(audF.pool + audF.held + audF.burned, audF.total);
assert.equal(audF.held, pool + dev);
console.log('Claims: time-gated, cumulative, bounded; the full 10-year curve pays out exactly 9.6B');

// 5. Sinks: the decided 50/50 split with floor semantics, exact bounds,
// wrong ratios and overspends rejected, conservation after spends.
const sk = new MidnightDusk(raw);
const preSink = new MidnightDusk(raw);
assert.throws(() => preSink.sink('alice', 1n, 1n), /Not minted/);
sk.sealSchedule(sk.buildSteps(launch));
sk.genesis({launchMs: launch, developerAddress: 'dev'});
const first = sk.steps[0].unlocked;
sk.release(0, first, 'alice', sk.steps[0].at);
assert.equal(sk.balance('alice'), first);
const n = 1_000_000n;                       // 1 DUSK in atomic units
const b = n * BigInt(c.sinks.burnBps) / 10000n;
const r = n - b;
assert.equal(b, n / 2n);                    // 5000 bps: burn is floor(n/2)
const res = sk.sink('alice', b, r);
assert.equal(res.burned, b);
assert.equal(res.recycled, r);
assert.equal(sk.balance('alice'), first - n);
assert.equal(sk.balance('recycle-pool'), r);
assert.equal(sk.burned, b);
assert.equal(sk.recycled, r);
// Odd amounts: the remainder goes to recycle (floor semantics, like the mock chain).
const n2 = 3n;
sk.sink('alice', n2 / 2n, n2 - n2 / 2n);    // burn 1, recycle 2
assert.equal(sk.burned, b + 1n);
assert.equal(sk.recycled, r + 2n);
// The split rule itself: recycle must equal burn or burn + 1.
assert.throws(() => sk.sink('alice', 10n, 12n), /50\/50/);
assert.throws(() => sk.sink('alice', 12n, 10n), /50\/50/);
assert.throws(() => sk.sink('alice', 2n, 4n), /50\/50/);
assert.throws(() => sk.sink('alice', total + 1n, 0n), /range/);
assert.throws(() => sk.sink('alice', total, total), /supply/);
assert.throws(() => sk.sink('alice', 0n, 0n), /Nothing/);
assert.throws(() => sk.sink('nobody', 1n, 1n), /Insufficient/);
const audS = sk.audit();
assert.equal(audS.pool + audS.held + audS.burned, audS.total);
console.log('Sinks: 50/50 floor split enforced, bounds checked, conservation holds after spends');

// 6. The old dual-chain mock chain still models the superseded design and is
// untouched by this slice (removal is issue #62 slice 3).
const {MockTokenChain} = await import('../token/mock-chain.mjs');
const old = new MockTokenChain(raw);
old.genesis({launchMs: launch});
const audOld = old.audit();
assert.equal(audOld.vaulted + audOld.held + audOld.burned, audOld.total);
assert.equal(audOld.total, total);
console.log('Old mock chain (superseded dual-chain model) still intact: ' + audOld.total + ' atomic conserved');