# DATA-1 — Card Schema + Set 1 "First Night"

**Version:** 0.1 (2026-12-08) · **Validator: PASS** — 120 cards, 0 errors
(`python3 tools/validate_cards.py`, run on the exact committed data)

## Deliverables

| File | What it is |
|---|---|
| `data/card-schema.json` | JSON Schema for one card (types, domains, 12 elements, rarity, forms) |
| `data/first-night.json` | The full First Night set: **120 designed cards** |
| `tools/generate_first_night.py` | The design source (names/text/flavour) that builds the JSON |
| `tools/validate_cards.py` | Structural + balance validator (no dependencies) |

## Set breakdown (observed from the validator)

- **120 cards:** 6 Domains × 16 + 24 Moonless
- **By type:** 72 Monsters, 25 Rites, 15 Relics, 8 Nightmares
- **By rarity:** 48 Common, 41 Rare, 16 Epic, 15 Mythic
- **12 evolution lines** (2 per Domain), each Spawn → Stalker → Dreadform
  with ascending costs — including the established Gravepup → Hollow Hound
  → The Undertaker Wolf
- **All 12 elements used**

Every card has an original name, rules text, and a one-line flavour text.
Every Domain's 16: 2 evolution lines (6) + 4 standalone monsters + 3 Rites
+ 2 Relics + 1 Nightmare.

## Card schema (summary)

Required on every card: `id` (FN-001…FN-120), `name`, `set`, `type`,
`domain`, `elements` (1–2 of the 12), `cost` (1–9 Moonlight), `rarity`,
`keywords`, `text`, `flavour`, `maxCopies` (Mythic = 1, all else = 2).
Monsters additionally carry `attack`/`health`, and line monsters carry
`line` + `form`. Non-monsters may not carry stats — the schema and the
validator both enforce this.

## Element weakness wheel

One ring, easy to teach, printed on the starter box:

**Shadow → Spirit → Bone → Iron → Frost → Moon → Ember → Venom → Grave →
Abyss → Storm → Blood → (back to Shadow)**

A monster deals **+1 damage** to the next element on the ring and takes
**+1 damage** from the previous one. Dual-element Dreadforms (from Set 2)
gain both edges and both vulnerabilities. Test each direction separately.
One or more matches add **+1 total** before armour. A monster at 0 Attack
cannot initiate a strike but still deals 1 back on a favorable edge.
For example, a Shadow defender at 0 Attack counters Spirit for 1 before
armour. Only monster combat uses the wheel. Nightcallers, spells, powers
and triggered damage are outside it.

## Balance rules enforced by the validator

1. Stat ceiling: a monster's ATK+HP may not exceed `2 × cost + 4`.
2. **No strict dominance** (SPEC-1 §8): no higher-rarity monster may have
   ≥ ATK, ≥ HP, strictly more total stats, *and* a superset of a lower
   rarity monster's keywords at the same cost. Vanilla (keyword-less)
   monsters are deliberately the most stat-efficient cards in the set —
   rarity buys *options*, not raw numbers. Six cards were re-statted
   during DATA-1 to satisfy this rule.
3. Evolution costs strictly ascend within every line.
4. Mythics are 1-copy; everything else max 2 (deck legality is data, not
   a promise).

## Preconstructed starter decks (30 cards each)

**Gravebloom — "What the Garden Keeps":** Gravepup ×2, Hollow Hound ×2,
The Undertaker Wolf ×1, Rotling ×2, Corpsebloom ×2, Grandmother Mulch ×1,
Mulch Golem ×2, Widow's Gardener ×2, Petal Wraith ×2, Compost Knight ×2,
Fertile Ground ×2, What Grows in Dark ×2, Second Spring ×1, Spade of the
Patient ×2, Seed Vault ×2, The Garden Takes All ×1, Polite Skeleton ×2.

**Bloodmoon — "The Hunt Begins":** Rustpup ×2, Gorehound ×2, The Red
Confessor ×1, Needlebat ×2, Veinwing ×2, Crimson Matriarch ×1, Moonmad
Hare ×2, Tuskfrenzy ×2, Huntcaller Doe ×2, Leech Monk ×1, Smell of Blood
×2, Open Vein ×2, The Hunt Begins ×2, Butcher's Bell ×2, Chalice of First
Blood ×1, Everyone Bleeds ×1, Road Ghost ×2, Salt Line ×1.

## Next

- **PROTO-1** loads `data/first-night.json` directly — the prototype and
  the printed game can never drift, because both render from this data.
- Art briefs per card are the ART-1 pipeline's next batch (2 of 120 arted:
  Gravepup, The Undertaker Wolf).
- Pack/rarity distribution for boosters is an economics decision for Kyle
  (see ROADMAP draft) — deliberately *not* encoded in this data.
