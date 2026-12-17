# MIDNIGHT-CARDANO — How Nocturnals uses both chains

> **Superseded 2026-12-17.** Kyle made Nocturnals and DUSK Midnight-only
> (issue #62); see [MIDNIGHT-ONLY](MIDNIGHT-ONLY.md) for current direction.
> This document is kept as dated history — its Cardano allocation, ADA fees
> and dual-chain plans are not current direction. Do not build new Cardano
> slices from it.

Token design: [TOKEN](TOKEN.md).

Status: design v0.1 (December 2026) plus a feature-flagged prototype of the
first slice. Nothing here touches mainnet, keys or funds. No gameplay rule
changes. Companion to [SPEC-1 §10](SPEC-1.md), [ROADMAP](ROADMAP.md) and
[DUAL-CHAIN](DUAL-CHAIN.md).

## 1. The short version

The best TCG on Midnight and Cardano is the one where **the chain makes the
game more trustworthy, not more expensive.** Free starters stay free and need
no wallet. Chains earn their place only where they give players something a
normal server can't:

| Player promise | Chain | Why that chain |
|---|---|---|
| "The shuffle wasn't rigged, and I can check." | Midnight (anchor), any client (verify) | Commitments are tiny hashes; Midnight can later prove properties of the hidden deck in zero knowledge. |
| "My opponent's deck was legal, and they can't see mine." | Midnight | Shielded state + Compact circuits prove a statement about private data without revealing it (SPEC-1 §10.3). |
| "My collection is private, but I can prove I own a card." | Midnight | Shielded tokens; selective disclosure. |
| "I really own my cards and can sell them anywhere." | Cardano | Mature wallets (CIP-30), CIP-68 NFTs, existing marketplaces and liquidity, ADA and NIGHT both live there. |
| "My rank and tournament wins are real." | Midnight (private rating proofs) with a public Cardano/Midnight record of results | Results are public by nature; the rating math and identity linkage can stay private. |
| "Pack contents weren't decided after I paid." | Commit–reveal + public beacon, anchored on either chain | Verifiable randomness without trusting the shop. |

**Recommended MVP (built in this PR): "Provably fair duels".** Every online
match gets committed seeds and decks, a hash-chained action transcript, and a
small public receipt that a chain can anchor. It fits the current engine
exactly (the engine already takes an injectable `random`), needs no wallet,
and is the foundation every later Midnight feature builds on. It ships
behind `NOCTURNALS_FAIR_PLAY=1` with a mock anchor; default behaviour is
unchanged.

## 2. What already exists (audit, 15 Dec 2026)

- `ownership/wallets.mjs` + `ui.mjs`: Cardano CIP-30 and Midnight DApp
  Connector v4 discovery, connect and **read-only** inventory against
  `ownership/registry.json` (empty). Hard-wired to **mainnet**.
- `contracts/midnight/card-issuer.compact`: review-candidate shielded issuer
  (one token colour per serial). Not compiled or audited.
- `server/cardano-receipts.mjs`: SQLite receipt matching for ADA/NIGHT pack
  payments, fixture-tested; checkout disabled.
- `payments/config.json`: mainnet treasury addresses, `checkoutEnabled:false`.
- `tools/cardano-metadata.mjs`: offline CIP-25 metadata generator.
- Online server: authoritative rooms that already hide hands and deck order
  from opponents. Randomness came from `crypto.randomInt` with no record.

Gap: nothing let a player *check* that a match was fair, and nothing tied a
match to a chain. That's the MVP.

## 3. Where the ecosystems are (researched Dec 2026; re-check before building)

**Midnight.** Mainnet genesis was 30 March 2026 (federated validators).
Mainnet moved to **ledger 9 on 6 Nov 2026**; Preprod followed on 9 Nov and
Preview was relaunched on ledger 9 on 7 Nov. Ledger 9 adds contract-to-contract
calls, event emission, SHA-512/Keccak and secp256k1/Schnorr verification. The
matching **Compact toolchain is 0.36.1 (language 0.28, runtime 0.21)**;
recompiling with 0.36+ changes verifier keys. Mainnet DApps need Midnight.js
5.0.1 and Wallet SDK 2.0.1. Midnight-hosted indexer/RPC endpoints were retired
in Oct–Nov 2026; DApps now use Blockfrost or their own infrastructure. Fees
are paid in DUST, which regenerates from held NIGHT. The DApp Connector API
(v4.0.1) exposes `window.midnight.{id}.connect(networkId)` with balance,
address, transfer/intent, balancing, proving and submit methods — no
generic `signData`. The official Battleship example shows the exact pattern
we need for hidden information: commitments on the ledger, private state in
witnesses, `assert` that a claimed result matches the commitment.

**Cardano.** CIP-30 remains the dApp–wallet bridge. **CIP-68 is Active**
(updated May 2026): a `(100)` reference NFT held at a script carries datum
metadata, and the `(222)` user NFT sits in the wallet. Aiken's one-shot
minting policy (parameterised by an `OutputReference`) and state-thread
tokens are the standard patterns. Hydra (node 1.x) gives near-instant
off-chain heads, useful later for tournaments, not needed for the MVP.

Sources are listed in §11.

## 4. Principles (non-negotiable)

1. Free starter play never needs a wallet, an account or a chain.
2. No pay-to-win (SPEC-1 §8). Owned cards are cosmetic/collectible parity:
   ranked legality never depends on owning NFTs unless Kyle decides otherwise
   (decision D3).
3. Testnet and mock first. No mainnet transaction from this codebase until
   preprod tests, a security review and Kyle's sign-off.
4. The server never holds player keys. Any operator key lives outside the
   repo (secrets manager) and only ever signs anchoring transactions.
5. Everything a chain stores is a hash or a public fact. Decklists, hands,
   collections and seeds stay off-chain or shielded.

## 5. Phased plan

| Phase | Slice | Chain work | Status |
|---|---|---|---|
| **1** | **Provably fair duels** — seeds, deck commitments, transcript, receipt, verifier, mock anchor | none (mock) | **Prototype in this PR** |
| 2 | Midnight Preprod match ledger — deploy `match-ledger.compact`, anchor open/close; client "Verify this match" panel; client-held seeds | Midnight Preprod | Design ready |
| 3 | Cardano Preprod card ownership — CIP-68 one-shot mint per serial, testnet registry, read-only collection in Deck Forge | Cardano Preprod | Design ready; generator exists for CIP-25 |
| 4 | Private deck legality on Midnight — prove "this committed deck is legal **and** every card is one I own" without revealing either | Midnight Preprod | Research spike |
| 5 | Ranked seasons — receipts feed a rating; players prove rank/titles by selective disclosure; tournament brackets optionally in a Hydra head | both | Design sketch |
| 6 | Verifiable packs — commit–reveal + beacon pack generation for DUSK packs | either | Design sketch; blocked on D5/D6 |

### Phase 1 — Provably fair duels (built)

Protocol (version 1, `fairplay/fairplay.mjs`):

1. **Ticket.** Before creating or joining, a client calls
   `POST /api/fair/ticket` and receives `serverSeedCommitment = H(serverSeed)`.
2. **Contribute.** The client sends `{fairTicket, clientSeed, deckSalt?}`
   with create/join. `clientSeed` is 32 fresh random bytes chosen *after*
   seeing the commitment.
3. **Commit.** At match start the server publishes the **opening record**:
   both seats' `deckCommitment = H(domain, sorted cards, salt)`, both server
   seed commitments, and the client seeds. If an anchor is configured, it
   records `H(opening)` before the first action.
4. **Play.** The engine draws all randomness from
   `seededRandom(H(serverSeeds, clientSeeds))` (SHA-256 counter mode). Decks
   enter the engine **sorted**, so the committed multiset alone fixes the
   starting order — no one can pick an input order that steers a known seed.
5. **Record.** Every accepted action and timeout is appended to a
   hash-chained transcript (`head = H(prev, entry)`).
6. **Close.** At the end the server computes the result and final engine
   state hash, builds a receipt `{matchId, openingHash, head, winner, reason,
   stateHash}` and anchors it.
7. **Reveal & verify.** After the match either player fetches
   `GET /api/rooms/:id/transcript`, which now includes the server seeds and
   both decklists, and runs `npm run verify-match transcript.json`. The
   verifier re-runs the whole match in the real engine and checks every
   commitment, the action chain, the winner and the final state hash.

Each opening carries a `guarantee` label: `mutual` (both players contributed
after a server commitment), `partial`, or `server` (no client entropy — e.g.
queue matches and rematches today — where the record proves consistency but
not an unbiased shuffle).

**What Phase 1 guarantees.** The server cannot choose or re-roll the shuffle
after seeing a player's seed; cannot swap a deck, insert, drop or reorder an
action, or change the result without the verifier failing; and once a receipt
is anchored, cannot rewrite history.

**What it does not.** The server is still the dealer: it sees both hands
while the match runs (as today), so it must not leak them. The last player
to join could collude with the server to grind their own seed against the
host (fixed in Phase 2 by having the host commit-then-reveal, or by mixing a
future block hash as a public beacon; `matchSeed` already takes a `beacon`).
Decklists are revealed to both players after the match (decision D2).

**Files:** `fairplay/fairplay.mjs` (pure JS, runs in browser or Node),
`fairplay/anchor.mjs` (`off` | `mock`; `midnight-preprod` / `cardano-preprod`
fail loudly until wired), `server/fair-matches.mjs` (subclass of
`MatchRooms`; base class gained only a `newDuel` hook),
`tools/verify-match.mjs`, `tests/fairplay.test.js`,
`contracts/midnight/match-ledger.compact` (review candidate).

### Phase 2 — Midnight match ledger (Preprod)

- `contracts/midnight/match-ledger.compact` compiles with toolchain 0.36.1;
  add a CI compile step and Compact simulator tests; deploy to **Preprod** with an operator
  commitment whose secret is held in the server's private state store, never
  in git.
- Implement `midnight-preprod` in `fairplay/anchor.mjs` with Midnight.js 5
  (`openMatch` at start, `closeMatch` at end), DUST budgeted from a
  test-NIGHT-backed service wallet. Batch closes (Merkle root of N receipts per
  transaction) if per-match fees matter.
- Client: generate `clientSeed` with WebCrypto, show "Fair play: mutual ✓",
  and a post-match "Verify" button that runs `verifyMatch` locally against
  the anchored hashes.
- Host commit-reveal or block-hash beacon to remove the last-joiner
  collusion gap.
- Optional: players co-sign receipts with their own Midnight keys so a
  result can't be attributed to someone who didn't play.

### Phase 3 — Cardano ownership (Preprod)

- Move from CIP-25 to **CIP-68** for cards: the `(100)` reference datum lets
  us issue **errata and balance changes** to card text/stats without
  re-minting — essential for a living TCG. One-shot Aiken policy per
  edition; `(222)` user tokens per serial, quantity 1.
- Add a `network` switch (preprod default) to `ownership/wallets.mjs`; the
  current code only accepts mainnet (decision D1).
- Deck Forge shows owned copies as a cosmetic layer (foil frame, serial
  number). Play still uses the free card pool (principle 2).

### Phase 4 — Private deck legality on Midnight (research spike)

Goal from SPEC-1 §10.3: prove a deck commitment is legal without
publishing the list. Circuit sketch: private input = 30 card ids + salt +
per-card ownership witnesses; public input = `deckCommitment`, domain,
format id; asserts = commitment recomputes, ≤ maxCopies, domain rule,
weight = 30, each card belongs to the format's Merkle root of legal ids, and
(optionally) each card is held as a shielded token by the prover. Output is
a proof attached to the match opening. Then decklists never need revealing,
even post-match: the verifier checks the proof instead (removes D2).

Full mental-poker (dealing without a trusted dealer, ZK proof per draw) is
possible — public zk-shuffle work exists — but costs a proof per draw and
seconds of latency per turn. Recommendation: keep the server as dealer and
use Midnight to make it **accountable**, not to remove it, until proof times
on Midnight are measured.

### Phase 5 — Ranked seasons

Anchored receipts are the input to a season rating (Glicko-2). The ladder is
public by match result but players can keep their identity private and
prove "Top 100, Season 1" or "Gravebloom title holder" by selective
disclosure from a Midnight credential. Tournament brackets can run in a
Hydra head for instant settlement of entry/prize logic if prizes are ever
introduced (decision D6).

### Phase 6 — Verifiable packs

Pack = `f(H(serverSeed_committed_before_purchase, buyerSeed, beacon), setTable)`.
The shop publishes the slot/rarity table and its seed commitment before
sale; the buyer's payment tx carries their seed; the beacon is a block hash
after the payment confirms. Anyone can recompute the pack. The same
`seededRandom` in `fairplay.mjs` drives it. Blocked on pack design and on
the legal review below.

## 6. Threat model summary

| Threat | Phase 1 | Phase 2 | Phase 4 |
|---|---|---|---|
| Server rigs shuffle | Prevented with `mutual` seeds | + beacon closes collusion gap | same |
| Server alters actions/result afterwards | Detected by verifier | Detected by anyone vs chain | same |
| Player plays an illegal deck | Server validates (as today) | same | Proven in ZK |
| Opponent learns my decklist | After match (D2) | After match | Never |
| Server leaks hands mid-match | Trust server | Trust server | Trust server (mental poker would remove) |
| Fake results to farm rank | Server-attested | Anchored + optional co-signing | same |

## 7. Decisions for Kyle

- **D1 — Network default for wallets.** The existing wallet code and payment
  config are mainnet-only. Recommend switching the default to Preprod (Cardano)
  and Preprod/Preview (Midnight) until Phase 3 is reviewed.
- **D2 — Post-match decklist reveal.** Phase 1 shows each player the
  opponent's list after the match so they can verify. Alternative: only a
  neutral verifier sees it. Recommend reveal (tournament norm) until Phase 4
  makes it unnecessary.
- **D3 — Does ranked require owned cards?** Recommend **no**: ranked uses the
  free pool; NFTs are cosmetic/collectible. Yes would be pay-to-win adjacent.
- **D4 — Anchor chain for match receipts.** Recommend Midnight (privacy story,
  DUST fees, sets up Phase 4). Cardano metadata anchoring is the fallback.
- **D5 — Pack rarity table and price.** Decided by Kyle (17 Dec 2026):
  packs and NFTs are bought **only with earned DUSK** (5,000 DUSK per pack;
  see docs/TOKEN.md). This replaces the earlier "$1.99 worth of ADA or
  NIGHT" and USDCx pack options; `revenueConfig` now rejects any ADA, NIGHT
  or USDCx pack price. Revenue comes from an ADA fee on player NFT trades
  (size unset, marketplace disabled). ADA, NIGHT and Cardano USDCx (policy
  `1f3aec8bfe7ea4fe14c5f121e2a92e301afe414147860d557cac7e34`, asset name
  `USDCx`, matching Circle's fingerprint
  `asset1e7eewpjw8ua3f2gpfx7y34ww9vjl63hayn80kl`) stay verified for
  marketplace settlement. USDCx is not live on Midnight. The rarity table is
  still open.
- **D6 — Prizes and play-to-earn: legal review.** Packs are no longer sold
  for money, which lowers loot-box risk, but earned-token rewards and paid
  randomized packs (if ever reintroduced) can fall under loot-box or gambling rules in some jurisdictions; prize
  tournaments with entry fees likewise. Get advice before enabling checkout.
- **D7 — Operator key custody** for anchoring (cloud KMS/HSM vs a hardware
  wallet).

## 8. How to try the prototype

```
NOCTURNALS_FAIR_PLAY=1 NOCTURNALS_ANCHOR=mock npm start
# create a ticket, then create/join with it
curl -X POST localhost:8080/api/fair/ticket
# ... play at /online.html (client seeds not yet sent by the UI; guarantee = server)
# after the match:
curl -H "authorization: Bearer <seat token>" localhost:8080/api/rooms/<ROOM>/transcript > t.json
npm run verify-match t.json
```

`npm test` includes `tests/fairplay.test.js`: SHA-256 against Node's, 12
seeded matches replayed end to end, tampering (seeds, decks, dropped or
removed actions, results, forged receipts) rejected, timeouts, forfeits,
rematches, surrender and HTTP flag-off/flag-on behaviour. The prototype was
also replayed against the pending-choice/second-mulligan engine in open PR #4
(36 matches incl. `choose` and `mulligan` actions, all verified).

## 9. Known limits of this PR

- Both Compact contracts (`match-ledger.compact`, `card-issuer.compact`)
  were compiled with toolchain 0.36.1 on a local machine on 16 Dec 2026
  (exit 0, no warnings, proving keys generated; see the PR #10 build report).
  CI does not compile them yet, and they have no simulator tests or audit.
- The online client does not yet send `clientSeed`, so browser matches get
  `guarantee: server` until the Phase 2 UI lands. The API supports it now.
- Queue matchmaking does not take fair-play tickets yet.

## 10. Glossary

Commitment: a salted hash that fixes a value without revealing it.
Beacon: public randomness nobody controls in advance, e.g. a future block hash.
Anchor: writing a hash to a chain so it can't be changed later.

## 11. Sources

- Midnight ledger 9 upgrade: https://docs.midnight.network/relnotes/ledger-9
- Midnight network release notes (ledger 9 dates, endpoint retirements): https://docs.midnight.network/relnotes/network
- Compact toolchain releases: https://github.com/midnightntwrk/compact/releases
- Midnight DApp Connector API: https://docs.midnight.network/api-reference/dapp-connector
- Midnight Battleship tutorial (hidden-state pattern): https://docs.midnight.network/tutorials/bship/smart-contract
- Midnight mainnet launch summary (community): https://dev.to/midnight-aliit/midnight-mainnet-is-live-the-privacy-stack-just-got-real-4d65
- CIP-30: https://cips.cardano.org/cip/CIP-0030
- CIP-68: https://cips.cardano.org/cip/CIP-68
- Aiken design patterns (one-shot policy, state thread token): https://aiken-lang.org/fundamentals/common-design-patterns
- Hydra adoption status: https://www.iog.io/news/hydra-adoption-phase
- ZK shuffle prior art: https://docs.rs/ziffle , https://eprint.iacr.org/2024/1061.pdf
