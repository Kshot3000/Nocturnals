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

## Open balance question: Umbral (needs Kyle)

Umbral is clearly the weakest free starter, and Ironcrypt is a little strong. Stat buffs tested on Umbral's cheap monsters help only slightly:

| Package | Umbral win rate |
|---|---|
| Baseline | 13% |
| Mirror Imp 2/3, Dustmoth 1/2, Alley Wraith 2/3, Stalkshade 3/3, Murkling 1/2 | 19% |
| The above, plus Curtain Creeper 4/4, Lantern Thief 4/4, Gloomwing 2/4 | 24% |
| +1 Health on every Umbral monster | 24% |

Stats alone won't fix Umbral. Its identity (Stalk, hand disruption) lacks a way to win once the board is even. Options are a stronger Umbral god power or a card that rewards Stalk, such as "Stalk monsters deal +1 damage". These change the free decks, so they wait for Kyle's decision. AI-vs-AI results also reflect the AI's simple play, so check them with human playtests.
