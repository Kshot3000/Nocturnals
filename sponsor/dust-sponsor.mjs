// DUST sponsorship POLICY for issue #62 item 6 — design + mock only.
//
// This module decides whether a sponsor service *would* pay the DUST fee for
// a player's transaction. It holds no keys, talks to no wallet or network,
// and is not wired into server/multiplayer.mjs. See docs/DUST-SPONSOR.md.
//
// Midnight's documented sponsorship flow (docs.midnight.network/guides/
// dust-sponsorship): the player proves, balances, signs and finalizes a
// transaction; the sponsor wallet then only adds a DUST fee offer and
// submits. Policy runs before the sponsor adds that offer. A real service
// must derive `contract`, `entrypoint` and `txHash` from the deserialized
// FinalizedTransaction itself, never from client-supplied JSON; this mock
// takes them as plain fields because that extraction is not built yet.
//
// Amounts are integer SPECK (1 DUST = 10^15 SPECK) as BigInt or decimal
// strings, because daily budgets overflow Number's safe integer range.
// Days are UTC days of the injected clock.

import {createHmac} from 'node:crypto';
import {RateLimiter} from '../server/rate-limit.mjs';

// The Compact contracts this repo ships under contracts/midnight/. A config
// entry naming anything else is rejected at construction.
export const KNOWN_CONTRACTS=Object.freeze(['dusk-rewards','match-ledger','card-issuer']);

export const REASONS=Object.freeze({
 APPROVED:'approved',
 KILLED:'kill-switch',
 BAD_REQUEST:'bad-request',
 RATE_IP:'rate-limited-ip',
 RATE_PROFILE:'rate-limited-profile',
 CONTRACT:'contract-not-allowed',
 ENTRYPOINT:'entrypoint-not-allowed',
 DUPLICATE:'duplicate-tx',
 PER_TX:'over-per-tx-max',
 SCREENED:'screened',
 PLAYER_DUST:'player-daily-dust-cap',
 PLAYER_TX:'player-daily-tx-cap',
 GLOBAL_DUST:'global-daily-dust-cap',
 GLOBAL_TX:'global-daily-tx-cap',
});

const DAY=86400000;
const HEX=/^[0-9a-f]+$/;
const TOP_KEYS=new Set(['status','enabled','unit','contracts','caps','rateLimits','dedupeWindowMs','alarmBps']);
const CAP_KEYS=new Set(['perTxMax','perPlayerDaily','perPlayerDailyTx','globalDaily','globalDailyTx']);
const ENTRY_KEYS=new Set(['name','address','entrypoints']);

const bad=m=>{throw Error('Invalid DUST sponsor config: '+m);};
const isAddress=s=>typeof s==='string'&&s.length>=32&&s.length<=128&&s.length%2===0&&HEX.test(s);
const isTxHash=s=>typeof s==='string'&&s.length>=32&&s.length<=128&&s.length%2===0&&HEX.test(s);
const isIdent=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(s);

// Parse a positive integer SPECK amount. Accepts BigInt or a plain decimal
// string; rejects numbers (precision), signs, decimals, zero and junk.
export function speck(v){
 if(typeof v==='bigint')return v>0n?v:null;
 if(typeof v==='string'&&/^[1-9][0-9]{0,30}$/.test(v))return BigInt(v);
 return null;
}

export function validateConfig(config){
 if(!config||typeof config!=='object'||Array.isArray(config))bad('config must be an object');
 for(const k of Object.keys(config))if(!TOP_KEYS.has(k))bad('unknown key '+k);
 if(typeof config.enabled!=='boolean')bad('enabled must be a boolean');
 if(config.unit!=='SPECK')bad('unit must be "SPECK"');
 if(!Array.isArray(config.contracts)||!config.contracts.length)bad('contracts must be a non-empty list');
 const byAddress=new Map(),names=new Set();
 for(const c of config.contracts){
  if(!c||typeof c!=='object')bad('contract entry must be an object');
  for(const k of Object.keys(c))if(!ENTRY_KEYS.has(k))bad('unknown contract key '+k);
  if(!KNOWN_CONTRACTS.includes(c.name))bad('unknown contract '+String(c.name));
  if(names.has(c.name))bad('duplicate contract '+c.name);
  if(!isAddress(c.address))bad('contract address must be lowercase even-length hex (32-128 chars): '+c.name);
  if(byAddress.has(c.address))bad('duplicate contract address');
  if(!Array.isArray(c.entrypoints)||!c.entrypoints.length)bad('entrypoints must be a non-empty list: '+c.name);
  const eps=new Set();
  for(const e of c.entrypoints){if(!isIdent(e))bad('bad entrypoint name in '+c.name);if(eps.has(e))bad('duplicate entrypoint '+e);eps.add(e);}
  names.add(c.name);byAddress.set(c.address,{name:c.name,entrypoints:eps});
 }
 const caps=config.caps;
 if(!caps||typeof caps!=='object')bad('caps missing');
 for(const k of Object.keys(caps))if(!CAP_KEYS.has(k))bad('unknown cap '+k);
 const parsed={};
 for(const k of ['perTxMax','perPlayerDaily','globalDaily']){parsed[k]=speck(caps[k]);if(parsed[k]===null)bad(k+' must be a positive integer SPECK string');}
 for(const k of ['perPlayerDailyTx','globalDailyTx']){if(!Number.isSafeInteger(caps[k])||caps[k]<1)bad(k+' must be a positive integer');parsed[k]=caps[k];}
 if(parsed.perTxMax>parsed.perPlayerDaily)bad('perTxMax exceeds perPlayerDaily');
 if(parsed.perPlayerDaily>parsed.globalDaily)bad('perPlayerDaily exceeds globalDaily');
 if(parsed.perPlayerDailyTx>parsed.globalDailyTx)bad('perPlayerDailyTx exceeds globalDailyTx');
 const rl=config.rateLimits;
 if(!rl||typeof rl!=='object'||Object.keys(rl).sort().join()!=='ip,profile')bad('rateLimits must have exactly profile and ip');
 for(const k of ['profile','ip']){const r=rl[k];if(!r||!Number.isFinite(r.burst)||r.burst<1||!Number.isFinite(r.perSecond)||r.perSecond<=0)bad('bad rate limit '+k);}
 const dedupeWindowMs=config.dedupeWindowMs;
 if(!Number.isSafeInteger(dedupeWindowMs)||dedupeWindowMs<DAY)bad('dedupeWindowMs must be an integer of at least one day');
 const alarmBps=config.alarmBps??[];
 if(!Array.isArray(alarmBps)||alarmBps.some(b=>!Number.isInteger(b)||b<1||b>10000)||new Set(alarmBps).size!==alarmBps.length)bad('alarmBps must be unique integers 1..10000');
 return {enabled:config.enabled,byAddress,caps:parsed,rateLimits:{profile:{...rl.profile},ip:{...rl.ip}},dedupeWindowMs,alarmBps:[...alarmBps].sort((a,b)=>a-b)};
}

export class DustSponsorPolicy{
 // options: now (clock, ms), screen (fair-play/abuse hook: returns true to
 // allow), onAudit (receives one entry per decision; no IP, no raw profile),
 // onAlarm (budget threshold crossings), auditKey (HMAC key for a
 // pseudonymous profile ref in audit entries; omitted entirely if absent),
 // maxDedupe (bound on remembered tx hashes).
 constructor(config,{now=Date.now,screen=null,onAudit=null,onAlarm=null,auditKey=null,maxDedupe=100000}={}){
  this.cfg=validateConfig(config);
  if(typeof now!=='function')throw Error('now must be a function');
  for(const [n,f] of [['screen',screen],['onAudit',onAudit],['onAlarm',onAlarm]])if(f!==null&&typeof f!=='function')throw Error(n+' must be a function');
  if(auditKey!==null&&(typeof auditKey!=='string'||auditKey.length<16))throw Error('auditKey must be a string of at least 16 chars');
  if(!Number.isInteger(maxDedupe)||maxDedupe<1)throw Error('maxDedupe must be a positive integer');
  this.now=now;this.screen=screen;this.onAudit=onAudit;this.onAlarm=onAlarm;this.auditKey=auditKey;this.maxDedupe=maxDedupe;
  this.killed=!this.cfg.enabled;this.killReason=this.cfg.enabled?null:'disabled in config';
  this.limiter=new RateLimiter(this.cfg.rateLimits,{now});
  this.seen=new Map(); // txHash -> expiry ms (insertion order = age)
  this.day=null;this.resetDay(0);
 }
 resetDay(day){
  this.day=day;this.global={dust:0n,tx:0};this.players=new Map();this.alarmed=new Set();
 }
 kill(reason='manual'){this.killed=true;this.killReason=String(reason);}
 resume(){this.killed=false;this.killReason=null;}
 // Read-only view for dashboards/tests.
 usage(profile){
  const p=profile!=null?this.players.get(profile):null;
  return {day:this.day,globalDust:this.global.dust,globalTx:this.global.tx,playerDust:p?.dust??0n,playerTx:p?.tx??0,killed:this.killed};
 }
 request(req){
  const t=this.now();
  // A backward clock step never reopens a spent day.
  const day=Math.floor(t/DAY);
  if(day>this.day)this.resetDay(day);
  const r=this.decide(req,t);
  this.audit(req,r,t);
  return r;
 }
 decide(req,t){
  const R=REASONS,no=(reason,extra)=>({approved:false,reason,...extra});
  if(!req||typeof req!=='object')return no(R.BAD_REQUEST);
  const {profile,ip,contract,entrypoint,txHash}=req,amount=speck(req.estimatedDust);
  if(typeof profile!=='string'||!profile||profile.length>128||typeof ip!=='string'||!ip||ip.length>64||typeof contract!=='string'||typeof entrypoint!=='string'||!isTxHash(txHash)||amount===null)return no(R.BAD_REQUEST);
  if(this.killed)return no(R.KILLED);
  // Rate limits count attempts, approved or not. IP first, so a limited IP
  // does not also drain the profile bucket.
  const ipr=this.limiter.take(ip,['ip']);
  if(!ipr.ok)return no(R.RATE_IP,{retryAfter:ipr.retryAfter});
  const pr=this.limiter.take(profile,['profile']);
  if(!pr.ok)return no(R.RATE_PROFILE,{retryAfter:pr.retryAfter});
  const entry=this.cfg.byAddress.get(contract);
  if(!entry)return no(R.CONTRACT);
  if(!entry.entrypoints.has(entrypoint))return no(R.ENTRYPOINT);
  this.expireSeen(t);
  if(this.seen.has(txHash))return no(R.DUPLICATE);
  const caps=this.cfg.caps;
  if(amount>caps.perTxMax)return no(R.PER_TX);
  if(this.screen&&this.screen({profile,contract:entry.name,entrypoint})!==true)return no(R.SCREENED);
  const p=this.players.get(profile)??{dust:0n,tx:0};
  if(p.tx+1>caps.perPlayerDailyTx)return no(R.PLAYER_TX);
  if(p.dust+amount>caps.perPlayerDaily)return no(R.PLAYER_DUST);
  if(this.global.tx+1>caps.globalDailyTx)return no(R.GLOBAL_TX);
  if(this.global.dust+amount>caps.globalDaily)return no(R.GLOBAL_DUST);
  // Commit: approval reserves budget immediately. Midnight collects fees in
  // the guaranteed phase, so a later fallible-phase failure still costs DUST;
  // there is deliberately no refund path.
  p.dust+=amount;p.tx+=1;this.players.set(profile,p);
  this.global.dust+=amount;this.global.tx+=1;
  this.remember(txHash,t);
  this.checkAlarms();
  return {approved:true,reason:R.APPROVED};
 }
 expireSeen(t){
  for(const [h,exp] of this.seen){if(exp>t)break;this.seen.delete(h);}
 }
 remember(txHash,t){
  this.seen.set(txHash,t+this.cfg.dedupeWindowMs);
  while(this.seen.size>this.maxDedupe)this.seen.delete(this.seen.keys().next().value);
 }
 checkAlarms(){
  for(const bps of this.cfg.alarmBps){
   if(this.alarmed.has(bps))continue;
   if(this.global.dust*10000n>=this.cfg.caps.globalDaily*BigInt(bps)){
    this.alarmed.add(bps);
    this.onAlarm?.({day:this.day,bps,globalDust:this.global.dust,globalDaily:this.cfg.caps.globalDaily});
   }
  }
 }
 audit(req,r,t){
  if(!this.onAudit)return;
  const ok=req&&typeof req==='object';
  const entry=ok&&typeof req.contract==='string'?this.cfg.byAddress.get(req.contract):null;
  const e={at:t,day:this.day,approved:r.approved,reason:r.reason,contract:entry?.name??null,entrypoint:entry&&entry.entrypoints.has(req.entrypoint)?req.entrypoint:null,txHash:ok&&isTxHash(req.txHash)?req.txHash:null,estimatedDust:ok&&speck(req.estimatedDust)!==null?String(speck(req.estimatedDust)):null};
  if(this.auditKey&&ok&&typeof req.profile==='string')e.profileRef=createHmac('sha256',this.auditKey).update(req.profile).digest('hex').slice(0,16);
  this.onAudit(e);
 }
}
