# DUST-SPONSOR — sponsored DUST as an onboarding fallback (issue #62 item 6)

**Status: design + mock only.** This page and `sponsor/` are an off-chain
policy design with tests. Nothing here holds a key, runs a wallet, is
deployed, or submits a transaction on any network, and the module is not
wired into the match server. Every value in `sponsor/config.example.json` is
an example. Sponsor custody, budgets and whether to run a sponsor at all are
Kshot's decisions.

Per [MIDNIGHT-ONLY](MIDNIGHT-ONLY.md), the **primary** path is players paying
with their own DUST as Midnight grows. Sponsorship is only a fallback for
onboarding — a free player's first few chain actions — not the center of the
design.

## How Midnight fees work (checked against official docs, 2026-12-17)

What the official docs say, with sources:

- Midnight has one native token, **NIGHT**, and one native resource,
  **DUST**. NIGHT is unshielded and transferable; DUST is a shielded,
  non-transferable fee resource, "not a token". Units: 1 NIGHT = 10^6 STAR,
  1 DUST = 10^15 SPECK.
  ([Tokens on Midnight](https://docs.midnight.network/tokens/overview))
- NIGHT that is **registered for DUST generation** generates DUST over time
  toward a cap (`N × ρ`; the sponsorship guide says roughly 5 DUST per NIGHT
  under initial parameters). Spending the backing NIGHT makes its DUST decay.
  Registration does not move or lock the NIGHT. The protocol reserves the
  right to change DUST allocation rules.
  ([DUST architecture](https://docs.midnight.network/concepts/dust-architecture),
  [Managing DUST](https://docs.midnight.network/guides/manage-dust))
- Every transaction pays its fee in DUST. You cannot send DUST to a user who
  has none; you can register your NIGHT to generate DUST at their DUST
  address, or another wallet can pay the fee instead.
  ([DUST architecture](https://docs.midnight.network/concepts/dust-architecture))
- **Fee sponsorship is documented.** In
  [Sponsor transaction fees with DUST](https://docs.midnight.network/guides/dust-sponsorship)
  the user proves the circuit, balances only shielded/unshielded value,
  signs and finalizes; the bound `FinalizedTransaction` goes to a sponsor
  wallet, which balances only `['dust']` (`addDustFeesAndFinalize`) and
  submits. The network rejects any change to the bound call, so the sponsor
  cannot alter it, cannot act as the user, and cannot reach the user's
  secret. The guide describes the sponsor as "typically a small backend
  service" that "can apply acceptance policy, such as rate limits and
  allowlists, before spending anything". Reference implementation:
  `examples/private-party` in
  [midnight-examples](https://github.com/midnightntwrk/midnight-examples).
- Fees are collected in the **guaranteed phase**: a fallible-phase failure
  still consumes the fee. Smart contracts do not hold or spend DUST;
  sponsorship is wallet-side. Contracts must authenticate callers by proven
  secret, never by `ownPublicKey()`.
  ([dust-sponsorship guide](https://docs.midnight.network/guides/dust-sponsorship))
- Mainnet caveat: most Mainnet NIGHT is still held on Cardano as cNIGHT;
  registering cNIGHT generates DUST for fees but does not put NIGHT in a
  Midnight wallet. ([Tokens on Midnight](https://docs.midnight.network/tokens/overview))

**Not verified by us:** we have not run the reference example, built a
sponsor wallet, or measured a fee. Everything above is what the docs say,
not something this repo has exercised. The DUST-per-NIGHT ratio and fee
sizes are parameters that can change.

## What on main can actually be sponsored today: nothing yet

Every exported circuit in `contracts/midnight/` on main (and in the open DUSK
contract PR #68) is **operator-authorized** (`authorize()` /
`issuerSecret()`): `addStep`, `sealSchedule`, `genesis`, `release`, `sink`,
`openMatch`, `closeMatch`, `mintCard`. The operator pays for those with its
own DUST; they must **never** be on a sponsor allowlist. Sponsorship only
matters once player-authenticated circuits exist (for example a player DUSK
claim, a player-side match commitment, or a starter-card claim). The
entrypoint names in the example config (`claimReward`, `commitMatch`,
`claimStarterCard`) are hypothetical placeholders for those future circuits.

## Design

```
player wallet (Lace / DApp Connector, test network)
   │  proves + balances own side + signs + finalizes
   ▼
sponsor service ── policy (sponsor/dust-sponsor.mjs) ── deny → nothing spent
   │ approve
   ▼
sponsor wallet adds DUST fee offer, submits   ← keys never in git
```

Policy, in evaluation order (implemented in `sponsor/dust-sponsor.mjs`):

1. **Request shape** — profile, IP, contract, entrypoint, tx hash and a
   positive integer SPECK estimate (BigInt/decimal string; Number cannot
   hold daily budgets in SPECK).
2. **Kill switch** — config `enabled:false` (the example ships disabled) or
   runtime `kill(reason)` / `resume()`. Checked before anything is spent.
3. **Rate limits** — per-IP then per-profile token buckets, reusing
   `server/rate-limit.mjs`. Attempts count whether or not they are approved;
   a limited IP does not drain the profile bucket.
4. **Allowlist** — contract address → named repo contract
   (`dusk-rewards`, `match-ledger`, `card-issuer`; anything else is rejected
   at construction) → per-contract entrypoint allowlist.
5. **Replay / duplicate protection** — an approved tx hash is refused for a
   dedupe window (≥ 1 day) with bounded memory. A denied hash is not burned.
6. **Per-tx max** estimated DUST.
7. **Fair-play / abuse hook** — `screen({profile, contract, entrypoint})`
   must return literal `true` (e.g. ban list, fair-play verdicts from
   `fairplay/`, account age).
8. **Caps** — per-player per-UTC-day DUST and tx count; global per-day DUST
   and tx count; boundaries inclusive. A backward clock step never reopens a
   spent day.
9. **Commit** — approval reserves budget immediately, with no refund path,
   because a fallible-phase failure still costs the fee.

Also: **budget alarms** (`onAlarm` at configured basis points of the global
daily budget, once per day each; caps stop spending, the kill switch stays a
human decision) and an **audit log** (`onAudit`, one entry per decision:
time, decision, reason, allowlisted contract name/entrypoint, tx hash,
amount, and an optional HMAC profile reference — never an IP or raw
profile id).

Config is validated at construction: unknown keys, unknown contracts,
duplicate addresses/entrypoints, malformed addresses, non-positive or
non-integer caps, per-player caps above global caps, bad rate limits, a
dedupe window under a day, and bad alarm thresholds all throw.

## Custody (Kshot's decision — options listed neutrally)

The sponsor wallet's key and the NIGHT registered to it stay outside git and
outside this repo's CI. Options, with no recommendation implied:

- A dedicated operator-held hot wallet on the sponsor host, with a small
  NIGHT balance sized to the daily budget.
- A cloud KMS/HSM-backed signer (provider choice open).
- A hardware wallet with a manual or semi-manual refill, accepting lower
  availability.
- Not running a sponsor at all and relying on players' own DUST.

Whichever is chosen: separate the sponsor key from the operator key that
authorizes contract circuits, keep the sponsor NIGHT balance minimal, and
treat test networks only until Kshot opens the gates.

## Open questions (must be confirmed before anything real)

- **Deriving policy inputs from the transaction.** The guide does not show
  how a sponsor reads the contract address and circuit name out of a
  deserialized `FinalizedTransaction` with the ledger/wallet SDK. A real
  service must derive them from the transaction, never trust client JSON;
  this mock takes them as fields.
- **Which hash to dedupe on.** Whether the user-side transaction has a
  stable identifier before the sponsor's fee offer is added, and how it
  relates to the submitted tx id, is unconfirmed.
- **Fee estimation.** How the sponsor estimates the DUST fee before adding
  the offer (the Managing DUST guide covers estimates for one's own wallet)
  and how close estimates are to the charged fee.
- **Real fee sizes and generation rates** on Preview/Preprod, to set caps.
- **Throughput and sync limits** of one sponsor wallet (the guide lists
  `InvalidDustSpendProof` before sync and `DustDoubleSpend` from a stale
  view), and whether several sponsor wallets are needed.
- **Fallible-phase griefing.** A player can craft a transaction that fails
  in the fallible phase and still costs the sponsor its fee; caps and the
  fair-play hook bound this but do not prevent it.
- **Mainnet funding path** given cNIGHT on Cardano, and wallet (Lace)
  support for the user-side `balanceOwnValueAndFinalize` handoff.
- **Player-authenticated circuits** to allowlist do not exist yet.
