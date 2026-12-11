import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isMainnetPaymentAddress,isMidnightMainnetPaymentAddress,revenueConfig} from '../payments/validate.mjs';
const c=JSON.parse(readFileSync(new URL('../payments/config.json',import.meta.url)));
assert.ok(isMainnetPaymentAddress(c.revenueAddress),'configured address checksum must pass');
assert.equal(isMainnetPaymentAddress(c.revenueAddress.slice(0,-1)+'q'),false);
assert.equal(isMainnetPaymentAddress('addr_test1'+c.revenueAddress.slice(5)),false);
assert.equal(revenueConfig(c).checkoutEnabled,false);
assert.throws(()=>revenueConfig({...c,checkoutEnabled:true}));
assert.throws(()=>revenueConfig({...c,currencies:{...c.currencies,NIGHT:{assetId:'fake'}}}));
console.log('ADA/NIGHT revenue address, authentic asset ID and disabled checkout checks passed');

assert.ok(isMidnightMainnetPaymentAddress(c.midnight.revenueAddress));
assert.equal(isMidnightMainnetPaymentAddress(c.midnight.revenueAddress.slice(0,-1)+"q"),false);
assert.equal(isMidnightMainnetPaymentAddress(c.midnight.revenueAddress.replace("mn_addr1","mn_addr_preprod1")),false);
assert.throws(()=>revenueConfig({...c,midnight:{...c.midnight,revenueAddress:c.revenueAddress}}));
console.log("Midnight mainnet treasury address and wrong-network rejection passed");
