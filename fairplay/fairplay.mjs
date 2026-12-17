// Provably fair duels: commitments, seeded shuffle and replayable transcripts.
// Pure JavaScript (no Node or browser APIs) so the same file can verify a
// match on the server, in a browser, or in a CLI. Nothing here touches keys,
// wallets or funds, and it does not change any game rule: it only replaces
// *where the engine's random numbers come from* and records what happened.
import {game,starter} from '../engine.js';

export const FAIRPLAY_VERSION = 1;

// ---------- SHA-256 (FIPS 180-4), synchronous, UTF-8 or byte input ----------
const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const utf8 = s => new TextEncoder().encode(s);
export function sha256(input){
 const msg = typeof input === 'string' ? utf8(input) : input;
 const len = msg.length, total = ((len + 9 + 63) >> 6) << 6, buf = new Uint8Array(total);
 buf.set(msg); buf[len] = 0x80;
 const view = new DataView(buf.buffer), bits = len * 8;
 view.setUint32(total - 8, Math.floor(bits / 2 ** 32)); view.setUint32(total - 4, bits >>> 0);
 const h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]), w = new Uint32Array(64);
 const rotr = (x, n) => (x >>> n) | (x << (32 - n));
 for (let o = 0; o < total; o += 64) {
  for (let i = 0; i < 16; i++) w[i] = view.getUint32(o + i * 4);
  for (let i = 16; i < 64; i++) {
   const s0 = rotr(w[i-15],7) ^ rotr(w[i-15],18) ^ (w[i-15] >>> 3), s1 = rotr(w[i-2],17) ^ rotr(w[i-2],19) ^ (w[i-2] >>> 10);
   w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
  }
  let [a,b,c,d,e,f,g,hh] = h;
  for (let i = 0; i < 64; i++) {
   const t1 = (hh + (rotr(e,6) ^ rotr(e,11) ^ rotr(e,25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
   const t2 = ((rotr(a,2) ^ rotr(a,13) ^ rotr(a,22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
   hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
  }
  h[0]=(h[0]+a)>>>0;h[1]=(h[1]+b)>>>0;h[2]=(h[2]+c)>>>0;h[3]=(h[3]+d)>>>0;h[4]=(h[4]+e)>>>0;h[5]=(h[5]+f)>>>0;h[6]=(h[6]+g)>>>0;h[7]=(h[7]+hh)>>>0;
 }
 return Array.from(h, x => x.toString(16).padStart(8, '0')).join('');
}

// ---------- Canonical encoding and commitments ----------
const HEX64 = /^[0-9a-f]{64}$/;
export const isHex64 = x => typeof x === 'string' && HEX64.test(x);
// Stable JSON: object keys sorted, so the same value always hashes the same.
export function canonical(value){
 if (value === null || typeof value !== 'object') return JSON.stringify(value);
 if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
 return '{' + Object.keys(value).filter(k => value[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}
// Domain-separated tags stop a value committed for one purpose being replayed as another.
export const tagged = (tag, value) => sha256('nocturnals/' + tag + '/v' + FAIRPLAY_VERSION + '|' + canonical(value));
export const commitSeed = seed => { if (!isHex64(seed)) throw Error('Seed must be 32 bytes of hex'); return tagged('seed', seed); };
// The commitment is over the multiset of cards (sorted), so it does not leak
// or depend on the order the player listed them in.
export function commitDeck(domain, ids, salt){
 if (!isHex64(salt)) throw Error('Deck salt must be 32 bytes of hex');
 return tagged('deck', {domain, cards: [...ids].sort(), salt});
}
// Sorted before shuffling: otherwise whoever lists the deck could pick an
// input order that, combined with a known seed, yields any draw order.
export const canonicalDeck = ids => [...ids].sort();
export function deckIds(cards, domain, ids){ return canonicalDeck(ids ?? starter(cards, domain).map(c => c.id)); }

// Final match seed mixes every party's entropy. The match id is deliberately
// left out: the server picks it late, so including it would let the server
// grind ids for a favourable shuffle. Seeds are single-use instead. An
// optional public beacon (e.g. a future block hash) can be mixed in by a
// chain anchor; see docs/MIDNIGHT-CARDANO.md.
export function matchSeed({serverSeeds, clientSeeds = [], beacon = null}){
 return tagged('match-seed', {serverSeeds, clientSeeds, beacon});
}

// Counter-mode SHA-256 stream -> floats in [0,1) with 2^-24 resolution,
// matching the resolution the match server already used.
export function seededRandom(seedHex){
 let counter = 0, block = '', offset = 64;
 return function random(){
  if (offset + 6 > 64) { block = sha256(seedHex + ':' + counter++); offset = 0; }
  const n = parseInt(block.slice(offset, offset + 6), 16); offset += 6;
  return n / 2 ** 24;
 };
}

// ---------- Transcript ----------
// Every accepted action, in order. Each entry is hash-chained to the last so
// a published head hash pins the entire history.
const ACTION_FIELDS = ['hand','choice','slot','target','mulligan','forfeit'];
export function actionEntry(seat, type, body = {}){
 const entry = {seat, type};
 for (const k of ACTION_FIELDS) if (body[k] !== undefined) entry[k] = Array.isArray(body[k]) ? [...body[k]] : body[k];
 return entry;
}
export const chainHead = (prev, entry) => tagged('action', {prev, entry});
export const GENESIS = '0'.repeat(64);
// Hash of the full engine state. Two replays that agree on this agree on everything.
export const stateHash = s => tagged('state', JSON.parse(JSON.stringify({...s, log: undefined})));

// Maps a transcript entry back onto the engine. Methods that a given engine
// build does not have (e.g. 'choose' before pending choices land) fail closed.
function apply(duel, entry){
 const d = duel, s = d.s;
 switch (entry.type) {
  case 'start': return d.start(entry.mulligan ?? []);
  case 'mulligan': return typeof d.mulligan === 'function' && d.mulligan(entry.mulligan ?? []);
  case 'play': return d.play(entry.hand, entry.choice);
  case 'attack': return d.attack(entry.slot, entry.target);
  case 'rite': return d.rite(entry.choice);
  case 'choose': return typeof d.choose === 'function' && d.choose(entry.choice);
  case 'relic': return typeof d.useRelic === 'function' && d.useRelic(entry.choice);
  case 'offer': return d.offer(entry.slot);
  case 'shard': return d.shard();
  case 'end': return d.end();
  case 'surrender': s.winner = 1 - entry.seat; s.phase = 'finished'; return true;
  case 'timeout':
   if (s.phase === 'mulligan') return d.start([]);
   if (entry.forfeit) { s.phase = 'finished'; s.winner = 1 - entry.seat; return true; }
   if (typeof d.settle === 'function') d.settle();
   return d.end();
  default: return false;
 }
}

// The public part of a match, available from the first turn.
// guarantee: 'mutual' when both players added entropy after seeing a server
// commitment, 'partial' when one did, 'server' when only the server did
// (then the record proves consistency, not an unbiased shuffle).
export function openingRecord({matchId, seats, serverSeedCommitments, clientSeeds, guarantee}){
 return {version: FAIRPLAY_VERSION, matchId, guarantee, seats: seats.map(s => ({domain: s.domain, deckCommitment: s.deckCommitment})), serverSeedCommitments: [...serverSeedCommitments], clientSeeds: [...clientSeeds]};
}

// Re-run a finished match from its transcript and secrets. Returns the
// verdict plus the replayed result; never throws on a bad transcript.
export function verifyMatch(cards, transcript, reveal){
 const fail = reason => ({ok: false, reason});
 try {
  const {opening, actions, head, result} = transcript;
  if (!opening || opening.version !== FAIRPLAY_VERSION) return fail('Unsupported transcript version');
  if (!Array.isArray(reveal?.serverSeeds) || reveal.serverSeeds.length !== opening.serverSeedCommitments.length) return fail('Missing server seeds');
  for (const [i, seed] of reveal.serverSeeds.entries()) if (commitSeed(seed) !== opening.serverSeedCommitments[i]) return fail('Server seed does not match its commitment');
  if (!Array.isArray(reveal.decks) || reveal.decks.length !== 2) return fail('Missing deck reveals');
  const decks = opening.seats.map((seat, i) => {
   const {ids, salt} = reveal.decks[i];
   if (commitDeck(seat.domain, ids, salt) !== seat.deckCommitment) throw Error('Deck ' + i + ' does not match its commitment');
   return canonicalDeck(ids);
  });
  const seed = matchSeed({serverSeeds: reveal.serverSeeds, clientSeeds: opening.clientSeeds, beacon: reveal.beacon ?? null});
  // Decks enter the engine sorted, so the committed multiset alone fixes the
  // starting order and every later ordering comes from the seeded stream.
  const duel = game(cards, opening.seats[0].domain, seededRandom(seed), decks[0], opening.seats[1].domain, decks[1]);
  let h = GENESIS;
  for (const entry of actions) {
   if (duel.s.phase === 'finished') return fail('Actions after the match ended');
   if (!apply(duel, entry)) return fail('Illegal action in transcript: ' + entry.type);
   h = chainHead(h, entry);
  }
  if (h !== head) return fail('Action chain does not match the recorded head');
  const replay = {winner: duel.s.winner, stateHash: stateHash(duel.s)};
  if (result && (result.winner !== replay.winner || result.stateHash !== replay.stateHash)) return fail('Replayed result differs from recorded result');
  return {ok: true, seed, ...replay};
 } catch (e) { return fail(e.message); }
}

// What a chain anchor needs: small, public, and enough to bind the match.
export function matchReceipt(transcript){
 const {opening, head, result} = transcript;
 const receipt = {version: FAIRPLAY_VERSION, matchId: opening.matchId, openingHash: tagged('opening', opening), head, winner: result?.winner ?? null, reason: result?.reason ?? null, stateHash: result?.stateHash ?? null};
 return {...receipt, receiptHash: tagged('receipt', receipt)};
}
