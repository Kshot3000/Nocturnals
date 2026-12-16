import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DEFAULT_RATING,updateRating,rateMatch,winProbability,isProvisional,displayRating} from '../server/rating.mjs';
import {GuestProfiles} from '../server/profiles.mjs';
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b}`);

// 1. Glickman's published Glicko-2 worked example (tau 0.5): 1500/200/0.06 vs 1400/30 (win), 1550/100 (loss), 1700/300 (loss).
const ex=updateRating({rating:1500,rd:200,volatility:0.06},[{rating:1400,rd:30,score:1},{rating:1550,rd:100,score:0},{rating:1700,rd:300,score:0}]);
near(ex.rating,1464.06,0.01,'example rating');near(ex.rd,151.52,0.01,'example rd');near(ex.volatility,0.05999,0.00001,'example volatility');

// 2. Inactivity widens RD (capped at 350) without moving the rating.
const idle=updateRating({rating:1720,rd:60,volatility:0.06});assert.equal(idle.rating,1720);assert.ok(idle.rd>60);
assert.equal(updateRating({rating:1500,rd:349.9,volatility:0.06}).rd,350);

// 3. Symmetry and zero-sum direction for equal players; draws between equals do not move ratings.
const [w,l]=rateMatch(DEFAULT_RATING,DEFAULT_RATING,0);near(w.rating-1500,1500-l.rating,1e-9,'symmetric');assert.ok(w.rating>1500);near(w.rd,l.rd,1e-9,'same rd');
const [d1,d2]=rateMatch(DEFAULT_RATING,DEFAULT_RATING,'draw');near(d1.rating,1500,1e-9,'draw a');near(d2.rating,1500,1e-9,'draw b');
const [s0,s1]=rateMatch(DEFAULT_RATING,DEFAULT_RATING,1);near(s0.rating,l.rating,1e-9,'seat order');near(s1.rating,w.rating,1e-9,'seat order');

// 4. Upsets move more than expected wins; a settled player moves less than a new one.
const strong={rating:1800,rd:60,volatility:0.06},weak={rating:1400,rd:60,volatility:0.06};
const gainExpected=rateMatch(strong,weak,0)[0].rating-1800,gainUpset=rateMatch(strong,weak,1)[1].rating-1400;assert.ok(gainUpset>5*gainExpected);
assert.ok(rateMatch({...DEFAULT_RATING},weak,0)[0].rating-1500>rateMatch({rating:1500,rd:60,volatility:0.06},weak,0)[0].rating-1500);

// 5. Win probability is complementary and monotone.
near(winProbability(strong,weak)+winProbability(weak,strong),1,1e-12,'complement');near(winProbability(DEFAULT_RATING,DEFAULT_RATING),0.5,1e-12,'even');assert.ok(winProbability(strong,weak)>0.85);

// 6. Deterministic seeded stress: 2,000 random matches among 12 players keep every value finite and RD within [30,350];
//    a player who always wins ends above one who always loses.
let seed=0x5eed;const rnd=()=>((seed=Math.imul(seed^seed>>>15,0x2c1b3c6d)+0x9e3779b9>>>0)/2**32);
const pool=Array.from({length:12},()=>({...DEFAULT_RATING}));
for(let i=0;i<2000;i++){let a=Math.floor(rnd()*12),b=Math.floor(rnd()*11);if(b>=a)b++;let winner=rnd()<0.1?'draw':rnd()<0.5?0:1;if(a===0||b===0)winner=a===0?0:1;if((a===11||b===11)&&a!==0&&b!==0)winner=a===11?1:0;[pool[a],pool[b]]=rateMatch(pool[a],pool[b],winner);
 for(const p of [pool[a],pool[b]]){assert.ok(Number.isFinite(p.rating)&&Number.isFinite(p.volatility));assert.ok(p.rd>=30&&p.rd<=350);}}
assert.ok(pool[0].rating>1900&&pool[11].rating<1100,`extremes ${pool[0].rating} ${pool[11].rating}`);
assert.equal(isProvisional(DEFAULT_RATING),true);assert.ok(pool.slice(1,11).every(p=>!isProvisional(p)),"mid-table players settle below the provisional RD");

// 7. Input validation.
assert.throws(()=>updateRating({rating:'x',rd:1,volatility:1}),/Invalid/);assert.throws(()=>updateRating(DEFAULT_RATING,[{rating:1500,rd:100,score:2}]),/score/);assert.throws(()=>rateMatch(DEFAULT_RATING,DEFAULT_RATING,2),/winner/);

// 8. Profile wiring: only guest-vs-guest results move the estimate; duplicates are ignored; values survive restart.
const dir=mkdtempSync(join(tmpdir(),'nocturnals-rating-'));const path=join(dir,'r.sqlite');let profiles=new GuestProfiles(path);
try{
 const a=profiles.create(),b=profiles.create(),ida=profiles.authenticate(a.token),idb=profiles.authenticate(b.token);
 assert.deepEqual(profiles.stats(a.token).skill,{...displayRating(DEFAULT_RATING),rated:0});
 const seats=[{profile:ida,domain:'Gravebloom'},{profile:idb,domain:'Bloodmoon'}];
 assert.equal(profiles.record({id:'m1',seats,winner:0,reason:'combat',completed:1}),true);
 assert.equal(profiles.record({id:'m1',seats,winner:0,reason:'combat',completed:1}),false);
 const [ea,eb]=rateMatch(DEFAULT_RATING,DEFAULT_RATING,0);
 assert.deepEqual(profiles.stats(a.token).skill,{...displayRating(ea),rated:1});assert.deepEqual(profiles.stats(b.token).skill,{...displayRating(eb),rated:1});
 assert.equal(profiles.record({id:'m2',seats:[{profile:ida,domain:'Gravebloom'},{profile:null,domain:'Bloodmoon'}],winner:0,reason:'combat',completed:2}),true);
 assert.equal(profiles.stats(a.token).skill.rated,1);assert.equal(profiles.stats(a.token).played,2);
 profiles.close();profiles=new GuestProfiles(path);assert.deepEqual(profiles.stats(a.token).skill,{...displayRating(ea),rated:1});
 console.log('Glicko-2 reference example, symmetry, draws, upsets, win probability, 2000-match seeded stress, validation and guest profile wiring passed');
}finally{profiles.close();rmSync(dir,{recursive:true,force:true});}

// 9. A saturated expectation stays finite, and tau is validated. A 10,000-point
//    gap used to make the favourite's rating NaN, win or lose.
for(const winner of [0,1,'draw'])for(const p of rateMatch({rating:11500,rd:30,volatility:0.06},{rating:1500,rd:30,volatility:0.06},winner))
 assert.ok(Number.isFinite(p.rating)&&Number.isFinite(p.rd)&&Number.isFinite(p.volatility),`saturated ${winner}: ${JSON.stringify(p)}`);
assert.throws(()=>updateRating(DEFAULT_RATING,[{rating:1500,rd:30,score:1}],{tau:0}),/tau/);
assert.throws(()=>updateRating(DEFAULT_RATING,[{rating:1500,rd:30,score:1}],{tau:NaN}),/tau/);

// 10. The match row and both ratings commit together. If the rating step fails,
//     no match is left behind for the idempotent server retry to skip, so the
//     retry records and rates the match exactly once.
{
 const p=new GuestProfiles(':memory:');
 try{
  const a=p.create(),b=p.create(),ida=p.authenticate(a.token),idb=p.authenticate(b.token);
  const seats=[{profile:ida,domain:'Gravebloom'},{profile:idb,domain:'Bloodmoon'}];
  p.db.prepare('INSERT INTO ratings VALUES(?,?,?,?,?)').run(ida,1500,0,0.06,0); // rd 0: rating step throws
  assert.throws(()=>p.record({id:'m1',seats,winner:0,reason:'combat',completed:1}),/positive/);
  assert.equal(p.db.prepare('SELECT count(*) AS c FROM matches').get().c,0,'failed rating left a match row');
  p.db.prepare('UPDATE ratings SET rd=350 WHERE id=?').run(ida);
  assert.equal(p.record({id:'m1',seats,winner:0,reason:'combat',completed:1}),true);
  assert.equal(p.stats(a.token).skill.rated,1);assert.equal(p.stats(b.token).skill.rated,1);assert.equal(p.stats(a.token).played,1);
  console.log('Glicko-2 saturation, tau validation and atomic match+rating recording passed');
 }finally{p.close();}
}
