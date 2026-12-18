# Nocturnals art archive

The game loads the optimized images in [design](../design/). This directory keeps the original files available for editing, comparison and recovery. The Windows and Android client staging script excludes this directory.

## Illustration masters

The PNGs in [masters](masters/) are the source images for the matching WebP files in `design/`. The Nightcaller sheet contains the six god portraits. Each First Night faction sheet contains sixteen illustrations in card-number order, read left to right across each row. Gravepup and The Undertaker Wolf use their separate canonical illustrations in the game.

## Arena masters

- **Garden That Keeps (Gravebloom):** [original 1536 × 1024 master](masters/gravebloom-cathedral.png) and [optimized client texture](../design/arenas/gravebloom-cathedral.webp). The matte slate center is reserved for two five-slot rows; light and detail belong at the edges. Generated as original Nocturnals art. The reference game screenshot was used only to set a quality bar and is not included in the client.

- **Crimson Hunting Grounds (Bloodmoon):** [original 1536 × 1024 master](masters/bloodmoon-hunting-grounds.png) and [optimized client texture](../design/arenas/bloodmoon-hunting-grounds.webp). Crimson glass and gilded basalt frame an uninterrupted play surface; only the perimeter embers move.

- **Drowned Cathedral (Abyssal):** [original master](masters/abyssal-drowned-cathedral.png) and [optimized client texture](../design/arenas/abyssal-drowned-cathedral.webp). An oxidized tide gate, weathered stone and refracted water light frame a calm navy slate floor. Motion stays outside the card lanes.

- **Veiled Observatory (Umbral):** [original master](masters/umbral-veiled-observatory.png) and [optimized client texture](../design/arenas/umbral-veiled-observatory.webp). Brass astronomy instruments, violet prisms, and a dark slate center. Subtle edge glints never obscure the card lanes.

- **Howling Spires (Stormhowl):** [original master](masters/stormhowl-howling-spires.png) and [optimized client texture](../design/arenas/stormhowl-howling-spires.webp). Frosted ruins and silver wind vanes ring a slate plateau, with slow storm-cloud drift kept outside the card lanes.

- **Bound Foundry (Ironcrypt):** [original master](masters/ironcrypt-bound-foundry.png) and [optimized client texture](../design/arenas/ironcrypt-bound-foundry.webp). Amber furnaces, a brass flywheel and tomb chains frame a matte iron slate. The furnace glow moves only at the edges.

## Conversation references

Kyle supplied these three phone screenshots when describing the game. They preserve the original conversation references, including visible third-party imagery and branding. Use the [visual handoff](../docs/VISUAL-HANDOFF.md) for direction when creating original Nocturnals assets. The screenshots are outside the game asset directory and carry no claim of ownership over the artwork they depict.

- [Pack opening and monster evolution](references/pack-opening-and-evolution.webp)
- [Arena, collection, booster and merchant](references/arena-collection-and-market.webp)
- [Gravebloom and Bloodmoon free starter decks](references/starter-decks.webp)

The screenshot uploads contain WebP data. The filenames here use that extension and preserve their original bytes.

## Later-wave illustration briefs

The 444 cards of The Witching Hour, The Long Procession, The Lantern Fair and Before Dawn are planned as 37 sheets of twelve, in the same 3 × 4, 1086 × 1448 format as the Moonless and Awakening sheets. [briefs](briefs/) holds a paste-ready prompt for each sheet (`<wave>.md`) generated from per-card subjects (`<wave>.json`) by `python3 tools/art_briefs.py`. Each row of a sheet is one domain and gets that domain's palette.

To add a painted sheet, save it as `masters/<sheet>.png` (for example `masters/witching-hour-01.png`) and run `python3 tools/ingest_art.py witching-hour-01`. The tool writes the quality 88 WebP to `design/`, lists the sheet in `card-art.js` and adds it to the offline cache. Until then those cards show their domain sigil. `tests/art-pipeline.test.js` checks the briefs and every ingested sheet.

- **Witching Hour 01 (WH-001–WH-012):** [1086 × 1448 master](masters/witching-hour-01.png) and [runtime WebP](../design/witching-hour-01.webp). Twelve original Umbral illustrations, including the Hush and Wick evolution lines, generated with the built-in image tool from the [Witching Hour brief](briefs/witching-hour.md#witching-hour-01-wh-001wh-012).

- **Witching Hour 02 (WH-013–WH-024):** [original master](masters/witching-hour-02.png) and [runtime WebP](../design/witching-hour-02.webp). The last six Umbral and first six Bloodmoon cards of the set, including the Thorn and Harvest evolution lines. Generated with the built-in image tool using the [Witching Hour brief](briefs/witching-hour.md#witching-hour-02-wh-013wh-024).

- **Witching Hour 03 (WH-025–WH-036):** [original master](masters/witching-hour-03.png) and [runtime WebP](../design/witching-hour-03.webp). Twelve portraits complete the set’s Bloodmoon art, from Bloodmoth to The Hungering Bishop. Generated with the built-in image tool using the [Witching Hour brief](briefs/witching-hour.md#witching-hour-03-wh-025wh-036).

Portraits can be given a vertical focus in `card-art.js` when the rectangular gameplay crop would hide the subject. The full atlas art is unchanged; unlisted cards keep the default crop.

- **Witching Hour 04 (WH-037–WH-048)** includes the first twelve Gravebloom portraits, from Funeral Lily to Sexton Crow. Rows one and two show each evolution in order. The [original master](masters/witching-hour-04.png) was generated with the built-in image tool using the [Gravebloom brief](briefs/witching-hour.md#witching-hour-04-wh-037wh-048). The [runtime WebP](../design/witching-hour-04.webp) is cached for offline play.

- **Witching Hour 05 (WH-049–WH-060):** [original master](masters/witching-hour-05.png) and [runtime WebP](../design/witching-hour-05.webp). Completes Gravebloom’s art for this set and introduces Abyssal’s Brine and Frost evolution lines. Generated with the built-in image tool from the [Witching Hour brief](briefs/witching-hour.md#witching-hour-05-wh-049wh-060).

The [alternate Lily and Marrow sheet](alternates/witching-hour-04-lily-and-marrow.png) is a separate illustration study from the same brief. Sheet 04’s shipped master and runtime art remain unchanged. The alternate is archival only and is not distributed with the game.

- **Witching Hour 06 (WH-061–WH-072)** completes the Abyssal portraits from Bilge Wisp to The Tide That Forgets. The [original master](masters/witching-hour-06.png) was generated from the [Abyssal brief](briefs/witching-hour.md#witching-hour-06-wh-061wh-072) with a suited diver for Undertow Serpent. The [runtime WebP](../design/witching-hour-06.webp) uses individual framing to keep the lighthouse, faces and lantern boat visible.

The [Deep Water alternate](alternates/witching-hour-06-deep-water.png) is a parallel study of sheet 06 kept for the art archive. It is not used in the client; the canonical Abyssal sheet remains unchanged.

- **Long Procession 01 (LP-001–LP-012):** [original master](masters/long-procession-01.png) and [runtime WebP](../design/long-procession-01.webp). The set’s first twelve Umbral illustrations, including the Train evolution line. Generated with the built-in image tool from the [Long Procession brief](briefs/long-procession.md#long-procession-01-lp-001lp-012).

- **Witching Hour 07 (WH-073–WH-084)** introduces twelve Stormhowl portraits. Forked lightning connects the Gale line in row one and ember light connects the Cinder line in row two. The [original master](masters/witching-hour-07.png) was generated from the [Stormhowl brief](briefs/witching-hour.md#witching-hour-07-wh-073wh-084). The [runtime WebP](../design/witching-hour-07.webp) uses individual crop positions to keep horns, ears and faces in the card frame.

- **Witching Hour 08 (WH-085–WH-096)** finishes Stormhowl and begins Ironcrypt. Brass rivets carry through the Rivet line in row three. Three nails form a crown across the Coffin line in row four. The [original master](masters/witching-hour-08.png) was generated from the [Stormhowl and Ironcrypt brief](briefs/witching-hour.md#witching-hour-08-wh-085wh-096). The [runtime WebP](../design/witching-hour-08.webp) uses individual crop positions to preserve those details in play.

- **Long Procession 02 (LP-013–LP-024):** six Umbral rites and relics followed by the first six Bloodmoon portraits. The [original render](originals/long-procession-02.png) preserves the built-in image tool output; the [aligned master](masters/long-procession-02.png) removes blended seams and fits each painting to its own square. The [runtime WebP](../design/long-procession-02.webp) keeps the Wake evolution line's garnet and gold motif visible in play. Based on the [Long Procession brief](briefs/long-procession.md#long-procession-02-lp-013lp-024).

- **Witching Hour 09 (WH-097–WH-108)** completes Ironcrypt with twelve portraits from Tin Moth to The Last Lock. The [original master](masters/witching-hour-09.png) follows the [Ironcrypt brief](briefs/witching-hour.md#witching-hour-09-wh-097wh-108). The [runtime WebP](../design/witching-hour-09.webp) keeps the warm furnace glow against cold metal and stone.
- **Witching Hour 10 (WH-109–WH-120)** completes the set with twelve Moonless portraits. The [original master](masters/witching-hour-10.png) follows the [Moonless brief](briefs/witching-hour.md#witching-hour-10-wh-109wh-120). The [runtime WebP](../design/witching-hour-10.webp) uses individual framing for details such as the Clockless Hound’s face and the Moonwell Stag’s reflection.

Both sheets were generated with the built-in image tool. All 120 Witching Hour portraits are available offline.

- **Long Procession 03 (LP-025–LP-036):** the remaining twelve Bloodmoon paintings, from Bloodbell Ringer to The Long Red Night. Includes the Lancet Bat, Leaking Chalice and an eclipse over the funeral road. The exact [original render](originals/long-procession-03.png) was aligned into a [square-tile master](masters/long-procession-03.png) and converted to a [runtime WebP](../design/long-procession-03.webp) for offline play. Based on the [Bloodmoon brief](briefs/long-procession.md#long-procession-03-lp-025lp-036).

- **Lantern Fair 01 (LF-001–LF-012)** opens with the Mask line. The paper mask’s smile returns in cracked porcelain and in the cloak of The Face Behind the Fair. [Original master](masters/lantern-fair-01.png) · [runtime WebP](../design/lantern-fair-01.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-01-lf-001lf-012).
- **Lantern Fair 02 (LF-013–LF-024)** finishes Umbral and introduces Bloodmoon. The Strongman line moves from a bent barbell to a hammer and finally a championship belt. [Original master](masters/lantern-fair-02.png) · [runtime WebP](../design/lantern-fair-02.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-02-lf-013lf-024).

Both masters were generated with the built-in image tool. Individual crop positions keep the acts and props visible in the shorter gameplay frames.

- **Lantern Fair 03 (LF-025–LF-036)** finishes Bloodmoon. A wide view of the hammer strike distinguishes Test Your Strength from the close view of Strongman’s Bell. [Original master](masters/lantern-fair-03.png) · [runtime WebP](../design/lantern-fair-03.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-03-lf-025lf-036).
- **Lantern Fair 04 (LF-037–LF-048)** introduces Gravebloom. Gourdling, Lantern Gourd and The Harvest King share a crooked grin and a candle held in both hands. [Original master](masters/lantern-fair-04.png) · [runtime WebP](../design/lantern-fair-04.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-04-lf-037lf-048).

Both sheets were generated with the built-in image tool and framed individually for the gameplay view.

- **Long Procession 04 (LP-037–LP-048):** twelve Gravebloom paintings, including a white-hellebore motif across Wreathling, Garland Golem and The Evergreen Widow. The [original master](masters/long-procession-04.png) was generated from the [Gravebloom brief](briefs/long-procession.md#long-procession-04-lp-037lp-048). The [runtime WebP](../design/long-procession-04.webp) uses fixed tile positions and is cached for offline play.
- **Long Procession 05 (LP-049–LP-060):** concludes Gravebloom and opens Abyssal. A three-window funeral lantern links Bilgelamp Fry, Wakelight Angler and The Drowned Procession. The untouched [original render](originals/long-procession-05.png) is retained beside the [square-tile master](masters/long-procession-05.png) and [offline runtime WebP](../design/long-procession-05.webp). Based on the [Long Procession brief](briefs/long-procession.md#long-procession-05-lp-049lp-060).

- **Lantern Fair 05 (LF-049–LF-060)** finishes Gravebloom and introduces Abyssal. A brass spiral links the foal’s ornament to the kelpie’s pole and the roof of The Drowned Carousel. [Original master](masters/lantern-fair-05.png) · [runtime WebP](../design/lantern-fair-05.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-05-lf-049lf-060).
- **Lantern Fair 06 (LF-061–LF-072)** completes Abyssal. Warm pier lights recur in the bubbles, the fishbowl reflection and the collapsing boardwalk. [Original master](masters/lantern-fair-06.png) · [runtime WebP](../design/lantern-fair-06.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-06-lf-061lf-072).

Both sheets were generated with the built-in image tool and framed individually for the gameplay view.

- **Lantern Fair 07 (LF-073–LF-084)** opens Stormhowl with the Firework line. Squib’s blue eyes and trail of sparks return in Rocket Hound and The Grand Finale. [Original master](masters/lantern-fair-07.png) · [runtime WebP](../design/lantern-fair-07.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-07-lf-073lf-084).
- **Lantern Fair 08 (LF-085–LF-096)** finishes Stormhowl and introduces Ironcrypt. A winding key and a glowing turquoise core link the beetle, duelist and grand automaton. Tin Soldier has one intact leg and a brass peg. [Original master](masters/lantern-fair-08.png) · [runtime WebP](../design/lantern-fair-08.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-08-lf-085lf-096).

Both sheets were generated with the built-in image tool. Each portrait has a vertical crop position for gameplay.

- **Lantern Fair 09 (LF-097–LF-108)** completes Ironcrypt. Clockwork March shows disciplined ranks in profile, while The Clockwork Parade faces the viewer as the machines leave the fair. [Original master](masters/lantern-fair-09.png) · [runtime WebP](../design/lantern-fair-09.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-09-lf-097lf-108).
- **Lantern Fair 10 (LF-109–LF-120)** closes the fair with twelve Moonless scenes. An emerald horseshoe, an amber star and a spinning coin distinguish the three final cards at small sizes. [Original master](masters/lantern-fair-10.png) · [runtime WebP](../design/lantern-fair-10.webp) · [art brief](briefs/lantern-fair.md#lantern-fair-10-lf-109lf-120).

Both masters were generated with the built-in image tool. The ten sheets cover all 120 cards and all six evolution lines.

- **Long Procession 06 (LP-061–LP-072)** closes Abyssal. The eel coils around a submerged bell in teal light, while the Lighthouse Bell hangs in warm lantern light above the surf. [Original master](masters/long-procession-06.png) · [runtime WebP](../design/long-procession-06.webp)
- **Long Procession 07 (LP-073–LP-084)** opens Stormhowl. Thunder Lamb's cry becomes Stormcrier's cloud bell and then The Thunder Herald's lightning trumpet. The horns grow with each form. [Original render](originals/long-procession-07.png) · [square master](masters/long-procession-07.png) · [runtime WebP](../design/long-procession-07.webp)

Both sheets use the [Long Procession briefs](briefs/long-procession.md) and the built-in image generator. For sheet 07, crop 349 px squares at x offsets 1, 353, 705 and y offsets 9, 375, 748, 1122. Resize each to 362 px square and assemble in reading order before ingestion.

- **Long Procession 08 (LP-085–LP-096)** ends Stormhowl and opens Ironcrypt. A round amber light and a ridge of coffin nails grow from Nailbiter through Iron Hearse-Hound to The Iron Hearse. [Original master](masters/long-procession-08.png) · [runtime WebP](../design/long-procession-08.webp)
- **Long Procession 09 (LP-097–LP-108)** closes Ironcrypt. March in Step frames the soldiers from ground level. The Iron Procession looks down on the whole column crossing a ravine. [Original render](originals/long-procession-09.png) · [square master](masters/long-procession-09.png) · [runtime WebP](../design/long-procession-09.webp)
- **Long Procession 10 (LP-109–LP-120)** follows the Moonless on foot. Roadside Saint opens with the statue's glowing eyes. Shrine of Small Mercies pulls back to show the candles and coins left by travelers. [Original master](masters/long-procession-10.png) · [runtime WebP](../design/long-procession-10.webp)

These three sheets complete the [Long Procession briefs](briefs/long-procession.md) using the built-in image generator. For sheet 09, crop 349 px squares at x offsets 1, 353, 705 and y offsets 10, 384, 757, 1130. Resize each to 362 px square and assemble in reading order before ingestion.

### Living arena and card frame references

[Bloodmoon desktop duel](references/duel-desktop.webp) and [Abyssal phone duel](references/duel-phone.webp) are Chromium captures of the table in a 1440 × 950 and a 390 × 844 viewport respectively. The first uses Large cards. The second shows the compact opening hand. For both captures, use a solo starter with the deterministic shuffle from the browser smoke test. For Bloodmoon, summon Rustpup and end the turn first.

The [card inlay](../design/astral-trim.svg) and [empty gate](../design/lunar-gates.svg) share a four-point star. Keep decoration outside the text area. The [lighting layer](../arena-light.js) uses the public realm and moon phase. It sits behind the slots and pauses offscreen. Reduced motion keeps the painted arena without the animated layer.

- **Before Dawn 01 (BD-001–BD-012)** opens Umbral at grey dawn. Dewshade, Greying Stalker and The Final Shadow share violet eyes and a torn, smoke-like silhouette that grows across all three forms. The untouched [original render](originals/before-dawn-01.png) is retained beside the [square-tile master](masters/before-dawn-01.png), [runtime WebP](../design/before-dawn-01.webp) and [art brief](briefs/before-dawn.md#before-dawn-01-bd-001bd-012).
- **Before Dawn 02 (BD-013–BD-024)** opens Bloodmoon beneath a red sunrise. Dawn Tick, Red Sky Hound and The Bloodred Dawn carry the same ember eyes and black collar medallion through their evolution. [Original master](masters/before-dawn-02.png) · [runtime WebP](../design/before-dawn-02.webp) · [art brief](briefs/before-dawn.md#before-dawn-02-bd-013bd-024).
- **Before Dawn 03 (BD-025–BD-036)** opens Gravebloom in first light. Dew Sprout, Morning Glory Wight and The Garden at First Light share pale five-petal blooms and curling emerald vines that spread across all three forms. [Original master](masters/before-dawn-03.png) · [runtime WebP](../design/before-dawn-03.webp) · [art brief](briefs/before-dawn.md#before-dawn-03-bd-025bd-036).
- **Before Dawn 04 (BD-037–BD-048)** opens Abyssal at ebb tide. Ebb Crab, Tidepool Horror and The Morning Tide carry a spiral shell and turquoise bioluminescence from the beach into a colossal living wave. [Original master](masters/before-dawn-04.png) · [runtime WebP](../design/before-dawn-04.webp) · [art brief](briefs/before-dawn.md#before-dawn-04-bd-037bd-048).
- **Before Dawn 05 (BD-049–BD-060)** opens Stormhowl at sunrise. Morning Zephyr, Daybreak Gale and The First Thunder of Morning share a blue-white wind spiral around an ember-orange core as the spirit becomes a storm. [Original master](masters/before-dawn-05.png) · [runtime WebP](../design/before-dawn-05.webp) · [art brief](briefs/before-dawn.md#before-dawn-05-bd-049bd-060).
- **Before Dawn 06 (BD-061–BD-072)** opens Ironcrypt for the day. Bolt-Shut Larva, Shuttered Sentinel and The Door That Closes at Dawn share a round amber keyhole and three locking bolts that grow into the final gate. [Original master](masters/before-dawn-06.png) · [runtime WebP](../design/before-dawn-06.webp) · [art brief](briefs/before-dawn.md#before-dawn-06-bd-061bd-072).

Sheets 01–06 were generated with the built-in image tool. Sheets 03–06 are exact 1086 × 1448 masters and were ingested without resizing or repainting. For sheet 01, crop 349-pixel squares at x offsets 1, 353 and 705 and y offsets 11, 384, 757 and 1130. Resize each tile to 362 pixels and assemble in reading order before ingestion.

The landing-page [wide capture](../design/showcase/duel-wide.webp) and [compact capture](../design/showcase/duel-compact.webp) show real second turns from the browser playtest at source commit `0a1f7f4`. With the deterministic opening from the browser smoke test, play Rustpup as Bloodmoon (1440 × 950 with Large cards) or Drownling as Abyssal (390 × 844), then end the turn and wait for the solo opponent to act. The pictures frame the live table, not a native build.

- **Before Dawn 07 (BD-073–BD-084)** paints the Moonless finale in indigo and amber, from Rooster of Omens on its gravestone to the last star caught in a lantern. The [untouched 1086 × 1448 master](masters/before-dawn-07.png) was made with the built-in image generator from the [Moonless brief](briefs/before-dawn.md#before-dawn-07-bd-073bd-084), with an emphasis on clear silhouettes, antique metals and Gothic alleys at daybreak. The [runtime WebP](../design/before-dawn-07.webp) has individual playfield crops and is available offline.

Together the seven Before Dawn sheets complete all 84 portraits and all six evolution lines.
