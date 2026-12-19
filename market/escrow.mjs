// DUSK marketplace ESCROW for issue #62 item 5 — design + mock only.
//
// An off-chain state machine for player-to-player card trades priced in
// DUSK: list, cancel, buy, expire. It holds no keys, talks to no wallet or
// network, and is not wired into the app, the server or checkout. It exists
// so the rules a future Midnight escrow contract must enforce are written
// down and tested first. See docs/MARKETPLACE.md.
//
// Gates that stay Kshot's (issue #62): the marketplace ships DISABLED and the
// trade-fee rate is UNSET. Listings are priced in DUSK; the fee, when a rate
// exists, is charged in DUSK on Midnight, never taken out of the DUSK price. A config with a fee rate other than null is
// rejected, so no code path here can charge a fee. splitPrice() exists only so
// the fee arithmetic is reviewed before anyone sets a rate.
//
// Amounts are integer DUSK base units as BigInt or decimal strings (never
// Number). Cards are 64-hex serials (the Bytes<32> serial the card issuer
// mints); parties are 64-hex public keys. All state changes are atomic:
// every check runs before anything moves.

export const REASONS=Object.freeze({
 OK:'ok',
 DISABLED:'marketplace-disabled',
 BAD_REQUEST:'bad-request',
 NOT_OWNER:'not-card-owner',
 ALREADY_LISTED:'card-already-listed',
 SELLER_LIMIT:'seller-listing-limit',
 PRICE:'price-out-of-bounds',
 NOT_FOUND:'listing-not-found',
 NOT_ACTIVE:'listing-not-active',
 NOT_SELLER:'not-listing-seller',
 SELF_BUY:'self-buy',
 EXPIRED:'listing-expired',
 PRICE_CHANGED:'price-mismatch',
 FUNDS:'insufficient-dusk',
});

const HEX64=/^[0-9a-f]{64}$/;
const KEYS=new Set(['status','enabled','unit','feeCurrency','feeChain','tradeFeeBps','minPrice','maxPrice','maxListingMs','maxActivePerSeller']);
const bad=m=>{throw Error('Invalid marketplace config: '+m);};
export const isKey=s=>typeof s==='string'&&HEX64.test(s);

// Positive integer amount from BigInt or a plain decimal string; null otherwise.
export function amount(v){
 if(typeof v==='bigint')return v>0n?v:null;
 if(typeof v==='string'&&/^[1-9][0-9]{0,30}$/.test(v))return BigInt(v);
 return null;
}

// Fee arithmetic for review only. Floor rounding: the seller never receives
// less than price*(10000-bps)/10000 rounded down, and seller+fee == price.
export function splitPrice(price,bps){
 const p=amount(price);
 if(p===null)throw Error('price must be a positive integer amount');
 if(!Number.isInteger(bps)||bps<0||bps>10000)throw Error('bps must be an integer 0..10000');
 const fee=p*BigInt(bps)/10000n;
 return {seller:p-fee,fee};
}

export function validateConfig(c){
 if(!c||typeof c!=='object'||Array.isArray(c))bad('not an object');
 for(const k of Object.keys(c))if(!KEYS.has(k))bad('unknown key '+k);
 if(typeof c.enabled!=='boolean')bad('enabled must be boolean');
 if(c.unit!=='DUSK-base-unit')bad('unit must be DUSK-base-unit');
 // Prices are DUSK; the trade fee, once Kshot sets a rate, is DUSK on
 // Midnight (issue #62, 17 Dec 2026 evening). payments/config.json on main
 // now records marketplace.feeCurrency as DUSK after the payments alignment
 // landed (#111). This mock still requires DUSK on midnight.
 if(c.feeCurrency!=='DUSK'||c.feeChain!=='midnight')bad('trade fee must be DUSK on midnight');
 if(c.tradeFeeBps!==null)bad('tradeFeeBps must stay null: the trade-fee rate is Kshot\'s gate (issue #62)');
 const minPrice=amount(c.minPrice),maxPrice=amount(c.maxPrice);
 if(minPrice===null||maxPrice===null)bad('minPrice and maxPrice must be positive integer strings');
 if(minPrice>maxPrice)bad('minPrice > maxPrice');
 if(!Number.isSafeInteger(c.maxListingMs)||c.maxListingMs<60000)bad('maxListingMs must be an integer >= 60000');
 if(!Number.isSafeInteger(c.maxActivePerSeller)||c.maxActivePerSeller<1||c.maxActivePerSeller>1000)bad('maxActivePerSeller must be 1..1000');
 return {enabled:c.enabled,minPrice,maxPrice,maxListingMs:c.maxListingMs,maxActivePerSeller:c.maxActivePerSeller};
}

// In-memory stand-in for chain state: who holds each card and each party's
// DUSK. The escrow itself is a holder (ESCROW) while a card is listed.
export const ESCROW='escrow';
export class MockLedger{
 constructor(){this.cards=new Map();this.dusk=new Map();}
 mint(card,owner){if(!isKey(card)||!isKey(owner)||this.cards.has(card))throw Error('bad mint');this.cards.set(card,owner);}
 credit(party,v){const a=amount(v);if(!isKey(party)||a===null)throw Error('bad credit');this.dusk.set(party,this.balance(party)+a);}
 balance(party){return this.dusk.get(party)??0n;}
 ownerOf(card){return this.cards.get(card)??null;}
 totalDusk(){let t=0n;for(const v of this.dusk.values())t+=v;return t;}
}

export class MarketEscrow{
 constructor(config,{ledger,now=Date.now}={}){
  this.cfg=validateConfig(config);
  if(!(ledger instanceof MockLedger))throw Error('MarketEscrow needs a MockLedger (mock only)');
  this.ledger=ledger;this.now=now;
  this.listings=new Map();this.byCard=new Map();this.active=new Map();this.seq=0;this.log=[];
 }
 #event(type,l,extra={}){this.log.push({type,id:l.id,card:l.card,at:this.now(),...extra});}
 #close(l,state){l.state=state;this.byCard.delete(l.card);this.active.set(l.seller,(this.active.get(l.seller)??1)-1);}

 list({seller,card,price,durationMs}={}){
  if(!this.cfg.enabled)return {ok:false,reason:REASONS.DISABLED};
  if(!isKey(seller)||!isKey(card)||!Number.isSafeInteger(durationMs)||durationMs<=0)return {ok:false,reason:REASONS.BAD_REQUEST};
  const p=amount(price);
  if(p===null||p<this.cfg.minPrice||p>this.cfg.maxPrice||durationMs>this.cfg.maxListingMs)return {ok:false,reason:REASONS.PRICE};
  if(this.byCard.has(card))return {ok:false,reason:REASONS.ALREADY_LISTED};
  if(this.ledger.ownerOf(card)!==seller)return {ok:false,reason:REASONS.NOT_OWNER};
  if((this.active.get(seller)??0)>=this.cfg.maxActivePerSeller)return {ok:false,reason:REASONS.SELLER_LIMIT};
  const id='L'+(++this.seq);
  const l={id,seller,card,price:p,expiresAt:this.now()+durationMs,state:'active'};
  this.ledger.cards.set(card,ESCROW);
  this.listings.set(id,l);this.byCard.set(card,id);this.active.set(seller,(this.active.get(seller)??0)+1);
  this.#event('listed',l,{price:p.toString()});
  return {ok:true,reason:REASONS.OK,id};
 }

 cancel({seller,id}={}){
  // Cancel works even while disabled, so a kill switch never strands cards.
  const l=this.listings.get(id);
  if(!l)return {ok:false,reason:REASONS.NOT_FOUND};
  if(l.state!=='active')return {ok:false,reason:REASONS.NOT_ACTIVE};
  if(l.seller!==seller)return {ok:false,reason:REASONS.NOT_SELLER};
  this.ledger.cards.set(l.card,l.seller);this.#close(l,'cancelled');this.#event('cancelled',l);
  return {ok:true,reason:REASONS.OK};
 }

 // expectedPrice guards against a front-run relist at a different price.
 buy({buyer,id,expectedPrice}={}){
  if(!this.cfg.enabled)return {ok:false,reason:REASONS.DISABLED};
  if(!isKey(buyer))return {ok:false,reason:REASONS.BAD_REQUEST};
  const l=this.listings.get(id);
  if(!l)return {ok:false,reason:REASONS.NOT_FOUND};
  if(l.state!=='active')return {ok:false,reason:REASONS.NOT_ACTIVE};
  if(this.now()>=l.expiresAt)return {ok:false,reason:REASONS.EXPIRED};
  if(buyer===l.seller)return {ok:false,reason:REASONS.SELF_BUY};
  if(amount(expectedPrice)!==l.price)return {ok:false,reason:REASONS.PRICE_CHANGED};
  if(this.ledger.balance(buyer)<l.price)return {ok:false,reason:REASONS.FUNDS};
  // Fee rate is unset (validated null), so the seller receives the full price.
  const d=this.ledger.dusk;
  d.set(buyer,this.ledger.balance(buyer)-l.price);
  d.set(l.seller,this.ledger.balance(l.seller)+l.price);
  this.ledger.cards.set(l.card,buyer);
  this.#close(l,'sold');l.buyer=buyer;this.#event('sold',l,{price:l.price.toString()});
  return {ok:true,reason:REASONS.OK,paidToSeller:l.price,fee:0n};
 }

 // Return every expired, still-active listing's card to its seller.
 expire(){
  const t=this.now();let n=0;
  for(const l of this.listings.values())if(l.state==='active'&&t>=l.expiresAt){this.ledger.cards.set(l.card,l.seller);this.#close(l,'expired');this.#event('expired',l);n++;}
  return n;
 }

 activeListings(){return [...this.listings.values()].filter(l=>l.state==='active'&&this.now()<l.expiresAt).map(l=>({id:l.id,card:l.card,price:l.price.toString(),expiresAt:l.expiresAt}));}
}
