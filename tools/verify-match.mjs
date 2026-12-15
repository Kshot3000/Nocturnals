// Offline match verifier. Usage: node tools/verify-match.mjs transcript.json
// Takes the JSON from GET /api/rooms/<id>/transcript after a fair-play match
// and replays it with the local engine and card data. No network calls.
import {readFileSync} from 'node:fs';
import {verifyMatch,matchReceipt} from '../fairplay/fairplay.mjs';
const file = process.argv[2];
if (!file) { console.error('Usage: node tools/verify-match.mjs transcript.json'); process.exit(2); }
const cards = ['first-night','awakening'].flatMap(set => JSON.parse(readFileSync(new URL('../data/' + set + '.json', import.meta.url))).cards);
const t = JSON.parse(readFileSync(file, 'utf8'));
if (!t.reveal) { console.error('Transcript has no reveal yet; the match must be finished.'); process.exit(2); }
const verdict = verifyMatch(cards, t, t.reveal);
const receipt = matchReceipt(t);
console.log(JSON.stringify({...verdict, guarantee: t.opening?.guarantee, receiptHash: receipt.receiptHash, receiptMatches: !t.receipt || t.receipt.receiptHash === receipt.receiptHash}, null, 2));
process.exit(verdict.ok && (!t.receipt || t.receipt.receiptHash === receipt.receiptHash) ? 0 : 1);
