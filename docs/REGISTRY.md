# Nocturnals dual-chain asset registry — schema v2

Issue #17 (Hermes, 2026-12-15). Chain-agnostic foundation for the marketplace:
cards and NFTs of all kinds on **Cardano** and **Midnight**, built on the
read-only Lace slice (issue #13, PR #16). Offline only — no network calls, no
signing, no minting, no pricing.

> **Direction change 2026-12-17:** Nocturnals is Midnight-only (issue #62,
> [MIDNIGHT-ONLY](MIDNIGHT-ONLY.md)). The schema below still accepts Cardano
> entries and the registry still ships empty; add no new Cardano entries.
> Narrowing the schema and validator to Midnight is a reviewed migration
> slice with its tests, not a docs-only edit.

## File

`ownership/registry.json` — shipped empty (`{"version":2,"assets":[]}`).
Per docs/DUAL-CHAIN.md the registry starts empty until independently verified
issuance and supply checks. Entries are added only after that gate.

## Asset shape

Chain-agnostic fields (the marketplace reads these regardless of chain):

| field | required | meaning |
|---|---|---|
| `id` | yes | unique Nocturnals asset id (non-empty string) |
| `kind` | yes | open vocabulary string — `card`, `art`, `pack`, … the marketplace needs NFTs of all kinds; the validator does not constrain it |
| `cardId` | no | catalog card-type linkage (e.g. `FN-033`). The marketplace preview (app.js) matches registry assets against catalog cards via `a.cardId === card.id`. Card-type assets set it; NFTs of all kinds may omit it. Non-empty string when present; prefixes vary per set, so no format is hardcoded and there is no offline referential-integrity check. |
| `chain` | yes | `cardano` \| `midnight` |
| `network` | yes | Cardano: `preprod` \| `preview` \| `testnet` (generic CIP-30 class); Midnight: `preview` \| `preprod` only — the tags the read side can actually match. Test-network tags only while Kyle's gate (issue #13) is in force; `mainnet` is rejected |
| `serial` | no | 6-digit string; `000000` reserved (tools/cardano-metadata.mjs convention); globally unique — **one serial belongs to one chain**, no mirrored duplicates, no bridge promise |
| `name` | no | display name |
| `art.uri` | no | non-empty string (e.g. `ipfs://CID` or a repo URL) |

Chain-specific identity — exactly what `ownership/wallets.mjs` `readInventory()`
matches against wallet balances:

- **Cardano**: `policyId` (56 lowercase hex characters) + `assetNameHex` (2–64 lowercase hex
  characters, even length — CIP-67 asset name ≤ 32 bytes). Balance keys are
  `policyId + assetNameHex`.
- **Midnight**: `color` (2–64 lowercase hex characters, even length — one unique token
  color per copy) + `shielded` (boolean; selects shielded vs unshielded
  balances). Hex is lowercase-only because `readInventory()` matches exact
  lowercase wallet balance keys — an uppercase identity would never read back.

## Validator

`node tools/validate-registry.mjs [path]` (defaults to
`ownership/registry.json`). Exits 0 with `PASS`, 1 with `FAIL` and the full
error list. Also importable: `import {validateRegistry} from
'./tools/validate-registry.mjs'`.

Enforced: version, required fields, id uniqueness, optional `cardId` format,
chain/network policy, serial format + reservation + global uniqueness,
cardano/midnight identity format + per-copy uniqueness.

## Defense in depth

The validator enforces the testnet-only policy at registration time. The
read side (`ownership/wallets.mjs`, PR #16) independently never matches
mainnet-tagged registry assets even if an unvalidated registry reaches it, and
refuses mainnet wallet connections outright.

## Marketplace contract

The marketplace preview (`app.js`, `marketRender`) is the first consumer of this
registry. It matches catalog cards to registry assets with
`registry.assets.some(a => a.cardId === card.id …)` and renders a disabled
"Not for sale" button — browsing and ownership detail only, no sale, checkout,
pricing or fees (checkout stays disabled; prices unset). The optional `cardId`
field above is the linkage it reads; card-type registry assets set it, NFTs of
all kinds may omit it.

**Known consumer gap (surfaced, deliberately not fixed in this slice).** The same
`marketRender` filters with `a.network==='mainnet'`. This registry rejects
`mainnet` tags (test-network only, per Kyle's gate) and docs/ROADMAP.md scopes the
marketplace as "testnet first", so that filter can never match a schema-valid
registry today. Reconciling it (match test-network tags while the gate is in force,
or read the network policy from the registry) belongs to the `app.js` owner —
`app.js` is touched by several open PRs, so this slice does not edit it. Tracked on
issue #17.

## Fixture tests

`tests/registry.test.js` (in the `npm test` chain): valid/invalid schema
fixtures on both chains, mainnet rejection, duplicate id/serial/identity
rejection, and end-to-end `readInventory` reads from a schema-valid registry
with mock test-network wallets.