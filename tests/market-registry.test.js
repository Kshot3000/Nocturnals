// Issue #24 (verified) / #27 (fix): marketplace registry read path.
// The Registered-NFTs view in app.js must list test-network registry assets.
// The registry validator rejects mainnet tags (test-network-only gate, #13),
// so requiring a mainnet-only network tag made the intersection empty: no
// schema-valid registry asset could ever list, while ownership/wallets.mjs
// readInventory() read the same assets fine. This test pins the behavior on
// the real app.js source. No network calls, no signing. Test networks only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {validateRegistry,REGISTRY_VERSION} from '../tools/validate-registry.mjs';
import {readInventory} from '../ownership/wallets.mjs';

// --- Source guard: extract the actual marketRender registry predicate.
const appSrc = readFileSync(fileURLToPath(new URL('../app.js', import.meta.url)), 'utf8');
const anchor = 'marketRegistry?.assets.some(';
const start = appSrc.indexOf(anchor);
assert.ok(start !== -1, 'marketRender registry match not found in app.js');
// Scan to the matching closing paren (the arrow body contains nested parens).
let depth = 0, end = -1;
for (let i = start + anchor.length - 1; i < appSrc.length; i++) {
  const ch = appSrc[i];
  if (ch === '(') depth++;
  else if (ch === ')') { depth--; if (depth === 0) { end = i; break; } }
}
assert.ok(end !== -1, 'unbalanced parentheses in the marketRender registry match');
const predicateSrc = appSrc.slice(start + anchor.length, end); // the arrow: a=>...
// The bug form required a mainnet tag the validator forbids (issue #24).
assert.ok(!predicateSrc.includes("a.network==='mainnet'"),
  'marketplace must not require a mainnet-only network tag (registry validator rejects mainnet; issue #24)');

// Evaluate the real predicate against fixtures.
const listMatches = (card, chain, registry) => {
  const pred = new Function('c', 'chain', 'marketRegistry', 'return (' + predicateSrc + ')')(card, chain, registry);
  return (registry.assets || []).filter(pred);
};

const policy = 'ab'.repeat(28);
const fixture = {version: REGISTRY_VERSION, assets: [
  {id: 'FN-001-000001', kind: 'card', cardId: 'FN-001', chain: 'cardano', network: 'preprod', serial: '000001', policyId: policy, assetNameHex: '4142'},
  {id: 'FN-002-000001', kind: 'card', cardId: 'FN-002', chain: 'midnight', network: 'preview', serial: '000002', color: 'aa', shielded: true},
  {id: 'FN-003-000001', kind: 'card', cardId: 'FN-003', chain: 'cardano', network: 'testnet', serial: '000003', policyId: 'cd'.repeat(28), assetNameHex: '4143'},
  {id: 'NFT-001-000001', kind: 'art', chain: 'midnight', network: 'preview', serial: '000004', color: 'bb', shielded: false},
]};
assert.deepEqual(validateRegistry(fixture), [], 'fixture must be schema-valid');

const card001 = {id: 'FN-001'}, card002 = {id: 'FN-002'}, card003 = {id: 'FN-003'}, card999 = {id: 'XX-999'};
// The regression: test-network registry assets list for their catalog cards.
assert.equal(listMatches(card001, '', fixture).length, 1);
assert.equal(listMatches(card002, '', fixture).length, 1);
assert.equal(listMatches(card003, '', fixture).length, 1);
// Chain filter still applies (registered NFTs only).
assert.equal(listMatches(card001, 'cardano', fixture).length, 1);
assert.equal(listMatches(card001, 'midnight', fixture).length, 0);
assert.equal(listMatches(card002, 'midnight', fixture).length, 1);
assert.equal(listMatches(card002, 'cardano', fixture).length, 0);
// Cards without a registry asset stay unlisted in the registered view.
assert.equal(listMatches(card999, '', fixture).length, 0);
// Defense in depth (same pattern as wallets.mjs): a mainnet-tagged asset —
// rejected by the validator at registration, but if one reached the page in an
// unvalidated registry — never lists.
const unvalidated = {assets: [
  {id: 'FN-001-000002', kind: 'card', cardId: 'FN-001', chain: 'cardano', network: 'mainnet', serial: '000002', policyId: policy, assetNameHex: '4143'},
]};
assert.equal(listMatches(card001, '', unvalidated).length, 0);

// The read side is an allowlist mirroring the validator's CHAIN_NETWORKS, not
// "anything but mainnet": case variants, missing/garbage networks, a Midnight
// 'testnet' tag (validator-invalid), and unknown chains never list either.
for (const bad of [
  {cardId: 'FN-001', chain: 'cardano', network: 'Mainnet'},
  {cardId: 'FN-001', chain: 'cardano'},
  {cardId: 'FN-001', chain: 'cardano', network: 'banana'},
  {cardId: 'FN-001', chain: 'midnight', network: 'testnet'},
  {cardId: 'FN-001', chain: 'solana', network: 'preprod'},
]) assert.equal(listMatches(card001, '', {assets: [bad]}).length, 0, JSON.stringify(bad));

// --- Contract: the same fixture reads back through the wallet inventory.
const value = '8201a1581c' + policy + 'a142' + '4142' + '01';
const cardanoOwned = await readInventory({chain: 'cardano', api: {getNetworkId: async () => 0, getBalance: async () => value}, network: 'preprod'}, fixture);
assert.equal(cardanoOwned.length, 1);
assert.equal(cardanoOwned[0].id, 'FN-001-000001');
const midnightOwned = await readInventory({chain: 'midnight', api: {getConnectionStatus: async () => ({status: 'connected', networkId: 'preview'}), getShieldedBalances: async () => ({aa: 1n}), getUnshieldedBalances: async () => ({})}, network: 'preview'}, fixture);
assert.equal(midnightOwned.length, 1);
assert.equal(midnightOwned[0].id, 'FN-002-000001');

console.log('Market registry filter passed');
