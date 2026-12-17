# Nocturnals dual-chain collectible architecture

> **Superseded 2026-12-17.** Kyle made Nocturnals and DUSK Midnight-only
> (issue #62); see [MIDNIGHT-ONLY](MIDNIGHT-ONLY.md) for current direction.
> This document is kept as dated history — its Cardano allocation, ADA fees
> and dual-chain plans are not current direction. Do not build new Cardano
> slices from it.
Target: Cardano and Midnight mainnet, with preproduction validation first.
Cardano: unique asset names per copy and a one-shot minting policy that enforces
quantity one; static CIP-25 metadata, immutable IPFS card artwork, edition ID.
The metadata generator is offline, and is not a minting policy.
Midnight: a unique token color per copy; shielded issuance candidate under
contracts/midnight, not yet compiled or audited. Ledger 9 toolchain 0.36.1.
Token metadata resolved through the official game registry, not untrusted wallet labels.
One serial belongs to one chain; no mirrored duplicates, no bridge promise.
The registry starts empty until independently verified issuance and supply checks.
Wallet adapters are local inventory views, not authentication for ranked play.

## Pack sales
Card packs and NFTs are bought only with earned DUSK (docs/TOKEN.md). Marketplace settlement and project revenue (an ADA fee on player NFT trades) are denominated in ADA, authentic NIGHT or authentic USDCx (policy 1f3aec8bfe7ea4fe14c5f121e2a92e301afe414147860d557cac7e34, asset name USDCx) on Cardano mainnet. Midnight USDCx is not live and is not accepted. Project revenue in either asset routes to the configured Cardano mainnet address (payments/config.json). No fiat checkout or other currency. Native Midnight NIGHT purchases are now planned and disabled until settlement and fulfillment are tested; the owner-provided unshielded mainnet treasury is configured in payments/config.json. Free starter play remains free.
Pack design: eight cards. Price is deliberately unset, checkout disabled.
Production flow requires server-created unique order IDs, fixed price and expiry,
Cardano payment validation against confirmed transaction outputs, exact currency asset ID and integer atomic amount, one-time consumption
of each transaction output, inventory reservation, seller-controlled minting and NFT
delivery to the buyer's verified receiving wallet, reconciliation and refund process.
For Midnight delivery, separate verified recipient, fee provisioning, mint proof and
receipt; do not assume ADA can be sent to a Midnight address. NIGHT-bearing outputs must include the protocol-required minimum ADA; display that separately from the price. Never recognize a token merely by ticker. No client-side key,
seed, payment confirmation or privileged minting. Never activate until preprod tests,
address review, art rights, supply design, security review and purchase disclosures
are complete. No actual sale or transaction has been created. The server-only SQLite receipt component tests transaction-output matching and replay resistance against normalized fixtures, but is not an enabled checkout: the trusted indexer adapter, buyer authorization, mint fulfillment, rollback strategy and service deployment remain required.

## References
- Game-level integration plan and fair-play prototype: docs/MIDNIGHT-CARDANO.md
- https://cips.cardano.org/cip/CIP-0030
- https://developers.cardano.org/docs/native-tokens/cardano-token-registry/
- https://docs.midnight.network/api-reference/dapp-connector
- https://docs.midnight.network/relnotes/ledger-9
- https://docs.midnight.network/relnotes/network

## Premium game quality gates
Original visual identity; competitive free starter decks; fully implemented card
effects; deck builder; tutorials; fair matchmaking; authoritative replays;
latency and device testing; reliable marketplace delivery. No pay-to-win design.

NIGHT identity source: https://cardanoscan.io/token/0691b2fecca1ac4f53cb6dfb00b7013e561d1f34403b957cbb5af1fa4e49474854

### Connect Lace
The NFT vault exposes independent Cardano and Midnight sessions, test networks
only per Kyle's 2026-12-15 gate (issue #13): Cardano Preprod/Preview, Midnight
Preview. Cardano uses CIP-30 plus the CIP-142 network-magic extension (mainnet
764824073, Preprod 1, Preview 2) to name the exact test network, falling back
to the CIP-30 testnet class when a wallet does not expose it; mainnet is
refused. Midnight detects connector v4 entries by metadata rather than assuming
a fixed key (Lace advertises `io.lace.wallet`), connects to `preview` by
default, and reconciles `getConfiguration().networkId` before any read. Both
sessions check the network on connection and collection refresh, registry
assets match the exact network only (a wallet without CIP-142 cannot prove
Preprod vs Preview, so it matches testnet-tagged assets only), and mainnet
sessions and mainnet-tagged assets are never matched. Forgetting a session clears local access;
revoke persistent site authorization through Lace itself. No signatures or
transactions are requested. Standalone Windows/Android WebViews do not yet
support extension injection; use the web client in a compatible browser.
Fixture tests cover the connector contract; real Lace extension acceptance
testing remains outstanding — tools/lace-detect.html is a read-only probe for
it (https://cips.cardano.org/cip/CIP-0142).
