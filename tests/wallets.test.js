import assert from 'node:assert/strict';
import {decodeCardanoBalance,inventory,walletOptions,connectWallet,readInventory,MIDNIGHT_TESTNETS,CARDANO_MAGIC} from '../ownership/wallets.mjs';
const policy='ab'.repeat(28),asset='4142',value='8201a1581c'+policy+'a142'+asset+'01';
assert.equal(decodeCardanoBalance(value).get(policy+asset),1n);
assert.equal(decodeCardanoBalance('01').size,0);
assert.throws(()=>decodeCardanoBalance(value+'00'));
// Test-network registry. Mainnet-tagged assets carry the same ids as the testnet
// ones on purpose: they must never match, even when the wallet balance contains them.
const registry={assets:[{chain:'cardano',network:'preprod',policyId:policy,assetNameHex:asset},{chain:'cardano',network:'mainnet',policyId:policy,assetNameHex:asset},{chain:'midnight',network:'preview',color:'aa',shielded:true},{chain:'midnight',network:'mainnet',color:'aa',shielded:true}]};
// Cardano: a CIP-142 Preprod wallet reads its Preprod inventory; mainnet is refused.
assert.equal((await inventory({chain:'cardano',w:{enable:async()=>({getNetworkId:async()=>0,getBalance:async()=>value,cip142:{getNetworkMagic:async()=>CARDANO_MAGIC.preprod}})}},registry)).length,1);
await assert.rejects(()=>inventory({chain:'cardano',w:{enable:async()=>({getNetworkId:async()=>1,getBalance:async()=>value})}},registry),/test-network only/);
// Midnight: preview is the default target; a mainnet-configured wallet is refused.
assert.equal((await inventory({chain:'midnight',w:{connect:async n=>{assert.equal(n,'preview');return {getConfiguration:async()=>({networkId:'preview'}),getConnectionStatus:async()=>({status:'connected',networkId:'preview'}),getShieldedBalances:async()=>({aa:1n}),getUnshieldedBalances:async()=>({})};}}},registry)).length,1);
await assert.rejects(()=>connectWallet({chain:'midnight',w:{connect:async()=>({getConfiguration:async()=>({networkId:'mainnet'})})}}),/test-network only/);
console.log('Test-network inventory fixtures passed');

// Lace discovery: CIP-30 injection plus Midnight connector v4 under a UUID key.
const lace={rdns:'io.lace.wallet',apiVersion:'4.0.1',name:'Lace',connect:async()=>({getConfiguration:async()=>({networkId:'preview'}),getConnectionStatus:async()=>({status:'disconnected'})})};
const options=walletOptions({cardano:{other:{enable(){}},lace:{enable(){}}},midnight:{randomUUID:lace,old:{apiVersion:'3.0.0',connect(){}}}});
assert.equal(options.length,3);
assert.equal(options[0].lace,true);
assert.equal(options.find(x=>x.chain==='midnight').id,'randomUUID');
await assert.rejects(()=>inventory(options.find(x=>x.chain==='midnight'),registry),/Reconnect/);
await assert.rejects(()=>connectWallet({chain:'midnight',w:{connect:async()=>({getConfiguration:async()=>({networkId:'preprod'})})}}),/test-network only/);
await assert.rejects(()=>connectWallet({chain:'cardano',w:{enable:async()=>{throw Error('denied')}}}),/denied/);
console.log('Lace discovery and rejection fixtures passed');

// CIP-142 names the exact Cardano test network; wallets without it stay on the testnet class.
const cip142=magic=>({getNetworkId:async()=>0,getBalance:async()=>value,cip142:{getNetworkMagic:async()=>magic}});
assert.equal((await connectWallet({chain:'cardano',name:'Lace',w:{enable:async()=>cip142(CARDANO_MAGIC.preprod)}})).network,'preprod');
assert.equal((await connectWallet({chain:'cardano',w:{enable:async()=>cip142(CARDANO_MAGIC.preview)}})).network,'preview');
await assert.rejects(()=>connectWallet({chain:'cardano',w:{enable:async()=>cip142(CARDANO_MAGIC.mainnet)}}),/test-network only/);
await assert.rejects(()=>connectWallet({chain:'cardano',w:{enable:async()=>cip142(CARDANO_MAGIC.preprod)}},'preview'),/targets preview/);
// A wallet that rejects the CIP-142 enable request still connects via plain enable().
assert.equal((await connectWallet({chain:'cardano',w:{enable:async o=>{if(o)throw Error('unsupported');return {getNetworkId:async()=>0,getBalance:async()=>value};}}})).network,'testnet');
// Midnight preprod is accepted when explicitly targeted.
assert.equal((await connectWallet({chain:'midnight',w:{connect:async n=>{assert.equal(n,'preprod');return {getConfiguration:async()=>({networkId:'preprod'})};}}},'preprod')).network,'preprod');
await assert.rejects(()=>connectWallet({chain:'midnight',w:{connect:async()=>({getConfiguration:async()=>({networkId:'preview'})})}},'preprod'),/test-network only/);
assert.deepEqual(MIDNIGHT_TESTNETS,['preview','preprod']);
console.log('CIP-142 and Midnight preprod fixtures passed');

// Exact-network matching on read: the same policy/asset id on another test
// network is a different asset, so a Preview wallet never matches a
// Preprod-tagged entry, an unknown/custom magic is refused rather than
// guessed, and a wallet switched since connect must reconnect.
assert.equal((await inventory({chain:'cardano',w:{enable:async()=>cip142(CARDANO_MAGIC.preview)}},registry)).length,0);
await assert.rejects(()=>connectWallet({chain:'cardano',w:{enable:async()=>cip142(999)}}),/test-network only/);
let magic=CARDANO_MAGIC.preprod;
const switching=await connectWallet({chain:'cardano',w:{enable:async()=>({getNetworkId:async()=>0,getBalance:async()=>value,cip142:{getNetworkMagic:async()=>magic}})}});
magic=CARDANO_MAGIC.preview;
await assert.rejects(()=>readInventory(switching,registry),/Reconnect your Cardano preprod/);
// A wallet without CIP-142 cannot prove Preprod vs Preview, so the generic
// testnet class matches testnet-tagged assets only.
const generic={chain:'cardano',w:{enable:async()=>({getNetworkId:async()=>0,getBalance:async()=>value})}};
assert.equal((await inventory(generic,registry)).length,0);
assert.equal((await inventory(generic,{assets:[{chain:'cardano',network:'testnet',policyId:policy,assetNameHex:asset}]})).length,1);
// The read side refuses a mainnet session on either chain, however it was built.
await assert.rejects(()=>readInventory({chain:'midnight',network:'mainnet',api:{getConnectionStatus:async()=>({status:'connected',networkId:'mainnet'}),getShieldedBalances:async()=>({aa:1n}),getUnshieldedBalances:async()=>({})}},registry),/test-network only/);
await assert.rejects(()=>readInventory({chain:'cardano',network:'mainnet',api:{getNetworkId:async()=>0,getBalance:async()=>value}},registry),/test-network only/);
console.log('Exact-network read fixtures passed');
