// JavaScript mirror of contracts/midnight/card-issuer.compact (issue #62
// item 5, card half) — for tests and tooling only. It holds no keys, talks to
// no wallet or network, and is not wired into the app or server.
//
// Rules mirrored exactly (same assert messages as the contract):
//   - only the holder of the issuer secret may act; the key can be rotated;
//   - a design's cap is set once (> 0) and can never change;
//   - editions are minted 1..cap strictly in order; a sold-out design stops;
//   - pause stops minting only.
// NOT mirrored bit-for-bit: Compact's persistentHash. Commitments and serials
// here use SHA-256 over a simple encoding, so a mock serial is NOT the on-chain
// serial. designId() is exact, because the contract takes design bytes as-is.

import {createHash} from 'node:crypto';

export const MSG=Object.freeze({
 AUTH:'Unauthorized issuer',
 CAP_SET:'Cap already set',
 CAP_ZERO:'Cap must be positive',
 UNKNOWN:'Unknown design',
 SOLD_OUT:'Design sold out',
 PAUSED:'Issuer paused',
 DUP:'Card already issued',
});

const UINT32_MAX=4294967295;
const HEX64=/^[0-9a-f]{64}$/;
const sha=(...parts)=>{const h=createHash('sha256');for(const p of parts)h.update(p);return h.digest('hex');};
const fail=m=>{throw Error(m);};

export const CARD_ID=/^(AW|BD|FN|LF|LP|WH)-[0-9]{3}$/;

// 32-byte design id for a catalog card, as hex. Passed to the contract as-is.
export function designId(cardId){
 if(typeof cardId!=='string'||!CARD_ID.test(cardId))throw Error('bad card id '+cardId);
 return sha('nocturnals:card:'+cardId);
}

// Mock commitment to an issuer secret (on-chain: persistentHash<Bytes<32>>).
export function commitment(secretHex){
 if(typeof secretHex!=='string'||!HEX64.test(secretHex))throw Error('secret must be 64 hex');
 return sha(Buffer.from(secretHex,'hex'));
}

// Mock serial (on-chain: persistentHash<CardSerial>).
export function mockSerial(design,edition){
 const e=Buffer.alloc(4);e.writeUInt32BE(edition);
 return sha(Buffer.from(design,'hex'),e);
}

export class CardIssuerMock{
 constructor(issuerCommitment){
  if(!HEX64.test(issuerCommitment??''))throw Error('commitment must be 64 hex');
  this.issuerHash=issuerCommitment;this.paused=false;
  this.designCap=new Map();this.designMinted=new Map();this.issued=new Set();this.totalIssued=0;
  this.minted=[]; // stand-in for shielded outputs: {serial, design, edition, recipient}
 }
 #authorize(secret){if(typeof secret!=='string'||!HEX64.test(secret)||commitment(secret)!==this.issuerHash)fail(MSG.AUTH);}
 setDesignCap(secret,design,cap){
  this.#authorize(secret);
  if(!HEX64.test(design??''))throw Error('design must be 64 hex');
  if(!Number.isInteger(cap)||cap<0||cap>UINT32_MAX)throw Error('cap must be a Uint<32>');
  if(this.designCap.has(design))fail(MSG.CAP_SET);
  if(!(cap>0))fail(MSG.CAP_ZERO);
  this.designCap.set(design,cap);this.designMinted.set(design,0);
 }
 mintCard(secret,design,recipient){
  this.#authorize(secret);
  if(this.paused)fail(MSG.PAUSED);
  if(!this.designCap.has(design))fail(MSG.UNKNOWN);
  const done=this.designMinted.get(design);
  if(!(done<this.designCap.get(design)))fail(MSG.SOLD_OUT);
  const edition=done+1;const serial=mockSerial(design,edition);
  if(this.issued.has(serial))fail(MSG.DUP);
  if(!HEX64.test(recipient??''))throw Error('recipient must be 64 hex');
  this.designMinted.set(design,edition);this.issued.add(serial);this.totalIssued++;
  this.minted.push({serial,design,edition,recipient});
  return serial;
 }
 rotateIssuer(secret,newCommitment){
  this.#authorize(secret);
  if(!HEX64.test(newCommitment??''))throw Error('commitment must be 64 hex');
  this.issuerHash=newCommitment;
 }
 setPaused(secret,p){this.#authorize(secret);this.paused=!!p;}
 remaining(design){return this.designCap.has(design)?this.designCap.get(design)-this.designMinted.get(design):0;}
}
