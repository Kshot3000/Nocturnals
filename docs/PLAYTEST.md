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
