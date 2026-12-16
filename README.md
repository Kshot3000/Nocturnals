# Nocturnal Monsters — Nocturnals

**A dark trading card game on Midnight.**

Collect monsters that were never meant to be found. Bond with them under a
blood moon. Then take them into battle — in a strategic, deck-based TCG where
you truly own every card in your collection.

> Dark-twist monster collecting in the spirit of the classics, strategic
> card combat in the style of modern on-chain TCGs, and private, provable
> ownership powered by [Midnight](https://midnight.network).

![Status](https://img.shields.io/badge/status-design%20spec%20v0.1-purple)
![Network](https://img.shields.io/badge/network-Midnight-black)
![License](https://img.shields.io/badge/license-Apache--2.0-blue)

---

## The fantasy

The sun in this world is a rumour. What is left is the **Long Night** — and in
it, things evolve that daylight would have killed.

You are a **Nightcaller**: one of the few who can hear a Nocturnal's true name
and bind it to a card without being unmade by it. Every monster you collect
has three faces — the thing it was, the thing it hunts as, and the thing it
becomes when the moon is right and it stops pretending.

Collect them. Evolve them. Corrupt them, if you dare. Then duel other
Nightcallers for dominion over what remains of the dark.

## How it plays

**Play The Missing Hour.** In **Story campaign**, choose any of the six free starter decks. Duel Ilsa Stormhowl to recover the first clue, then follow it through five more domains. Each opposing god brings two signature cards from Awakening. Wins unlock chapters on this device. You can replay any cleared chapter, switch starters, and enable local voice narration at the battle table.

- **30-card decks**, built around one of six **Domains** and a Nightcaller
  with a unique, repeatable **Moonrite** ability.
- **Moonlight mana** that grows each round and unlocks in stages — early
  skirmishes give way to Apex horrors.
- **A 5-slot frontline** where positioning, Guard, Stalk (stealth), and
  Frenzy decide battles — not just raw stats.
- **Evolution in battle:** a monster played as a Spawn can ascend to its
  Stalker form, and — under the right conditions — its **Dreadform**.
- **True ownership:** your cards are yours on Midnight. Your collection,
  your deck lists, and your trades can stay private while ownership and
  match fairness remain provable.

Full rules: **[SPEC-1 — Game Design Document](docs/SPEC-1.md)**

Creative continuity: **[VISUAL-HANDOFF — original design and artwork checkpoint](docs/VISUAL-HANDOFF.md)** · **[ROADMAP — master development plan](docs/ROADMAP.md)**.

## The six Domains

| Domain | Theme | Play identity |
|---|---|---|
| **Umbral** | Shadow, secrets, things behind you | Stalk, ambush, hand disruption |
| **Bloodmoon** | Hunger, frenzy, the hunt | Aggression, damage triggers, lifesteal |
| **Gravebloom** | Rot, regrowth, beautiful decay | Death triggers, recursion, attrition |
| **Abyssal** | Deep water, pressure, drowning dark | Control, bounce, fatigue |
| **Stormhowl** | Lightning, wailing wind, omen birds | Tempo, direct damage, evasion |
| **Ironcrypt** | Relics, tomb-tech, bound machines | Guard, armour, structure synergy |

## Built on Midnight

Midnight's programmable privacy is not a bolt-on here — it is the point:

- **Owned, not rented** — cards live in the player's wallet, tradable
  player-to-player.
- **Private collections** — what you own and what you are bringing to a duel
  does not have to be public knowledge.
- **Provable fairness** — deck commitment and shuffle/draw proofs let a
  match be verified without revealing the deck.
- **Selective disclosure** — prove you own a card, a full set, or a ranked
  result without exposing the rest of your account.

All on-chain work starts on test networks. No mainnet deployment and no
token sale is part of this repository's current scope.

## Project status

| Milestone | State |
|---|---|
| **SPEC-1** — Game design document | ✅ Draft v0.1 in this repo |
| **ART-1** — Art direction, card system, first art | ✅ Draft v0.1 + key art live on the site |
| **ROADMAP** — Master plan (cards at scale, marketplace, economics) | ✅ Draft v0.1 in this repo |
| **Website** — with playable battle-table demo | ✅ v1 in this repo (`index.html`) |
| **DATA-1** — Card schema + starter set data | ✅ 120 cards, validator PASS (`data/first-night.json`) |
| **PROTO-1** — Playable browser prototype (hot-seat / vs AI) | ⏳ Next — loads DATA-1 directly |
| **ART-1** — Original monster art direction + starter roster art | ⏳ Planned |
| **CONTRACT-1** — Midnight ownership contract (test network) | ⏳ Planned |
| **ALPHA-1** — Closed playtest build | ⏳ Planned |

## Repository layout

```
.
├── README.md          ← you are here
└── docs/
    └── SPEC-1.md      ← game design document v0.1
```

Card data, the prototype, and contracts will land in their own folders as
their milestones open.

## Original IP notice

Nocturnal Monsters is an original work. It is inspired by the monster-
collecting and on-chain TCG genres, but every monster, name, faction, piece
of art, and line of lore in this project is created for this project. No
third-party franchise assets, names, characters, or artwork are used.

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
Copyright 2026 Kyle Cox (Kshot3000). Contributions are welcome — see
[CONTRIBUTING.md](CONTRIBUTING.md).

## First Night offline playtest (PROTO-1 foundation)

Launch the website locally with `python3 -m http.server 8000`, then open
`http://localhost:8000`. The same client supports browser play, installation
as a progressive web app, and Windows/Android native host projects.

- Six legal 30-card monster and selected Rite playtest decks (Gravebloom and Bloodmoon).
- Solo AI or shared-screen hot-seat, opening mulligan for player one,
  Moonlight, guard, stealth, frenzy, drain, fatigue, evolution and offerings.
- Full searchable 120-card codex; unimplemented effects/cards are labeled as
  collection previews. Prototype uses automatic/random choices for some effects.
- Windows Electron and Android WebView build recipes in the manually triggered
  **Offline playtest** workflow. Outputs are unsigned Windows and debug APK
  artifacts, not public production releases. Neither native build is device-verified.
- Browser PWA caches the client after a successful first visit. No wallet or
  Internet connection is required for offline play after setup.

Run `npm test` (100 deterministic full duels) and
`python3 tools/validate_cards.py`. Remaining work: full card effects, second-player
mulligan, privacy curtain for hot-seat, deck building, art, balancing, and testnet
ownership. No real-money or mainnet features are enabled.

## Deck Forge and commerce development

Build custom 30-card decks and cast nine implemented Rites. Cardano ADA/NIGHT receipt verification has a server-only fixture-tested SQLite foundation; live checkout is disabled. Midnight mainnet NIGHT treasury address is configured; checkout remains disabled pending settlement and fulfillment verification. See docs/DUAL-CHAIN.md.

### Free player access

All six 30-card starter decks are permanently unlocked in the shared client. No wallet, registration, payment or NFT ownership is needed for offline solo or hot-seat play. Paid NFTs are optional collectibles, not a prerequisite for entry. Competitive access and future free deck expansion are product requirements; online competitive play is not yet implemented.

Six free domains: Gravebloom, Bloodmoon, Umbral, Abyssal, Stormhowl and Ironcrypt. Their starter pools include selected implemented monsters and Rites; full faction mechanics and balance remain in playtest.

All six original Nightcaller deities now have named, targetable Moonrites
based on SPEC-1. Each god unlocks only their Domain plus neutral Moonless
cards, and the starter and custom deck builder enforce this rule. The AI
is a baseline opponent, not ranked balance evidence. Every ordered faction matchup is exercised in the engine tests.

The god selection, battle labels and card codex share the same pantheon data. All six gods remain free.

## Nocturnals' signature Moonwheel

Both gods experience the same predictable four-round lunar cycle:
Waxing Moon discounts the first monster summon, Full Moon discounts
ascension, Eclipse permits a once-per-turn sacrifice for up to 2 Moonlight
(capped at 9), and New Moon discounts a divine power. Each god also has a
distinct original vector arena; the battlefield combines the two active
factions. All six themes work offline. These rules are playtest candidates,
not final competitive balance.

## Private online duels — development server

Run `npm start` and open `http://127.0.0.1:8080/online.html` in two
independent browser tabs or windows. Create a room, share its 12-character
code, and have the other player join. Both use free starter decks. The server
validates turn ownership, action indexes, legal engine actions, and stale
revisions. Private hand and deck order are not sent to opponents, and the
client reconnects within its browser session.

This is a local/LAN development preview, not a deployed public service.
Set HOST explicitly for LAN testing. For internet deployment, use HTTPS,
rate limiting, persistence, operational monitoring, accounts, and abuse
controls; rooms currently live only in memory and expire after inactivity.
The second player may replace up to three opening cards during the first
player's opening turn, until their own first turn begins. Ranked matchmaking,
secure account recovery and durable cross-device reconnect remain open. Static GitHub Pages and offline
native clients cannot host the match API.

## 600 cards — The Lantern Fair and Before Dawn

The Lantern Fair (`LF-001`–`LF-120`) and Before Dawn (`BD-001`–`BD-084`) bring
the catalog to **600 designed cards**. All 444 cards added after Awakening are
duel-enabled offline, in the Deck Forge and in private multiplayer. Their
illustrations are still to come. See
[docs/LANTERN-FAIR-AND-BEFORE-DAWN.md](docs/LANTERN-FAIR-AND-BEFORE-DAWN.md).

## The Long Procession — fourth card wave

120 more cards (`LP-001`–`LP-120`) bring the catalog to 396, with 384
duel-enabled. This wave adds 79 monsters, 27 Rites, 8 Relics and 6
Nightmares. It introduces `effects.js`, a small data-driven effect system: a
card's `effect` field names one generic action (damage, destroy, return,
buff, rally, mend, armour, Stalk, draw, heal, drain, sweep or raise), and its
rules text is generated from that field. New cards need data and tests, not
engine code. See [docs/LONG-PROCESSION.md](docs/LONG-PROCESSION.md).

## The Witching Hour — third card wave

120 new monsters (`WH-001`–`WH-120`) bring the catalog to 276 cards, 264 of
them duel-enabled. Each god gets two new evolution lines and 12 standalone
monsters, plus 12 Moonless monsters. Every card uses only generic stats,
keywords and evolution, so all of them work offline, in the Deck Forge and in
private multiplayer. Free starters are unchanged. Balance is a draft and the
illustrations are still to come. See [docs/WITCHING-HOUR.md](docs/WITCHING-HOUR.md).

## Awakening of the Gods — first expansion wave

The catalog now has 156 cards (120 First Night + 36 Awakening). All 156 are
enabled in the playtest engine. Six new cards per god, with 30 monsters
and six Rites, are available in the free Deck Forge. The original starter
set remains the source of all six free starters. The expansion has draft
balance and all 36 original illustrations; no expansion NFTs are minted or listed.
Fifteen formerly disabled First Night abilities are also now enabled,
including aura, cost, armour, and spell effects. This is an incremental
step toward the 600-card target, not a finished competitive card pool.

Ironcrypt now has its first playable Relic loop: players may equip up to two
three-durability Relics; Master Key bypasses Guard once per turn, Heart of the
Vault grants temporary Moonlight, and existing repair, destruction, locking,
Tenant and Bronze Mourner effects interact with them. Relics are visible in
offline and private multiplayer arenas. These rules remain balance candidates.

Seven Nightmares are now legal Deck Forge finishers. Each consumes two of a
deck's 30 slots and can be unleashed only once per player per game. The six
faction Nightmares and Moonless `It Knows Your Name` have deterministic offline,
AI and private-multiplayer effects. `The Rent Is Due` remains disabled until the
match protocol can securely collect both players' sacrifice-or-Health choices.

## Voiced Nightcaller Academy

Start voiced training to receive adaptive spoken instructions during the free
AI tutorial. The written guide always remains visible, with mute and replay
controls. Web and Windows use installed local English speech-synthesis voices;
Android includes an origin-restricted native TextToSpeech bridge and requires
an installed offline English voice. No narration is sent to a remote service.
The controller and bridge message formats are fixture-tested; actual audio on
Windows and Android devices still requires verification.

### Casual matchmaking

The private duel page now has a free, first-in-first-out casual matchmaking
queue. Two waiting players are paired automatically, each receives only their
own room credential, and a browser session can recover a pending ticket.
Unmatched tickets may be cancelled; matched players may surrender. Tickets
expire after two minutes of inactivity. This is still in-memory, unranked,
and local/LAN-only until a production service and accounts are deployed.

### Match clock (playtest rules)

The server controls a 60-second opening-hand clock and a 90-second turn
clock. An expired opening timer accepts the hand, a first missed turn
automatically passes, and two consecutive missed turns by one player
forfeit the match. A voluntary end turn resets that player's timeout count.
Actions never extend a deadline; stale revisions are rejected. The server
checks clocks independently of connected clients. The browser displays
the authoritative deadline and warns at 15 seconds. These timings are
playtest defaults, not final ranked settings.

### Free guest profiles and match history

Optional anonymous guest profiles save wins, losses, draws and recent
match results to SQLite with no wallet or email. The development server
uses `nocturnals-profiles.sqlite` (override with `NOCTURNALS_DB`), and the
browser stores the guest credential locally. Server-side credentials are
stored as hashes and match recording is idempotent. Results cover combat,
surrender and timeout forfeits. These are casual statistics, not ranked
ratings or rewards; identity recovery and persistent in-progress matches
remain future work.

### API rate limits

The match server gives each client address in-memory token buckets
(`server/rate-limit.mjs`). Every `/api` request spends from a generous
bucket (burst 600, 10 per second), room, queue and join requests also
spend from a creation bucket (burst 30, one per 5 seconds), and new guest
profiles from a profile bucket (burst 5, one per minute). An empty bucket
returns `429` with `Retry-After`; static files are never limited. Behind
one reverse proxy, set `NOCTURNALS_TRUST_PROXY=1` so the last
`X-Forwarded-For` hop is used as the client address; otherwise that
header is ignored. This is best-effort protection for a single server,
not defence against a distributed attack.

### Deck Forge Relics

Search for these cards in Deck Forge to try them in custom decks. The free starters stay unchanged.

| Relic | Playtest effect |
|---|---|
| Candle of the Last Room | Reduces a Stalk summon by one Moonlight after the lunar discount, to a minimum of zero. |
| Butcher's Bell | Each fallen monster costs its controller one Health, including your own monsters. |
| Chalice of First Blood | Doubles Drain healing during attacks and retaliation. |
| Seed Vault | Sends the top card to the Mulch before your regular draw. |
| Anchor Chain | Stops an enemy monster from gaining an immediate attack on its entry turn. |
| Last Candle | Breaks to prevent one fatal hit after shields absorb damage. |

A repeating effect spends one durability per trigger. Locked Relics cannot trigger. Multiple Bells and Vaults trigger independently. The first available Chalice or discount Candle handles each eligible event.
