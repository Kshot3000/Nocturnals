# Duel HUD: the Moonwheel Table

**Design proposal only.** The examples show a fictional board state and schematic art, not a shipped UI or production card illustration. The shell is original to Nocturnals. This complements the faction arenas in [#6](https://github.com/Kshot3000/Nocturnals/pull/6), the Moonlit Grimoire theme in [#11](https://github.com/Kshot3000/Nocturnals/pull/11), and the card frames and stage in [#38](https://github.com/Kshot3000/Nocturnals/pull/38). It does not replace any of them or change the game.

## Windows

![Windows duel HUD. Both five-slot frontlines stay visible; a right-hand inspector shows Gravepup and its rules; the three legal placement slots are labeled.](duel-hud/windows.svg)

## Android portrait

![Android duel HUD. Both frontlines stay above the thumb-reachable action dock; the hand scrolls horizontally and Cancel stays visible during selection.](duel-hud/android.svg)

## What makes it Nocturnals

A quiet, straight horizon divides the two faction arenas. Frame the outer edges with Stormhowl lightning or Gravebloom spores; keep them away from units, action labels and damage numbers. The Moonwheel is the first read: phase, round and one sentence on the current modifier. Deeper phase details are on demand. Under reduced motion, the arenas remain static and the turn, targeting and damage cues remain clear. Use the established locally bundled typography: ornamental for titles and short names only, plain type for numbers, actions and rules.

The board must answer three questions without opening a panel: **whose turn is it, what can I do, and what will it cost?** HP, current/maximum Moonlight, both frontlines, and the current action remain visible. On desktop, use a side inspector and chronicle; on portrait phones, use a horizontally scrollable hand and a detail sheet above a bottom action dock. Keep site navigation, wallet links and deck setup outside the in-match workspace. Keep the Academy hint short in its default state; written instruction and voice replay remain one tap away.

## Interaction contract

| Situation | What the player sees and can do |
|---|---|
| Opening hand | Clearly label the mulligan and remaining replacements. Preserve the existing confirm action and online mulligan window. Do not present a passive opponent as having ended their turn. |
| Your turn, nothing selected | Show Moonrite when available at the current price and show End turn as the primary action. Put other legal actions in a contextual tray (e.g. Eclipse offering, shard, active Relic); no actions imply unavailable mechanics. |
| Inspecting | Focus/click an explicit inspect control, or tap Card details on Android. Inspection never plays a card. The inspector shows faction, form, stats, rules and actual available cost when known; preserve the current selection on close. Do not require hover, drag or long-press. |
| Summoning or targeting | Select a source, then use an existing legal-action choice. Highlight legal board slots with glyphs and labels, e.g. **+ Place**. If the engine reports more than one action for the target, surface the choices rather than guessing. Announce the effect and cost in the prompt. Use Cancel/Escape only for uncommitted choices. Keep End turn disabled while a choice is required; never imply a committed move can be undone. |
| Evolving | Show stage as **Spawn / Stalker / Dreadform** in the inspector plus a compact board badge. Identify the current eligible unit and any required offering before committing. Preserve actual discount and eligibility; the HUD must not reimplement rules. |
| Waiting / reconnecting | Clearly distinguish **Opponent’s turn**, **Submitting move**, and **Reconnecting**. Block writes while awaiting authoritative room state. On reconnect, clear stale selection and restore current turn and public board from the server. Never show opponent hand identities or deck order. In hot-seat, conceal the outgoing hand at handoff. |
| Finished | Replace turn actions with the result and existing mode-appropriate actions: Next chapter where unlocked, Return to chapters, or Rematch only where supported. Players can still inspect the final board. |

## Build order and acceptance

1. Land or rebase onto the chosen stage/frame work. Adapt **presentation** around the existing renders in `app.js` and `online.js`, the board/hand elements in `index.html` and `online.html`, and the shared card viewer. Reuse the current legal choices, not new client calculations. Preserve card face/arena assets and offline/native asset staging. Keep gameplay and protocol diffs out of the first implementation.
2. Build and check the **one summon flow** first: choose Gravepup, read the live price, cancel without changing state, reselect and choose a legal slot. Then verify attack, evolution, conditional actions, mode-specific mulligan, turn pass and game over. Test keyboard focus order, visible focus, Escape and focus return from details. Announce only meaningful state changes. Status may use color as a secondary cue, never as its only cue.
3. On portrait and landscape phones, test a crowded board, long localized strings, full hand, safe-area insets and larger accessibility text. Keep both frontlines in view during targeting where height permits, preserve a 44 CSS px minimum for actionable touch controls, and make full names/stats/rules available without zooming. On Windows test window resize and 125% display scaling. Include Android Fold cover and inner displays if available. The mockups do not replace native checks.
4. Re-run the wallet-free campaign and two-client reconnect browser smoke test, then verify the same paths in the native hosts. Check reduced motion and high-contrast readability with both an illustrated card and an unpainted card. Record exact device/build results; do not claim hosted multiplayer, final art or native readiness from mockups.
