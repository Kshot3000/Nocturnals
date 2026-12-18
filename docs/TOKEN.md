# TOKEN — DUSK, the Nocturnals game token

Status: design v0.1 (16 Dec 2026), contracts and an engine for **Preprod and
mock mode only**. Nothing is minted, sold or listed. Mainnet is refused by the
config loader. Kyle named the token **DUSK** on 16 Dec 2026. See T1 for a
name collision to resolve before launch.

**Midnight-only (Kyle, 17 Dec 2026, issue #62):** one DUSK asset on Midnight
only — 12B max, 2.4B developer, 9.6B player rewards over 10 years — see
[MIDNIGHT-ONLY](MIDNIGHT-ONLY.md). The 50/50 Cardano/Midnight split this
document originally designed is superseded. `token/config.json`, the
tokenomics and the mock chain are Midnight-only: there is no chain split, the
config loader refuses one, and one Midnight vault holds all 9.6B rewards.
The Compact contract migration (issue #62 slice 2) lands the full
one-asset design as a review candidate: one-time capped genesis, 2.4B
developer allocation, 9.6B schedule-locked rewards, claims and the 50/50
burn/recycle sink (§4). The Aiken contracts and their CI were retired on
17 Dec 2026 (issue #62 slice 3; git history preserves them). Sections below
that describe the old-split code describe what existed, not current direction.

## 1. Summary

| | Kyle's direction | This design |
|---|---|---|
| Max supply | "Maybe 12 billion" | `maxSupply` in `token/config.json` = 12,000,000,000, 6 decimals, fixed forever by one-time capped genesis on Midnight (contract migration pending) |
| Developer | 20% to Kyle as the developer, straight to his wallet | 2.4B DUSK paid to Kyle's wallet in the genesis transaction. The mint policy requires it (the share can't go anywhere else). |
| Players | 80% as play-to-earn rewards that last for years | 9.6B DUSK in a contract-enforced time-locked vault, released over 10 years on a decaying curve (§3 has longer options) |
| Chains | Midnight only (17 Dec 2026) | One DUSK asset on Midnight: 2.4B developer allocation + 9.6B schedule-locked player rewards with public payouts. The old 50/50 Cardano/Midnight split is superseded (issue #62). |
| Model | Like GODS in Gods Unchained | Earn from ranked wins (daily pool), spend on fusing, forging and cosmetics, with non-binding governance. No staking (T6, decided). |

**What's built:** the Midnight Compact one-asset contract (issue #62 slice 2,
review candidate: one-time capped genesis, developer allocation,
schedule-locked rewards, claims, sink — §4), a JS tokenomics engine (supply,
emission, daily pools, ranked-win rewards, Merkle claims), a simulator of the
Compact contract (`token/midnight-dusk.mjs`, `tests/dusk-one-asset.test.js`)
and a mock chain that enforces the same rules end to end
(`tests/token.test.js`). The Aiken contracts (one-shot mint and schedule
vault) with 27 on-chain unit tests were retired on 17 Dec 2026 (issue #62
slice 3); git history preserves them.

## 2. What we take from GODS (and what we don't)

Gods Unchained runs two currencies. **Flux** is earned only from ranked wins,
is off-chain and can't be traded, and is spent on fusing duplicate cards into
higher-quality versions. **GODS** is a capped ERC-20 (500M max) that players
earn from a daily play-and-earn pool shared by performance. GODS is spent on
forging and fusing fees, and holders get governance votes. Daily GODS is split
by how many "Fragments" a player earns relative to everyone else. Only a
limited number of games count each day, with a bonus on the first wins.
Rank and deck modifiers weigh the share, but skill is weighted so that players
without big collections can still compete. Sources are in §11.

Nocturnals keeps the parts that build a daily habit:
- **Embers** (our Fragments): earned from ranked wins, with only the first 10
  games a day counting and a 1.5× bonus on the first 3 wins. A rank-tier
  multiplier runs from Gloam 1.0× to Long Night 2.2×, using the ladder's own
  tier names.
- A **fixed daily DUSK pool**, shared in proportion to Embers and capped at 0.5%
  of the pool per account, so bots and whales can't drain a day.
- **Sinks** that recycle: spending DUSK on a fuse, forge or cosmetic burns
  50% and returns 50% to a recycle pool for future seasons.

We deliberately leave out:
- **Deck modifier by owned NFT quality.** That would reward spending (D3 in
  MIDNIGHT-CARDANO says ranked must never require owned cards).
- **Staking for yield at launch.** This is the feature most likely to read as an
  investment product (see §9).

## 3. Supply and emission

12,000,000,000 DUSK × 10^6 decimals = 1.2 × 10^16 atomic units. That is well
inside the int64 limits of both Cardano asset quantities and Midnight's
`Uint<64>` mint amount, and the config loader checks it.

**Tradeoffs of 12B (for Kyle):** a large supply means a low unit price and
human-friendly reward numbers (day 1 pays ~5.9M DUSK across all players).
Exchanges and players may read big-supply tokens as "meme coins," though, and
per-token price headlines look tiny. Supply is one config value: changing it
before genesis rescales everything in `token/tokenomics.mjs`, the mock chain
and the Midnight contract (the Aiken parity generator was retired with the
Cardano tree, issue #62 slice 3).

**Player rewards (80% = 9.6B) over 10 years, decaying 20% a year:**

| Year | Released | Share | Daily pool (all players) | Cumulative |
|---|---|---|---|---|
| 1 | 2,150,957,279 | 22.4% | 5,893,033 | 22.4% |
| 2 | 1,720,765,823 | 17.9% | 4,714,426 | 40.3% |
| 3 | 1,376,612,658 | 14.3% | 3,771,541 | 54.7% |
| 4 | 1,101,290,126 | 11.5% | 3,017,233 | 66.1% |
| 5 | 881,032,101 | 9.2% | 2,413,786 | 75.3% |
| 6 | 704,825,681 | 7.3% | 1,931,029 | 82.7% |
| 7 | 563,860,545 | 5.9% | 1,544,823 | 88.5% |
| 8 | 451,088,436 | 4.7% | 1,235,858 | 93.2% |
| 9 | 360,870,748 | 3.8% | 988,686 | 97.0% |
| 10 | 288,696,599 | 3.0% | 790,949 | 100.0% |

`years` and `yearlyDecayBps` are config values. Setting the decay to 10000
gives a flat release instead. Inside each year the unlock is linear, so the
daily pool is exactly what the vault unlocks that day. Across all 3,650 days
the pools add up to precisely 9.6B, and the tests check this.

**Making the 80% last for years.** Nobody can release player rewards
faster than the curve, including Kyle and the rewards service. The vault
contract checks every release against the schedule fixed at genesis. Three
more things stretch it further: amounts above a player's daily cap stay in
the vault; 50% of every DUSK spent in game is recycled into a pool for future
seasons; and an unclaimed day's tokens can be rolled forward. Longer curves
are one config change (T8):

| Curve | Year 1 | Day-1 pool | Half released by | Final year |
|---|---|---|---|---|
| 10 years, 20% yearly decay (draft) | 22.4% | ~5.9M DUSK | end of year 3 | 3.0% |
| 15 years, 15% decay | 16.4% | ~4.3M DUSK | end of year 4 | 1.7% |
| 20 years, 10% decay | 11.4% | ~3.0M DUSK | end of year 6 | 1.5% |

**Developer allocation (20% = 2.4B DUSK, Kyle).** Kyle decided on 16 Dec 2026
that it is sent straight to his wallet at genesis (`team.mode = "unlocked"`).
The mint policy enforces that: the genesis transaction must pay the full 2.4B
to Kyle's key, so it can't be redirected. Kyle holds that key, and this
codebase never does. `vest` and `lock` remain supported in the contracts in
case that changes. Note for the legal review: one person holding 20% liquid
from day one is the setup that exchanges, communities and regulators look at
hardest, so expect questions about it.

## 4. How the chains enforce it

### Cardano (Aiken, Plutus V3), `contracts/cardano/token/`

> **Retired 17 Dec 2026 (issue #62 slice 3):** the Aiken tree, its
> `Token contracts` CI workflow and the parity generator were removed from
> main; git history preserves them. This section is historical.

- `dusk_mint`: a **one-shot policy** parameterised by a seed UTxO, so the
  genesis can happen exactly once. In that transaction it requires the
  minted quantity to equal `total`, rewards + team to equal total, and the
  rewards share to go to the schedule vault with the exact schedule datum. If
  the developer share is vested or locked, it must also go to the vault;
  if unlocked (Kyle's choice), it must be paid to Kyle's key in that same transaction.
  After genesis the policy is **burn-only**.
- `schedule_vault`: tokens leave only if what stays behind is at least the
  still-locked amount, given by `total − unlocked_at(schedule, tx start time)`.
  The beneficiary's signature is required, the datum can't be rewritten, and
  only one vault input is allowed per transaction (no double satisfaction). Time
  comes from the transaction's validity lower bound, so a release is judged
  against a moment that has already passed.
- `lib/nocturnals/schedule.ak`: the piecewise-linear curve. It is
  byte-for-byte the same maths as `unlockedAt` in `token/tokenomics.mjs`, and
  `parity.ak` (generated from the real config) proves this in CI.
- Build: Aiken v1.1.24, stdlib v3.0.0. `aiken check -D` → 27 tests pass.
  The new `Token contracts` workflow runs fmt, check and build, and fails if the
  committed `plutus.json` drifts.

### Midnight (Compact), `contracts/midnight/dusk-rewards.compact`

The full one-asset design (issue #62 slice 2, review candidate). A one-time
capped genesis mints the whole 12B supply (`mintUnshieldedToken`, colour =
`tokenType(domain, contract)`), pays the 2.4B developer share to the
developer address sealed at construction in that same transaction (T2: the
share cannot be redirected), and keeps the 9.6B rewards pool under a sealed
step schedule (monthly steps — 122 for 10 years — the last step must equal
the pool; each step opens at the start of its month, so rewards are
claimable from launch day). The operator then releases only up to the step whose time has
passed (`blockTimeGte`), bounded by cumulative unlocked amounts, and a sink
circuit receives spent DUSK with the decided 50/50 burn/recycle split
(config `sinks` 5000/5000): the recycle half stays in the contract for
future seasons, the burn half is counted. It compiles cleanly with toolchain
0.36.1 (5 circuits, proving keys generated). `token/midnight-dusk.mjs`
simulates the contract's rules and `tests/dusk-one-asset.test.js` covers
supply/genesis/schedule/claims/sinks and checks the contract's locked
literals against the config on every suite run (the Compact analogue of the
Aiken parity tests). Flagged, not decided here: stdlib 0.36.1 has no
unshielded-burn primitive, so the contract parks the burn half in its balance
instead of destroying it; recycle-pool redeployment and the in-game spending
surfaces are undecided; deployment stays on Kyle's word. Payouts are
unshielded (public) per T5; a shielded variant would make player rewards
private (T5).

**Why split supply instead of bridging (superseded 17 Dec 2026):** a custom
Midnight token can't move to Cardano without a bridge, and DUAL-CHAIN.md
already rules out "mirrored duplicates, no bridge promise". Two fixed caps
that add up to the published total keep the supply auditable on both chains.
The cost is two separate assets with the same brand, which T4 asks Kyle to
accept or replace with a Cardano-only token. Kyle replaced the split with
Midnight-only on 17 Dec 2026 (issue #62); the paragraph is kept as history.

### Off-chain rewards service, `token/rewards.mjs`

1. Read finished ranked results (`NightLadder.rankedResults(sinceDay)` on the
   ranked-ladder branch: matchId, accountId, day, tier, won). Join the
   fair-play guarantee by matchId (`fromLadderRows`).
2. `RewardsBook.add`: duplicates are ignored, only the first 10 games a day
   count, wins earn Embers × tier × first-3-win bonus, and results below the
   accepted fair-play level earn nothing. The draft accepts all levels. Set it
   to `["mutual"]` once the client sends seeds.
3. `settle(day, pool)`: shares are floored and capped per account. Anything
   unpaid stays in the vault.
4. `claimTree`: a Merkle root per day. The distributor is funded from the
   vault, and players claim with a proof, once. In this PR the mock chain
   enforces this. An Aiken claims validator is the next contract.

## 5. Spending DUSK (sinks)

These are proposed, and none are built in the game yet:
- **Fusing:** combine duplicate cards into a foil or "Bloodmoon" quality
  version. The cost is DUSK plus an off-chain, earn-only "Moonshard" resource,
  like GODS + Flux. It is cosmetic only, with no stat changes (SPEC-1 §8).
- **Forging:** turn earned off-chain cards into Midnight card assets, paid in
  DUSK.
- **Card packs and NFTs: DUSK only (Kyle, 17 Dec 2026).** The game is fully
  play-to-earn: packs and NFT mints/forging are bought only with earned DUSK,
  never with ADA, NIGHT, USDCx or fiat. Spent DUSK follows the burn/recycle
  split. Because DUSK never trades, prices are fixed numbers Kyle sets:
  **5,000 DUSK per pack** (`packs.duskPrice`); forging an earned off-chain
  card into its NFT is **625 DUSK** (`nfts.duskPrice`), the same per-card
  cost as a pack card. At year-1 rates a pack is about 8–9 days of average
  play (≈590 DUSK/day with 10,000 daily winners) or about four hours at the
  per-account cap (0.5% of the ≈5.89M daily pool, ≈29,500 DUSK in year 1); as emission decays, packs get slower to earn unless the
  price is revisited. With no paid random packs, loot-box and gambling rules
  are much less likely to apply (still part of the legal review).
- **Marketplace trade fee: NIGHT on Midnight (Kyle, 17 Dec 2026).** The
  game's income is a fee in NIGHT on player-to-player NFT trades, paid to the
  Midnight treasury, so trades bring in real money while DUSK stays
  earn-and-spend (`payments/config.json` → `marketplace.feeCurrency: "NIGHT"`,
  `feeChain: "midnight"`; the validator refuses ADA or DUSK fees). The rate
  (`tradeFeeBps`) is unset and capped at 10%, and the marketplace is
  disabled. Kyle's 20% of DUSK has no cash value while DUSK is non-tradable,
  and no revenue path is live yet.
- **Cosmetics:** card backs, arenas and god skins.
- **Tournament entry:** only after the legal review (prize events with paid
  entry can count as gambling or contests in many places).

## 6. Governance

Proposed: holders vote on **non-binding** signals, such as which retired card
set returns or which cosmetic theme comes next. Rules and balance stay with
the designers (Sol's design authority). Voting weight is DUSK locked for the
vote with no yield. Binding on-chain governance and treasury votes are out of
scope until the legal review.

## 7. Anti-abuse

- Rewards come only from ranked matches between two guest profiles. Private
  rooms and rematches never count. Bots farming each other is the main risk.
- Only the first 10 games a day count, and each account is capped at 0.5% of
  the daily pool.
- Optional fair-play requirement (`mutual`), so the server can't fabricate
  wins without the transcripts failing verification.
- Claiming needs a linked wallet. Recommended extras: a minimum account age
  and level before claiming, opponent-diversity rules, and a delay between
  earning and claiming so fraud can be reviewed.

## 8. Decisions for Kyle

- **T1 Name: DUSK (Kyle, 16 Dec 2026).** Collision to resolve: **DUSK is
  already the ticker of Dusk Network**, an established privacy-focused layer-1
  token listed on major exchanges and data sites (CoinGecko, Binance,
  KuCoin). Wallets, explorers and exchanges key on tickers, so a second
  DUSK could cause confusion and trademark trouble, especially as both are
  privacy-chain related. Options: keep the name with a distinct ticker
  (e.g. "Nocturnals Dusk", ticker NDUSK or DUSKN), or get a trademark
  opinion before mainnet. Also, "Dusk" is a ranked tier name in the Night
  Ladder; consider renaming the tier so players don't confuse the two.
- **T2 Developer 20%: decided.** Sent straight to Kyle's wallet at genesis (16 Dec 2026).
- **T3 Max supply: decided.** 12 billion.
- **T4 Chains: decided, then superseded.** Originally player rewards split
  50/50 Cardano/Midnight (16 Dec 2026); Kyle replaced that on 17 Dec 2026
  with Midnight-only: all 9.6B of player rewards and the 2.4B developer
  allocation on Midnight (issue #62).
- **T5 Midnight payouts: decided.** Public (unshielded).
- **T6 Staking: decided.** None.
- **T7 Tradability: decided.** Earn-and-spend in game (`tradable: false`). No
  DEX liquidity or listings.
- **T8 Emission: decided.** 80% to players over 10 years (20% yearly decay
  curve in §3).
- **T9 Who signs releases: decided.** Kyle signs releases: his key is the
  vault `beneficiary`. A hardware wallet is recommended for that key.
- **T10 Token sale: decided.** None. DUSK is play-to-earn only, and the config
  loader refuses `tokenSale: true`.

Still open: T1 ticker collision and the legal review (§9). Kyle
recorded these decisions on 16 Dec 2026 (PR #10 comment).

## 9. Legal and regulatory review (required before any mainnet step)

This is not legal advice. These are the questions a crypto lawyer must answer
first:
- **US securities.** In November 2025 the SEC chair described a token
  taxonomy in which digital collectibles, including in-game items, and
  digital tools are not securities in his view. A March 2026 SEC interpretive
  release (joined by the CFTC) set out categories, with in-game items given as
  a collectible example. A token can still be part of an **investment
  contract** when the issuer promises managerial efforts that buyers rely on
  for profit. A developer allocation, liquidity provision, price talk or staking
  yield all push toward that. Regulation Crypto Assets (proposed August 2026,
  not final) would add startup exemptions and a safe harbor. Its status must be
  checked at launch time.
- **EU (MiCA).** Offering a crypto-asset to the public or seeking admission to
  trading generally requires a compliant white paper, unless an exemption
  applies. Counsel should decide whether earn-only distribution with no sale
  qualifies.
- **Gambling and contests:** paid random packs, paid tournament entry and
  prize pools.
- **Tax:** reward income reporting for players, and the developer allocation to Kyle.
- **App stores:** Apple and Google rules on crypto rewards and NFT features in
  mobile apps (the Android build).
- **Sanctions and KYC** for claims at scale, and the consumer-protection
  wording in the game: no "earn money" marketing.

## 10. Launch path

1. Midnight test networks: finish the one-asset Compact design (issue #62
   slice 2), deploy with test keys held outside the repo, and run the
   rewards service against mock ladder data.
2. Simulator tests for supply/genesis/schedule/claims/sinks, then a
   third-party audit of all contracts.
3. Legal review (§9), then Kyle's decisions T1–T10.
4. Only after all of that: a mainnet genesis, executed by Kyle with keys this
   codebase never sees.

## 11. Sources

- Gods Unchained Flux and fusing: https://portal.godsunchained.com/blog/flux-fusing-play-to-earn-returns
- Gods Unchained daily play-and-earn calculation: https://portal.godsunchained.com/blog/daily-play-earn-update-reward-calculations
- Gods Unchained game guide (GODS supply 500M, forging costs; secondary source): https://cryptogames.gg/gods-unchained-complete-game-guide/
- Cardano minting policies (time-lock, one-shot): https://developers.cardano.org/docs/developers/curriculum/native-tokens/minting-policies/
- Aiken design patterns: https://aiken-lang.org/fundamentals/common-design-patterns
- Midnight tokens overview: https://docs.midnight.network/tokens/overview
- Midnight token transfers example: https://docs.midnight.network/examples/contracts/token-transfers
- Compact standard library: https://docs.midnight.network/compact/standard-library/exports
- SEC chair on the token taxonomy (12 Nov 2025): https://www.sec.gov/newsroom/speeches-statements/atkins-111225-secs-approach-digital-assets-inside-project-crypto
- US crypto policy tracker (2026 interpretive release, proposed Regulation Crypto Assets): https://www.lw.com/en/us-crypto-policy-tracker/regulatory-developments
- ESMA on MiCA: https://www.esma.europa.eu/esmas-activities/digital-finance-and-innovation/markets-crypto-assets-regulation-mica
