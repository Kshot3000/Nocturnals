// Self-play balance report for the six free starter decks.
//   node tools/balance-sim.mjs [gamesPerOrderedPairing=50] [seed=1]
// Both seats use the same simple greedy policy, so the numbers compare deck and
// god strength and first-seat advantage under identical play. They are a
// playtest signal for catching outliers, not competitive balance evidence.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {game,domains} from '../engine.js';

const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
export const catalog=()=>[...load('first-night.json'),...load('awakening.json')];
export const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};

// Greedy turn for whichever seat is active: finish the duel if possible, spend
// Moonlight on the most expensive legal play (ascending first), then attack
// (the Nightcaller whenever legal), invoke the god, and pass. Spells pick
// their target with the engine's aiOption().
export function playTurn(d){
 const {s}=d;
 // A pending choice (Skysplit's split damage, The Rent Is Due) blocks every
 // other action including end(), so answer it with the engine's own AI choice
 // instead of stalling the duel to the turn cap. Today's starters hold no such
 // card, but the bot must not depend on that.
 d.settle();
 // Rites and Nightmares take the option the engine's aiOption() rates best
 // (or are held when every option hurts the caster), so damage never lands
 // on the bot's own monsters just because friendly targets are listed first.
 // Eclipse Shard and Offering follow the practice AI (aiShard, aiOffer).
 // A spell that would kill one of the bot's own ready attackers waits until
 // after the attacks (aiHoldsFire), with its Moonlight kept back.
 const held=new Set();
 const casts=holdFire=>{
  for(let n=0;n<40&&s.phase==='duel';n++){
   const p=s.players[s.active];
   if(d.winningStrikes().length){for(const {slot} of d.winningStrikes())d.attack(slot,-1);return;}
   if(d.aiShard())d.shard();
   {const gift=d.aiOffer();if(gift>=0)d.offer(gift);}
   const spells=new Map(),keep=new Map();
   const plays=p.hand.flatMap((c,i)=>d.options(i).map((o,j)=>({i,j,o,c})))
    .filter(({c,i,j,o})=>{if(c.type!=='Rite'&&c.type!=='Nightmare')return true;if(!spells.has(i))spells.set(i,d.aiOption(i));if(spells.get(i)!==j)return false;if(holdFire&&d.aiHoldsFire(i,j)){held.add(c);keep.set(i,Math.max(keep.get(i)||0,o.cost));return false;}return true;})
    .filter(({o})=>o.cost<=p.moon-[...keep.values()].reduce((x,y)=>x+y,0))
    .sort((a,b)=>(held.has(b.c)?100:0)-(held.has(a.c)?100:0)+(b.o.kind==='ascend'?5:0)+b.c.cost-(a.o.kind==='ascend'?5:0)-a.c.cost);
   if(!plays.length)break;
   if(!holdFire)held.delete(plays[0].c);
   d.play(plays[0].i,plays[0].j);
   d.settle();
  }
 };
 casts(true);
 for(let i=0;i<5&&s.phase==='duel';i++){const t=d.targets(i);if(t.length)d.attack(i,t.includes(-1)?-1:t[0]);}
 if(s.phase==='duel')casts(false);
 if(s.phase==='duel'){d.rite(0);d.end();}
}

// One duel between two starter decks. Returns {winner: 0|1|'draw'|null, rounds, finished};
// winner is null when the turn cap stops an unfinished duel.
export function duel(cards,first,second,seed,maxTurns=200){
 const rng=lcg(seed),d=game(cards,first,rng,null,second,null);
 d.start([]);
 for(let t=0;d.s.phase==='duel'&&t<maxTurns;t++)playTurn(d);
 return {winner:d.s.phase==='finished'?(d.s.winner===0||d.s.winner===1?d.s.winner:'draw'):null,rounds:d.s.round,finished:d.s.phase==='finished'};
}

// games per ordered pairing, all 36 ordered pairings (each domain also plays a mirror).
// Counts must be positive whole numbers: NaN, zero, negative or fractional input
// would otherwise print a plausible-looking but meaningless report.
export function checkCount(name,value){
 if(!Number.isSafeInteger(value)||value<1)throw new RangeError(name+' must be a positive whole number, got '+value);
 return value;
}
export function parseArgs(argv){
 if(argv.length>2)throw new RangeError('expected at most gamesPerOrderedPairing and seed, got '+argv.length+' arguments');
 const num=(raw,fallback,name)=>{
  if(raw===undefined)return fallback;
  if(!/^\d+$/.test(String(raw)))throw new RangeError(name+' must be a positive whole number, got '+JSON.stringify(raw));
  return checkCount(name,Number(raw));
 };
 return {games:num(argv[0],50,'gamesPerOrderedPairing'),seed:num(argv[1],1,'seed')};
}

export function simulate(cards,games=50,seed=1){
 checkCount('games',games);checkCount('seed',seed);
 const wins={},played={};let firstSeatWins=0,decided=0,draws=0,rounds=0,total=0,unfinished=0;
 for(const a of domains){wins[a]={};played[a]={};for(const b of domains){wins[a][b]=0;played[a][b]=0;}}
 for(const a of domains)for(const b of domains)for(let g=0;g<games;g++){
  const r=duel(cards,a,b,seed*1000003+domains.indexOf(a)*7919+domains.indexOf(b)*104729+g);
  total++;rounds+=r.rounds;
  if(a!==b){played[a][b]++;played[b][a]++;}
  if(!r.finished){unfinished++;continue;}
  if(r.winner==='draw'){draws++;continue;}
  decided++;if(r.winner===0)firstSeatWins++;
  if(a!==b)wins[r.winner===0?a:b][r.winner===0?b:a]++;
 }
 const domainStats=domains.map(a=>{
  const w=domains.reduce((n,b)=>n+wins[a][b],0),p=domains.reduce((n,b)=>n+played[a][b],0);
  return {domain:a,wins:w,played:p,rate:p?w/p:0};
 });
 return {games,seed,total,decided,draws,unfinished,firstSeatRate:decided?firstSeatWins/decided:0,avgRounds:total?rounds/total:0,wins,played,domainStats};
}

export function report(r){
 const pct=x=>(100*x).toFixed(1).padStart(5)+'%',cell=(a,b)=>a===b?'  --  ':pct(r.played[a][b]?r.wins[a][b]/r.played[a][b]:0);
 const lines=['Balance self-play: '+r.total+' duels ('+r.games+' per ordered pairing), seed '+r.seed,
  'First-seat win rate: '+pct(r.firstSeatRate)+'   draws: '+r.draws+'   unfinished: '+r.unfinished+'   average rounds: '+r.avgRounds.toFixed(1),'',
  'Row win rate against column (mirrors excluded):','            '+domains.map(d=>d.slice(0,9).padStart(9)+' ').join('')];
 for(const a of domains)lines.push(a.padEnd(12)+domains.map(b=>cell(a,b)+' ').join(''));
 lines.push('','Overall win rate by starter deck:');
 for(const s of [...r.domainStats].sort((a,b)=>b.rate-a.rate))lines.push('  '+s.domain.padEnd(10)+pct(s.rate)+'  ('+s.wins+'/'+s.played+')'+(Math.abs(s.rate-.5)>.1?'   <- outside 40-60%':''));
 return lines.join('\n');
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 let args;
 try{args=parseArgs(process.argv.slice(2));}
 catch(e){console.error(e.message+'\nUsage: node tools/balance-sim.mjs [gamesPerOrderedPairing=50] [seed=1]');process.exit(2);}
 console.log(report(simulate(catalog(),args.games,args.seed)));
}
