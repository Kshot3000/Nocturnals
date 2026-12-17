// Per-client token buckets for the match server API. In-memory and
// best-effort: they stop one client from filling every room, queue slot or
// guest-profile row, not a distributed attack. No accounts, no persistence.

export const defaultLimits=Object.freeze({
 // Every /api request: generous enough for two tabs polling every 1.5 s plus play.
 api:Object.freeze({burst:600,perSecond:10}),
 // Requests that create server state (rooms, queue tickets, seats).
 create:Object.freeze({burst:30,perSecond:0.2}),
 // Guest profiles are rows in SQLite, so they get the tightest bucket.
 profile:Object.freeze({burst:5,perSecond:1/60}),
});

const checkRule=(name,rule)=>{
 if(!rule||!Number.isFinite(rule.burst)||rule.burst<1||!Number.isFinite(rule.perSecond)||rule.perSecond<=0)throw Error('Invalid rate limit rule: '+name);
};

export class RateLimiter{
 constructor(rules=defaultLimits,{now=Date.now,maxKeys=10000}={}){
  for(const [name,rule] of Object.entries(rules))checkRule(name,rule);
  if(!Number.isInteger(maxKeys)||maxKeys<1)throw Error('maxKeys must be a positive integer');
  this.rules=rules;this.now=now;this.maxKeys=maxKeys;this.buckets=new Map();
 }
 // Spend one token from each named bucket for this client, or none at all.
 // Returns {ok:true} or {ok:false,retryAfter,limited} with retryAfter in whole
 // seconds and limited naming the empty buckets, so a client can tell a
 // profile-only limit from one that also blocks its background polling.
 take(client,names){
  const t=this.now(),entries=[];
  for(const name of names){
   const rule=this.rules[name];if(!rule)throw Error('Unknown rate limit rule: '+name);
   const key=name+'\u0000'+client;let b=this.buckets.get(key);
   // A backward clock step must not drain a bucket (or credit it twice later).
   if(b){b.tokens=Math.min(rule.burst,b.tokens+Math.max(0,t-b.at)/1000*rule.perSecond);b.at=Math.max(b.at,t);}
   else b={tokens:rule.burst,at:t};
   entries.push([key,b,rule,name]);
  }
  const short=entries.filter(([,b])=>b.tokens<1);
  if(short.length){
   for(const [key,b] of entries)this.store(key,b);
   const bucketRetryAfter=Object.fromEntries(short.map(([,b,rule,name])=>[name,Math.max(1,Math.ceil((1-b.tokens)/rule.perSecond))]));
   return {ok:false,retryAfter:Math.max(...Object.values(bucketRetryAfter)),limited:short.map(([,,,name])=>name),bucketRetryAfter};
  }
  for(const [key,b] of entries){b.tokens-=1;this.store(key,b);}
  return {ok:true};
 }
 store(key,b){
  this.buckets.delete(key);
  if(this.buckets.size>=this.maxKeys)this.sweep();
  // Still full: drop the least recently used client (Map keeps insertion order).
  while(this.buckets.size>=this.maxKeys)this.buckets.delete(this.buckets.keys().next().value);
  this.buckets.set(key,b);
 }
 // Forget buckets that have refilled completely; they behave like new clients.
 sweep(){
  const t=this.now();
  for(const [key,b] of this.buckets){
   const rule=this.rules[key.slice(0,key.indexOf('\u0000'))];
   if(b.tokens+Math.max(0,t-b.at)/1000*rule.perSecond>=rule.burst)this.buckets.delete(key);
  }
 }
 get size(){return this.buckets.size;}
}

// Which buckets a request spends from. Creation endpoints spend from two.
export function limitsFor(method,path){
 if(method!=='POST')return ['api'];
 if(path==='/api/profile')return ['api','profile'];
 if(path==='/api/rooms'||path==='/api/queue'||path==='/api/practice'||/^\/api\/tournaments(\/[a-f0-9]{16}\/join)?$/.test(path)||/^\/api\/rooms\/[A-F0-9]{12}\/join$/.test(path))return ['api','create'];
 return ['api'];
}

// The socket address, or with one trusted reverse proxy in front, the last
// X-Forwarded-For hop (the address that proxy saw). Never trust the header
// unless the operator says a proxy is there, or clients could pick their key.
export function clientKey(req,trustProxy=false){
 if(trustProxy){
  const hops=String(req.headers['x-forwarded-for']||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(hops.length)return hops[hops.length-1];
 }
 return req.socket?.remoteAddress||'unknown';
}
