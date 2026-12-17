# The Night Ladder: ranked play, daily wins and quests

Kyle (2026-12-16): "A game people will come back day after day to play for
daily rewards for wins, similar to Gods Unchained ranked matches."

Everything here is **free and off-chain**. It grants XP, levels and cosmetic
titles only: no cards, currency, packs, wallets or payments. Card rules are
untouched. Rules live in `ladder.js` (shared by server and browser);
persistence in `server/ladder.mjs` (same SQLite file as guest profiles).

## Ranked
- **Find ranked match** in Online duels. Needs a free guest profile. Ranked and
  casual queues are separate. Casual pairs the first waiting player; ranked
  waits for a fair opponent (see *Matchmaking* below).
- Private rooms and rematches are never ranked, so friends can't farm rank.
- **Tiers:** Gloam → Dusk → Gravelight → Midnight → Deep Night (divisions
  III, II, I, 100 points each) → **Long Night** (top; points keep counting).
- **Win** +25. +10 streak bonus from the third win in a row (below Midnight).
  +5 for beating a higher-ranked opponent.
- **Loss** Gloam 0, Dusk −10, Gravelight −15, Midnight/Deep Night −20, Long Night −25.
  Falling below 0 drops a division (to 75), but never below the tier you are in.
- **Seasons** are calendar months (UTC). A new season starts at the bottom of
  the tier below where you finished. A public top-20 shows the season leaders.

## Skill estimate (Glicko-2)
Separate from the visible rank, every finished duel between two guest
profiles (casual or ranked) updates a hidden Glicko-2 rating in
`server/rating.mjs`, shown as `skill` on the profile stats. It never changes
tiers, points or rewards. The ranked queue also uses it
to keep pairings fair (below).

## Matchmaking (ranked)
Rules live in MatchRooms (server/matches.mjs); waiting tickets retry on
every status poll (the client polls every 1.5 s).
- **Rank band:** an opponent within one tier (3 divisions) pairs at once. The
  band widens by another tier for every 10 s the longer-waiting player has
  been in the queue.
- **Skill gate:** when both players have a settled skill estimate (Glicko-2,
  not provisional), their gap must be within 200 + 20 per second waited.
  New or provisional players are matched on rank alone.
- **Patience:** after 30 s in the queue anyone is accepted, so a quiet queue
  still finds a match.
- **Choice:** among acceptable opponents, closest rank, then closest skill,
  then whoever has waited longest. The longer-waiting player hosts.
- Casual queue: first waiting player, no bands.

## Daily (resets 00:00 UTC)
- **Daily wins** (any online duel between profiles): 1st win +100 XP, 3rd
  +150, 5th +250.
- **Three daily quests** per player, e.g. "Summon 12 monsters", "Destroy 8
  enemy monsters", "Win a duel as Umbral". One free swap a day. Progress
  comes from the duel's public event stream. "Ascend" quests count only real
  ascensions: a Mirror Twin or Understudy taking or shedding a copied form
  emits an evolve event marked `copy: true`, which does not count.
- **Match XP:** win 30, otherwise 10.

## Practice against the AI
POST /api/practice {domain, deck?, profileToken?, level: easy|normal|hard,
opponent?} opens a room where the server plays seat 1 with ai.js. The human
holds seat 0, moves first and keeps the normal turn clock; the AI answers at
once. Because the server decides the result, a **Normal or Hard** practice
duel counts like a casual duel: daily wins, quest progress and match XP.
**Easy** counts for nothing, and neither does a practice duel that ends by
surrender or timeout forfeit, so surrender-and-rematch loops earn no XP or
quest progress; only a duel decided in combat counts. Practice never moves rank
or the hidden skill rating, stays out of the online match history and
per-god splits, and its rematch starts at once. Every AI move is logged as an
`ai` replay step with its level and seed (docs/REPLAYS.md), so practice duels
replay exactly through GET /api/rooms/:id/replay.

## Levels
XP builds a Nightcaller level (300 XP, then +50 per level). Levels 2, 3, 5,
7, 10, 15 and 20 unlock cosmetic titles, card backs and a board sigil (names
only for now; Sol can design the visuals).

## Not yet built
- Browser practice (index.html) still doesn't count, because its results
  can't be trusted.
- Packs, crafting or any spendable reward: Kyle's economy decision
  (ROADMAP "Draft economics"). The Midnight/Cardano thread reads finished
  ranked results through `NightLadder.rankedResults()` for its token
  prototype; nothing here pays out.
- Accounts beyond anonymous guest profiles.
