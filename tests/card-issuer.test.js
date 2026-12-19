import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {CardIssuerMock,MSG,designId,commitment,mockSerial,CARD_ID} from '../ownership/card-issuer.mjs';

// Shielded card issuer (issue #62 item 5, card half): review candidate +
// JS mirror. No keys, no wallet, no network. Secrets below are test-only.
const SECRET='11'.repeat(32),NEW='22'.repeat(32),WRONG='33'.repeat(32);
const ALICE='a1'.repeat(32),BOB='b2'.repeat(32);
const throwsMsg=(f,m)=>assert.throws(f,e=>e.message===m);

// Design ids: one per catalog card, all distinct, stable, and validated.
{
 const ids=[];
 for(const f of readdirSync(new URL('../data/',import.meta.url))){
  if(!f.endsWith('.json')||f==='card-schema.json')continue;
  const j=JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url)));
  for(const c of (Array.isArray(j)?j:j.cards||[]))ids.push(c.id);
 }
 assert.ok(ids.length>=600,'whole catalog covered');
 for(const id of ids)assert.match(id,CARD_ID);
 const designs=new Set(ids.map(designId));
 assert.equal(designs.size,ids.length,'no two cards share a design id');
 assert.equal(designId('FN-001'),designId('FN-001'));
 assert.match(designId('FN-001'),/^[0-9a-f]{64}$/);
 for(const bad of ['fn-001','FN-1','XX-001','FN-0001',1,null])assert.throws(()=>designId(bad));
}

const D1=designId('FN-001'),D2=designId('AW-036');
const mk=()=>new CardIssuerMock(commitment(SECRET));

// Authorization: every mutating action needs the issuer secret.
{
 const i=mk();
 throwsMsg(()=>i.setDesignCap(WRONG,D1,3),MSG.AUTH);
 throwsMsg(()=>i.setDesignCap(undefined,D1,3),MSG.AUTH);
 i.setDesignCap(SECRET,D1,3);
 throwsMsg(()=>i.mintCard(WRONG,D1,ALICE),MSG.AUTH);
 throwsMsg(()=>i.setPaused(WRONG,true),MSG.AUTH);
 throwsMsg(()=>i.rotateIssuer(WRONG,commitment(WRONG)),MSG.AUTH);
 assert.equal(i.totalIssued,0);
}

// Caps: set once, positive, never raised; editions 1..cap in order, then sold out.
{
 const i=mk();
 throwsMsg(()=>i.mintCard(SECRET,D1,ALICE),MSG.UNKNOWN);
 throwsMsg(()=>i.setDesignCap(SECRET,D1,0),MSG.CAP_ZERO);
 assert.throws(()=>i.setDesignCap(SECRET,D1,2**32));
 assert.throws(()=>i.setDesignCap(SECRET,D1,1.5));
 i.setDesignCap(SECRET,D1,3);
 throwsMsg(()=>i.setDesignCap(SECRET,D1,1000),MSG.CAP_SET);
 throwsMsg(()=>i.setDesignCap(SECRET,D1,3),MSG.CAP_SET);
 const s=[i.mintCard(SECRET,D1,ALICE),i.mintCard(SECRET,D1,BOB),i.mintCard(SECRET,D1,ALICE)];
 assert.deepEqual(i.minted.map(m=>m.edition),[1,2,3]);
 assert.equal(new Set(s).size,3,'each edition has its own serial');
 assert.deepEqual(s,[1,2,3].map(e=>mockSerial(D1,e)));
 throwsMsg(()=>i.mintCard(SECRET,D1,ALICE),MSG.SOLD_OUT);
 assert.equal(i.remaining(D1),0);assert.equal(i.totalIssued,3);
 i.setDesignCap(SECRET,D2,2);
 assert.notEqual(i.mintCard(SECRET,D2,BOB),s[0],'designs never share serials');
 assert.equal(i.remaining(D2),1);assert.equal(i.remaining(designId('LP-120')),0);
}

// Pause stops minting only; rotation retires the old key.
{
 const i=mk();i.setDesignCap(SECRET,D1,5);i.mintCard(SECRET,D1,ALICE);
 i.setPaused(SECRET,true);
 throwsMsg(()=>i.mintCard(SECRET,D1,ALICE),MSG.PAUSED);
 i.setDesignCap(SECRET,D2,1);
 assert.equal(i.minted.length,1,'issued cards untouched by pause');
 i.setPaused(SECRET,false);i.mintCard(SECRET,D1,BOB);
 i.rotateIssuer(SECRET,commitment(NEW));
 throwsMsg(()=>i.mintCard(SECRET,D1,ALICE),MSG.AUTH);
 assert.equal(i.mintCard(NEW,D1,ALICE),mockSerial(D1,3),'the new key continues the same edition sequence');
}

// Randomized run: minted copies never exceed caps, serials are unique.
{
 const i=mk();const designs=['FN-010','BD-084','WH-007','LF-050'].map(designId);
 const caps=[1,4,7,2];designs.forEach((d,k)=>i.setDesignCap(SECRET,d,caps[k]));
 let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/65536)%n;};
 for(let n=0;n<200;n++){const k=rnd(4);try{i.mintCard(SECRET,designs[k],rnd(2)?ALICE:BOB);}catch(e){assert.equal(e.message,MSG.SOLD_OUT);}}
 designs.forEach((d,k)=>assert.equal(i.minted.filter(m=>m.design===d).length,caps[k]));
 assert.equal(i.issued.size,14);assert.equal(i.totalIssued,14);
}

// Contract source guards: the Compact candidate carries the same rules.
{
 const src=readFileSync(new URL('../contracts/midnight/card-issuer.compact',import.meta.url),'utf8');
 assert.match(src,/REVIEW CANDIDATE ONLY/);
 assert.match(src,/export ledger issuerHash: Bytes<32>;/,'issuer key is rotatable (not sealed)');
 for(const m of Object.values(MSG))assert.ok(src.includes('"'+m+'"'),'contract asserts "'+m+'"');
 const circuits=[...src.matchAll(/export circuit (\w+)\([^)]*\)[^{]*\{([\s\S]*?)\n\}/g)].map(m=>({name:m[1],body:m[2]}));
 assert.deepEqual(circuits.map(c=>c.name).sort(),['mintCard','rotateIssuer','serialOf','setDesignCap','setPaused']);
 for(const c of circuits)if(c.name!=='serialOf')assert.match(c.body,/^\s*authorize\(\);/,c.name+' authorizes first');
 assert.doesNotMatch(circuits.find(c=>c.name==='serialOf').body,/insert|increment|=\s*disclose/,'serialOf is read-only');
 const mint=circuits.find(c=>c.name==='mintCard').body;
 assert.ok(mint.indexOf('"Issuer paused"')<mint.indexOf('mintShieldedToken'),'pause checked before minting');
 assert.ok(mint.indexOf('"Design sold out"')<mint.indexOf('mintShieldedToken'),'cap checked before minting');
 assert.match(mint,/mintShieldedToken\(serial, 1,/,'one card = one token of value 1');
 const setCap=circuits.find(c=>c.name==='setDesignCap').body;
 assert.ok(setCap.indexOf('"Cap already set"')<setCap.indexOf('designCap.insert'),'cap is write-once');
 assert.doesNotMatch(src,/designCap\.(remove|resetToDefault)/,'no path removes a cap');
 assert.doesNotMatch(src,/[0-9a-f]{64}/i,'no keys or secrets in the contract');
}

console.log('Card issuer: catalog design ids, write-once caps, ordered editions, pause, key rotation, mirror/contract guards passed');
