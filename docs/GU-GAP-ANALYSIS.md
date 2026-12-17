# Gap analysis: Nocturnals vs. a mature hero-vs-hero TCG (Gods Unchained)

Written 2026-12-16 to answer Kyle's ask that Nocturnals "play like Gods
Unchained". **Sol's design (SPEC-1, ROADMAP, CODEX-ROADMAP) is the
foundation.** Gods Unchained (GU) is used only as a benchmark for polish and
for systems Nocturnals does not have yet. Nothing here replaces Sol's rules;
any idea that would change them is listed under "Design questions for Sol"
and is not built.

No GU names, cards, art or text are copied. Every feature below is an
original Nocturnals equivalent.

GU facts were checked against its official portal on 2026-12-16:
[card mechanics](https://portal.godsunchained.com/blog/12-essential-card-mechanics),
[new player guide](https://portal.godsunchained.com/blog/new-player-guide-v2-0),
[god powers](https://portal.godsunchained.com/blog/god-powers),
[ranked mode](https://immutable.zendesk.com/hc/en-us/articles/15427616216975-Ranked-Mode),
[Conquest mode, July 2026](https://portal.godsunchained.com/blog/new-game-mode-conquest).

## Where Nocturnals already matches or goes further

| Area | GU | Nocturnals today |
|---|---|---|
| Hero and resource curve | God, 1 mana growing each turn | Nightcaller, 30 Health, Moonlight 1→9 (SPEC-1 §3) |
| Hero power | God power, costs mana, once a turn | Moonrite per god (SPEC-1 §9) |
| Catch-up for going second | Extra card, one-time +1 mana | 4-card hand plus Eclipse Shard |
| Taunt-style blockers | Frontline | Guard |
| Charge | Blitz | Frenzy |
| Hidden until it attacks | Hidden | Stalk |
| Deathrattle | Afterlife | Last Scream |
| Armour, lifesteal | Protected, Leech-style effects | Armoured X, Drain |
| Deck rules | 30 cards, 2 copies, 1 of the top rarity | Same, plus Nightmares cost 2 slots |
| Mulligan | Both players | Both players (PR 4) |
| Turn timer, forfeits | Yes | Yes, server-enforced (90 s, two misses forfeit) |
| Matchmaking | Casual and ranked queues | Casual queue and private rooms |
| Tutorial | Guided first games | Nightcaller Academy, voiced coach, story campaign |
| Unique to Nocturnals | | Evolution lines (Ascend), Moonwheel phases, Relics with durability, element wheel, Nightmares |

The rules are already deep. The gaps are mostly in **feel** and in
**the systems around a match**.

## Gaps, ranked by impact

| # | Gap | Why it matters | Changes Sol's rules? | Status |
|---|---|---|---|---|
| 1 | **Game feel**: attacks, damage and deaths happen instantly, and the AI's whole turn appears at once | The biggest difference a player notices in the first minute | No | **This PR** |
| 2 | **Ranked ladder**: tiers, win and loss points, a safety floor, seasons | Gives every match stakes. ROADMAP Phase 4 already plans it | No | **Built**: [NIGHT-LADDER.md](NIGHT-LADDER.md) |
| 3 | **Daily win rewards and daily quests** (free and off-chain: XP, levels, cosmetic rewards) | The reason to come back each day | No | **Built**: [NIGHT-LADDER.md](NIGHT-LADDER.md) |
| 4 | **Collection and crafting**: owned vs. unowned cards, dust-style crafting | Today every card is free in Deck Forge. ROADMAP Phase 2 to 3 ties ownership to Midnight | No, but the economy is Kyle's call (ROADMAP "Draft economics") | Needs Kyle. Wallet and payment code is out of scope here |
| 5 | **Replays and spectating** | Learning, sharing and tournaments | No | **Server side built**: every online duel can be replayed exactly (seeded randomness + action log, GET /api/rooms/:id/replay after the duel; see [REPLAYS.md](REPLAYS.md)); replays are also saved with each guest-profile match and served to its players at GET /api/replays/:matchId. GET /api/replays/:matchId/timeline serves step-by-step frames (events plus a board snapshot per step) for a viewer. Live spectating is built server side too: a player opens a watch link (POST /api/rooms/:id/watch) and anyone with it follows the duel at GET /api/watch/:watch, public information only. The viewer and Watch UI still to do |
| 6 | **Deck builder polish**: curve chart, filters, deck codes, a "complete my deck" helper | Faster to build legal decks | No | Grok's PR 12 adds deck codes. `deck-tools.js` adds curve stats (`deckStats`) and a `completeDeck` helper that fills a draft to a legal 30 slots along a target curve; the Deck Forge now has Complete my deck and Empty deck buttons and a plain curve line (cost buckets, average, card types) for Sol to style. Filters planned |
| 7 | **Match history and profile**: per-god win rates, recent opponents | GU shows this everywhere | No | **Built**: per-god win rates, as each god and against each god (`byGod`, `vsGod`), and recent opponents with head-to-head records (`opponents`, plus an `opponent` tag on each recent match) in `GET /api/profile` and the Online record panel. Opponents show only as a per-viewer tag, never a guest id |
| 8 | **Card hover, target arrows and play previews** | Clarity during a turn | No | Planned with Sol's board work (PR 6) |
| 9 | **Sound and music** | Feel | No | Effects synthesised in this PR. Music needs an original score |

## Design questions for Sol (not built)

These are GU features that would change Sol's rules, so they wait for her
and Kyle:

1. **Choosing a god power before the match.** GU offers several powers per
   god. Nocturnals has one Moonrite per god. A choice of 2 to 3 Moonrites
   per god would add variety, but each one is a new design.
2. **Board size.** GU allows 6 creatures. SPEC-1 uses 5 slots and lists
   "4 or 5?" as an open question. GU's number is not a reason to change it.
3. **Mana cap.** GU has no fixed cap. Nocturnals caps Moonlight at 9.
4. **Frenzy vs. Blitz.** GU's Blitz can attack creatures but not the god on
   the turn it lands. Nocturnals' Frenzy can attack either. That is a
   balance choice, not a gap.
5. **New keywords** with no Nocturnals equivalent yet: an effect that blocks
   the next spell (Ward), healing each turn (Regen), a "can't be attacked
   while others stand" keyword (Backline), and damage over time (Burn).
   These would be Sol's to name and theme.
6. **SPEC-1 keywords not yet on cards.** Venom and Moonbound are in
   SPEC-1 §6 but no card uses them as a keyword yet. They are Sol's own
   plan rather than a GU gap, and are noted here so they are not lost.
   Venom is now in the engine (combat damage after armour destroys a
   monster, both ways; tests/venom.test.js), ready for when a card prints
   it. Moonbound still needs a bonus format on cards before it can be built.

## What this PR builds (gap 1: game feel)

- **Engine event stream.** Every public action appends what visibly
  changed to `s.events`: the action (attack, card played, Moonrite, offering),
  then damage and healing (units and Nightcallers), deaths, units returned to
  hand, summons, ascensions, the new turn and the result. Events hold only
  public facts, never hand or deck contents. Rules are unchanged.
- **The practice AI plays one move at a time.** `aiSteps()` is a generator
  that makes the same moves as `ai()` (a test checks they match on four
  seeds), so the client paces and animates the opponent's turn.
- **Animations** (`feel.js`): attackers lunge at their target, the target
  shakes and flashes, damage and healing numbers float up, fallen monsters
  dissolve where they stood, summons drop in, ascensions glow, Rites and
  Moonrites show a toast, and "Your turn", "Victory" and "Defeat" banners
  appear. It respects reduced-motion settings.
- **Sound**: short synthesised effects (no audio files), with a Sound on/off
  toggle that is remembered.
- **Online duels** get the same animations. The server sends the last 60
  public events with each state, and the client plays only new ones.
- **Fixed in passing:** against the AI, the board no longer flips to the AI's
  side during its turn, and input is locked until the turn ends.
