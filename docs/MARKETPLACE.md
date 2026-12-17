# DUSK marketplace and escrow (design + mock)

Issue #62 item 5, marketplace part. Status: **design and off-chain mock
only.** The marketplace is disabled, the trade-fee rate is unset, and nothing
here is deployed, wired into the app, or able to move real value.

- Mock state machine: [market/escrow.mjs](../market/escrow.mjs)
- Example config (disabled, fee unset): [market/config.example.json](../market/config.example.json)
- Tests: [tests/market-escrow.test.js](../tests/market-escrow.test.js)

## Gates that stay Kshot's

These are decisions, not engineering tasks. Nothing in this slice makes them:

- **Opening the marketplace.** The example config ships with
  `enabled: false`, and a disabled escrow never takes custody of a card.
- **The trade-fee rate.** `validateConfig` rejects any `tradeFeeBps` other
  than `null` — even `0` — so setting a fee is a deliberate code change
  that must go through review. `splitPrice()` exists only so the fee
  arithmetic is reviewed ahead of that decision.
- NFT pricing, legal review, test-network deployment, mainnet and launch.

Honest economics: DUSK is earned in play and spent in game. A DUSK-denominated
fee would not create cash revenue, and mNIGHT bridging is currently off, so
this marketplace is a player-economy feature, not a revenue line.

## Trade rules the mock enforces

Amounts are integer DUSK base units (BigInt or decimal strings, never
JavaScript Numbers). Cards are identified by the 32-byte serial that
`contracts/midnight/card-issuer.compact` mints; parties by 32-byte keys.

| Action | Rule |
|---|---|
| list | Market enabled; seller holds the card; card not already listed; price within `minPrice..maxPrice`; duration within `maxListingMs`; seller under `maxActivePerSeller`. The card moves into escrow. |
| buy | Market enabled; listing active and unexpired; buyer is not the seller; buyer restates the price (`expectedPrice`) so a relist at another price cannot front-run them; buyer has the DUSK. Card goes to buyer, full price to seller, fee 0. |
| cancel | Only the seller, only while active. **Works even when the market is disabled**, so the kill switch never strands cards. |
| expire | Any expired active listing returns its card to the seller. Idempotent. |

Every check runs before anything moves, so a rejected action changes no
balance and no custody. A 2,000-step randomized run asserts after every step
that total DUSK is conserved, no balance goes negative, and the set of cards
held by the escrow is exactly the set of active listings.

## Midnight contract sketch (to verify before any code)

This is the shape a future Compact escrow would take. It is a sketch to be
checked against the current Compact standard library and ledger, not a claim
that it compiles or that these primitives behave exactly as written.

- **Custody.** Cards are shielded tokens (value 1) from the card issuer. A
  listing circuit receives the seller's card coin into the escrow contract
  and records `listingId -> {serial, price, expiry, sellerCommitment}` in
  ledger state. Candidate primitives: `receiveShielded` / `sendShielded`.
- **Payment.** DUSK payouts are public/unshielded by Kshot's decision, so
  the buy circuit takes an unshielded DUSK input equal to the listed price and
  sends it to the seller's payout address, then sends the card coin to the
  buyer. Candidate primitives: `receiveUnshielded` / `sendUnshielded`.
- **Seller authority.** Cancel proves knowledge of the secret behind
  `sellerCommitment` (the same witness pattern the card issuer uses), so the
  seller key does not have to be public on the listing.
- **Expiry.** Contracts cannot run on a timer; expiry is a circuit anyone may
  call after the deadline, which returns the card to the seller.
- **Fee.** No fee output exists until Kshot sets a rate; adding one is a
  contract change with its own review.

### Privacy, stated plainly

A public listing reveals the card serial and the price — that is what makes
it a listing. What can stay private: who the seller is (commitment instead of
a key), and the rest of either player's collection. Whether the buyer's
identity is hidden depends on how the payout and card output are addressed,
and that has not been proved. Do not market this as private trading until a
reviewed contract and test-network run show it.

## Not in this slice

- The shielded card issuer upgrade and ownership reads/proofs (the other half
  of item 5) — open for anyone to claim on #62.
- Any UI. The existing marketplace screen stays disabled and is not touched.
- Removing the superseded Cardano marketplace block from
  `payments/config.json`; that belongs to the reviewed Cardano-retirement
  slices.
