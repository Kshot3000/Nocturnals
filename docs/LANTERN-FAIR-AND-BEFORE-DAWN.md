# The Lantern Fair and Before Dawn: reaching 600

**Version:** 0.1 (2026-12-15) · **Validator: PASS** (`python3 tools/validate_cards.py`)

These two waves complete the 600-card catalog target. Every card is
duel-enabled through generic keywords and the data-driven effects described
in [LONG-PROCESSION.md](LONG-PROCESSION.md). No card needs its own engine code.

| Wave | Ids | Cards | Shape |
|---|---|---|---|
| The Lantern Fair | `LF-001`–`LF-120` | 79 monsters, 27 Rites, 8 Relics, 6 Nightmares | 18 per god (one line, 9 monsters, 4 Rites, 1 Relic, 1 Nightmare) and 12 Moonless |
| Before Dawn | `BD-001`–`BD-084` | 54 monsters, 16 Rites, 8 Relics, 6 Nightmares | 12 per god (one line, 5 monsters, 2 Rites, 1 Relic, 1 Nightmare) and 12 Moonless |

**The Lantern Fair** is a travelling night carnival. Its lines are Mask
(Umbral), Strongman (Bloodmoon), Pumpkin (Gravebloom), Carousel (Abyssal),
Firework (Stormhowl) and Automaton (Ironcrypt).

**Before Dawn** is the last hour of the night, as every monster hurries home.
Its lines are Twilight, Sunrise, Morning Glory, Ebb, Daybreak and Vault-Door.

## Catalog after these waves

| Set | Cards |
|---|---|
| First Night | 120 |
| Awakening of the Gods | 36 |
| The Witching Hour | 120 |
| The Long Procession | 120 |
| The Lantern Fair | 120 |
| Before Dawn | 84 |
| **Total** | **600** |

All 444 new cards are duel-enabled. The only cards not yet playable are the
First Night preview cards still waiting on engine work.

## Testing and balance

`tests/later-waves.test.js` checks that the catalog has 600 unique ids and
names. It plays every Lantern Fair and Before Dawn card from hand, ascends all
12 lines, and builds a legal deck per god from each wave. It then plays 144
seeded duels against the six free starters from both seats, and resolves a
Before Dawn Rite through the online match server.

In bot simulations a Lantern Fair deck wins about 55% of games against the
free starters, and a Before Dawn deck about 58%, where starter against starter
is 51%. Balance is still a draft.

## Art

None of the 444 new cards has an illustration yet. They show the domain sigil
until original art is committed, and the roadmap requires art for every card
and evolution form before the 600 target counts as finished.
