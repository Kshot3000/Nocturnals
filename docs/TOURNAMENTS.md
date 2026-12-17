# Tournaments

Single-elimination tournaments with provable deck commitments (ROADMAP
Phase 4). Server side only for now: `server/tournaments.mjs`. The lobby screen
for them is not built yet (Sol's area); everything a client needs is in the API
below.

## How a tournament runs

1. Anyone creates one with a name and a bracket size of 4, 8 or 16.
2. Players sign up with a free guest profile and a legal 30-slot deck. The deck
   is **locked at sign-up**. One entry per profile. Players may leave until the
   bracket is full.
3. When the last seat fills, the server seeds the bracket at random and opens
   round one. Each pairing is an ordinary match room: the normal turn clock,
   timeouts and forfeits, replays, profile record and daily wins and quests all
   apply. Tournament duels are casual (never ranked) and have no rematch.
4. Winners meet in the next round until one champion is left. A draw is played
   again in the same room with the seats swapped.
5. The server runs the turn clock of every tournament room itself, so an
   abandoned duel ends by timeouts instead of stalling the bracket.

## Deck commitments

At sign-up the server picks a random salt and publishes
`sha256(JSON.stringify({domain, deck, salt}))` for each entrant. During the
event only the patron domain and this commitment are public. When the final
ends, every deck and salt is revealed, so anyone can recompute the commitments
(`deckCommitment` in `server/tournaments.mjs`) and see that nobody changed decks
mid-event. Players cannot swap decks anyway, because the server builds every
tournament room from the deck stored at sign-up; the commitment lets players
check that for themselves. Anchoring commitments on Midnight is a later step.

## API

| Method and path | What it does |
|---|---|
| `GET /api/tournaments` | Open tournaments (still signing up) |
| `POST /api/tournaments` `{name, size}` | Create one (4, 8 or 16) |
| `POST /api/tournaments/:id/join` `{domain, deck, profileToken}` | Sign up; returns `{entry, commitment}`. Keep `entry` secret |
| `POST /api/tournaments/:id/leave` (Bearer entry) | Leave before it starts |
| `GET /api/tournaments/:id` | Public bracket: entrants by number and patron, commitments, rounds, champion; decks and salts once finished |
| `GET /api/tournaments/:id` (Bearer entry) | Same, plus `you`: your number, whether you are out, and your live match `{room, seat, token}` to use with the normal room API |

Your match `token` stays the same for the whole match. After a draw is
replayed the seats swap, so `seat` can change while `token` does not; always
read `seat` from the latest view.

The public view never shows profile ids, entry tokens or seat tokens.

## Restarts

Brackets are saved in the profiles database (table `tournaments`), so a server
restart keeps every tournament: open sign-ups, decided matches, who is out, the
champion and every commitment. Duels themselves live in server memory like
every room, so a match that was still being played when the server stopped is
**replayed from the start** in a new room with the same locked decks. Entrants
find it with their unchanged entry token (`GET /api/tournaments/:id`); the old
seat token stops working. Finished tournaments are kept until they expire (6
hours after the final), then deleted from the database too.

Only a hash of each entry token is stored, and entrants are stored by profile
id. Guest credentials are used once at sign-up and never kept: the server seats
tournament players by the profile id it checked then.
Creating and joining use the same rate-limit bucket as creating rooms.
