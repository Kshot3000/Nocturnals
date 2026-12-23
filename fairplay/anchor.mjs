// Where match receipts get published. Only 'off' and 'mock' do anything in
// this build. Midnight Preview and Preprod are named so configuration fails
// loudly instead of silently pretending to anchor: wiring them needs a
// reviewed contract, a funded test-network service wallet held outside this
// repo, and Kshot's sign-off. Cardano anchoring is retired (issue #62);
// Nocturnals is Midnight-only.
import {tagged,isHex64} from './fairplay.mjs';

export const ANCHOR_MODES = Object.freeze(['off', 'mock', 'midnight-preview', 'midnight-preprod']);

// In-memory, hash-chained stand-in for an on-chain match ledger. It mirrors
// the planned Compact contract (contracts/midnight/match-ledger.compact):
// one entry per match id, append-only, and a running root over all entries.
export const matchKey = matchId => tagged('match-key', matchId);
export class MockAnchor{
 constructor({limit = 100000} = {}){ this.mode = 'mock'; this.openings = new Map(); this.receipts = new Map(); this.root = '0'.repeat(64); this.height = 0; this.limit = limit; }
 append(kind, key, hash){
  this.root = tagged('anchor-root', {prev: this.root, kind, key, hash});
  return {network: 'mock', height: ++this.height, txId: tagged('mock-tx', {root: this.root}), root: this.root};
 }
 // Mirrors openMatch: commitments are public before the first action.
 open(matchId, openingHash){
  const key = matchKey(matchId);
  if (!isHex64(openingHash)) throw Error('Invalid opening hash');
  if (this.openings.has(key)) throw Error('Match already opened');
  if (this.openings.size >= this.limit) throw Error('Mock anchor full');
  this.openings.set(key, openingHash);
  return {...this.append('open', key, openingHash), openingHash};
 }
 // Mirrors closeMatch.
 submit(receipt){
  if (!isHex64(receipt?.receiptHash) || typeof receipt.matchId !== 'string') throw Error('Invalid receipt');
  const key = matchKey(receipt.matchId);
  if (this.openings.get(key) !== receipt.openingHash) throw Error('Unknown match or opening mismatch');
  if (this.receipts.has(key)) throw Error('Match already anchored');
  this.receipts.set(key, receipt.receiptHash);
  return {...this.append('close', key, receipt.receiptHash), receiptHash: receipt.receiptHash};
 }
 verify(receipt){ const key = matchKey(receipt?.matchId); return this.receipts.get(key) === receipt.receiptHash && this.openings.get(key) === receipt.openingHash; }
}

export function createAnchor(mode = 'off'){
 if (typeof mode === 'string' && mode.startsWith('cardano')) {
  throw Error('Cardano anchoring is retired under issue #62; Nocturnals is Midnight-only.');
 }
 if (!ANCHOR_MODES.includes(mode)) throw Error('Unknown anchor mode: ' + mode);
 if (mode === 'off') return null;
 if (mode === 'mock') return new MockAnchor();
 throw Error(mode + ' anchoring is designed but not wired in this build; use mock. See docs/MIDNIGHT-ONLY.md.');
}
