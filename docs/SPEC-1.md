# SPEC-1 — Nocturnal Monsters Game Design Document

**Version:** 0.1 (draft, 2026-12-08)
**Status:** Design foundation — numbers are playtest targets, not final balance.
**Scope:** Core game only. No mainnet deployment, no token sale, no real-money
mechanics are specified or implied by this document.

---

## 1. Vision

A trading card game with three layers, each feeding the next:

1. **Collect** — monsters with a dark, original mythology, in the spirit of
   classic monster-collecting games but written for adults: these creatures
   are dangerous, strange, and only partly tame.
2. **Evolve** — every monster line has three forms. Evolution happens
   *in battle*, as a decision, not just in a collection screen.
3. **Duel** — strategic, deck-based card combat in the style of modern
   on-chain TCGs: a hero, a growing mana pool, a contested board, and a
   signature hero ability.

**Midnight is the ownership layer.** Cards are player-owned assets.
Collections and deck lists can be private; ownership, deck commitment, and
match results can be proven. See §10.

### Design pillars

- **Every card tells a horror story in one line.** Flavour is a feature.
- **Evolution is a threat, not a cutscene.** When an opponent's Spawn starts
  ascending, the board should feel it.
- **Dark does not mean slow.** Target match length: 8–14 minutes.
- **Ownership without exposure.** You can prove what matters and hide the
  rest.
- **Skill over spend.** Rarity is about options and spectacle, not raw power
  creep (see §8).

---

## 2. Players, decks, and the Nightcaller

- **Players:** 2.
- **Deck size:** 30 cards, maximum 2 copies of any card, maximum 1 copy of
  any **Mythic** (see §8).
- **Nightcaller (hero):** each player chooses one Nightcaller aligned to a
  Domain. The Nightcaller has **30 Health** and a **Moonrite** — a repeatable
  ability costing Moonlight (normally 2), usable once per turn.
- **Domain lock:** a deck may contain cards from its Nightcaller's Domain
  plus **Moonless** (neutral) cards only.
- **Starting hand:** 3 cards (first player) / 4 cards (second player).
  One mulligan: shuffle any number back and redraw that many, once.
- **Fatigue — "The Dark Closes In":** when a player must draw from an empty
  deck, they instead take escalating damage (1, then 2, then 3…).

---

## 3. Resources — Moonlight

- Each player starts with **1 Moonlight**, gains **+1 maximum** at the start
  of each of their turns (cap 9), and refills fully each turn.
- **Unlock stages** mirror the night deepening: certain powerful cards and
  Dreadform evolutions require a minimum *turn count* in addition to cost,
  so late-game horrors cannot be rushed out by ramp alone.
- **Eclipse (catch-up):** the second player receives one **Eclipse Shard** —
  a one-use token that grants 1 Moonlight for a single turn.

---

## 4. Turn structure

1. **Dawnless upkeep** — start-of-turn effects resolve; Moonlight refills
   and grows.
2. **Draw** — draw 1 card (fatigue applies if the deck is empty).
3. **Main phase** — play monsters, rites (spells), and relics; use the
   Moonrite; declare attacks in any order.
4. **End phase** — end-of-turn effects resolve; Stalk and temporary effects
   expire as marked.

There is no separate combat phase: attacking is an action a ready monster
takes during the main phase, as in modern hero-vs-hero TCGs.

- A monster cannot attack the turn it is played (**summoning dusk**), unless
  it has **Frenzy**.
- A monster may attack an enemy monster or the enemy Nightcaller, unless a
  **Guard** monster is on the enemy frontline.

---

## 5. The board — the Frontline

- Each player has a frontline of **5 slots**.
- Position matters for area effects, adjacency keywords, and several Domain
  mechanics (e.g. Gravebloom's "adjacent corpses" triggers).
- When a monster dies it leaves the frontline; death triggers resolve
  immediately (**Last Scream** keyword, §6).

---

## 6. Monsters — stats and keywords

Each monster card has: **Cost** (Moonlight), **Attack**, **Health**,
**Domain**, **Line** (evolution family), **Form** (Spawn / Stalker /
Dreadform), and card text.

### Core keywords (v0.1 set)

| Keyword | Meaning |
|---|---|
| **Guard** | Enemies must attack this monster (or another Guard) first. |
| **Stalk** | Cannot be targeted by attacks or enemy effects until it attacks. |
| **Frenzy** | Can attack the turn it is played. |
| **Venom** | Any damage this monster deals to a monster destroys it. |
| **Drain** | Damage this monster deals heals your Nightcaller by the same amount. |
| **Armoured X** | The first X damage this monster takes each turn is prevented. |
| **Last Scream** | Triggers when this monster dies. |
| **Moonbound** | Gains the listed bonus while it is your opponent's turn count ≥ 6 ("deep night"). |

### Evolution — the signature mechanic

- A **Line** has up to three cards: **Spawn → Stalker → Dreadform**.
- **Ascend:** during your main phase, if a monster has survived a full turn
  on the frontline, you may play its next form *from your hand* onto it,
  paying the difference in cost. The evolved monster keeps damage already
  taken and any attachments; it is ready if the previous form was ready.
- **Shed the old form** into your Mulch immediately, before resolving an
  Offering. The unit stays in its slot. Shedding never triggers death,
  Last Scream or summon effects. A token base dissolves instead. The new
  form from hand is a real card, and only it moves if killed or returned.
  Direct summons and temporary copies do not shed a form.
- **Dreadform gate:** ascending to a Dreadform additionally requires
  **deep night** (turn count ≥ 6) *or* a sacrifice of another friendly
  monster (**the Offering**).
- Evolved forms are separate collectible cards — owning the Spawn does not
  grant the Dreadform. Deck-building tension is intentional: evolution lines
  are powerful but take deck slots and time.

---

## 7. Card types

| Type | Description |
|---|---|
| **Monster** | A creature on the frontline (§6). |
| **Rite** | A one-shot spell effect, then discarded. |
| **Relic** | A persistent object with its own durability; sits beside the frontline (max 2 in play). |
| **Nightmare** | A powerful Rite subtype: once per game per player, with a deck-building cost (a Nightmare counts as 2 deck slots). |

Prototype durability is 3. A Relic spends 1 durability whenever its recurring
effect triggers and is destroyed at 0; a player can control at most 2. A locked
Relic does nothing and spends no durability during the lock. These numbers are
playtest values, not final competitive balance.

---

## 8. Rarity and fairness

| Rarity | Copies per deck | Design rule |
|---|---|---|
| Common | 2 | The backbone. Fully competitive decks must be buildable from Commons and Rares alone. |
| Rare | 2 | New options and synergies. |
| Epic | 2 | Build-around effects. |
| Mythic | 1 | Spectacle and story — lateral power, never strictly-better stats. |

**Hard rule:** no rarity tier may have a strictly better stat-for-cost
version of a lower tier's monster. Playtest reviews check this explicitly.

---

## 9. The six Domains

| Domain | Fantasy | Core mechanics | Weakness |
|---|---|---|---|
| **Umbral** | Shadow and secrets | Stalk, ambush from hand, forcing discards | Fragile bodies |
| **Bloodmoon** | The hunt and the hunger | Frenzy, Drain, bonuses when anything is wounded | Burns out; weak late defence |
| **Gravebloom** | Rot and regrowth | Last Scream, recursion from the discard ("the Mulch"), attrition | Slow start |
| **Abyssal** | Deep water and pressure | Returning monsters to hand, fatigue pressure, big Guard bodies | Low burst |
| **Stormhowl** | Storm and omens | Direct damage, evasion, tempo bounce | Low health |
| **Ironcrypt** | Tomb-tech and relics | Armoured, Guard, Relic synergy | High costs |

**Moonless** (neutral) cards are available to every deck and carry the
generic evergreen effects.

Draft Nightcallers (one per Domain, names are working titles):

| Nightcaller | Domain | Moonrite (2 Moonlight) |
|---|---|---|
| **Vesper, Who Listens Back** | Umbral | Give a friendly monster Stalk until your next turn. |
| **Sanguina, the Red Confessor** | Bloodmoon | Deal 1 damage to a monster; if it dies, heal 2. |
| **Mother Mulch** | Gravebloom | Put the top card of your deck into the Mulch; if it is a monster, gain 1 Health. |
| **The Drowned Abbott** | Abyssal | Return a monster with cost 2 or less to its owner's hand. |
| **Ilsa Stormhowl** | Stormhowl | Deal 1 damage to any target. |
| **Brother Ferric** | Ironcrypt | Give a friendly monster Armoured 1 until your next turn. |

---

## 10. Midnight integration (design targets)

These are *design targets* for CONTRACT-1, to be validated against the
Midnight toolchain on a test network before any claim is made publicly:

1. **Card ownership** — cards as assets in the player's wallet, issued in
   sets, tradable player-to-player.
2. **Private collection** — collection contents shielded by default; a
   player reveals only what a trade, deck check, or showcase requires.
3. **Deck commitment** — before a ranked match, each player commits to a
   hash of their deck list. Post-match, the commitment can be opened to
   prove the deck never changed — without publishing the list itself.
4. **Fair shuffle / draw proofs** — the prototype first implements a
   verifiable commit-reveal shuffle off-chain; a ZK proof of correct
   shuffle is a research item, explicitly *not* promised for v1.
5. **Selective disclosure for results** — prove a ranked result, a full-set
   completion, or ownership of a single card, without exposing the account.

**Non-goals for v1:** real-money wagering, a token sale, mainnet issuance.

---

## 11. Starter set — "First Night" (targets)

- **~120 cards:** 6 Domains × ~16 cards + ~24 Moonless.
- Each Domain ships with **2 full evolution lines** (6 cards) in the starter
  set, so evolution is experienced in the first game.
- **Two preconstructed decks** (Bloodmoon vs Gravebloom) tuned to teach
  Frenzy/Drain vs Last Scream/recursion in under 15 minutes.
- Every card gets: name, Domain, Line/Form where applicable, cost/stats,
  rules text, one line of flavour, rarity, and an art brief. The card data
  schema for this is DATA-1, the next milestone.

Example card (illustrative, balance untested):

> **Gravepup** — Gravebloom, Spawn, 1 Moonlight, 1/2
> *Last Scream:* put a random Common from your Mulch on top of your deck.
> *"It buried itself. It was practising."*
> Line: Gravepup → Hollow Hound → The Undertaker Wolf (Dreadform)

---

## 12. Prototype plan (PROTO-1)

- Browser-playable, no wallet required: hot-seat 2-player and vs a simple
  rule-based AI.
- Implements: mulligan, Moonlight curve, frontline combat, Guard / Frenzy /
  Stalk / Last Scream, one evolution line per Domain, fatigue.
- Uses only the two preconstructed starter decks.
- Success criterion: a full game completes start-to-finish in the browser
  with no rules dead-ends, and a first-time player can finish the tutorial
  game without reading this document.

---

## 13. Open questions (for Kyle / playtest)

1. Evolution from hand (current design) vs evolution as an inherent monster
   ability paid in Moonlight — which feels better in PROTO-1?
2. Is 5 frontline slots right, or does 4 speed the game up enough to matter?
3. Should Nightmares survive the "one per game" limit, or become Epic Rites?
   Current prototype answer: retain one per game and two deck slots; re-evaluate
   after recorded balance sessions.
4. Art direction: painterly horror vs graphic-novel stark — ART-1 decides
   with reference boards before any card art is commissioned or generated.
5. Ranked ladder at launch of ALPHA-1, or casual-only until CONTRACT-1?

---

## 14. Milestones

| ID | Deliverable | Depends on |
|---|---|---|
| SPEC-1 | This document | — |
| DATA-1 | Card schema (JSON) + First Night starter data | SPEC-1 |
| PROTO-1 | Playable browser prototype, 2 precon decks | DATA-1 |
| ART-1 | Art direction + starter roster art briefs | SPEC-1 |
| CONTRACT-1 | Midnight ownership contract, test network | DATA-1 |
| ALPHA-1 | Closed playtest, balance report, SPEC-2 revisions | PROTO-1 |

*End of SPEC-1 v0.1.*
