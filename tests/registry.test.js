// Issue #17: dual-chain asset registry schema + offline validator fixtures.
// No network calls, no signing, no minting. Test networks only (Kyle gate, issue #13).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateRegistry,REGISTRY_VERSION} from '../tools/validate-registry.mjs';
import {readInventory} from '../ownership/wallets.mjs';

const policy='ab'.repeat(28);
const mk=(over={})=>({id:'FN-033-000001',kind:'card',chain:'cardano',network:'preprod',serial:'000001',policyId:policy,assetNameHex:'4142',...over});

// Empty registry (registry starts empty until independently verified issuance) passes.
assert.deepEqual(validateRegistry({version:REGISTRY_VERSION,assets:[]}),[]);

// Valid test-network registry on both chains passes.
const good={version:REGISTRY_VERSION,assets:[
 mk(),
 mk({id:'FN-033-000002',serial:'000002',assetNameHex:'4143'}),
 {id:'NFT-001-000001',kind:'art',chain:'midnight',network:'preview',serial:'000003',color:'aa',shielded:true},
 {id:'NFT-002-000001',kind:'art',chain:'midnight',network:'preview',serial:'000004',color:'bb',shielded:false},
]};
assert.deepEqual(validateRegistry(good),[]);

// Generic testnet class (CIP-30 without CIP-142 naming) is accepted.
assert.deepEqual(validateRegistry({version:REGISTRY_VERSION,assets:[mk({network:'testnet'})]}),[]);

// cardId (optional catalog linkage read by the marketplace preview): valid when a
// non-empty string, rejected when present-but-empty/non-string, omittable for NFTs.
assert.deepEqual(validateRegistry({version:REGISTRY_VERSION,assets:[mk({cardId:'FN-033'})]}),[]);
assert.deepEqual(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'NFT-1-000001',kind:'art',chain:'midnight',network:'preview',color:'aa',shielded:true}]}),[]); // no cardId: fine
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({cardId:''})]})[0],/cardId must be a non-empty string/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({cardId:42})]})[0],/cardId must be a non-empty string/);
// Marketplace contract simulation: app.js matches `registry.assets.some(a=>a.cardId===card.id)`.
const cards=[{id:'FN-033'},{id:'FN-034'}];
const mkt={version:REGISTRY_VERSION,assets:[mk({cardId:'FN-033'}),mk({id:'FN-033-000002',serial:'000002',assetNameHex:'4143',cardId:'FN-033'})]};
assert.deepEqual(validateRegistry(mkt),[]);
assert.equal(cards.filter(c=>mkt.assets.some(a=>a.cardId===c.id)).length,1); // only FN-033 is registered

// Mainnet tags are rejected while the testnet-only gate is in force.
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({network:'mainnet'})]})[0],/test-network only/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'x',kind:'card',chain:'midnight',network:'mainnet',color:'aa',shielded:true}]})[0],/test-network only/);

// Duplicate ids, duplicate serials (one serial belongs to one chain), duplicate
// cardano identities and duplicate midnight colors are rejected.
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk(),mk({assetNameHex:'4143'})]})[0],/duplicate id/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk(),{id:'NFT-9-000001',kind:'art',chain:'midnight',network:'preview',serial:'000001',color:'aa',shielded:true}]})[0],/duplicate serial/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk(),mk({id:'FN-033-000009',serial:'000009'})]})[0],/duplicate cardano identity/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[
 {id:'NFT-1-000001',kind:'art',chain:'midnight',network:'preview',serial:'000001',color:'aa',shielded:true},
 {id:'NFT-2-000002',kind:'art',chain:'midnight',network:'preview',serial:'000002',color:'aa',shielded:false},
]})[0],/duplicate midnight color/);

// Chain/network combos the read side cannot match are rejected: 'testnet' is a
// Cardano-only CIP-30 class (wallets.mjs Midnight sessions are preview/preprod).
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'x',kind:'art',chain:'midnight',network:'testnet',color:'aa',shielded:true}]})[0],/network must be one of preview\|preprod for midnight/);
assert.deepEqual(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'x',kind:'art',chain:'midnight',network:'preprod',color:'aa',shielded:true}]}),[]);

// Uppercase hex is rejected: readInventory() matches exact lowercase balance keys,
// so an uppercase identity would validate yet never be read back as owned.
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({policyId:policy.toUpperCase()})]})[0],/lowercase hex/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({assetNameHex:'ABCD'})]})[0],/lowercase hex/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'x',kind:'art',chain:'midnight',network:'preview',color:'AA',shielded:true}]})[0],/lowercase hex/);

// Malformed chain identities are rejected.
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({policyId:'zz'})]})[0],/56 lowercase hex/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({policyId:policy.slice(0,55)})]})[0],/56 lowercase hex/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({assetNameHex:''})]})[0],/assetNameHex/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({assetNameHex:'abc'})]})[0],/assetNameHex/); // odd length
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({assetNameHex:'ab'.repeat(33)})]})[0],/assetNameHex/); // > 32 bytes
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'x',kind:'art',chain:'midnight',network:'preview',color:'gg',shielded:true}]})[0],/color/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'x',kind:'art',chain:'midnight',network:'preview',color:'aa'}]})[0],/shielded/);

// Unknown chains, missing required fields, bad serials, wrong registry version.
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'x',kind:'card',chain:'ethereum',network:'preprod'}]})[0],/chain must be/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[{chain:'cardano',network:'preprod',policyId:policy,assetNameHex:'41'}]})[0],/id is required/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[{id:'x',chain:'cardano',network:'preprod',policyId:policy,assetNameHex:'41'}]})[0],/kind is required/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({serial:'000000'})]})[0],/reserved/);
assert.match(validateRegistry({version:REGISTRY_VERSION,assets:[mk({serial:'abc'})]})[0],/6-digit/);
assert.match(validateRegistry({version:1,assets:[]})[0],/version/);
assert.deepEqual(validateRegistry(null),['Registry must be a JSON object']);

// End-to-end: a schema-valid registry feeds readInventory on both chains.
const e2e={version:REGISTRY_VERSION,assets:[
 mk(),
 {id:'NFT-001-000001',kind:'art',chain:'midnight',network:'preview',serial:'000003',color:'aa',shielded:true},
]};
assert.deepEqual(validateRegistry(e2e),[]);
const value='8201a1581c'+policy+'a142'+'4142'+'01';
assert.equal((await readInventory({chain:'cardano',api:{getNetworkId:async()=>0,getBalance:async()=>value},network:'preprod'},e2e)).length,1);
const owned=await readInventory({chain:'midnight',api:{getConnectionStatus:async()=>({status:'connected',networkId:'preview'}),getShieldedBalances:async()=>({aa:1n}),getUnshieldedBalances:async()=>({})},network:'preview'},e2e);
assert.equal(owned.length,1);assert.equal(owned[0].id,'NFT-001-000001');

// Defense in depth: even an unvalidated registry with mainnet-tagged assets
// (which the validator rejects at registration time) never matches on read.
const unvalidated={assets:[
 mk({network:'mainnet',policyId:policy,assetNameHex:'4142'}), // same id, mainnet tag
 {id:'NFT-9-000001',kind:'art',chain:'midnight',network:'mainnet',color:'aa',shielded:true},
]};
assert.equal((await readInventory({chain:'cardano',api:{getNetworkId:async()=>0,getBalance:async()=>value},network:'preprod'},unvalidated)).length,0);
assert.equal((await readInventory({chain:'midnight',api:{getConnectionStatus:async()=>({status:'connected',networkId:'preview'}),getShieldedBalances:async()=>({aa:1n}),getUnshieldedBalances:async()=>({})},network:'preview'},unvalidated)).length,0);
console.log('Registry schema fixtures passed');

// CLI validates the shipped (empty) registry and exits non-zero on a bad file.
const cli=execFileSync(process.execPath,[fileURLToPath(new URL('../tools/validate-registry.mjs',import.meta.url))],{encoding:'utf8'});
assert.match(cli,/PASS .*registry version 2, 0 asset/);
console.log('Registry validator CLI passed');