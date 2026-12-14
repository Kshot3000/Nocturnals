# ART-1 — Art Direction & Card Design System

**Version:** 0.1 (2026-12-08, Muse — covering the design seat while Claude is out)
**Status:** First art landed and live on the site. System designed to scale to thousands of cards.

## 1. Look and feel

- **Painterly dark fantasy.** Rich brushwork, deep blacks and purples, one
  saturated accent per element. Beautiful first, horrifying second — the
  Gravepup test: a monster can be adorable *and* wrong.
- **The blood moon is the brand.** Crimson moon, violet night, gold
  Moonlight accents. Every key visual must read at thumbnail size.
- **No franchise borrowing.** Silhouettes, names, and motifs are original.
  Inspiration is a genre (monster collecting), never a character.

First pieces (in `design/`, live on the website):

| Piece | File | Use |
|---|---|---|
| Key art — Nightcaller under the blood moon | `design/key-art.webp` | Hero, share card, pack art base |
| Gravepup (Spawn) | `design/gravepup.webp` | Card art, First Night |
| The Undertaker Wolf (Dreadform) | `design/undertaker-wolf.webp` | Card art, First Night |
| Six Nightcallers | `design/nightcallers.webp` | Starter selection and both duel clients |
| First Night Umbral (FN-001–FN-016) | `design/umbral-cards.webp` | 4×4 illustrated atlas, row-major card ID order |
| First Night Bloodmoon (FN-017–FN-032) | `design/bloodmoon-cards.webp` | 4×4 illustrated atlas, row-major card ID order |
| First Night Gravebloom (FN-033–FN-048) | `design/gravebloom-cards.webp` | 4×4 atlas; original Gravepup and Undertaker Wolf remain canonical |
| First Night Abyssal (FN-049–FN-064) | `design/abyssal-cards.webp` | 4×4 illustrated atlas, row-major card ID order |
| First Night Stormhowl (FN-065–FN-080) | `design/stormhowl-cards.webp` | 4×4 illustrated atlas, row-major card ID order |
| First Night Ironcrypt (FN-081–FN-096) | `design/ironcrypt-cards.webp` | 4×4 illustrated atlas, row-major card ID order |
| Moonless monsters (FN-097–FN-108) | `design/moonless-1.webp` | 3×4 in card ID order |
| Moonless Rites, Relics and Nightmares (FN-109–FN-120) | `design/moonless-2.webp` | 3×4 in card ID order |
| Awakening (AW-001–AW-036) | `design/awakening-01.webp`, `design/awakening-02.webp`, `design/twelve-beasts.webp` | Three 3×4 sheets in card ID order |

The shared `card-art.js` renderer maps IDs to committed artwork and is used in
the collection, marketplace preview, hand, and both duel boards. Unillustrated
cards retain a domain sigil; these are placeholders, not finished art. Current
coverage is 156 unique illustrated card IDs, 6 deity portraits, and six vector
arena environments. The 600-card artwork target remains in progress.

## 2. Card frame system (built to scale)

One master frame, data-driven — a card is *rendered* from its data record
(DATA-1), never hand-typeset, so 10 or 10,000 cards cost the same effort
per card: the art + the data row.

- **Frame anatomy:** name + Moonlight cost (top), art window, type line
  (type · Domain · element · Form), rules text, one-line flavour, ATK/HP
  (bottom corners), set + number + rarity gem (footer).
- **Rarity treatments:** Common (violet steel), Rare (silver), Epic (gold),
  Mythic (blood-moon crimson, animated foil on digital).
- **Element coding:** the type line and cost gem carry the element colour
  (§3), learnable at a glance across the table.
- **Accessibility floor:** rules text never over art; minimum contrast
  ratios checked in the frame template, not per card.

## 3. Element palette (12 elements)

| Element | Colour | Motif |
|---|---|---|
| 🌑 Shadow | Deep violet-black | Eyes in the dark |
| 🩸 Blood | Crimson | The hunt, the pulse |
| 🌿 Grave | Sickly green + bone white | Rot and regrowth |
| 🌊 Abyss | Drowned teal | Pressure, depth |
| ⚡ Storm | Electric gold-white | Omens, static |
| ⚙️ Iron | Gunmetal + ember seams | Tomb-tech |
| ❄️ Frost | Pale ice blue | Stillness, preservation |
| 🔥 Ember | Coal orange | What refuses to go out |
| ☠️ Venom | Acid yellow-green | Beautiful poison |
| 👁️ Spirit | Spectral cyan | The seen-unseen |
| 🦴 Bone | Ivory + dust | What remains |
| ☾ Moon | Silver-lavender | Change, cycles, power |

## 4. Monster design pipeline (how we get to thousands)

1. **Line first:** design the 3-form evolution line as one idea
   (seed → threat → nightmare) before any single card.
2. **Silhouette pass:** black-on-white shapes; a line must be recognisable
   by silhouette at card size.
3. **Art brief:** one paragraph per form (habitat, wrongness, kindness —
   every monster gets one of each).
4. **Paint + review:** against the palette and the Gravepup test.
5. **Data row:** stats/text are designed *with* the art, so mechanics and
   fantasy agree (a Guard looks like a wall, a Stalker looks half-gone).

Throughput target once the pipeline is warm: one full line (3 cards) per
design session, sets of ~120 cards assembled from ~25 lines + support cards.

## 5. Battle table GUI direction

- The table is a **place**, not a spreadsheet: a stone duelling circle,
  moon overhead, mist at the edges. The website demo is the first sketch.
- **Live action:** attacks lunge and recoil, damage numbers burn off,
  evolution is a full-screen moon event. Motion teaches the rules.
- Cards on the table are the same rendered frames as the collection —
  what you own is what you fight with.
- Mobile first-class: the table must play one-handed on a phone.
