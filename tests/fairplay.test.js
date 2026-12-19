import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,randomBytes} from 'node:crypto';
import {starter} from '../engine.js';
import {sha256,commitDeck,commitSeed,seededRandom,verifyMatch,matchReceipt} from '../fairplay/fairplay.mjs';
import {MockAnchor,createAnchor} from '../fairplay/anchor.mjs';
import {FairMatchRooms} from '../server/fair-matches.mjs';
import {MatchRooms} from '../server/matches.mjs';
import {createMatchServer} from '../server/multiplayer.mjs';

const cards = (await Promise.all(['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].map(async set => JSON.parse(await readFile(new URL('../data/' + set + '.json', import.meta.url)))))).flatMap(s => s.cards);
const hex = () => randomBytes(32).toString('hex');

// SHA-256 agrees with Node across block boundaries and multi-byte UTF-8.
for (const len of [0,1,55,56,63,64,65,119,120,1000]) {
 const bytes = randomBytes(len);
 assert.equal(sha256(new Uint8Array(bytes)), createHash('sha256').update(bytes).digest('hex'));
}
assert.equal(sha256('Mother Mulch ♰ ☽'), createHash('sha256').update('Mother Mulch ♰ ☽').digest('hex'));

// Deck commitments bind the card multiset, not the listing order; salts hide it.
const ids = starter(cards, 'Gravebloom').map(c => c.id), salt = hex();
assert.equal(commitDeck('Gravebloom', ids, salt), commitDeck('Gravebloom', [...ids].reverse(), salt));
assert.notEqual(commitDeck('Gravebloom', ids, salt), commitDeck('Gravebloom', ids, hex()));
assert.notEqual(commitDeck('Gravebloom', ids, salt), commitDeck('Gravebloom', ids.slice(1).concat(ids[0] === 'FN-048' ? 'FN-049' : 'FN-048'), salt));
assert.throws(() => commitSeed('nope'));

// Seeded stream is deterministic, in range, and seed-sensitive.
const a = seededRandom('a'.repeat(64)), b = seededRandom('a'.repeat(64)), c = seededRandom('b'.repeat(64));
const xs = Array.from({length: 500}, () => a());
assert.deepEqual(xs, Array.from({length: 500}, () => b()));
assert.ok(xs.every(x => x >= 0 && x < 1));
assert.notDeepEqual(xs.slice(0, 10), Array.from({length: 10}, () => c()));
console.log('Fair-play primitives (SHA-256, commitments, seeded stream) passed');

// Drive a room to the end with simple legal play, like the multiplayer test.
function playOut(rooms, room, tokens){
 let guard = 0;
 const view = seat => rooms.state(room, tokens[seat]);
 let v = view(0);
 if (v.phase === 'mulligan') rooms.act(room, tokens[0], {revision: v.revision, type: 'start', mulligan: [0]});
 while ((v = view(0)).phase === 'duel' && guard++ < 400) {
  const t = tokens[v.active]; let cur = rooms.state(room, t);
  const act = body => { cur = rooms.act(room, t, {revision: cur.revision, ...body}); };
  if (cur.actions.shard) act({type: 'shard'});
  for (let n = 0; n < 30 && cur.phase === 'duel'; n++) { const hand = cur.actions.plays.findIndex(o => o.length); if (hand < 0) break; act({type: 'play', hand, choice: 0}); }
  for (let slot = 0; slot < 5 && cur.phase === 'duel'; slot++) { const ts = cur.actions.attacks[slot]; if (ts.length) act({type: 'attack', slot, target: ts.includes(-1) ? -1 : ts[0]}); }
  if (cur.phase === 'duel') act({type: 'end'});
 }
 return view(0);
}

const domains = ['Gravebloom','Bloodmoon','Umbral','Abyssal','Stormhowl','Ironcrypt'];
const anchor = new MockAnchor();
const rooms = new FairMatchRooms(cards, {anchor});
let verified = 0;
for (let i = 0; i < 12; i++) {
 const t0 = rooms.issueTicket(), t1 = rooms.issueTicket();
 const host = rooms.create({domain: domains[i % 6], fairTicket: t0.ticket, clientSeed: hex()});
 const guest = rooms.join(host.room, {domain: domains[(i + 2) % 6], fairTicket: t1.ticket, clientSeed: hex(), deckSalt: hex()});
 const opening = rooms.state(host.room, host.token).fair.opening;
 assert.equal(opening.guarantee, 'mutual');
 assert.deepEqual(opening.serverSeedCommitments, [t0.serverSeedCommitment, t1.serverSeedCommitment]);
 assert.equal(rooms.transcript(host.room, guest.token).reveal, null, 'no secrets before the match ends');
 const final = playOut(rooms, host.room, [host.token, guest.token]);
 assert.equal(final.phase, 'finished');
 const t = rooms.transcript(host.room, guest.token);
 const verdict = verifyMatch(cards, t, t.reveal);
 assert.ok(verdict.ok, verdict.reason);
 assert.equal(verdict.winner, final.winner);
 assert.equal(verdict.stateHash, t.result.stateHash);
 assert.equal(matchReceipt(t).receiptHash, t.receipt.receiptHash);
 assert.ok(anchor.verify(t.receipt));
 assert.equal(t.anchor.closed.receiptHash, t.receipt.receiptHash);
 assert.equal(t.anchor.opened.openingHash, t.receipt.openingHash);
 assert.ok(t.anchor.opened.height < t.anchor.closed.height);
 verified++;
}
console.log('Replayed and verified ' + verified + ' fair-play matches end to end, all anchored in the mock ledger');

// Tickets are single-use and must come with a client seed.
const used = rooms.issueTicket();
rooms.create({domain: 'Umbral', fairTicket: used.ticket, clientSeed: hex()});
assert.throws(() => rooms.create({domain: 'Umbral', fairTicket: used.ticket, clientSeed: hex()}), /expired/);
assert.throws(() => rooms.create({domain: 'Umbral', fairTicket: rooms.issueTicket().ticket}), /go together/);
assert.throws(() => rooms.create({domain: 'Umbral', clientSeed: 'zz'}), /Invalid/);

// Tampering is caught.
{
 const h = rooms.create({domain: 'Bloodmoon'}), g = rooms.join(h.room, {domain: 'Stormhowl'});
 assert.equal(rooms.state(h.room, h.token).fair.opening.guarantee, 'server');
 playOut(rooms, h.room, [h.token, g.token]);
 const t = rooms.transcript(h.room, h.token);
 assert.ok(verifyMatch(cards, t, t.reveal).ok);
 const clone = x => structuredClone(x);
 const badSeed = clone(t.reveal); badSeed.serverSeeds[0] = hex();
 assert.match(verifyMatch(cards, t, badSeed).reason, /commitment/);
 const badDeck = clone(t.reveal); badDeck.decks[1].salt = hex();
 assert.match(verifyMatch(cards, t, badDeck).reason, /Deck 1/);
 const dropped = clone(t); dropped.actions.pop();
 assert.equal(verifyMatch(cards, dropped, t.reveal).ok, false);
 const reordered = clone(t); const k = reordered.actions.findIndex(e => e.type === 'end'); reordered.actions.splice(k, 1);
 assert.equal(verifyMatch(cards, reordered, t.reveal).ok, false);
 const wrongWinner = clone(t); wrongWinner.result.winner = 1 - t.result.winner;
 assert.match(verifyMatch(cards, wrongWinner, t.reveal).reason, /differs/);
 const forged = clone(t.receipt); forged.receiptHash = hex();
 assert.equal(anchor.verify(forged), false);
 assert.throws(() => anchor.submit(t.receipt), /already anchored/);
}
console.log('Tampered seeds, decks, action chains, results and receipts are rejected');

// Timeouts, forfeits, surrender and rematch all replay.
{
 let clock = 0; const now = () => clock;
 const r2 = new FairMatchRooms(cards, {now, turnMs: 1000, mulliganMs: 1000});
 const h = r2.create({domain: 'Abyssal'}), g = r2.join(h.room, {domain: 'Ironcrypt'});
 clock += 1001; r2.sweep();
 assert.equal(r2.state(h.room, h.token).phase, 'duel');
 clock += 1001; r2.sweep(); clock += 1001; r2.sweep(); clock += 1001; r2.sweep();
 const v = r2.state(h.room, h.token);
 assert.equal(v.phase, 'finished');
 const t = r2.transcript(h.room, h.token);
 assert.ok(t.actions.some(e => e.type === 'timeout' && e.forfeit));
 const verdict = verifyMatch(cards, t, t.reveal);
 assert.ok(verdict.ok, verdict.reason); assert.equal(verdict.winner, v.winner);
 r2.act(h.room, h.token, {revision: v.revision, type: 'requestRematch'});
 const v2 = r2.state(h.room, g.token);
 r2.act(h.room, g.token, {revision: v2.revision, type: 'acceptRematch'});
 const v3 = r2.state(h.room, g.token);
 assert.notEqual(v3.fair.opening.matchId, t.opening.matchId);
 r2.act(h.room, g.token, {revision: v3.revision, type: 'surrender'});
 const t2 = r2.transcript(h.room, h.token);
 assert.deepEqual(t2.actions.at(-1), {seat: v3.seat, type: 'surrender'});
 assert.ok(verifyMatch(cards, t2, t2.reveal).ok);
}
console.log('Timeouts, forfeits, rematches and surrender replay correctly');

// HTTP: flag off keeps today's server unchanged; flag on exposes tickets and transcripts.
assert.ok(createAnchor('off') === null);
assert.throws(() => createAnchor('midnight-preprod'), /not wired/);
assert.throws(() => createAnchor('midnight-preview'), /not wired/);
assert.throws(() => createAnchor('cardano-preprod'), /Midnight-only|retired/i);
assert.throws(() => createAnchor('mainnet'), /Unknown/);
for (const fair of [false, true]) {
 const server = createMatchServer({rooms: fair ? new FairMatchRooms(cards, {anchor: new MockAnchor()}) : new MatchRooms(cards)});
 await new Promise(r => server.listen(0, '127.0.0.1', r));
 const base = 'http://127.0.0.1:' + server.address().port;
 const post = (path, body, token) => fetch(base + path, {method: 'POST', headers: {'content-type': 'application/json', ...(token ? {authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body)});
 try {
  const ticket = await post('/api/fair/ticket', {});
  assert.equal(ticket.status, fair ? 201 : 404);
  if (fair) {
   const tk = await ticket.json();
   const host = await (await post('/api/rooms', {domain: 'Umbral', fairTicket: tk.ticket, clientSeed: hex()})).json();
   const guest = await (await post('/api/rooms/' + host.room + '/join', {domain: 'Gravebloom'})).json();
   const view = await (await fetch(base + '/api/rooms/' + host.room + '/state', {headers: {authorization: 'Bearer ' + host.token}})).json();
   assert.equal(view.fair.opening.guarantee, 'partial');
   await post('/api/rooms/' + host.room + '/action', {revision: view.revision, type: 'surrender'}, host.token);
   const t = await (await fetch(base + '/api/rooms/' + host.room + '/transcript', {headers: {authorization: 'Bearer ' + guest.token}})).json();
   assert.ok(verifyMatch(cards, t, t.reveal).ok);
   assert.equal((await fetch(base + '/api/rooms/' + host.room + '/transcript')).status, 401);
  }
 } finally { await new Promise(r => server.close(r)); }
}
console.log('Fair-play HTTP endpoints are off by default and verifiable when enabled');
