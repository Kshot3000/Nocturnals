# ROADMAP — Nocturnal Monsters Master Plan

## Current delivery mandate (Kyle, 2026-12-11)

See [VISUAL-HANDOFF.md](VISUAL-HANDOFF.md) for the preserved conversation design decisions, reference-screen reconstruction, cinematic visual direction, current artwork inventory and cross-agent acceptance criteria.

The first major target is **600 distinct, fully playable original cards**, with
unique illustrations for every card and evolution form committed to this repository.
Long-term expansion can continue beyond 600. Prioritize six free Nightcaller gods
and wallet-free starter decks, six cinematic living arenas, balanced combat with
Moonwheel and evolution, voiced Academy lessons and story campaigns, private
multiplayer followed by matchmaking and ranked play, and polished web, Windows
and Android clients. Preserve free play and fair competition; NFTs are optional.

**Midnight-only (Kyle, 2026-12-17, issue #62):** Nocturnals and DUSK live
only on Midnight, superseding the Cardano ADA/NIGHT purchase direction this
paragraph used to state; see [MIDNIGHT-ONLY](MIDNIGHT-ONLY.md). Packs are
5,000 earned DUSK only, forging is 625 DUSK, the trade-fee rate is unset, and the
draft-economics table below is history where it disagrees.
Keep all live sales disabled until secure testnet settlement, independent
verification, automatic delivery and launch gates are complete. No credentials,
private keys, spending, mainnet minting, deployment or transactions in engineering
passes. Native builds require device evidence before being called verified.

Sol's incremental workflow: start from latest main, preserve concurrent work,
implement and test a meaningful improvement, validate cards, commit real assets
with their UI integration directly to main, and record limitations and next work.
Keep artwork backed up in GitHub as it is completed.

### Artwork continuity checkpoint (2026-12-11)
Verified on main at `bfbb995`: `design/nightcallers.webp` (six gods),
`design/umbral-cards.webp` (16 cards), `design/bloodmoon-cards.webp` (16 cards),
and `design/gravebloom-cards.webp` (16 cards including the existing wolf art via the shared renderer).
The Abyssal atlas (`design/abyssal-cards.webp`) adds FN-049–FN-064, bringing the integrated total to 64 illustrated card IDs; inspect current main before continuing.
Stormhowl (`e84d6e0`) and Ironcrypt complete illustrations for the 96 faction cards in First Night. The 24 Moonless illustrations and 24 Awakening illustrations are next. The six-chapter **The Missing Hour** campaign uses free starters, legal encounter decks, and local chapter progress.
The repository contains canonical game art and documented product ideas. Earlier chat-only visual references and uncommitted concept variants are not assumed to be repository assets.
Every agent must commit original image files, card-ID mappings, UI integration, offline/native staging and validation together in small batches. Preserve existing canonical artwork; never replace it merely to regenerate a batch. Verify the remote files after each push, avoid force pushes, and record the next unfinished work. Do not rely on chat-only generated images as backups.

**Version:** 0.1 (2026-12-08)
**Owner decisions stay Kyle's:** pricing, fees, launch, and any mainnet step
are gated on his approval. Figures below are *draft proposals* for him to
set, not commitments.

## The whole scope (Kyle, 2026-12-08)

1. **Thousands of cards**, designed set by set.
2. **Card types + element types** in the spirit of classic monster TCGs —
   original system: 6 Domains × 12 elements, weakness wheel.
3. **A live-action battle table GUI** — the game is played on an animated
   table, not menus.
4. **The whole game strategy developed** — rules, meta, seasons, ranked.
5. **An NFT marketplace** — packs and player-to-player card trades.
6. **Sustainable economics** — a small profit on packs and a small fee on
   trades funds development. No pay-to-win power (SPEC-1 §8 fairness rule).
7. **A website so good people want in** — live now, v1.

## Phases

### Phase 0 — Design foundation ✅ (in progress)
SPEC-1 rules · ART-1 design system · first key art + 2 monsters · website v1
with playable battle-table sketch.

### Phase 1 — MVP (playable)
- DATA-1: card schema + First Night data (~120 cards designed on paper,
  ~36 fully arted for the prototype).
- PROTO-1: full battle table in the browser — two preconstructed decks,
  vs AI, hot-seat. Evolution, Guard, Moonlight curve, fatigue.
- Exit test: a new player finishes a game in <15 min without help.

### Phase 2 — Set 1 "First Night" + packs
- Full ~120-card set arted; pack opening experience (digital first).
- Collection screen, deck builder with Midnight deck-commitment.
- Playtest season: balance pass, SPEC-2.

### Phase 3 — Marketplace (testnet first)
- Cards as owned assets on Midnight (test network), player-to-player trades.
- Pack sales live with the draft economics below, Kyle-approved.
- Exit test: end-to-end trade between two wallets, privacy preserved.

### Phase 4 — Live game
- Accounts, matchmaking, ranked ladder, seasons.
- New sets quarterly — the road to thousands of cards is cadence, not a
  single giant launch: ~120 cards/set, every set adds lines + support.
- Tournaments with provable deck commitments.

### Phase 5 — Scale
- Mobile client, creator/artist card commissions, community sets,
  localisation. Mainnet only on Kyle's explicit gate, after Phase 3–4
  evidence.

## Elements & types (expansion of SPEC-1)

- **Domains** (deck identity, 6): Umbral, Bloodmoon, Gravebloom, Abyssal,
  Stormhowl, Ironcrypt.
- **Elements** (combat identity, 12): Shadow, Blood, Grave, Abyss, Storm,
  Iron, Frost, Ember, Venom, Spirit, Bone, Moon.
- Every monster has 1 Domain + 1 element (Dreadforms may gain a second
  element — the chase-card hook). Weakness wheel: each element is strong
  against two, weak against two (+1 / −1 damage modifiers, tuned in
  playtest).
- **Card types:** Monster, Rite, Relic, Nightmare (SPEC-1 §7), plus from
  Set 1 planning: **Lair** (persistent location that buffs a Domain) and
  **Pact** (a Rite with a cost paid in Health instead of Moonlight).

## Draft economics (FOR KYLE TO SET)

| Stream | Draft proposal | Notes |
|---|---|---|
| Booster pack (8 cards) | Priced so the house keeps a small margin after platform/payment costs | Exact price is Kyle's call; free starter decks always exist |
| Marketplace trade fee | 2.5% of sale price | Small, visible, funds servers + new sets |
| Pack royalty on re-trade of sealed packs | 1% | Only if sealed-pack trading is enabled |
| What we will NOT do | No selling power: no direct sale of Mythics, no stat upgrades for money | SPEC-1 §8 fairness rule is a hard constraint |

## Risks / honest unknowns

- Midnight toolchain maturity for game-asset contracts — validated in
  Phase 3 on testnet before any public claim.
- Art throughput is the bottleneck for "thousands of cards" — the ART-1
  pipeline + set cadence is the mitigation.
- TCG balance at scale needs real playtest data; numbers in SPEC-1 are
  targets until Phase 1–2 evidence lands.
