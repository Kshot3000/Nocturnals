# Nocturnals collection roadmap

All 600 cards are duel-enabled and have distinct illustrations. The [art archive](../art-source/README.md) tracks every expansion sheet and its source painting.

1. [The Witching Hour](WITCHING-HOUR.md), [The Long Procession](LONG-PROCESSION.md), [The Lantern Fair and Before Dawn](LANTERN-FAIR-AND-BEFORE-DAWN.md) are fully illustrated: 444 expansion portraits across 37 source sheets. Run `node tests/art-pipeline.test.js` to verify every portrait, evolution row and offline atlas.
2. Preserve each master and check each form in its gameplay crop. Verify tile assignments and offline loading before publishing.
3. Keep new cards playable on release. Test against all six starters, check evolution paths and verify online resolution.

## Saint Line

The free Abyssal starter includes Drownling, Deepcaller and The Drowned Saint. Summoning Deepcaller directly requires an open slot and returns a monster costing up to two to its owner's hand if possible. Friendly monsters count, including hidden allies. Enemy Stalk prevents selection. A returned token disappears. Ascending from Drownling preserves the unit and skips the summon effect.

## Diving Bell of St. Sorrow

Each unlocked Bell adds one current and maximum Health to its controller's Abyssal monsters, including new summons. Damage carries through evolution, locking and unlocking. Losing the last point of Health when a Bell breaks or locks causes a normal death. Returning to hand removes the bonus. The continuous effect spends no durability.

## Mirror Twin

When summoned with a visible enemy monster on the board, Mirror Twin becomes a copy of that monster's printed card until the end of its controller's turn. Hidden enemies cannot be chosen. The copy takes the printed attack, health, keywords and cost, not damage or buffs. Copying a Frenzy monster lets it attack at once. When-played effects of the copied card do not trigger. At end of turn it reverts and keeps the damage it took, so it can die on reverting. If it is returned to hand or dies while copied, Mirror Twin itself goes to hand or the Mulch. It stays out of the free starters and is available in Deck Forge.

## House Key to Nowhere

On your turn, each unlocked House Key may return one friendly Spawn to its owner's hand. Using it costs no Moonlight and spends 1 durability, so a Key lasts three uses. Hidden allies count. A returned token dissolves. A copy is judged by its current form, and Mirror Twin returns as itself. The **Use Relic** button appears in local and online duels when a Key has a legal target. The practice AI uses a Key after its attacks to return a wounded Spawn that the enemy board could kill next turn. It never returns a token, since a token would dissolve.

## The Understudy

When one or more friendly monsters die, each surviving Understudy becomes a copy of the last one to fall in that batch until the end of the current turn, on either player's turn. It keeps its own damage, so a role with less health can kill it. It keeps its readiness: a role never makes it attack twice, and an already-ready Understudy does not trip Anchor Chain again. Enemy deaths and its own death do not trigger it. Mirror Twin and The Understudy share the same copy and revert rules, and both stay out of the free starters. A copy cannot ascend. Copies revert only after every end-of-turn death has resolved, so a role taken during end of turn still ends with that turn.

## Guest Book

While an unlocked Guest Book is in play, the first enemy monster to enter the board, including tokens, makes its controller discard a random card to the Mulch. This happens once per game for each opponent and spends 1 durability. A locked Book or an empty hand does not use up the signature. Ascending is not entering.

## Lightning Rod Halo

Equipping it requires a friendly monster as its bearer. The first damage its Nightcaller would take each turn, on either player's turn and from any source including fatigue, is dealt to the bearer instead (armour applies) and spends 1 durability. Immunity is checked first. While the bearer is gone or the Halo is locked, it does nothing. Turn starts now run a full cleanup, so a bearer killed by fatigue falls at once.

## One-Way Mirror

Once per turn, when an enemy casts a Rite (not a Nightmare), the Mirror's owner sees the names of the cards left in the caster's hand, and it spends 1 durability. The reveal shows beside the enemy Nightcaller until the end of the owner's next turn. The server sends it only to the owner, and the chronicle does not name the cards. A locked Mirror sees nothing.

## Don't Answer

Duels have no reaction window, so Don't Answer is cast on your own turn and waits. The next enemy Rite with a printed cost of 3 or less is countered: its Moonlight is spent, it goes to the Mulch with no effect, and nothing else triggers from it. It waits across turns until used, and several copies stack. Nightmares and costlier Rites pass without using it up. The chronicle announces the cast, so the waiting counter is not hidden.

## Huntcaller Doe

When summoned, choose a wounded, visible enemy monster. On its controller's next turn, if it is able to attack and has not attacked by the time they end the turn, it is driven to attack: the enemy Nightcaller if that is a legal target, otherwise the first legal target, usually a Guard. A monster that cannot attack (not ready, locked or no targets) is not forced. With no wounded prey, the Doe summons plainly. It stays out of the Bloodmoon starter so the free decks are unchanged.

## Pending choices: Skysplit and The Rent Is Due

Some effects now pause the duel for a decision. While one is open, nobody can play, attack, use powers or end the turn. Online, the server sends the choices only to the player who must answer, even when it is not their turn. If the turn timer runs out, the server settles open choices with the practice AI's policy before passing the turn.

**Skysplit** deals its damage one point at a time (4, plus Storm boosts). Each point goes to any visible enemy monster, any friendly monster, or either Nightcaller, and falls take effect between points.

**The Rent Is Due** asks the caster first, then the opponent: pay 4 Health (not damage, so shields, Halos and Last Candle do not help) or sacrifice one of your monsters, which triggers Last Scream. A Nightcaller with no monsters pays automatically, and paying can be lethal. Against the practice AI, the AI answers for itself and waits for your answer when it casts the Rent.

## Weathervane Crown

Random damage effects only hit monsters, and a duel has no pause inside an effect, so the Crown re-rolls for its owner automatically. Once per turn, when its owner's random damage would hit a target without killing it and another target exists, the target is rolled again and the new result stands. This spends 1 durability. Lethal rolls are kept, and a locked Crown does nothing.

## Sol's rulings on Ascend and combat

- [#110](https://github.com/Kshot3000/Nocturnals/pull/110) — Put the replaced card in the Mulch on Ascend. This rewards committing a second card to a unit and makes the old form available for recursion. It does not kill the monster. A token base dissolves. See SPEC-1 §6.
- [#113](https://github.com/Kshot3000/Nocturnals/pull/113) — A 0-Attack defender can counter for 1 on an elemental advantage. Two matching edges give wider coverage, capped at +1 per direction. Apply armour afterwards. See DATA-1 for combat scope.

## Grandmother Mulch and "When this dies"

A later-wave ability that starts "When this dies" is a Last Scream (SPEC §6: triggers when this monster dies), so Grandmother Mulch makes it trigger twice, the same as Hollow Hound or Rotling. Each trigger rolls its own random target. Tokens still never trigger, and a Grandmother Mulch that dies in the same batch does not double that batch. Confirmed by Sol. Ascending a monster never triggers this ability.

## Spade of the Patient (rewritten)

The original text, "Your Mulch counts as 2 cards larger for effects that care", did nothing because no card counts the Mulch. It now reads: "At the end of your turn, if your Mulch has 5 or more cards, heal 1." Each heal spends 1 durability, and it does not trigger at full Health or while locked. Each Spade heals separately, the same as Seed Vault. If later sets add cards that count the Mulch, the original text can come back.
