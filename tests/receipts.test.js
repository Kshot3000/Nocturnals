import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ReceiptStore} from '../server/cardano-receipts.mjs';
const c=JSON.parse(readFileSync(new URL('../payments/config.json',import.meta.url))),store=new ReceiptStore(),address=c.revenueAddress;
const order=store.create({recipient:address,buyer:address,currency:'NIGHT',quantity:'5000000',minAda:'2000000',now:1000});
const tx={hash:'a'.repeat(64),network:'mainnet',valid:true,confirmations:15,timestampMs:2000,orderId:order.id,authorizedBuyerAddresses:[address],outputs:[{index:0,address,amounts:[{unit:c.currencies.NIGHT.assetId,quantity:'5000000'},{unit:'lovelace',quantity:'2000000'}]}]};
let next=tx;const provider={getConfirmedTransaction:async()=>next};
for(const bad of [{...tx,network:'preprod'},{...tx,valid:false},{...tx,confirmations:1},{...tx,orderId:'wrong'},{...tx,authorizedBuyerAddresses:[]},{...tx,timestampMs:0},{...tx,outputs:[{...tx.outputs[0],amounts:[{unit:'fakeNIGHT',quantity:'5000000'},{unit:'lovelace',quantity:'2000000'}]}]}]){next=bad;await assert.rejects(()=>store.verify(order.id,tx.hash,0,provider));}
next=tx;assert.equal((await store.verify(order.id,tx.hash,0,provider)).status,'confirmed_unfulfilled');
assert.equal((await store.verify(order.id,tx.hash,0,provider)).status,'confirmed_unfulfilled');
const other=store.create({recipient:address,buyer:address,currency:'NIGHT',quantity:'5000000',minAda:'2000000',now:1000});next={...tx,orderId:other.id};await assert.rejects(()=>store.verify(other.id,tx.hash,0,provider),/claimed/);
store.close();console.log('Receipt validation, spoof rejection, and replay protection passed');
