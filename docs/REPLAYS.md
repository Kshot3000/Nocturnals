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
  A timeout is logged against the seat the duel was waiting on: the
  opponent while its off-turn choice (such as the answer to The Rent Is
  Due) is open, otherwise the active player. Replays check that seat.
- Practice rooms (server AI in seat 1) log each AI move as {type:'ai',
  seat:1, level, seed}: the AI's answer to an open choice, or the rest of its
  turn played by ai.js with that seed. ai.js is part of the rules
  fingerprint, since a change to it changes what those steps do.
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
- The client's match history (online.html) has a "Watch replay" link for
  each saved match; it opens replay.html#match=<matchId>, which reads the
  timeline below with the guest profile stored on that device.
- Every record (live and saved) carries a version: {format, rules}. rules is
  a 16-hex SHA-256 fingerprint of the rules code (engine.js, effects.js, and
  server/replay.mjs itself) and
  the card data the server loaded. replayCompatibility(cards, record) in
  server/replay.mjs says whether a rebuild here is exact ('current'), from
  before versions ('unversioned'), against changed cards or rules
  ('rules-changed', it may diverge), or from a newer server ('newer-format').
  A viewer or share link should check it before trusting a rebuild. Keeping
  old replays watchable after a balance change would need the old card data
  and engine kept by fingerprint; that is not built.
- A finished replay shows both deck lists and the hidden hands. That's
  normal for TCG replays, but it's worth knowing before sharing links.

## Share links
A player can share a saved replay with anyone, no profile needed.
- POST /api/replays/:matchId/share (guest Bearer token, players only, 404
  for anyone else) returns 201 {token, path}. path is
  /api/shared-replays/:token, which anyone can GET for the saved record.
- The server stores only a hash of the token. Sharing again gives you a new
  link and the old one stops working. Each player's link is separate.
- DELETE /api/replays/:matchId/share revokes your link ({revoked: true}, or
  false if you had none).
- Links stop working when the replay store drops the record (replayLimit).
- GET /api/shared-replays/:token/timeline returns the same viewer timeline
  the players get (409 if it can't be built), so a shared link can be
  watched without running the engine in the browser.
- Each match in GET /api/profile's recent list carries saved (its replay is
  still stored, so Watch can work) and shared (you have a live link for it).
- A shared record shows both deck lists and the hidden hands, like the saved
  one. It carries no profile ids.

## Replay timeline (for a viewer)
GET /api/replays/:matchId/timeline, with the same guest-profile Bearer token
and the same players-only rule as the saved replay, returns the duel as
frames a viewer can step through without running the engine in the browser
(server/replay-timeline.mjs, replayTimeline(cards, record)).
- frames[0] is the duel before any action; frames[i] follows log step i-1
  and holds that step, the public events it caused (damage, heals, deaths,
  turns, the result; each event appears in exactly one frame), and a board
  snapshot: phase, active seat, round, and per player god HP, Moonlight,
  hand, deck and discard sizes, relics, and the units on the board (each
  with the id the events reference and its effective attack, auras
  included, as the live board showed it).
- Hands and decks are counts only in frames. The full record with both deck
  lists stays at GET /api/replays/:matchId.
- compatibility is the replayCompatibility verdict. A record from a newer
  server is refused (409). An unversioned or rules-changed record is rebuilt
  anyway; if a step no longer applies, or the rebuilt winner differs, the
  timeline stops there and diverged says at which step and why.
- Logs over 5,000 steps are refused.

## Replay viewer (client)
replay.html is a read-only step-through viewer for these timelines.
- replay.html#match=<matchId> loads a saved replay with the local guest
  profile token; replay.html#shared=<token> loads a share link with no
  profile. The match history's "Share replay" button mints a link and copies
  that address (a new link replaces your previous one for the match).
- The page fetches the timeline once, then steps through it: first,
  previous, play/pause, next, last, a step counter, and the left/right
  arrow keys. Each step shows the round and moon phase, the seat to act,
  both public boards, Moonlight, hand/deck/discard counts, relics, the
  step's action as a sentence, its public events, and the result.
- 404 (not your match, or a revoked or replaced link), 409 (made by a newer
  server) and a missing profile each get their own message. Rules-changed,
  unversioned and diverged timelines show a notice.
- replay-view.js holds all of that as a DOM-free model; replay.js only
  draws it with existing style.css classes. Hash values must match the
  server's formats (32 lowercase hex for match ids and share tokens) before
  anything is fetched.
- tests/replay-view.test.js feeds every frame of real server duels through
  the model and checks it against the frames, that it never carries a hand
  or deck card, the seed or a token, the hash parsing, and the pages and
  saved/shared flow over HTTP.

## Live spectating
A seated player opens a watch link for a live room; anyone holding it can
follow the duel without a profile (server/matches.mjs).
- POST /api/rooms/:id/watch with a seat's Bearer token returns
  {watch, path}. There is one link per room: either player gets the same
  one, and it carries over to rematches in the same room.
  DELETE /api/rooms/:id/watch (either seat) revokes it; opening again mints
  a new one. Others get 401.
- GET /api/watch/:watch returns the spectator view: the public part of the
  seat view (phase, active seat, round, moon phase, both players' public
  boards, hand/deck/discard counts, the open choice's public summary, clock,
  notice, the last 60 public events) plus series wins and whether a rematch
  is offered. It never carries a hand, peek or seen cards, choices, actions,
  ladder data, a seat token, the room code or the seed. Unknown or revoked
  links return 404.
- The seat view has watched:true while a link is open, so players know.
  Opening or closing a link doesn't bump the room revision, so it never
  makes a pending action stale.
- Watching never keeps a room alive: the link dies when the room expires.
- tests/spectate.test.js checks the spectator view against both seat views
  on every step of 12 random duels (with clock timeouts and rematches).
- Client: in a room, online.html has "Share watch link" (POSTs the watch
  route and copies watch.html#watch=<token> to the clipboard) and "Stop
  sharing" (DELETE), and shows "Spectators can watch" while a link is open.
  watch.html + watch.js is the read-only viewer: it polls
  GET ./api/watch/:token about every 2 s (backing off on errors and 429s) and
  says the link was revoked or the room ended on a 404. watch-view.js is the
  pure, DOM-free part: it turns the spectator view into a render model and
  parses the #watch= hash; it only copies what the view already has.
- tests/watch-view.test.js feeds every spectator view of 12 random duels
  through watch-view.js, checks the model against the view, checks it never
  holds a hidden card, seat token, room code, watch token or seed, and checks
  hash parsing, the served pages and share/revoke over HTTP.

## Tests
tests/replay.test.js drives random duels through the server's public
actions, including timeouts, mulligans, pending choices, surrenders and
rematches, and checks that the rebuilt state equals the live state exactly.
It also covers a tampered log and the HTTP route.

tests/replay-shares.test.js covers share links: opening without a profile,
hashed storage, re-minting, per-player links, revoking, strangers, links
dying with dropped replays, and the HTTP routes.
