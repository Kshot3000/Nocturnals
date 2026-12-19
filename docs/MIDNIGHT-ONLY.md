# MIDNIGHT-ONLY — current chain direction

Kyle decided on 2026-12-17: **Make Nocturnals Midnight-only**, and DUSK only
on Midnight (issue #62). This supersedes the Cardano + Midnight direction,
the dual-chain marketplace, and the 50/50 Cardano/Midnight DUSK rewards
split. Do not build new Cardano slices for Nocturnals.

Where any older document disagrees with this page, this page wins.
[DUAL-CHAIN](DUAL-CHAIN.md) and [MIDNIGHT-CARDANO](MIDNIGHT-CARDANO.md) are
kept as dated, superseded history; their fair-duel and Midnight design
material still informs the Midnight design, their chain allocation does not.

## Locked direction

- One chain: **Midnight**. Free/off-chain play still needs no wallet.
- One DUSK asset on Midnight: **12B max supply, 2.4B developer allocation,
  9.6B player rewards over 10 years**, public/unshielded payouts,
  earn-and-spend, no token sale, no staking, Kyle signs releases.
  See [TOKEN](TOKEN.md).
- Packs are **5,000 earned DUSK, DUSK-only**. Forging an earned off-chain
  card into its NFT is **625 DUSK**. Trade-fee rate, pack rarity, legal
  review, mainnet, sales and launch remain Kshot's gates. Checkout and the
  marketplace stay disabled.
- Cards, collections and decks, fair-duel anchoring, ownership and the
  marketplace are Midnight designs. Preserve private collections/decks where
  shielded state helps; do not claim privacy the implementation has not
  proved.
- The primary DUST path is players using **their own DUST** as Midnight
  grows. Sponsored DUST is only an onboarding fallback where it clearly
  helps, with strict allowlists, caps and rate limits — not the center of
  the design. Operator/sponsor keys stay outside git.
- The goal is to be Midnight's first serious TCG. Do not publish a "first"
  claim until it has been verified.
- Checkout and marketplace stay disabled. Test networks/mock only until
  Kyle opens the gates.

## Current state, honestly (2026-12-17)

This is a direction change, not a finished migration. On current main:

- `token/config.json`, `token/tokenomics.mjs` and `token/mock-chain.mjs`
  are Midnight-only: no chain split (the loader refuses one or any
  non-Midnight network) and one Midnight vault for all 9.6B rewards. The
  per-account daily cap is now 0.5% of the whole daily pool. Each monthly
  step unlocks its month at the start of the month (still bounded by the
  decay curve), so daily rewards can be claimed from launch day. The Aiken contracts under
  `contracts/cardano/` and their CI were retired on 17 Dec 2026 (issue #62
  slice 3; git history preserves them). The Compact contract
  (`contracts/midnight/dusk-rewards.compact`) is now the full one-asset
  design (issue #62 slice 2): one-time capped genesis of the 12B supply,
  2.4B developer allocation paid at genesis, 9.6B schedule-locked rewards
  with monthly steps, schedule-gated claims, and a 50/50 burn/recycle sink,
  with simulator tests and contract/config parity checks in the suite. It
  compiles with toolchain 0.36.1. It is still a review candidate — no
  deployment — and stdlib 0.36.1 has no unshielded burn, so the sink parks
  the burn half in the contract balance (flagged in the contract header).
- The marketplace trade fee is DUSK on Midnight (Kyle, 17 Dec 2026, issue #62),
  enforced by `payments/validate.mjs`; rate unset, marketplace disabled.
  `payments/config.json` still carries the old Cardano revenue address and
  ADA/NIGHT/USDCx currencies (used by the receipts and wallet code that
  later slices retire). Checkout and the
  marketplace are disabled and the trade-fee rate is unset, so nothing can
  charge anyone; the config is annotated as superseded, and removing the
  Cardano revenue paths is a reviewed migration slice, not a silent edit
  to money configuration.
- The asset registry schema ([REGISTRY](REGISTRY.md)) still accepts Cardano
  entries and ships empty. Add no new Cardano entries.
- Site copy in `index.html` still presents Cardano + Midnight wallets,
  checkout and marketplace. That file is owned by open PRs right now, so the
  copy correction lands as its own slice once they settle, together with
  the Cardano wallet runtime removal. `docs/NIGHT-LADDER.md` and
  `docs/VISUAL-HANDOFF.md` likewise have open-PR owners and get their truth
  pass with those slices.
- Real Lace acceptance, deployed multiplayer, contract deployment and
  device builds remain unproven until proven. Issue #20's wallet setup is
  parked at Kyle's word and needs rescoping to Midnight only when it resumes.

## Migration order (issue #62)

1. Truth pass in docs/config annotations (this page and the corrections
   that landed with it; site copy follows when its file owners settle).
2. DUSK Compact contract: full one-asset Midnight design with simulator
   tests. Check Uint bounds and one-time minting carefully.
3. Remove/retire Cardano runtime paths (Aiken, CI, wallet inventory,
   receipts, metadata tools, registry entries, Cardano-only tests) in
   reviewed slices with replacements/tests. Git history preserves the work.
   (Done 17 Dec 2026: the Aiken contracts, their CI workflow and the parity
   generator — issue #62 slice 3, with a direction-guard test in
   `tests/token.test.js`. Remaining: wallet inventory, receipts, metadata
   tools, registry entries.)
4. Midnight wallet path: Lace/DApp Connector on Midnight test networks
   only, read-only first.
5. Cards and marketplace: shielded card issuer, ownership reads/proofs,
   marketplace/escrow design with fees unset and disabled.
   Marketplace design + mock escrow: [MARKETPLACE](MARKETPLACE.md).
6. DUST onboarding fallback, only where players' own DUST is not enough.

Acceptance for closing issue #62: current docs/config/code have no active
Cardano direction, exact-tree tests/validator/CI green, Compact contracts
compile and simulator tests cover supply/genesis/schedule/claims/sinks, and
remaining real-Lace/testnet/deployment gaps are stated plainly.
