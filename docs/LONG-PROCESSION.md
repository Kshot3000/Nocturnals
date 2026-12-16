# The Long Procession: fourth card wave

**Version:** 0.1 (2026-12-15) · **Validator: PASS** (`python3 tools/validate_cards.py`)

The Long Procession adds 120 cards (`LP-001` to `LP-120`): 79 monsters, 27
Rites, 8 Relics and 6 Nightmares. The theme is a funeral procession winding
through the night.
That leaves 204 designs to reach 600.

| File | What it is |
|---|---|
| `data/long-procession.json` | The 120 cards (build output) |
| `tools/generate_long_procession.py` | Design source |
| `effects.js` | Data-driven effects shared by all clients and the match server |
| `tests/long-procession.test.js` | Effect, summon, ascension, deck, duel and online checks |

## Data-driven effects

A card can carry an `effect` object, such as `{"do":"damage","amount":3}`.
`effects.js` resolves it with the engine's own helpers, so armour, shields,
Bells, Stalk and death checks work the same as for hand-written cards. The
printed text comes from `effectText()`, and the validator rejects a card whose
text differs from what its keywords and effect produce.

| Card type | When it resolves | Supported `do` values |
|---|---|---|
| Rite | When cast | damage (optionally `hero`), destroy (`maxCost`), bounce (`maxCost`), buff, rally, mend, armour, stalk, draw (optional `selfDamage`), heal, drain, sweep (`side`), raise |
| Nightmare | When unleashed (once per game, two deck slots) | sweep, rally, drain, draw |
| Monster, `when: summon` (default) | When summoned from hand (not on ascension) | ping, shock, draw, heal, mend, spawn, fortify, reveal, rally, drain, weaken |
| Monster, `when: death` | When it dies (not tokens, not returns to hand) | ping, shock, draw, heal, mend, spawn, drain, sweep, weaken |
| Monster, `when: dawn` | Start of its controller's turn | ping, shock, draw, heal, mend, grow, fortify, spawn, drain |
| Monster, `when: strike` | After it attacks | shock, heal, draw, grow, ping, drain, mend, weaken |
| Relic | Start of its owner's turn, spending 1 durability only when it affects something | ping, shock, draw, heal, mend |

Targeted effects only offer legal targets. Harmful ones target enemies and
helpful ones target friends, so the AI can't misuse them, and Stalk hides
enemies as usual. Stormhowl damage effects get the existing storm damage aura.
Locked Relics do nothing.

Rulings (2026-12-15 review):
- **Drain** deals its damage and restores its full printed amount, even when
  a shield, Salt Line or Last Candle stops the damage.
- **Armour Rites** never lower armour: a smaller grant after a bigger one
  keeps the bigger value until your next turn. Seal the Tomb follows the same rule.
- **Relic upkeep** skips the trigger and keeps durability when there's nothing
  to affect: no visible enemy monster (ping), no wounded friendly monster
  (mend) or full Health (heal). Shock and draw always fire.

The engine change is small: an import, one helper object and one-line hooks
in the Rite options, Rite resolution, summon and Relic upkeep code.

## Named abilities

Monster abilities carry a printed name, for example
"Grave Toll: When this dies, deal 1 damage to the enemy Nightcaller." The new
kinds are:
- **spawn:** summons a small token (at most 6 total stats, generic keywords only). Tokens vanish if they leave the board.
- **fortify:** gives your monsters Armoured N until your next turn.
- **reveal:** strips Stalk from enemy monsters.
- **weaken:** a random visible enemy monster permanently loses Attack.
- **grow:** this monster permanently gains Attack.

222 of the 444 new-wave monsters have one: 97 Witching Hour (priced by hand)
and 125 across the other waves (priced by `tools/wavegen.py`'s `price()`). The
rest keep only keywords and are the stat-efficient baseline, as in First Night.
The engine change for triggers is one line in `cleanup()` for death abilities
and one in `attack()` for after-attack abilities. Start-of-turn abilities run
through the existing Relic upkeep hook.

## Shape

Each god gets 18 cards: one new evolution line, 9 more monsters (4 with summon
effects), 4 Rites, 1 Relic and 1 Nightmare. Moonless gets 12: 7 monsters,
3 Rites and 2 Relics. Lines: Train (Umbral), Wake (Bloodmoon), Wreath
(Gravebloom), Lantern-Fish (Abyssal), Herald (Stormhowl) and Hearse (Ironcrypt).

## Testing and balance

The test checks every effect kind against armour, Stalk, deaths, durability
and locks. It plays every card from hand, ascends all six lines and builds a
legal deck per god. It also plays 72 seeded duels against all six free
starters, and resolves a targeted Rite through the online match server.

In bot simulations a Long Procession deck wins about 50% of games (49% after
the abilities pass and #4) against the
free starters, where starter against starter is 51%. Balance is still a draft.

## Art

No illustrations yet; cards show the domain sigil until art is committed.
