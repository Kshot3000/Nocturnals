import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DustSponsorPolicy,validateConfig,speck,REASONS as R,KNOWN_CONTRACTS} from '../sponsor/dust-sponsor.mjs';

// DUST sponsorship policy (issue #62 item 6): design + mock only, no keys,
// no wallet, no network. Every clock below is fake.
const example=JSON.parse(await readFile(new URL('../sponsor/config.example.json',import.meta.url)));
const DAY=86400000;
const A='aa'.repeat(32),B='bb'.repeat(32),C='cc'.repeat(32);
const base=()=>({
 enabled:true,unit:'SPECK',
 contracts:[{name:'dusk-rewards',address:A,entrypoints:['claimReward']},{name:'match-ledger',address:B,entrypoints:['commitMatch','revealMatch']}],
 caps:{perTxMax:'100',perPlayerDaily:'250',perPlayerDailyTx:3,globalDaily:'1000',globalDailyTx:8},
 rateLimits:{profile:{burst:1000,perSecond:1000},ip:{burst:1000,perSecond:1000}},
 dedupeWindowMs:2*DAY,alarmBps:[5000,8000,10000],
});
let hashN=0;const hash=()=>(++hashN).toString(16).padStart(64,'0');
const mk=(cfg=base(),opts={})=>{const clock={t:Date.UTC(2026,11,17,12)};const p=new DustSponsorPolicy(cfg,{now:()=>clock.t,...opts});return {p,clock};};
const req=(o={})=>({profile:'p1',ip:'198.51.100.1',contract:A,entrypoint:'claimReward',txHash:hash(),estimatedDust:'10',...o});

// The shipped example config is valid, starts disabled, and is clearly example-only.
{
 assert.match(example.status,/EXAMPLE VALUES ONLY/);
 assert.equal(example.enabled,false,'example ships with the kill switch on');
 const v=validateConfig(example);assert.equal(v.byAddress.size,3);
 for(const c of example.contracts)assert.match(c.address,/^(.)\1+$/,'example addresses are obvious placeholders');
 const p=new DustSponsorPolicy(example,{now:()=>0});
 assert.deepEqual(p.request(req({contract:example.contracts[0].address})),{approved:false,reason:R.KILLED});
 assert.doesNotMatch(JSON.stringify(example),/seed|mnemonic|private|secret/i);
 assert.deepEqual([...KNOWN_CONTRACTS].sort(),['card-issuer','dusk-rewards','match-ledger']);
}

// speck(): positive integer SPECK only.
assert.equal(speck('1'),1n);assert.equal(speck(5n),5n);
for(const v of ['0','-1','1.5','01','',' 1',1,0n,-3n,null,undefined,'1e3',{}])assert.equal(speck(v),null,String(v));

// Bad config is rejected at construction.
{
 const cases=[
  [c=>{c.extra=1;},/unknown key/],
  [c=>{c.enabled='yes';},/enabled/],
  [c=>{c.unit='DUST';},/unit/],
  [c=>{c.contracts=[];},/non-empty/],
  [c=>{c.contracts[0].name='cardano-vault';},/unknown contract/],
  [c=>{c.contracts[1].name='dusk-rewards';},/duplicate contract/],
  [c=>{c.contracts[1].address=A;},/duplicate contract address/],
  [c=>{c.contracts[0].address='AA'.repeat(32);},/address/],
  [c=>{c.contracts[0].address='abc';},/address/],
  [c=>{c.contracts[0].entrypoints=[];},/entrypoints/],
  [c=>{c.contracts[0].entrypoints=['ok','ok'];},/duplicate entrypoint/],
  [c=>{c.contracts[0].entrypoints=['bad-name'];},/entrypoint/],
  [c=>{c.contracts[0].key='x';},/unknown contract key/],
  [c=>{c.caps.perTxMax='0';},/perTxMax/],
  [c=>{c.caps.perTxMax=100;},/perTxMax/],
  [c=>{c.caps.globalDaily='-5';},/globalDaily/],
  [c=>{c.caps.perPlayerDailyTx=0;},/perPlayerDailyTx/],
  [c=>{c.caps.globalDailyTx=1.5;},/globalDailyTx/],
  [c=>{c.caps.bonus='1';},/unknown cap/],
  [c=>{c.caps.perTxMax='300';},/perTxMax exceeds/],
  [c=>{c.caps.perPlayerDaily='2000';},/perPlayerDaily exceeds/],
  [c=>{c.caps.perPlayerDailyTx=9;},/perPlayerDailyTx exceeds/],
  [c=>{delete c.rateLimits.ip;},/rateLimits/],
  [c=>{c.rateLimits.profile.perSecond=0;},/rate limit profile/],
  [c=>{c.dedupeWindowMs=1000;},/dedupeWindowMs/],
  [c=>{c.alarmBps=[0];},/alarmBps/],
  [c=>{c.alarmBps=[5000,5000];},/alarmBps/],
 ];
 for(const [edit,re] of cases){const c=base();edit(c);assert.throws(()=>new DustSponsorPolicy(c),re,re.source);}
 assert.throws(()=>new DustSponsorPolicy(null),/config must be an object/);
 assert.throws(()=>new DustSponsorPolicy(base(),{now:5}),/now/);
 assert.throws(()=>new DustSponsorPolicy(base(),{screen:'x'}),/screen/);
 assert.throws(()=>new DustSponsorPolicy(base(),{auditKey:'short'}),/auditKey/);
 assert.throws(()=>new DustSponsorPolicy(base(),{maxDedupe:0}),/maxDedupe/);
}

// Allowlist: contract address, then entrypoint per contract.
{
 const {p}=mk();
 assert.deepEqual(p.request(req()),{approved:true,reason:R.APPROVED});
 assert.equal(p.request(req({contract:C})).reason,R.CONTRACT);
 assert.equal(p.request(req({entrypoint:'release'})).reason,R.ENTRYPOINT,'operator circuits are not sponsorable');
 assert.equal(p.request(req({entrypoint:'commitMatch'})).reason,R.ENTRYPOINT,'entrypoints are per contract');
 assert.equal(p.request(req({contract:B,entrypoint:'commitMatch'})).reason,R.APPROVED);
 assert.equal(p.request(req({contract:A.toUpperCase()})).reason,R.CONTRACT,'no case folding');
}

// Malformed requests.
{
 const {p}=mk();
 for(const bad of [null,'x',req({profile:''}),req({profile:5}),req({ip:''}),req({txHash:'xyz'}),req({txHash:'ab'}),req({estimatedDust:'0'}),req({estimatedDust:10}),req({contract:undefined}),req({profile:'p'.repeat(129)})])
  assert.equal(p.request(bad).reason,R.BAD_REQUEST);
 assert.equal(p.usage().globalTx,0);
}

// Per-tx max boundary.
{
 const {p}=mk();
 assert.equal(p.request(req({estimatedDust:'100'})).reason,R.APPROVED);
 assert.equal(p.request(req({profile:'p2',estimatedDust:'101'})).reason,R.PER_TX);
}

// Per-player daily DUST cap boundary (250) and tx-count cap (3).
{
 const {p}=mk();
 assert.ok(p.request(req({estimatedDust:'100'})).approved);
 assert.ok(p.request(req({estimatedDust:'100'})).approved);
 assert.equal(p.request(req({estimatedDust:'51'})).reason,R.PLAYER_DUST);
 assert.ok(p.request(req({estimatedDust:'50'})).approved,'exactly at the cap is allowed');
 assert.equal(p.usage('p1').playerDust,250n);
 const {p:q}=mk();
 for(let i=0;i<3;i++)assert.ok(q.request(req({estimatedDust:'1'})).approved);
 assert.equal(q.request(req({estimatedDust:'1'})).reason,R.PLAYER_TX);
 assert.ok(q.request(req({profile:'p2',estimatedDust:'1'})).approved,'players are independent');
}

// Global daily DUST cap (1000) and tx-count cap (8), plus budget alarms.
{
 const alarms=[];const {p}=mk(base(),{onAlarm:a=>alarms.push(a.bps)});
 for(let i=0;i<4;i++){assert.ok(p.request(req({profile:'g'+i,estimatedDust:'100'})).approved);assert.ok(p.request(req({profile:'g'+i,estimatedDust:'100'})).approved);}
 assert.equal(p.usage().globalDust,800n);assert.deepEqual(alarms,[5000,8000]);
 assert.equal(p.request(req({profile:'g9',estimatedDust:'100'})).reason,R.GLOBAL_TX,'8 tx used');
 const c=base();c.caps.globalDailyTx=100;const al2=[];const {p:q}=mk(c,{onAlarm:a=>al2.push(a.bps)});
 for(let i=0;i<9;i++)assert.ok(q.request(req({profile:'h'+i,estimatedDust:'100'})).approved);
 assert.equal(q.request(req({profile:'h9',estimatedDust:'101'})).reason,R.PER_TX);
 assert.equal(q.request(req({profile:'h9',estimatedDust:'100'})).reason,R.APPROVED,'exactly at the global cap');
 assert.equal(q.request(req({profile:'h10',estimatedDust:'1'})).reason,R.GLOBAL_DUST);
 assert.deepEqual(al2,[5000,8000,10000],'each alarm fires once per day');
 assert.equal(q.killed,false,'caps stop spending; the kill switch stays a human decision');
}

// Day rollover (UTC) resets caps and alarms; a backward clock step does not.
{
 const alarms=[];const {p,clock}=mk(base(),{onAlarm:a=>alarms.push(a.day)});
 clock.t=Date.UTC(2026,11,17,23,59,59,999);
 for(let i=0;i<3;i++)assert.ok(p.request(req({estimatedDust:'80'})).approved);
 assert.equal(p.request(req({estimatedDust:'1'})).reason,R.PLAYER_TX);
 clock.t=Date.UTC(2026,11,18,0,0,0,0);
 assert.ok(p.request(req({estimatedDust:'80'})).approved,'new UTC day');
 assert.equal(p.usage('p1').playerTx,1);
 clock.t=Date.UTC(2026,11,17,12);
 assert.ok(p.request(req({estimatedDust:'80'})).approved);assert.ok(p.request(req({estimatedDust:'80'})).approved);
 assert.equal(p.request(req({estimatedDust:'1'})).reason,R.PLAYER_TX,'stepping back does not reopen yesterday');
 assert.equal(p.usage().day,Math.floor(Date.UTC(2026,11,18)/DAY));
}

// Rate limits: per IP and per profile token buckets over fake time.
{
 const c=base();c.rateLimits={profile:{burst:2,perSecond:0.1},ip:{burst:3,perSecond:0.5}};
 const {p,clock}=mk(c);
 assert.ok(p.request(req({profile:'r1'})).approved);
 assert.ok(p.request(req({profile:'r1'})).approved);
 const lim=p.request(req({profile:'r1'}));assert.equal(lim.reason,R.RATE_PROFILE);assert.equal(lim.retryAfter,10);
 assert.equal(p.request(req({profile:'r2'})).reason,R.RATE_IP,'IP burst 3 spent (the limited attempt counts too)');
 assert.ok(p.request(req({profile:'r2',ip:'203.0.113.9'})).approved,'other IP fine');
 clock.t+=2000;assert.ok(p.request(req({profile:'r3'})).approved,'IP refilled one token in 2 s');
 assert.equal(p.request(req({profile:'r3'})).reason,R.RATE_IP);
 clock.t+=8000;assert.ok(p.request(req({profile:'r1',ip:'192.0.2.7'})).approved,'profile refilled after 10 s');
 // Rate-limited attempts never consume budget.
 const u=p.usage();assert.equal(u.globalTx,5);
 // A limited IP does not drain the profile bucket.
 const c2=base();c2.rateLimits={profile:{burst:1,perSecond:0.001},ip:{burst:1,perSecond:0.001}};
 const {p:q}=mk(c2);
 assert.ok(q.request(req({profile:'s1'})).approved);
 assert.equal(q.request(req({profile:'s2'})).reason,R.RATE_IP);
 assert.ok(q.request(req({profile:'s2',ip:'192.0.2.8'})).approved,'s2 profile token untouched');
}

// Duplicate / replay protection inside the dedupe window.
{
 const {p,clock}=mk();
 const h=hash();
 assert.ok(p.request(req({txHash:h})).approved);
 assert.equal(p.request(req({txHash:h})).reason,R.DUPLICATE);
 assert.equal(p.request(req({txHash:h,profile:'other',ip:'192.0.2.1'})).reason,R.DUPLICATE,'replay by anyone');
 const denied=hash();
 assert.equal(p.request(req({txHash:denied,estimatedDust:'101'})).reason,R.PER_TX);
 assert.ok(p.request(req({txHash:denied,estimatedDust:'10'})).approved,'a denied hash is not burned');
 clock.t+=2*DAY-1;assert.equal(p.request(req({txHash:h})).reason,R.DUPLICATE);
 clock.t+=1;assert.ok(p.request(req({txHash:h})).approved,'expired after the window');
 const {p:small}=mk(base(),{maxDedupe:2});
 const hs=[hash(),hash(),hash()];
 for(const x of hs)assert.ok(small.request(req({txHash:x,profile:x})).approved);
 assert.equal(small.seen.size,2,'dedupe memory is bounded');
}

// Kill switch: config, manual kill/resume; checked before anything is spent.
{
 const {p}=mk();
 p.kill('incident');assert.equal(p.request(req()).reason,R.KILLED);
 assert.equal(p.usage().globalTx,0);assert.equal(p.killReason,'incident');
 p.resume();assert.ok(p.request(req()).approved);
 const c=base();c.enabled=false;const {p:q}=mk(c);
 assert.equal(q.request(req()).reason,R.KILLED);q.resume();assert.ok(q.request(req()).approved);
}

// Fair-play / abuse hook sees only the profile, contract name and entrypoint.
{
 const seen=[];const {p}=mk(base(),{screen:x=>{seen.push(x);return x.profile!=='cheater';}});
 assert.equal(p.request(req({profile:'cheater'})).reason,R.SCREENED);
 assert.ok(p.request(req()).approved);
 assert.deepEqual(seen[1],{profile:'p1',contract:'dusk-rewards',entrypoint:'claimReward'});
 const {p:q}=mk(base(),{screen:()=>'yes'});
 assert.equal(q.request(req()).reason,R.SCREENED,'only a literal true allows');
}

// Audit log: one entry per decision, no IP and no raw profile.
{
 const log=[];const {p}=mk(base(),{onAudit:e=>log.push(e),auditKey:'test-only-audit-key-0001'});
 p.request(req({profile:'secret-profile-id',ip:'198.51.100.77'}));
 p.request(req({contract:C,entrypoint:'whatever'}));
 p.request(null);
 assert.equal(log.length,3);
 const s=JSON.stringify(log);
 assert.doesNotMatch(s,/198\.51\.100|secret-profile-id|whatever/);
 assert.equal(log[0].approved,true);assert.equal(log[0].contract,'dusk-rewards');assert.match(log[0].profileRef,/^[0-9a-f]{16}$/);
 assert.equal(log[1].contract,null);assert.equal(log[1].reason,R.CONTRACT);
 assert.equal(log[2].reason,R.BAD_REQUEST);
 const log2=[];const {p:q}=mk(base(),{onAudit:e=>log2.push(e)});
 q.request(req());assert.equal('profileRef' in log2[0],false,'no profile ref without a key');
}

// Deterministic fuzz: random traffic over many days never exceeds any cap.
{
 let s=0x9e3779b9;const rnd=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/2**32;};
 const c=base();c.rateLimits={profile:{burst:4,perSecond:0.05},ip:{burst:8,perSecond:0.2}};
 c.caps={perTxMax:'120',perPlayerDaily:'300',perPlayerDailyTx:5,globalDaily:'2000',globalDailyTx:40};
 const {p,clock}=mk(c);
 const ledger=new Map();const hashes=[];const lastOk=new Map();let approved=0;
 for(let i=0;i<20000;i++){
  clock.t+=Math.floor(rnd()*30000);
  if(rnd()<0.002)p.kill('fuzz');if(rnd()<0.004)p.resume();
  const reuse=hashes.length&&rnd()<0.05;
  const r={profile:'f'+Math.floor(rnd()*30),ip:'10.0.0.'+Math.floor(rnd()*12),contract:rnd()<0.9?(rnd()<0.5?A:B):C,entrypoint:['claimReward','commitMatch','revealMatch','release'][Math.floor(rnd()*4)],txHash:reuse?hashes[Math.floor(rnd()*hashes.length)]:hash(),estimatedDust:String(1+Math.floor(rnd()*140))};
  const out=p.request(r);
  if(!out.approved)continue;
  approved++;
  assert.ok(BigInt(r.estimatedDust)<=120n);
  assert.equal(p.killed,false);
  const day=Math.floor(clock.t/DAY);
  const d=ledger.get(day)??{dust:0n,tx:0,players:new Map(),hashes:new Set()};ledger.set(day,d);
  d.dust+=BigInt(r.estimatedDust);d.tx++;
  const pl=d.players.get(r.profile)??{dust:0n,tx:0};pl.dust+=BigInt(r.estimatedDust);pl.tx++;d.players.set(r.profile,pl);
  assert.ok(d.dust<=2000n&&d.tx<=40,'global cap');
  assert.ok(pl.dust<=300n&&pl.tx<=5,'player cap');
  if(lastOk.has(r.txHash))assert.ok(clock.t-lastOk.get(r.txHash)>=2*DAY,'replay only after the dedupe window');
  lastOk.set(r.txHash,clock.t);hashes.push(r.txHash);
 }
 assert.ok(approved>100&&ledger.size>3,'fuzz exercised approvals across days: '+approved);
}

console.log('dust-sponsor tests passed');
