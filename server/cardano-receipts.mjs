// Server-only settlement foundation. Trusted indexer adapter must independently
// obtain chain data; do not pass transaction JSON received from a buyer.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {isMainnetPaymentAddress} from '../payments/validate.mjs';
const units={ADA:'lovelace',NIGHT:'0691b2fecca1ac4f53cb6dfb00b7013e561d1f34403b957cbb5af1fa4e49474854',USDCx:'1f3aec8bfe7ea4fe14c5f121e2a92e301afe414147860d557cac7e345553444378'};
const amount=x=>{if(typeof x!=='string'||!/^([1-9][0-9]{0,19}|0)$/.test(x))throw Error('Invalid atomic quantity');return BigInt(x);};
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
export class ReceiptStore{
 constructor(path=':memory:'){
  this.db=new DatabaseSync(path);
  this.db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, recipient TEXT NOT NULL, buyer TEXT NOT NULL, unit TEXT NOT NULL, quantity TEXT NOT NULL, minAda TEXT NOT NULL, expiry INTEGER NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL, tx TEXT, output_index INTEGER, UNIQUE(tx,output_index));');
 }
 create({recipient,buyer,currency,quantity,minAda,now=Date.now(),ttlMs=900000}){
  if(!isMainnetPaymentAddress(recipient)||!isMainnetPaymentAddress(buyer))throw Error('Invalid mainnet address');
  const unit=units[currency];if(!unit||amount(quantity)<=0n||amount(minAda)<=0n||!Number.isSafeInteger(now)||!Number.isSafeInteger(ttlMs)||ttlMs<60000||ttlMs>3600000)throw Error('Invalid quote');
  if(unit==='lovelace'&&amount(quantity)<amount(minAda))throw Error('ADA quote below minimum output');
  const id=randomBytes(24).toString('hex');
  this.db.prepare('INSERT INTO orders(id,recipient,buyer,unit,quantity,minAda,expiry,created,status) VALUES(?,?,?,?,?,?,?,?,?)').run(id,recipient,buyer,unit,quantity,minAda,now+ttlMs,now,'pending');
  return this.get(id);
 }
 get(id){return this.db.prepare('SELECT * FROM orders WHERE id=?').get(id);}
 async verify(id,txHash,index,provider,{confirmations=15}={}){
  const order=this.get(id);
  if(!order||!hash(txHash)||!Number.isSafeInteger(index)||index<0||!Number.isSafeInteger(confirmations)||confirmations<15)throw Error('Invalid receipt request');
  if(order.status!=='pending'){if(order.tx===txHash&&order.output_index===index)return order;throw Error('Order already settled');}
  const tx=await provider.getConfirmedTransaction(txHash);
  if(!tx||tx.hash!==txHash||tx.network!=='mainnet'||!tx.valid||!Number.isSafeInteger(tx.confirmations)||tx.confirmations<confirmations||!Number.isSafeInteger(tx.timestampMs)||tx.timestampMs<order.created||tx.timestampMs>order.expiry)throw Error('Payment not confirmed within order window');
  // Adapter normalizes authenticated transaction metadata and outputs.
  if(tx.orderId!==id||!tx.authorizedBuyerAddresses?.includes(order.buyer))throw Error('Payment not bound to this order and buyer');
  const out=tx.outputs?.find(x=>x.index===index);
  if(!out||out.address!==order.recipient||!Array.isArray(out.amounts))throw Error('Wrong treasury output');
  const balances=new Map();for(const a of out.amounts){if(balances.has(a.unit))throw Error('Duplicate currency');balances.set(a.unit,amount(a.quantity));}
  if(balances.get(order.unit)!==amount(order.quantity)||(balances.get('lovelace')??0n)<amount(order.minAda))throw Error('Incorrect amount or currency');
  if([...balances.keys()].some(u=>u!==order.unit&&u!=='lovelace'))throw Error('Unexpected asset in payment output');
  // The unique output constraint and single conditional statement prevent replay/race.
  try{const result=this.db.prepare("UPDATE orders SET status='confirmed_unfulfilled', tx=?, output_index=? WHERE id=? AND status='pending'").run(txHash,index,id);if(result.changes!==1)throw Error('Order already settled');}catch(e){if(String(e.message).includes('UNIQUE'))throw Error('Payment output already claimed');throw e;}
  return this.get(id);
 }
 close(){this.db.close();}
}
