import assert from 'node:assert/strict';
import {RateLimiter,defaultLimits,limitsFor,clientKey} from '../server/rate-limit.mjs';
import {createMatchServer} from '../server/multiplayer.mjs';

// Token buckets with a fake clock.
let t=0;const now=()=>t;
const rl=new RateLimiter({a:{burst:3,perSecond:1},b:{burst:1,perSecond:0.5}},{now});
for(let i=0;i<3;i++)assert.ok(rl.take('x',['a']).ok);
assert.deepEqual(rl.take('x',['a']),{ok:false,retryAfter:1,limited:['a'],bucketRetryAfter:{a:1}});
assert.ok(rl.take('y',['a']).ok,'clients are independent');
t+=1000;assert.ok(rl.take('x',['a']).ok,'one token refills per second');
assert.equal(rl.take('x',['a']).ok,false);
t+=60000;for(let i=0;i<3;i++)assert.ok(rl.take('x',['a']).ok,'refill caps at burst');
assert.equal(rl.take('x',['a']).ok,false);
// A denied multi-bucket request spends nothing from any bucket.
t+=60000;assert.ok(rl.take('z',['a','b']).ok);
const denied=rl.take('z',['a','b']);assert.equal(denied.ok,false);assert.equal(denied.retryAfter,2);
assert.ok(rl.take('z',['a']).ok&&rl.take('z',['a']).ok,'bucket a still had two tokens');
assert.equal(rl.take('z',['a']).ok,false);
assert.throws(()=>rl.take('x',['nope']),/Unknown rate limit rule/);
for(const bad of [{burst:0,perSecond:1},{burst:1,perSecond:0},{burst:NaN,perSecond:1},null])assert.throws(()=>new RateLimiter({bad}),/Invalid rate limit rule/);
assert.throws(()=>new RateLimiter(defaultLimits,{maxKeys:0}),/maxKeys/);

// Memory stays bounded: refilled buckets are swept, then the oldest client is evicted.
t=0;const small=new RateLimiter({a:{burst:2,perSecond:1}},{now,maxKeys:3});
for(const c of ['c1','c2','c3'])small.take(c,['a']);
assert.equal(small.size,3);
small.take('c4',['a']);assert.equal(small.size,3);assert.ok(!small.buckets.has('a\u0000c1'),'oldest evicted');
t+=5000;small.sweep();assert.equal(small.size,0,'full buckets are forgotten');
small.take('c5',['a']);small.take('c5',['a']);assert.equal(small.take('c5',['a']).ok,false);
for(let i=0;i<50;i++)small.take('flood'+i,['a']);
assert.equal(small.size,3);

// Defaults never block one honest player: two tabs polling state every 1.5 s
// plus a queue poll and an action a second, for an hour.
t=0;const real=new RateLimiter(defaultLimits,{now});
assert.ok(real.take('p',limitsFor('POST','/api/profile')).ok);
assert.ok(real.take('p',limitsFor('POST','/api/queue')).ok);
for(let ms=0;ms<3600000;ms+=500){t=ms;assert.ok(real.take('p',['api']).ok,'honest polling blocked at '+ms);}
// ...but one address cannot mint guest profiles or rooms without limit.
t=0;const abuse=new RateLimiter(defaultLimits,{now});
let profiles=0;for(let i=0;i<1000;i++)if(abuse.take('bot',limitsFor('POST','/api/profile')).ok)profiles++;
assert.equal(profiles,defaultLimits.profile.burst);
let rooms=0;for(let i=0;i<1000;i++)if(abuse.take('bot',limitsFor('POST','/api/rooms')).ok)rooms++;
assert.equal(rooms,defaultLimits.create.burst);

assert.deepEqual(limitsFor('GET','/api/rooms/ABCDEF012345/state'),['api']);
assert.deepEqual(limitsFor('POST','/api/rooms/ABCDEF012345/action'),['api']);
assert.deepEqual(limitsFor('POST','/api/rooms/ABCDEF012345/join'),['api','create']);
assert.deepEqual(limitsFor('POST','/api/queue/cancel'),['api']);
const fake={headers:{'x-forwarded-for':'203.0.113.9, 198.51.100.7'},socket:{remoteAddress:'10.0.0.2'}};
assert.equal(clientKey(fake),'10.0.0.2','forwarded header ignored by default');
assert.equal(clientKey(fake,true),'198.51.100.7','last hop with one trusted proxy');
assert.equal(clientKey({headers:{},socket:{remoteAddress:'10.0.0.3'}},true),'10.0.0.3');
// A backward clock step neither drains a bucket nor credits it twice.
t=3600000;const stepped=new RateLimiter(defaultLimits,{now});
assert.ok(stepped.take('s',limitsFor('POST','/api/profile')).ok);
t=0;assert.ok(stepped.take('s',limitsFor('POST','/api/profile')).ok,'1 h backward step keeps remaining profile tokens');
// The empty bucket is named, so polling can continue past a profile limit.
t=0;const scoped=new RateLimiter(defaultLimits,{now});
for(let i=0;i<5;i++)assert.ok(scoped.take('q',limitsFor('POST','/api/profile')).ok);
assert.deepEqual(scoped.take('q',limitsFor('POST','/api/profile')),{ok:false,retryAfter:60,limited:['profile'],bucketRetryAfter:{profile:60}});
assert.ok(scoped.take('q',['api']).ok,'state poll still allowed at the same instant');
const client=await (await import('node:fs/promises')).readFile(new URL('../online.js',import.meta.url),'utf8');
assert.ok(client.includes("data.limited.includes('api')")&&client.includes('bucketRetryAfter?.api'),'client only backs off polling for an api-bucket 429');
console.log('Rate limiter buckets, refill, all-or-nothing spending, bounded memory and client keys passed');

// Over HTTP: 429 with Retry-After, other clients and endpoints unaffected.
t=0;
const limiter=new RateLimiter({api:{burst:50,perSecond:1},create:{burst:2,perSecond:0.1},profile:{burst:1,perSecond:0.01}},{now});
const server=createMatchServer({limiter,trustProxy:true});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const post=(path,body,ip='192.0.2.1')=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':ip},body:JSON.stringify(body)});
try{
 assert.equal((await post('/api/profile',{})).status,201);
 const blocked=await post('/api/profile',{});assert.equal(blocked.status,429);
 assert.equal(blocked.headers.get('retry-after'),'100');const body=await blocked.json();assert.equal(body.error,'Too many requests');assert.equal(body.retryAfter,100);assert.deepEqual(body.limited,['profile'],'profile-only 429 names its bucket');
 assert.equal((await post('/api/profile',{},'192.0.2.2')).status,201,'a different client is unaffected');
 assert.equal((await post('/api/rooms',{domain:'Umbral'})).status,201);
 const second=await post('/api/rooms',{domain:'Umbral'});assert.equal(second.status,201);const room=await second.json();
 assert.equal((await post('/api/rooms',{domain:'Umbral'})).status,429,'third room from one client in a burst');
 const state=await fetch(base+'/api/rooms/'+room.room+'/state',{headers:{authorization:'Bearer '+room.token,'x-forwarded-for':'192.0.2.1'}});
 assert.equal(state.status,200,'polling continues while creation is limited');
 assert.equal((await fetch(base+'/online.html')).status,200,'static files are not limited');
 let last;for(let i=0;i<60;i++)last=await fetch(base+'/api/queue/status',{headers:{'x-forwarded-for':'192.0.2.3'}});
 assert.equal(last.status,429,'general API bucket applies to every endpoint');
 t+=10000;assert.equal((await post('/api/rooms',{domain:'Umbral'})).status,201,'refills with time');
 console.log('HTTP 429 with Retry-After, per-client isolation and refill passed');
}finally{await new Promise(r=>server.close(r));}
