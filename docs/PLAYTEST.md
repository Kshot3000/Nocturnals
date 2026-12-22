# Playtest report: starter balance (2026-12-15)

Run `node tools/balance.mjs 200` to reproduce. The practice AI plays both seats with the six free starters, for 6,000 duels, 200 per ordered pairing, with fixed seeds.

## Practice AI attacks

Before this pass, the AI always attacked the enemy Nightcaller unless a Guard forced it to attack a monster. No monster was ever attacked otherwise, so Stalk did nothing in AI games, and decks that race (Bloodmoon) won 86% of duels.

The AI now:
- goes face when the ready attackers can finish the enemy Nightcaller,
- otherwise takes trades that kill a monster and survive, or that trade up into a costlier monster,
- otherwise attacks face.

| Starter | Old AI | New AI |
|---|---|---|
| Gravebloom | 58% | 57% |
| Bloodmoon | 86% | 56% |
| Umbral | 28% | 13% |
| Abyssal | 46% | 57% |
| Stormhowl | 38% | 53% |
| Ironcrypt | 44% | 65% |

With the new AI, the first seat wins 52% and duels average 12 rounds (up from 7).

## Umbral tuning (applied, easy to revert)

Umbral was the weakest starter at 13%. Its cheap monsters' stats were tested first and helped little, reaching 19–24%. The applied change, kept in its own commit so it is easy to adjust or revert, is:

- **+1 Attack on every Umbral monster.**
- **+1 Health on Umbral monsters costing 3 or less.**

| Card | Before | After |
|---|---|---|
| Murkling | 1/1 | 2/2 |
| Dustmoth | 0/2 | 1/3 |
| Alley Wraith | 2/2 | 3/3 |
| Mirror Imp | 1/3 | 2/4 |
| Stalkshade | 3/2 | 4/3 |
| Gloomwing | 2/3 | 3/4 |
| Curtain Creeper | 4/3 | 5/3 |
| Lantern Thief | 3/4 | 4/4 |
| Mother Eclipse | 4/7 | 5/7 |
| Vesperfang, the Unseen | 6/6 | 7/6 |

Win rates after the change (6,000 duels): Gravebloom 53%, Bloodmoon 51%, **Umbral 46%**, Abyssal 49%, Stormhowl 45%, Ironcrypt 57%. Ironcrypt is now the strongest and the next one to watch. AI-vs-AI results reflect the AI's simple play, so confirm them with human playtests.

## Per-card report (all 600 cards)

`node tools/card-sim.mjs [games=3000] [seed=1] [--json] [--bot=greedy|easy|normal|hard]` plays duels between random legal decks from the whole catalog (a few random picks, then the Deck Forge filler), with the same bot on both seats: the greedy bot by default, or with `--bot` a practice AI level. `--bot=normal` plays the opponent players actually meet and is the better signal (15,000 duels take about 5 minutes). For each card it prints:

- **deck win rate**: how often decks holding the card won, with a 95% interval;
- **played win rate**: how often the seat won after casting it (biased toward cheap cards, since costly cards are only cast in longer games);
- a **baseline**: the deck win rate of the domains whose decks held it.

A card is flagged when its whole interval is more than 2 points from its baseline. With 600 cards, a few flags in any one run are chance, so trust cards flagged under two different seeds. The bot casts the most expensive legal card first, so symmetric sweepers and board-clearing Nightmares are often cast against its own board and score low for that reason. Treat the report as a list of cards to playtest, not a verdict.

# Balance check (2026-12-17): spell targeting fix, then re-measured

## What was wrong with the bots
Every Rite and Nightmare lists friendly targets before enemy ones, and both the
practice AI (Normal) and the balance bots cast spells with option 0. So a
damage Rite such as First Thunder hit the caster's **own** monster whenever it
had one, and bounce Rites returned the caster's own monster. Rite-heavy decks
were measured as weaker than they are, and their opponents as stronger.

The engine now has `aiOption(i)`: for a Rite or Nightmare it tries every legal
option on a private copy and keeps the one with the best material swing (both
Nightcallers, both boards, the caster's own hand size), or holds the card when
every option leaves the caster worse off. The Normal practice AI and the
balance bots use it; Hard already looked ahead. This changes no card, rule or
number.

## Starters (`node tools/balance.mjs`, 3,000 duels)
| Starter | Before fix | After fix |
|---|---|---|
| Gravebloom | 53.0% | **36.8%** |
| Bloodmoon | 56.6% | **63.0%** |
| Umbral | 44.1% | 45.2% |
| Abyssal | 48.4% | 45.6% |
| Stormhowl | 42.0% | **63.7%** |
| Ironcrypt | 55.9% | 45.7% |

First seat wins 51.3%, duels average 12 rounds.

The December 15 Umbral buff (above) and its "Ironcrypt is strongest" note were
measured with the self-targeting bot, so they should be re-judged with these
numbers.

## Starter balance pass (2026-12-17, applied, easy to revert)
Kyle asked Claude to make the calls while Sol is away, so the starter spread
above (37% to 64%) was fixed with **deck-list swaps only**: no card, rule or
number changed. They live in `starterSwaps` in `engine.js`; deleting an entry
restores that starter.

| Starter | Swap |
|---|---|
| Gravebloom | 2 Fertile Ground (FN-043) → 2 Second Spring (FN-045); 1 Polite Skeleton (FN-099) → 1 Janitor of the Dark (FN-108) |
| Umbral, Abyssal, Ironcrypt | 1 Polite Skeleton (FN-099) → 1 Janitor of the Dark (FN-108) |
| Bloodmoon, Stormhowl | unchanged |

Janitor of the Dark (Moonless 6-cost 5/7 Guard that heals friendly monsters
each turn) gives the slower starters a late wall against the aggressive ones.
Two copies pushed Gravebloom to 70%, so each gets one.

`node tools/balance.mjs 120` (3,600 duels, practice AI on both sides):

| Starter | Before | After |
|---|---|---|
| Gravebloom | 37.3% | **46.8%** |
| Bloodmoon | 65.3% | **47.8%** |
| Umbral | 44.0% | 50.4% |
| Abyssal | 42.0% | 49.8% |
| Stormhowl | 62.8% | **53.3%** |
| Ironcrypt | 48.8% | 51.9% |

First seat wins 52.5%. `tests/starter-balance.test.js` keeps a short round
robin inside 40-60%.

The cruder greedy bot (`node tools/balance-sim.mjs`) still rates Bloodmoon
far ahead (85% before, 81% after) and Ironcrypt behind (25% → 33%): it
attacks face every turn, which favours Drain and Frenzy. Human playtests
should decide which bot is closer to real play.

## All 600 cards (`node tools/card-sim.mjs 30000 1`, random legal decks)
Domain deck win rates: Gravebloom 44.1%, Bloodmoon 69.3%, Umbral 38.7%,
Abyssal 48.2%, Stormhowl 61.8%, Ironcrypt 38.0%. First seat wins 55.3% with
random decks.

Strong outliers (deck win rate interval above its domains' baseline by more
than 2 points): The Bloodred Dawn BD-015 (74.4% vs 69.3%), The Brine Bishop
WH-057, The Drowned Carousel LF-057, The Mourning Bloom WH-039, The Garden at
First Light BD-027, The Iron Saint FN-083, Vesperfang FN-003, Mother Eclipse
FN-006. All but Mother Eclipse are 7+ cost or Dreadform finishers.

Weak outliers: six Nightmares (The Garden Takes All FN-048 33.8%, The Fair
Never Ends LF-018, Endless Night BD-012, The Patch Remembers LF-054, The Ocean
Notices You FN-064, High Water LP-072) and Weathervane Crown FN-079.

The bots are simple, so these are leads to playtest, not verdicts.

## Design notes for Sol (nothing here is changed)
1. **Gravebloom starter looked weakest (37%)** and Stormhowl and Bloodmoon
   strongest (63%). Fixed with deck-list swaps (section above); Sol may prefer
   card changes instead.
2. **Nightmares as a group underperform** (deck win rates 34-40% against
   domain baselines of 39-48%), even now that the bot holds a Nightmare that
   would hurt it. They cost 2 deck slots and 6-7 Moonlight; the symmetric ones
   (The Garden Takes All) hit both boards. Possibly worth a look at slot
   weight or cost.
3. **Random-deck spread is wide**: Bloodmoon 69% vs Ironcrypt 38%.
4. **The Umbral +1/+1 buff** was justified with the old bot; with fixed bots
   Umbral sits at 45%, so it may still be wanted, but on new evidence.
5. **First-seat advantage** is 55% with random decks (51% with starters).

`card-sim.mjs` is slower now (about 4 minutes for 30,000 duels), because every
spell is tried on a copy before it is cast.


## Native playtest package identity

Manually running the Offline playtest workflow builds an unsigned Windows
portable and an Android debug APK. Each native artifact includes
`build-receipt.json` (source commit, package type, byte size and SHA-256)
and `SHA256SUMS.txt`. Check the downloaded package before testing it:

- Windows PowerShell: `Get-FileHash -Algorithm SHA256 -LiteralPath '.\Your Playtest.exe'`
- Android package on a workstation: `sha256sum app-debug.apk`

Compare that hash with the receipt. Attach the commit and hash to any native
test report so browser or older-device receipts don't get mistaken for this
build. A checksum identifies the package bytes; it is not a signature or
evidence that either native app has been installed, started, or tested.

# Opening hands (2026-12-18): should the practice AI mulligan?

The practice AI never uses its mulligan (SPEC-1 §2). Before teaching it to,
`node tools/mulligan-sim.mjs 50 1` measured simple policies on the six
starters, AI against AI (16,500 duels, about 2.5 minutes). Each policy plays
every duel seed from both seats against an opponent that keeps its hand, so
50% means "no better than keeping". One standard error is about 0.9 points.

| Policy (replace these opening cards) | Win rate vs keeping |
|---|---|
| Keep everything | 50.0% |
| Every card costing 3+ | 45.2% |
| Every card costing 4+ | 46.6% |
| Every card costing 5+ | 47.9% |
| Every card costing 6+ | 48.1% |
| Cost 4+, only if the hand has no 1-2 cost monster | 48.3% |

Kept hands that win most hold expensive cards: two or more cards costing 5+
win 56.3% (336 hands), against 49.3% with none; a hand with no 1-2 cost monster
wins 53.0%, against 49.0% with one. Every cost-based mulligan tried makes the
AI worse, so the practice AI keeps its hand and nothing was changed.

Caveats: these are AI-vs-AI duels with the Normal practice AI, starters only.
A human may use early turns better, and the expensive starter cards may simply
be the strongest ones (Dreadforms and Nightmares), which this test cannot
separate from curve.

## Design note for Sol (nothing here is changed)
The mulligan hint in the duel ("Keep inexpensive monsters for early turns",
`trainingHint` in engine.js) points the other way from this evidence for the
starters. It may still be right for humans; it is Sol's call whether to keep
it, soften it, or look at whether the cheap starter cards are too weak.

# Balance re-measure (2026-12-22): after Sol's Ascend ruling and the AI's Eclipse fixes
Since the 2026-12-17 report, main gained Sol's ruling that Ascend sheds the old
form into the Mulch (PR 110), the practice AI's Eclipse Shard and Eclipse
Offering timing (PRs 129, 131) and printed First Night keywords (PR 134). This
re-runs the same two measurements on main `3f6c747`. Nothing is changed.

## Starters (`node tools/balance.mjs 120`, 3,600 duels, practice AI both sides)
| Starter | 2026-12-17 | Now |
|---|---|---|
| Gravebloom | 46.8% | 46.3% |
| Bloodmoon | 47.8% | 47.2% |
| Umbral | 50.4% | 48.2% |
| Abyssal | 49.8% | 50.3% |
| Stormhowl | 53.3% | 55.0% |
| Ironcrypt | 51.9% | 53.1% |

First seat wins 50.9%, duels average 12.2 rounds. Every starter stays inside
the 40-60% band, so the deck-list swaps above still hold.

## All 600 cards (`node tools/card-sim.mjs 30000 1`, random legal decks, 8 minutes)
These runs use the greedy bot. The next section repeats the report with the
practice AI on both seats, where Bloodmoon's lead and Ironcrypt's slump mostly
disappear, so read the domain rates here with that in mind.

Domain deck win rates: Gravebloom 43.9%, Bloodmoon 68.1%, Umbral 39.4%,
Abyssal 49.5%, Stormhowl 61.6%, Ironcrypt 37.7% (all within 1.5 points of
2026-12-17). First seat wins 54.4%; random-deck duels average 8.9 rounds.

Strong outliers (14; whole 95% interval more than 2 points above the
baseline of the domains that ran the card):

| Card | Domain | Cost | Deck win rate | Baseline | New since 12-17 |
|---|---|---|---|---|---|
| The Bloodred Dawn BD-015 | Bloodmoon | 6 | 71.8% | 68.1% | |
| The Drowned Saint FN-051 | Abyssal | 7 | 54.3% | 49.5% | yes |
| Abbess of the Black Tide LP-066 | Abyssal | 7 | 54.1% | 49.5% | yes |
| The Brine Bishop WH-057 | Abyssal | 7 | 53.7% | 49.5% | |
| The Drowned Carousel LF-057 | Abyssal | 7 | 53.7% | 49.5% | |
| The Morning Tide BD-039 | Abyssal | 6 | 53.6% | 49.5% | yes |
| The Gardener Below WH-054 | Gravebloom | 9 | 49.8% | 43.9% | yes |
| The Mourning Bloom WH-039 | Gravebloom | 6 | 48.1% | 43.9% | |
| The Garden at First Light BD-027 | Gravebloom | 7 | 48.0% | 43.9% | |
| Vesperfang, the Unseen FN-003 | Umbral | 7 | 45.7% | 39.4% | |
| Stalkshade FN-002 | Umbral | 3 | 43.4% | 39.4% | yes |
| The Iron Saint FN-083 | Ironcrypt | 8 | 43.0% | 37.7% | |
| Vaultback Colossus AW-036 | Ironcrypt | 7 | 42.9% | 37.7% | yes |
| Portcullis Troll WH-104 | Ironcrypt | 5 | 41.9% | 37.7% | yes |

Mother Eclipse FN-006 is no longer an outlier.

Weak outliers (8): Endless Night BD-012 (34.7%), The Fair Never Ends LF-018
(35.1%), The Garden Takes All FN-048 (35.1%), The Patch Remembers LF-054
(38.4%), The Ocean Notices You FN-064 (39.9%), High Water LP-072 (42.2%), The
Rent Is Due FN-120 (45.7% vs 49.7%, new) and Pyre Sentinel LP-080 (57.4% vs
61.6%, new). Weathervane Crown FN-079 is no longer an outlier.

The bots are simple, so these are leads to playtest, not verdicts.

## Design notes for Sol (nothing here is changed)
1. **Abyssal's 6-7 cost finishers** are now five of the fourteen strong
   outliers (FN-051, LP-066, WH-057, LF-057, BD-039), while Abyssal as a
   domain sits mid-pack (49.5%). Worth a playtest look at whether the
   Abyssal top end is priced a little low.
2. **Nightmares still underperform as a group.** Six of the eight weak
   outliers are 6-7 cost Nightmares, played in under 30% of the games they
   are drawn in (the bot only casts one that improves its position). The Rent
   Is Due (4 cost) joins them. Note 2 of the 2026-12-17 report stands.
3. **Random-deck domain spread is unchanged** (Bloodmoon 68% vs Ironcrypt
   38%), while the curated starters sit at 46-55%. The gap is in the wider
   pools, not the starters.
4. **First-seat advantage** is 54% with random decks and 51% with starters.

# Card balance with the practice AI on both seats (2026-12-22)

The greedy bot was the only way to run the per-card report, and earlier notes
already suspected it skews whole domains. The practice AI now can play either
seat in simulations (it still plays only seat 1 in real duels), so the report
was re-run with Normal AI on both seats:
`node tools/card-sim.mjs 15000 1 --bot=normal`.

| Domain | Greedy bot | Normal AI |
|---|---|---|
| Gravebloom | 43.8% | 41.9% |
| Bloodmoon | 67.9% | 47.8% |
| Umbral | 39.6% | 44.2% |
| Abyssal | 48.7% | 55.3% |
| Stormhowl | 61.4% | 59.2% |
| Ironcrypt | 38.8% | 51.9% |

First seat wins 52.8% (greedy 54.0%); duels last 12.6 rounds (greedy 8.9).
So the greedy bot's Bloodmoon lead and Ironcrypt slump came mostly from the
bot. Under the Normal AI the spread is Stormhowl 59% to Gravebloom 42%.

Strong outliers with the Normal AI: four Abyssal finishers (Abbess of the
Black Tide LP-066, The Tide That Forgets WH-072, The Drowned Saint FN-051, The
Pressure King FN-054, all 62-63% against a 55% baseline), The Iron Saint
FN-083, then Moonless staples (Tent Pole Golem LF-111, Walk With Me LP-118,
Second Ticket LF-117, Throw a Stone LP-117), Leech Monk FN-026, Vesperfang
FN-003, Mother Eclipse FN-006.

Weak outliers: again mostly Nightmares (The Garden Takes All FN-048 at 28.8%
against 41.9%, Endless Night BD-012, Bloom of Dawn BD-036, The Fair Never Ends
LF-018, The Ocean Notices You FN-064, The Long Red Night LP-036, The Sun Rises
Red BD-024, Everything Locks From Inside FN-096, The Rent Is Due FN-120, The
Clockwork Parade LF-108, High Water LP-072, Sunstorm BD-060), plus Seed Vault
FN-047 and Pie-Judge Crone LF-046.

## Design notes for Sol (nothing here is changed)
1. **Nightmares stay weak with a smarter player on both sides**, so this is
   not only a bot artefact. 12 of the 14 weak outliers are Nightmares.
2. **Gravebloom is the weakest domain** with random decks under both bots.
3. **Abyssal's big monsters** (cost 6-9) lead the strong list.
