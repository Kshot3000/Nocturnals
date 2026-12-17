// Feature-flagged "provably fair" rooms (NOCTURNALS_FAIR_PLAY=1). Same rules,
// same API; additionally every match gets committed seeds and decks, a
// hash-chained action transcript, and a receipt that can be anchored.
// Off by default. No wallets, keys or funds are involved.
import {randomBytes} from 'node:crypto';
import {game} from '../engine.js';
import {MatchRooms} from './matches.mjs';
import {tagged,commitSeed,commitDeck,deckIds,matchSeed,seededRandom,openingRecord,actionEntry,chainHead,GENESIS,stateHash,matchReceipt,isHex64} from '../fairplay/fairplay.mjs';

const hex32 = () => randomBytes(32).toString('hex');
const fail = (message, status = 400) => { throw Object.assign(new Error(message), {status}); };
const ROOM_ONLY = new Set(['requestRematch','acceptRematch','dismissRematch']);

export class FairMatchRooms extends MatchRooms{
 constructor(cards, {anchor = null, ticketMs = 600000, ...options} = {}){
  super(cards, options);
  this.anchor = anchor; this.tickets = new Map(); this.ticketMs = ticketMs; this.pendingFair = null;
 }
 // Step 1 of the protocol: the server commits to its seed *before* the player
 // chooses theirs. The player sends {fairTicket, clientSeed} with create/join.
 issueTicket(){
  this.sweepTickets();
  if (this.tickets.size >= this.limit * 4) fail('Too many open tickets', 503);
  const ticket = hex32(), serverSeed = hex32();
  this.tickets.set(ticket, {serverSeed, expires: this.now() + this.ticketMs});
  return {ticket, serverSeedCommitment: commitSeed(serverSeed), expires: this.now() + this.ticketMs};
 }
 sweepTickets(){ for (const [k, v] of this.tickets) if (this.now() > v.expires) this.tickets.delete(k); }
 // Validate optional fair-play inputs and stash them for seat(), which the
 // base class calls synchronously from create/join.
 withFair(opts = {}, fn){
  const {fairTicket, clientSeed, deckSalt} = opts;
  for (const [name, v] of [['fairTicket', fairTicket], ['clientSeed', clientSeed], ['deckSalt', deckSalt]]) if (v !== undefined && !isHex64(v)) fail('Invalid ' + name);
  if ((fairTicket === undefined) !== (clientSeed === undefined)) fail('fairTicket and clientSeed go together');
  let serverSeed = null;
  if (fairTicket !== undefined) {
   this.sweepTickets();
   const t = this.tickets.get(fairTicket); if (!t) fail('Fair-play ticket expired', 410);
   serverSeed = t.serverSeed;
  }
  this.pendingFair = {serverSeed, clientSeed: clientSeed ?? null, deckSalt: deckSalt ?? null};
  try { const out = fn(); if (fairTicket !== undefined) this.tickets.delete(fairTicket); return out; } finally { this.pendingFair = null; }
 }
 // The hash-chained transcript records player actions only; server AI moves
 // would be missing from it, so practice stays on the plain match server.
 practice(){ fail('Practice is not available on fair-play servers', 409); }
 create(opts = {}){ return this.withFair(opts, () => super.create(opts)); }
 join(id, opts = {}){ return this.withFair(opts, () => super.join(id, opts)); }
 seat(...args){
  const seat = super.seat(...args), p = this.pendingFair;
  seat.fair = {serverSeed: p?.serverSeed ?? null, clientSeed: p?.clientSeed ?? null, deckSalt: p?.deckSalt ?? hex32()};
  return seat;
 }
 newDuel(r, seats, matchId){
  const decks = seats.map(s => ({ids: deckIds(this.cards, s.domain, s.deck), salt: s.fair.deckSalt}));
  // A ticketed seed with its client seed is single-use. Rematches and seats
  // without a ticket get a fresh server seed and no client entropy.
  const contributed = seats.map(s => !!(s.fair.serverSeed && s.fair.clientSeed));
  const serverSeeds = seats.map((s, i) => contributed[i] ? s.fair.serverSeed : hex32());
  const clientSeeds = seats.map((s, i) => contributed[i] ? s.fair.clientSeed : null);
  for (const s of seats) { s.fair.serverSeed = null; s.fair.clientSeed = null; }
  const seed = matchSeed({serverSeeds, clientSeeds});
  const duel = game(this.cards, seats[0].domain, seededRandom(seed), decks[0].ids, seats[1].domain, decks[1].ids);
  const n = contributed.filter(Boolean).length;
  const opening = openingRecord({matchId, guarantee: n === 2 ? 'mutual' : n ? 'partial' : 'server',
   seats: seats.map((s, i) => ({domain: s.domain, deckCommitment: commitDeck(s.domain, decks[i].ids, decks[i].salt)})),
   serverSeedCommitments: serverSeeds.map(commitSeed), clientSeeds});
  if (r.fair) (r.fairHistory ??= []).push(r.fair), r.fairHistory.splice(0, r.fairHistory.length - 10);
  r.fair = {opening, actions: [], head: GENESIS, result: null, receipt: null, anchor: null, anchorError: null, secrets: {serverSeeds, decks}};
  if (this.anchor) { try { r.fair.anchor = {opened: this.anchor.open(matchId, tagged('opening', opening)), closed: null}; } catch (e) { r.fair.anchorError = e.message; } }
  // Fair-play seeds use their own stream, so the plain replay log is off here;
  // the hash-chained transcript is the record for these rooms.
  return {duel, seed: null};
 }
 log(r, seat, type, body){
  const entry = actionEntry(seat, type, body);
  r.fair.actions.push(entry); r.fair.head = chainHead(r.fair.head, entry);
  this.finalize(r);
 }
 finalize(r){
  const f = r.fair, s = r.duel.s;
  if (s.phase !== 'finished' || f.result) return;
  f.result = {winner: s.winner, reason: r.resultReason ?? 'combat', stateHash: stateHash(s)};
  f.receipt = matchReceipt(f);
  if (this.anchor && f.anchor) { try { f.anchor.closed = this.anchor.submit(f.receipt); } catch (e) { f.anchorError = e.message; } }
 }
 act(id, t, body = {}){
  const r = this.rooms.get(id), duel = r?.duel, revision = r?.revision;
  const out = super.act(id, t, body);
  if (r?.fair && duel && r.duel === duel && r.revision !== revision && !ROOM_ONLY.has(body.type)) { this.log(r, out.seat, body.type, body); return this.state(id, t); }
  return out;
 }
 expireTurn(r){
  const duel = r.duel, revision = r.revision, s = duel?.s, seat = s?.active, phase = s?.phase;
  super.expireTurn(r);
  if (r.fair && duel && r.duel === duel && r.revision !== revision) this.log(r, seat, 'timeout', {forfeit: phase === 'duel' && r.missed[seat] >= 2});
 }
 state(id, t){
  const view = super.state(id, t), r = this.rooms.get(id);
  if (r?.fair) view.fair = {opening: structuredClone(r.fair.opening), head: r.fair.head, actions: r.fair.actions.length, receipt: r.fair.receipt && {...r.fair.receipt}, anchor: structuredClone(r.fair.anchor)};
  return view;
 }
 // Full transcript for either seat. Secrets (server seeds and both decklists)
 // are only released once the match is over; see the design doc for why
 // decklists are revealed post-match in this phase.
 transcript(id, t){
  const {r} = this.auth(id, t);
  if (!r.fair) fail('No fair-play record for this room', 404);
  const f = r.fair, done = !!f.result;
  return structuredClone({opening: f.opening, actions: f.actions, head: f.head, result: f.result, receipt: f.receipt, anchor: f.anchor, reveal: done ? f.secrets : null});
 }
}
