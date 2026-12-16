# The Witching Hour: third card wave

**Version:** 0.1 (2026-12-15) · **Validator: PASS** (`python3 tools/validate_cards.py`)

The Witching Hour adds 120 new monsters (`WH-001` to `WH-120`) toward the
600-card target. With them the catalog holds 276 cards, and 264 pass the duel
support check.

| File | What it is |
|---|---|
| `data/witching-hour.json` | The 120 cards (build output) |
| `tools/generate_witching_hour.py` | Design source: names, stats, keywords, flavour |
| `tests/witching-hour.test.js` | Summon, ascension, deck, duel and online checks |

## Abilities (2026-12-16)

After review, 97 of the 120 monsters gained a named ability with a summon,
death, start-of-turn or after-attack trigger, paid for by lowering their stats
(see [LONG-PROCESSION.md](LONG-PROCESSION.md#named-abilities)). The other 23
keep only their keywords.

## Design rules for this wave

- **Playable with no per-card engine code.** Every card uses only stats,
  evolution lines and the keywords Guard, Stalk, Frenzy, Drain and Armoured 1
  or 2. Rules text is generated from keywords, and the validator rejects any
  other keyword or any text that differs from the keywords.
- **Shape per god:** 18 cards each (two new three-form lines plus 12
  standalone monsters) and 12 Moonless monsters.
- **Lines:** Hush and Lamplight (Umbral), Thorn and Harvest (Bloodmoon), Lily
  and Ossuary (Gravebloom), Brine and Rime (Abyssal), Gale and Cinder
  (Stormhowl), Rivet and Coffin (Ironcrypt).
- **Rarity:** 58 Common, 36 Rare, 13 Epic, 13 Mythic. Mythics are single copy.
- **Fairness:** the SPEC-1 strict-dominance rule is checked across the whole
  catalog wherever a Witching Hour card is involved. Five earlier cards that
  are already dominated by older cards are reported as warnings
  (AW-009, AW-012, AW-014, AW-029, AW-033) rather than blocking new designs.
- **Free starters are unchanged.** They still draw only from First Night.

## Testing

`tests/witching-hour.test.js` summons every card and checks its stats and
keyword state, ascends all 12 lines on the same unit, builds a legal 30-card
deck per god from the new cards, plays that deck against all six free
starters from both seats (72 seeded duels, each must finish), and plays a new
card through the online rules server.

Balance is a draft. In a first bot simulation, a 30-card deck of only
Witching Hour monsters beat the free starters in about 76% of games. Sixty
monsters costing 3 or more then lost one point of Attack or Health (the larger
stat), wherever that kept the fairness rule intact, which brought it to about
68% against starters and 58% against a Long Procession deck. After the
abilities pass and the First Night changes in #4, it wins about 61% against starters. The fairness rule
stops commons going lower while older Rares at the same cost stay as they are.
Playtesting should decide the rest.

## Art

None of these cards has an illustration yet. The renderer shows the domain
sigil fallback for them, and the art coverage test still covers only the
156 illustrated cards. Each card and evolution form still needs original art
before the wave counts as finished under the roadmap.
