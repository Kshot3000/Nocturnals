# Nocturnals — visual product and creative handoff

**Owner:** Kyle (Kshot3000) · **Design/engineering lead:** Sol · **2026-12-11 (Central time)**

This is the durable reconstruction of the Nocturnals direction established in the development conversation and the three follow-up reference screenshots. It supplements `ROADMAP.md`, `ART-1.md`, `SPEC-1.md` and `DUAL-CHAIN.md`; it is not a claim that unfinished features have shipped.

## Product non-negotiables

- Build an original premium horror-fantasy trading card game for Windows, Android, and web, with competitive quality comparable to leading digital TCGs. Borrow genre conventions, never proprietary characters, visuals, layout, names, music or text.
- First target: 600 distinct fully playable cards, not merely catalog records. Original illustration for every card and evolution stage; all canonical assets committed to GitHub as completed.
- Six free, 30-card starter decks and six free Nightcaller gods. No wallet, purchase or NFT required to start playing. Each god has a distinct faction, Moonrite, gameplay identity and arena.
- Signature mechanics are the shared Moonwheel lunar cycle and Spawn → Stalker → Dreadform evolution. Preserve fair skill-based play, readable rules, and no paid stat advantage.
- Voiced Academy with interactive lessons, then faction story campaigns, solo AI, private online duels, casual matchmaking, ranked seasons and tournaments. Distinguish implemented playtest features from proposed systems.
- Optional collectible NFTs, pack sales and marketplace purchases in ADA or authentic NIGHT on Cardano, and native NIGHT on Midnight. Keep the validated treasury addresses unchanged; no live sales until verified testnet settlement, fulfillment, independent checks and launch gates. No keys, spending, production minting or transactions during engineering.

## Visual reference reconstruction

The [art archive](../art-source/) preserves the three supplied reference screenshots and recovered original illustration masters. Production art stays in `design/`.

The owner supplied screenshots showing the desired visual benchmark. They depict illustrative outside references, including a branded third-party booster product. The following is our original design brief derived from those references; external photographs, game screenshots and brand graphics are **not** canonical Nocturnals assets and must not be copied into production or represented as our artwork.

| Reference concept | Original Nocturnals execution | Status |
|---|---|---|
| Living battlefield with opposing dark knights and magic | Two Nightcallers face one another across a five-slot duel arena, atmospheric depth, faction scenery, overhead moon and readable hand/board | Six painted arenas, turn-driven shrines, attack lunges and impact cues live. Keep decorative sigils faint under reduced motion (#6). |
| Premium collectible card wall | Original full-bleed monster illustrations, gothic faction frames, rarity gem, readable rules, cost and combat stats, distinct card backs and optional Mythic foil | 600 illustrated card IDs mapped. The Codex shows all three forms side by side. |
| Ornate floating booster packs surrounded by glowing fire | Original sealed Nocturnals pack hovering over a rune circle; rarity-colored light, card-by-card reveals, skip/reveal-all, optional sound | Concept; no real purchase enabled |
| Split human/wolf transformation under blood moon | Original Spawn → Stalker → Dreadform transformations using actual card-family art, moonlight flash, particles and a short readable evolution summary | Ascend previews both portraits and the old form’s destination. The monster changes art in place. |
| Floating cards and holographic wolf/bat creatures | Card summoning briefly projects an original creature silhouette or animated illustration above its slot; effects resolve on the authoritative board, not a separate simulation | Concept |
| Grand tournament arena | Original Nightcaller tournament venue with dramatic architecture and a visible ladder/event identity; gameplay remains identical to ordinary rules | Concept |
| Hooded merchant with floating golden cards in a dark street | Original marketplace environment with browsing, collection/ownership details, prices, listings and explicit chain/network labels; clear unavailable/test mode | Marketplace preview implemented; trading and settlement gated |
| Gravebloom starter visual: green necromantic ruins | Original Mother Mulch, luminous spores, skeletal guardians and blooming crypt; deck title **What the Garden Keeps** | Starter deck and portrait implemented; cinematic deck cover pending |
| Bloodmoon starter visual: crimson vampire army | Original Sanguina and the hunt beneath a red moon; deck title **The Hunt Begins** | Starter deck and portrait implemented; cinematic deck cover pending |

## Six original faction environments

Use the existing gods and palette as the binding identity. Each living board needs a wide, unobstructed playable center and atmosphere at its edges. Both sides must remain distinguishable, including when two factions are combined.

| Domain | Original visual language | Motion direction |
|---|---|---|
| Umbral | Violet moon, ruined observatory, veiled arches and creeping shadows | Drifting fog, moving shadows, arcane glints |
| Bloodmoon | Crimson eclipse, gothic hunting grounds, black iron and scarlet banners | Ember drift, flowing banners, crimson moon pulse |
| Gravebloom | Overgrown crypt, luminous fungi, roots and pale flowers | Spores, gentle growth, firefly-like particles |
| Abyssal | Submerged cathedral, drowned ruins, brass and teal bioluminescence | Water caustics, bubbles, slow currents |
| Stormhowl | Mountain spires, windswept ruins and charged skies | Wind, occasional restrained lightning, cloud drift |
| Ironcrypt | Ancient tomb machinery, dark metal, amber furnace light | Brass gears, glowing seams, occasional sparks |

## Implementation and art acceptance

1. Generate and inspect original raster artwork against the established faction identity; retain earlier canonical art and keep reference-only concepts clearly labeled.
2. Commit artwork with its card IDs or scene identifier, consuming UI references, cache manifest, and native staging. Test the asset mapping and inspect the remote blob after pushing. Archive only original or rights-cleared assets; document external inspiration in prose.
3. Present visual effects without obstructing turn timer, legal target highlights, stats, readable rules or action controls. Motion must respect reduced-motion settings and remain performant on mobile. Provide skip/replay or static equivalents for cinematic effects and captions for voiced lessons.
4. Card catalog, collection, deck builder, pack reveals, market previews and battle UI should share a single data-driven frame and art mapping. Never substitute a generic faction icon and call that card fully illustrated.
5. Stage both Windows and Android from the same shared client. Verify actual devices separately before claiming native readiness.

## Verified checkpoint (main before this handoff)

- `design/nightcallers.webp`: six original deity portraits.
- Six faction atlases in `design/*-cards.webp`: 96 unique integrated First Night faction card IDs, with `gravepup.webp` and `undertaker-wolf.webp` retained as canonical for FN-033 and FN-035.
- `design/arenas/`: six original vector faction environments; not finished cinematic boards.
- `design/key-art.webp` and app icons: committed original project branding assets.
- 144 catalog records, 123 duel-enabled cards; the first complete Relic loop and seven deterministic Nightmares are playable, while remaining mechanics and expansion art need work.
- Automated engine, wallet, receipt, multiplayer, Academy voice, clock, profile and art tests passed locally. Secure production checkout, actual NFT delivery, native-device testing and competitive balance are not verified.

## Next incremental work

1. Complete the 24 Moonless and Awakening illustrations. Then expand the playable catalog toward 600, using original designs and testable effects.
2. Build the original cinematic arena package, including ambient animation, clear gameplay layers and faction-specific effects; add premium shared frames, summoning/evolution transitions and pack-reveal prototype.
3. Expand voiced Academy and stories. Strengthen matchmaking, rankings, reconnect/persistence, anti-abuse, and balance evidence.
4. Complete secure testnet commerce and ownership gates, then verified native builds and release preparation. Preserve free play throughout.

**Handoff rule:** GitHub main is the source of truth. Before new work, inspect main and the existing assets; commit each completed batch with tests and preserve relevant ideas/specifications immediately. If a visual concept is not yet realized as an original asset, explicitly mark it as a concept rather than claiming it is saved artwork or a shipped feature.

## Premium card frame and duel stage (2026-12-16, for Sol's review)

- `cardFace()` and `unitFace()` in `card-art.js` are the one shared, data-driven frame now used by the hand, codex, card viewer and both duel boards (practice and online). Pure CSS/DOM: faction metal (`--c`/`--d`/`--m` per `data-domain`), arched art window, cost gem, name plate, type line with rarity gem (Common grey, Rare blue, Epic violet, Mythic gold frame), rules box that bolds named abilities and keywords, attack and health gems that turn green when buffed and red when damaged.
- Unpainted cards show a faction sigil medallion in the art window. It is a placeholder, not illustration: `cardArt()` still decides what counts as painted, so ingesting Sol's sheets swaps the medallion for art with no frame change.
- Board units are art-forward arched tokens with attack/health gems and Spawn/Stalker/Dreadform pips (I/II/III); the battlefield uses the existing six arena SVGs (enemy half above, player half below), hero medallions with HP gems, a Moonlight gauge and a gold End Turn button.
- Sol to review: gem shapes and colours, the name-plate typeface (Georgia small caps for now), medallion placeholder, and whether the arena SVGs should be replaced by painted arenas.
