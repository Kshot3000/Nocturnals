// Offline match verifier. Usage: node tools/verify-match.mjs transcript.json
// Takes the JSON from GET /api/rooms/<id>/transcript after a fair-play match
// and replays it with the local engine and card data. No network calls.
import {readFileSync,readdirSync} from 'node:fs';
import {verifyMatch,matchReceipt} from '../fairplay/fairplay.mjs';
const file = process.argv[2];
if (!file) { console.error('Usage: node tools/verify-match.mjs transcript.json'); process.exit(2); }
// Every card set in data/ (the schema file has no `cards`), so new waves verify too.
const dir = new URL('../data/', import.meta.url);
const cards = readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(readFileSync(new URL(f, dir))).cards ?? []);
const t = JSON.parse(readFileSync(file, 'utf8'));
if (!t.reveal) { console.error('Transcript has no reveal yet; the match must be finished.'); process.exit(2); }
const verdict = verifyMatch(cards, t, t.reveal);
const receipt = matchReceipt(t);
console.log(JSON.stringify({...verdict, guarantee: t.opening?.guarantee, receiptHash: receipt.receiptHash, receiptMatches: !t.receipt || t.receipt.receiptHash === receipt.receiptHash}, null, 2));
process.exit(verdict.ok && (!t.receipt || t.receipt.receiptHash === receipt.receiptHash) ? 0 : 1);
