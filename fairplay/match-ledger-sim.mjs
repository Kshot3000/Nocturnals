// Pure-JS simulator of contracts/midnight/match-ledger.compact (issue #62).
// Mirrors the contract's operator authorization, append-only openings and
// receipts, and closed-match counter. Compact persistentHash is not
// reproduced bit-for-bit: operatorCommitment() is a SHA-256 mock of
// persistentHash<Bytes<32>>(operatorSecret()). No keys, wallets, or network.
import {sha256, isHex64, tagged, matchReceipt} from './fairplay.mjs';
import {matchKey} from './anchor.mjs';

const hexBytes = hex => Uint8Array.from(hex.match(/../g), b => parseInt(b, 16));
const fail = message => { throw Error(message); };

// Mock commitment to an operator secret (on-chain: persistentHash<Bytes<32>>).
export function operatorCommitment(secretHex){
 if (!isHex64(secretHex)) fail('Operator secret must be 32 bytes of hex');
 return sha256(hexBytes(secretHex));
}

export class MatchLedgerSimulator{
 constructor(operatorHash){
  if (!isHex64(operatorHash)) fail('operatorHash must be 32 bytes of hex');
  this.operatorHash = operatorHash;
  this.openings = new Map();
  this.receipts = new Map();
  this.closedMatches = 0n;
 }
 authorize(operatorSecret){
  if (!isHex64(operatorSecret) || operatorCommitment(operatorSecret) !== this.operatorHash) fail('Unauthorized operator');
 }
 openMatch(matchKeyHex, openingHash, operatorSecret){
  this.authorize(operatorSecret);
  if (!isHex64(matchKeyHex)) fail('Invalid match key');
  if (!isHex64(openingHash)) fail('Invalid opening hash');
  if (this.openings.has(matchKeyHex)) fail('Match already opened');
  this.openings.set(matchKeyHex, openingHash);
 }
 closeMatch(matchKeyHex, receiptHash, operatorSecret){
  this.authorize(operatorSecret);
  if (!isHex64(matchKeyHex)) fail('Invalid match key');
  if (!isHex64(receiptHash)) fail('Invalid receipt hash');
  if (!this.openings.has(matchKeyHex)) fail('Unknown match');
  if (this.receipts.has(matchKeyHex)) fail('Match already closed');
  this.receipts.set(matchKeyHex, receiptHash);
  this.closedMatches += 1n;
 }
 verifyTranscript(transcript){
  if (!transcript?.opening?.matchId || !transcript.receipt) return false;
  const receipt = matchReceipt(transcript);
  const key = matchKey(transcript.opening.matchId);
  return this.openings.get(key) === receipt.openingHash
   && this.receipts.get(key) === receipt.receiptHash
   && transcript.receipt.openingHash === receipt.openingHash
   && transcript.receipt.receiptHash === receipt.receiptHash;
 }
}

// Adapter so FairMatchRooms can open and close matches on the simulator.
export function anchorAdapter(operatorSecret){
 const ledger = new MatchLedgerSimulator(operatorCommitment(operatorSecret));
 return {
  mode: 'match-ledger-sim',
  ledger,
  open(matchId, openingHash){
   const key = matchKey(matchId);
   ledger.openMatch(key, openingHash, operatorSecret);
   return {network: 'match-ledger-sim', matchKey: key, openingHash};
  },
  submit(receipt){
   if (!isHex64(receipt?.receiptHash) || typeof receipt.matchId !== 'string') fail('Invalid receipt');
   const key = matchKey(receipt.matchId);
   if (ledger.openings.get(key) !== receipt.openingHash) fail('Unknown match or opening mismatch');
   ledger.closeMatch(key, receipt.receiptHash, operatorSecret);
   return {network: 'match-ledger-sim', matchKey: key, receiptHash: receipt.receiptHash};
  },
  verify(receipt){
   const key = matchKey(receipt?.matchId);
   return ledger.receipts.get(key) === receipt.receiptHash && ledger.openings.get(key) === receipt.openingHash;
  },
  verifyTranscript(transcript){ return ledger.verifyTranscript(transcript); },
 };
}

export function verifyTranscript(ledger, transcript){
 return ledger.verifyTranscript(transcript);
}

export {matchKey, tagged};
