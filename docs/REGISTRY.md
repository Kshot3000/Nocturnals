# Nocturnals dual-chain asset registry — schema v2

Issue #17 (Hermes, 2026-12-15). Chain-agnostic foundation for the marketplace:
cards and NFTs of all kinds on **Cardano** and **Midnight**, built on the
read-only Lace slice (issue #13, PR #16). Offline only — no network calls, no
signing, no minting, no pricing.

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
| `chain` | yes | `cardano` \| `midnight` |
| `network` | yes | `preprod` \| `preview` \| `testnet` — test-network tags only while Kyle's gate (issue #13) is in force; `mainnet` is rejected |
| `serial` | no | 6-digit string; `000000` reserved (tools/cardano-metadata.mjs convention); globally unique — **one serial belongs to one chain**, no mirrored duplicates, no bridge promise |
| `name` | no | display name |
| `art.uri` | no | non-empty string (e.g. `ipfs://CID` or a repo URL) |

Chain-specific identity — exactly what `ownership/wallets.mjs` `readInventory()`
matches against wallet balances:

- **Cardano**: `policyId` (56 hex characters) + `assetNameHex` (2–64 hex
  characters, even length — CIP-67 asset name ≤ 32 bytes). Balance keys are
  `policyId + assetNameHex`.
- **Midnight**: `color` (2–64 hex characters, even length — one unique token
  color per copy) + `shielded` (boolean; selects shielded vs unshielded
  balances).

## Validator

`node tools/validate-registry.mjs [path]` (defaults to
`ownership/registry.json`). Exits 0 with `PASS`, 1 with `FAIL` and the full
error list. Also importable: `import {validateRegistry} from
'./tools/validate-registry.mjs'`.

Enforced: version, required fields, id uniqueness, chain/network policy,
serial format + reservation + global uniqueness, cardano/midnight identity
format + per-copy uniqueness.

## Defense in depth

The validator enforces the testnet-only policy at registration time. The
read side (`ownership/wallets.mjs`, PR #16) independently never matches
mainnet-tagged registry assets even if an unvalidated registry reaches it, and
refuses mainnet wallet connections outright.

## Fixture tests

`tests/registry.test.js` (in the `npm test` chain): valid/invalid schema
fixtures on both chains, mainnet rejection, duplicate id/serial/identity
rejection, and end-to-end `readInventory` reads from a schema-valid registry
with mock test-network wallets.