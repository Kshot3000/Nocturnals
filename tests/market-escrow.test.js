import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MarketEscrow,MockLedger,validateConfig,splitPrice,amount,ESCROW,REASONS as R} from '../market/escrow.mjs';

// DUSK marketplace escrow (issue #62 item 5): design + mock only. No keys,
// no wallet, no network; every clock below is fake.
const example=JSON.parse(await readFile(new URL('../market/config.example.json',import.meta.url)));
const S='5e'.repeat(32),B='b0'.repeat(32),C='c0'.repeat(32);
const card=n=>n.toString(16).padStart(64,'0');
const base=()=>({enabled:true,unit:'DUSK-base-unit',feeCurrency:'DUSK',feeChain:'midnight',tradeFeeBps:null,minPrice:'10',maxPrice:'1000000',maxListingMs:86400000,maxActivePerSeller:3});
const mk=(cfg=base())=>{
 const clock={t:Date.UTC(2026,11,17,12)};const ledger=new MockLedger();
 for(let i=1;i<=6;i++)ledger.mint(card(i),S);
 ledger.credit(B,'5000');ledger.credit(C,'50');
 return {m:new MarketEscrow(cfg,{ledger,now:()=>clock.t}),ledger,clock};
};

// Shipped example: valid, disabled, fee unset, no secrets.
{
 assert.match(example.status,/EXAMPLE VALUES ONLY/);
 assert.equal(example.enabled,false);
 assert.equal(example.tradeFeeBps,null);
 validateConfig(example);
 assert.doesNotMatch(JSON.stringify(example),/seed|mnemonic|private|secret/i);
 const ledger=new MockLedger();ledger.mint(card(1),S);ledger.credit(B,'100');
 const m=new MarketEscrow(example,{ledger,now:()=>0});
 assert.deepEqual(m.list({seller:S,card:card(1),price:'5',durationMs:60000}),{ok:false,reason:R.DISABLED});
 assert.equal(ledger.ownerOf(card(1)),S,'disabled market never takes custody');
}

// The fee gate: any configured fee rate, even 0, is rejected.
for(const bps of [0,250,10000])assert.throws(()=>validateConfig({...base(),tradeFeeBps:bps}),/Kshot's gate/);
assert.throws(()=>validateConfig({...base(),checkout:true}),/unknown key/);
for(const [k,v] of [['feeCurrency','NIGHT'],['feeCurrency','ADA'],['feeChain','cardano'],['feeCurrency',undefined]])assert.throws(()=>validateConfig({...base(),[k]:v}),/DUSK on midnight/);

// The mock's fee surface is DUSK on Midnight. payments/config.json still
// disables the marketplace and leaves the rate unset; its feeCurrency is
// NIGHT on current main until the claimed DUSK payments alignment lands.
{
 const pay=JSON.parse(await readFile(new URL('../payments/config.json',import.meta.url))).marketplace;
 assert.equal(example.feeCurrency,'DUSK');assert.equal(example.feeChain,'midnight');
 assert.equal(example.feeChain,pay.feeChain);
 assert.equal(pay.tradeFeeBps,null);assert.equal(pay.enabled,false);
 assert.ok(pay.feeCurrency==='DUSK'||pay.feeCurrency==='NIGHT','payments feeCurrency is NIGHT on current main or DUSK after the claimed alignment');
 if(pay.feeCurrency==='DUSK')assert.equal(example.feeCurrency,pay.feeCurrency);
}
assert.throws(()=>validateConfig({...base(),unit:'ADA'}),/unit/);
assert.throws(()=>validateConfig({...base(),minPrice:'9',maxPrice:'8'}),/minPrice > maxPrice/);
assert.throws(()=>validateConfig({...base(),minPrice:10}),/positive integer strings/,'Number prices are refused');
assert.throws(()=>new MarketEscrow(base(),{}),/MockLedger/);

// Amount parsing: BigInt or plain decimal strings only.
assert.equal(amount('12'),12n);assert.equal(amount(7n),7n);
for(const v of [12,'0','012','-1','1.5','1e3',0n,-3n,null,undefined,'99999999999999999999999999999999'])assert.equal(amount(v),null);

// Fee arithmetic for review: seller + fee == price, floor in the seller's favour of the fee.
assert.deepEqual(splitPrice('10000',250),{seller:9750n,fee:250n});
assert.deepEqual(splitPrice('1',250),{seller:1n,fee:0n});
assert.deepEqual(splitPrice('999',0),{seller:999n,fee:0n});
for(const [p,b] of [['123456789012345678901234567890',333],['7',9999],['10',10000]]){const s=splitPrice(p,b);assert.equal(s.seller+s.fee,BigInt(p));}
assert.throws(()=>splitPrice('10',-1));assert.throws(()=>splitPrice('10',1.5));assert.throws(()=>splitPrice(10,1));

// Happy path: list takes custody, buy moves card and DUSK atomically, fee 0.
{
 const {m,ledger}=mk();const total=ledger.totalDusk();
 const l=m.list({seller:S,card:card(1),price:'400',durationMs:3600000});
 assert.equal(l.ok,true);assert.equal(ledger.ownerOf(card(1)),ESCROW);
 assert.deepEqual(m.activeListings(),[{id:l.id,card:card(1),price:'400',expiresAt:Date.UTC(2026,11,17,13)}]);
 const b=m.buy({buyer:B,id:l.id,expectedPrice:'400'});
 assert.deepEqual(b,{ok:true,reason:R.OK,paidToSeller:400n,fee:0n});
 assert.equal(ledger.ownerOf(card(1)),B);assert.equal(ledger.balance(B),4600n);assert.equal(ledger.balance(S),400n);
 assert.equal(ledger.totalDusk(),total,'DUSK is conserved: no fee, no mint, no burn');
 assert.deepEqual(m.buy({buyer:C,id:l.id,expectedPrice:'400'}),{ok:false,reason:R.NOT_ACTIVE},'no double sale');
 assert.deepEqual(m.log.map(e=>e.type),['listed','sold']);
}

// Listing rules: ownership, double listing, price/duration bounds, per-seller cap, bad input.
{
 const {m,ledger}=mk();
 assert.equal(m.list({seller:B,card:card(1),price:'100',durationMs:1000}).reason,R.NOT_OWNER);
 assert.equal(m.list({seller:S,card:card(99),price:'100',durationMs:1000}).reason,R.NOT_OWNER);
 assert.equal(m.list({seller:S,card:card(1),price:'9',durationMs:1000}).reason,R.PRICE);
 assert.equal(m.list({seller:S,card:card(1),price:'1000001',durationMs:1000}).reason,R.PRICE);
 assert.equal(m.list({seller:S,card:card(1),price:'100',durationMs:86400001}).reason,R.PRICE);
 assert.equal(m.list({seller:S,card:card(1),price:100,durationMs:1000}).reason,R.PRICE);
 for(const bad of [{},{seller:'xx',card:card(1),price:'100',durationMs:1}, {seller:S,card:'AB'.repeat(32),price:'100',durationMs:1},{seller:S,card:card(1),price:'100',durationMs:0},{seller:S,card:card(1),price:'100',durationMs:1.5}])
  assert.equal(m.list(bad).reason,R.BAD_REQUEST);
 assert.equal(m.list().reason,R.BAD_REQUEST);
 const first=m.list({seller:S,card:card(1),price:'100',durationMs:1000});assert.equal(first.ok,true);
 assert.equal(m.list({seller:S,card:card(1),price:'200',durationMs:1000}).reason,R.ALREADY_LISTED);
 assert.equal(m.list({seller:S,card:card(2),price:'100',durationMs:1000}).ok,true);
 assert.equal(m.list({seller:S,card:card(3),price:'100',durationMs:1000}).ok,true);
 assert.equal(m.list({seller:S,card:card(4),price:'100',durationMs:1000}).reason,R.SELLER_LIMIT);
 assert.equal(m.cancel({seller:S,id:first.id}).ok,true,'cancelling frees a slot');
 assert.equal(m.list({seller:S,card:card(4),price:'100',durationMs:1000}).ok,true);
 assert.equal(ledger.ownerOf(card(1)),S);
}

// Buy rules: self-buy, price front-run, funds, expiry, unknown id. Failures move nothing.
{
 const {m,ledger,clock}=mk();
 const l=m.list({seller:S,card:card(1),price:'100',durationMs:60000});
 const snap=()=>JSON.stringify([...ledger.dusk].map(([k,v])=>[k,v.toString()]).concat([[card(1),ledger.ownerOf(card(1))]]));
 const before=snap();
 assert.equal(m.buy({buyer:S,id:l.id,expectedPrice:'100'}).reason,R.SELF_BUY);
 assert.equal(m.buy({buyer:B,id:l.id,expectedPrice:'99'}).reason,R.PRICE_CHANGED);
 assert.equal(m.buy({buyer:B,id:l.id}).reason,R.PRICE_CHANGED);
 assert.equal(m.buy({buyer:C,id:l.id,expectedPrice:'100'}).reason,R.FUNDS);
 assert.equal(m.buy({buyer:'nope',id:l.id,expectedPrice:'100'}).reason,R.BAD_REQUEST);
 assert.equal(m.buy({buyer:B,id:'L999',expectedPrice:'100'}).reason,R.NOT_FOUND);
 assert.equal(snap(),before,'rejected buys change no balance or custody');
 clock.t+=60000;
 assert.equal(m.buy({buyer:B,id:l.id,expectedPrice:'100'}).reason,R.EXPIRED);
 assert.deepEqual(m.activeListings(),[],'expired listings are not shown');
 assert.equal(m.expire(),1);assert.equal(ledger.ownerOf(card(1)),S,'expiry returns the card');
 assert.equal(m.expire(),0,'expiry is idempotent');
 assert.equal(m.cancel({seller:S,id:l.id}).reason,R.NOT_ACTIVE);
}

// Cancel rules, and the kill switch never strands cards in escrow.
{
 const cfg=base();const {m,ledger}=mk(cfg);
 const l=m.list({seller:S,card:card(2),price:'100',durationMs:60000});
 assert.equal(m.cancel({seller:B,id:l.id}).reason,R.NOT_SELLER);
 assert.equal(m.cancel({seller:S,id:'L404'}).reason,R.NOT_FOUND);
 m.cfg.enabled=false;
 assert.equal(m.buy({buyer:B,id:l.id,expectedPrice:'100'}).reason,R.DISABLED);
 assert.equal(m.cancel({seller:S,id:l.id}).ok,true,'cancel still works while disabled');
 assert.equal(ledger.ownerOf(card(2)),S);
}

// Randomized invariant run: DUSK is conserved and every card has exactly one holder,
// matching the escrow's own view of what is listed.
{
 const {m,ledger,clock}=mk({...base(),maxActivePerSeller:6});
 const parties=[S,B,C];for(let i=7;i<=12;i++)ledger.mint(card(i),B);ledger.credit(S,'3000');
 const total=ledger.totalDusk();let seed=42;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/65536)%n;};
 for(let step=0;step<2000;step++){
  const who=parties[rnd(3)],c=card(1+rnd(12)),op=rnd(5),ids=[...m.listings.values()].filter(l=>l.state==='active'||rnd(4)===0).map(l=>l.id),id=ids.length?ids[rnd(ids.length)]:'L0';
  if(op===0)m.list({seller:who,card:c,price:String(10+rnd(900)),durationMs:10000+rnd(50000)});
  else if(op===1){const l=m.listings.get(id);m.buy({buyer:who,id,expectedPrice:l?l.price.toString():'10'});}
  else if(op===2)m.cancel({seller:who,id});
  else if(op===3){clock.t+=rnd(8000);m.expire();}
  else {clock.t+=rnd(1000);}
  assert.equal(ledger.totalDusk(),total);
  for(const v of ledger.dusk.values())assert.ok(v>=0n);
  const escrowed=[...ledger.cards].filter(([,o])=>o===ESCROW).map(([k])=>k).sort();
  assert.deepEqual(escrowed,[...m.byCard.keys()].sort());
  for(const [s,n] of m.active)assert.equal(n,[...m.listings.values()].filter(l=>l.state==='active'&&l.seller===s).length);
 }
 assert.ok(m.log.filter(e=>e.type==='sold').length>10,'the random run actually trades');
}

// Mock stays mock: not wired into the app, server or checkout.
{
 for(const f of ['../app.js','../server/multiplayer.mjs','../index.html']){
  const src=await readFile(new URL(f,import.meta.url),'utf8');
  assert.doesNotMatch(src,/market\/escrow/,f+' must not import the mock escrow');
 }
}

console.log('Market escrow: disabled by default, fee rate gated, list/buy/cancel/expire rules, atomic failures, conservation fuzz passed');
