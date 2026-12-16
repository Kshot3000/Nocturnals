# Exact replays of online duels

Every online duel (private room, casual or ranked queue, rematch) can be
rebuilt move for move. This is the base for a replay viewer, spectating,
sharing and tournament checks (gap 5 in GU-GAP-ANALYSIS.md).

## How it works
- When a duel starts, the server picks a fresh secret 128-bit seed. All of
  the duel's randomness (shuffles, draws, random effects) comes from a
  SHA-256 counter-mode stream over that seed (server/replay.mjs), instead of
  independent random calls.
- The server logs every accepted action with its seat: start, mulligan,
  play, attack, rite, choose, relic, offer, shard, end, plus surrender and
  turn-clock timeouts (opening hand auto-start, turn pass, forfeit).
- replayDuel(cards, {seed, seats, log}) rebuilds the duel and checks that
  every logged action is still legal. It takes an optional per-step
  callback so a viewer can show each intermediate state.

## Getting a replay
GET /api/rooms/:id/replay with either seat's Bearer token returns
{matchId, seed, seats:[{domain, deck}], log, winner, reason, ranked}.
- 409 until the duel ends. The seed would reveal both deck orders and every
  future draw, so it is never in the live state.
- During a rematch, the previous finished duel's replay is served.
- Replays live in memory with the room (1 hour idle TTL), and are also
  saved with the guest-profile match record when at least one seat has a
  guest profile.

## Saved replays (match history)
GET /api/replays/:matchId with a guest profile Bearer token returns the same
record after the room is gone. matchId is the id on each match in
GET /api/profile's recent list.
- Only a guest who played in that match can read it (404 otherwise, the
  same answer as for an unknown match, so ids can't be probed).
- Duels between two anonymous players aren't saved (no profile to own them).
- The server keeps the newest 20,000 saved replays (GuestProfiles option
  replayLimit) and drops the oldest.
- Public share links and a "Watch" button in the client are still to do.
- A saved record carries no card-data or engine version yet, so it rebuilds
  against the current cards and engine: a later balance or rules change can
  make an old replay diverge. Version the record before promising long-lived
  share links.
- A finished replay shows both deck lists and the hidden hands. That's
  normal for TCG replays, but it's worth knowing before sharing links.

## Tests
tests/replay.test.js drives random duels through the server's public
actions, including timeouts, mulligans, pending choices, surrenders and
rematches, and checks that the rebuilt state equals the live state exactly.
It also covers a tampered log and the HTTP route.
