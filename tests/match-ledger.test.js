import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {starter} from '../engine.js';
import {tagged, matchReceipt, verifyMatch} from '../fairplay/fairplay.mjs';
import {ANCHOR_MODES, createAnchor, matchKey} from '../fairplay/anchor.mjs';
import {operatorCommitment, MatchLedgerSimulator, anchorAdapter, verifyTranscript} from '../fairplay/match-ledger-sim.mjs';
import {FairMatchRooms} from '../server/fair-matches.mjs';

const hex = () => randomBytes(32).toString('hex');
const cards = (await Promise.all(['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].map(async set => JSON.parse(await readFile(new URL('../data/' + set + '.json', import.meta.url)))))).flatMap(s => s.cards);
const compact = await readFile(new URL('../contracts/midnight/match-ledger.compact', import.meta.url), 'utf8');
const anchorSrc = await readFile(new URL('../fairplay/anchor.mjs', import.meta.url), 'utf8');

const secret = hex();
const other = hex();
const ledger = new MatchLedgerSimulator(operatorCommitment(secret));
assert.equal(ledger.operatorHash, operatorCommitment(secret));
assert.equal(ledger.closedMatches, 0n);
assert.ok(ledger.openings instanceof Map);
assert.ok(ledger.receipts instanceof Map);

const key = hex(), opening = hex(), receipt = hex();
ledger.openMatch(key, opening, secret);
assert.equal(ledger.openings.get(key), opening);
assert.equal(ledger.closedMatches, 0n);
ledger.closeMatch(key, receipt, secret);
assert.equal(ledger.receipts.get(key), receipt);
assert.equal(ledger.closedMatches, 1n);
console.log('MatchLedgerSimulator happy path opens, closes, and counts matches');

assert.throws(() => new MatchLedgerSimulator(operatorCommitment(secret)).openMatch(hex(), hex(), other), /Unauthorized operator/);
assert.throws(() => ledger.closeMatch(key, hex(), other), /Unauthorized operator/);
assert.throws(() => operatorCommitment('zz'), /32 bytes of hex/);
assert.throws(() => ledger.openMatch('nope', hex(), secret), /Invalid match key/);
assert.throws(() => ledger.openMatch(hex(), 'nope', secret), /Invalid opening hash/);
assert.throws(() => ledger.closeMatch('nope', hex(), secret), /Invalid match key/);
assert.throws(() => ledger.closeMatch(hex(), 'nope', secret), /Invalid receipt hash|Unknown match/);
assert.throws(() => ledger.openMatch(key, hex(), secret), /Match already opened/);
assert.throws(() => ledger.closeMatch(hex(), hex(), secret), /Unknown match/);
assert.throws(() => ledger.closeMatch(key, hex(), secret), /Match already closed/);
assert.equal(ledger.closedMatches, 1n);

const second = hex();
ledger.openMatch(second, hex(), secret);
ledger.closeMatch(second, hex(), secret);
assert.equal(ledger.closedMatches, 2n);
console.log('MatchLedgerSimulator rejects unauthorized operators, bad hex, duplicates, and unknown closes');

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

const adapterSecret = hex();
const adapter = anchorAdapter(adapterSecret);
const rooms = new FairMatchRooms(cards, {anchor: adapter});
const t0 = rooms.issueTicket(), t1 = rooms.issueTicket();
const host = rooms.create({domain: 'Gravebloom', fairTicket: t0.ticket, clientSeed: hex()});
const guest = rooms.join(host.room, {domain: 'Umbral', fairTicket: t1.ticket, clientSeed: hex(), deckSalt: hex()});
const openingRecord = rooms.state(host.room, host.token).fair.opening;
assert.equal(openingRecord.guarantee, 'mutual');
const final = playOut(rooms, host.room, [host.token, guest.token]);
assert.equal(final.phase, 'finished');
const transcript = rooms.transcript(host.room, guest.token);
const verdict = verifyMatch(cards, transcript, transcript.reveal);
assert.ok(verdict.ok, verdict.reason);
assert.equal(matchReceipt(transcript).receiptHash, transcript.receipt.receiptHash);
assert.equal(tagged('opening', transcript.opening), transcript.receipt.openingHash);
assert.ok(adapter.verify(transcript.receipt));
assert.ok(adapter.verifyTranscript(transcript));
assert.ok(verifyTranscript(adapter.ledger, transcript));
assert.equal(adapter.ledger.openings.get(matchKey(transcript.opening.matchId)), transcript.receipt.openingHash);
assert.equal(adapter.ledger.receipts.get(matchKey(transcript.opening.matchId)), transcript.receipt.receiptHash);
assert.equal(adapter.ledger.closedMatches, 1n);
const tampered = structuredClone(transcript);
tampered.receipt.receiptHash = hex();
assert.equal(adapter.verify(tampered.receipt), false);
assert.equal(adapter.verifyTranscript(tampered), false);
console.log('FairMatchRooms duel anchored into MatchLedgerSimulator and verified end to end');

for (const needle of ['operatorHash', 'openings', 'receipts', 'closedMatches', 'openMatch', 'closeMatch', 'authorize']) {
 assert.ok(compact.includes(needle), 'contract source missing ' + needle);
}
assert.equal(compact.includes('docs/MIDNIGHT-CARDANO.md'), false);
assert.ok(compact.includes('docs/MIDNIGHT-ONLY.md'));
assert.ok(/persistentHash<Bytes<32>>\(operatorSecret\(\)\) == operatorHash/.test(compact));
assert.ok(/assert\(!openings.member\(key\), "Match already opened"\)/.test(compact));
assert.ok(/assert\(openings.member\(key\), "Unknown match"\)/.test(compact));
assert.ok(/assert\(!receipts.member\(key\), "Match already closed"\)/.test(compact));
assert.ok(/"Unauthorized operator"/.test(compact));
console.log('Simulator source stays aligned with contracts/midnight/match-ledger.compact');

assert.deepEqual([...ANCHOR_MODES], ['off', 'mock', 'midnight-preview', 'midnight-preprod']);
assert.equal(ANCHOR_MODES.includes('cardano-preprod'), false);
assert.equal(/ANCHOR_MODES[\s\S]*cardano-preprod/.test(anchorSrc), false);
assert.throws(() => createAnchor('cardano-preprod'), /Midnight-only|retired/i);
assert.throws(() => createAnchor('cardano'), /Midnight-only|retired/i);
assert.throws(() => createAnchor('midnight-preview'), /not wired/);
assert.throws(() => createAnchor('midnight-preprod'), /not wired/);
assert.ok(anchorSrc.includes('docs/MIDNIGHT-ONLY.md'));
assert.equal(anchorSrc.includes('docs/MIDNIGHT-CARDANO.md'), false);
console.log('Fair-play anchor is Midnight-only and rejects retired Cardano modes');

// Keep starter import live so a missing catalog still fails this file.
assert.ok(starter(cards, 'Gravebloom').length > 0);
console.log('match-ledger tests passed');
