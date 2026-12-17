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

`node tools/card-sim.mjs [games=3000] [seed=1] [--json]` plays duels between random legal decks from the whole catalog (a few random picks, then the Deck Forge filler), with the same greedy bot on both seats. For each card it prints:

- **deck win rate**: how often decks holding the card won, with a 95% interval;
- **played win rate**: how often the seat won after casting it (biased toward cheap cards, since costly cards are only cast in longer games);
- a **baseline**: the deck win rate of the domains whose decks held it.

A card is flagged when its whole interval is more than 2 points from its baseline. With 600 cards, a few flags in any one run are chance, so trust cards flagged under two different seeds. The bot casts the most expensive legal card first, so symmetric sweepers and board-clearing Nightmares are often cast against its own board and score low for that reason. Treat the report as a list of cards to playtest, not a verdict.
