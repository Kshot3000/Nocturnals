// Per-card balance evidence across the whole catalog.
//   node tools/card-sim.mjs [games=3000] [seed=1] [--json] [--bot=greedy|easy|normal|hard]
// Each duel pits two random legal decks (a few random picks, then the Deck
// Forge filler completeDeck) against each other, with the same bot on both
// seats: by default the greedy bot of tools/balance-sim.mjs, or with --bot
// one of the practice AI levels from ai.js (Normal is the opponent players
// meet, so it is the better signal; it is slower). For every card it records:
//   deck win rate:   wins of decks that held the card / games those decks played
//   played win rate: wins of the seat after it played the card / games it was played
// Played win rate is biased toward cheap cards (expensive cards are only cast in
// long games) so outliers are judged on deck win rate, against the other cards
// of the same patron domain, with a Wilson 95% interval. This is a playtest
// signal for Sol to look at, not a verdict: the bot is simple and decks are random.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {game,domains,supported} from '../engine.js';
import {completeDeck} from '../deck-tools.js';
import {playTurn,lcg,checkCount} from './balance-sim.mjs';
import {levels,runAI} from '../ai.js';

export const bots=Object.freeze(['greedy',...levels]);

const load=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url))).cards;
export const SETS=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'];
export const fullCatalog=()=>SETS.flatMap(set=>load(set+'.json'));

// A random legal 30-slot deck: up to `seeds` random supported cards of the
// domain or Moonless, then completeDeck fills the curve.
export function randomDeck(cards,domain,rng,seeds=8){
 const pool=cards.filter(c=>supported(c)&&(c.domain===domain||c.domain==='Moonless'));
 const ids=[],counts=new Map();let slots=0;
 for(let n=0;n<seeds*4&&ids.length<seeds;n++){
  const c=pool[Math.floor(rng()*pool.length)],w=c.type==='Nightmare'?2:1,k=counts.get(c.id)||0;
  if(k>=c.maxCopies||slots+w>30)continue;
  counts.set(c.id,k+1);slots+=w;ids.push(c.id);
 }
 return completeDeck(cards,domain,ids,{random:rng});
}

// One duel between two given decks. Returns the winner (0, 1, 'draw' or null
// when the turn cap stops it) and the card ids each seat played from hand.
export function cardDuel(cards,a,b,seed,maxTurns=200,bot='greedy'){
 if(!bots.includes(bot))throw new RangeError('unknown bot '+JSON.stringify(bot));
 const d=game(cards,a.domain,lcg(seed),a.deck,b.domain,b.deck),{s}=d;
 const played=[new Set(),new Set()];
 // Count a card as played from the engine's public 'play' events (hand size
 // is no signal: draw effects refill it). The practice AI plays through the
 // engine's own closures, so wrapping d.play would miss its cards. The event
 // list keeps only the newest 200, so it is read after every turn.
 let seen=0;
 const collect=()=>{for(const e of s.events)if(e.seq>seen&&e.type==='play'&&(e.seat===0||e.seat===1))played[e.seat].add(e.card.id);seen=s.eventSeq;};
 d.start([]);
 // The AI levels get their own seeded stream, so the duel stays reproducible.
 const think=lcg(seed*2246822519+1);
 for(let t=0;s.phase==='duel'&&t<maxTurns;t++){
  if(bot==='greedy'){playTurn(d);collect();continue;}
  // A pending choice blocks every action; answer it the engine's way, as the
  // match server does on a timeout, then let the AI play its turn.
  d.settle();if(s.phase!=='duel'){collect();break;}
  const active=s.active;
  runAI(d,bot,think,active);
  // An AI that leaves the turn open would stall the duel to the cap.
  if(s.phase==='duel'&&s.active===active&&!s.pending)d.end();
  collect();
 }
 const winner=s.phase==='finished'?(s.winner===0||s.winner===1?s.winner:'draw'):null;
 return {winner,rounds:s.round,played:played.map(x=>[...x])};
}

// Wilson score interval at 95%.
export function wilson(wins,n,z=1.96){
 if(!n)return [0,1];
 const p=wins/n,den=1+z*z/n,mid=(p+z*z/(2*n))/den,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
 return [Math.max(0,mid-half),Math.min(1,mid+half)];
}

export function simulateCards(cards,games=3000,seed=1,bot='greedy'){
 if(!bots.includes(bot))throw new RangeError('unknown bot '+JSON.stringify(bot));
 checkCount('games',games);checkCount('seed',seed);
 const rng=lcg(seed*2654435761),stats=new Map(),dom={};
 const row=id=>{let r=stats.get(id);if(!r)stats.set(id,r={id,decks:0,deckWins:0,played:0,playedWins:0,byDomain:{}});return r;};
 for(const d of domains)dom[d]={games:0,wins:0};
 let decided=0,draws=0,unfinished=0,firstSeat=0,rounds=0;
 for(let g=0;g<games;g++){
  const A=domains[Math.floor(rng()*domains.length)],B=domains[Math.floor(rng()*domains.length)];
  const sides=[{domain:A,deck:randomDeck(cards,A,rng)},{domain:B,deck:randomDeck(cards,B,rng)}];
  const r=cardDuel(cards,sides[0],sides[1],Math.floor(rng()*2147483646)+1,200,bot);
  rounds+=r.rounds;
  if(r.winner===null){unfinished++;continue;}
  if(r.winner==='draw'){draws++;continue;}
  decided++;if(r.winner===0)firstSeat++;
  for(const seat of [0,1]){
   const won=r.winner===seat?1:0,side=sides[seat];
   dom[side.domain].games++;dom[side.domain].wins+=won;
   for(const id of new Set(side.deck)){const x=row(id);x.decks++;x.deckWins+=won;x.byDomain[side.domain]=(x.byDomain[side.domain]||0)+1;}
   for(const id of r.played[seat]){const x=row(id);x.played++;x.playedWins+=won;}
  }
 }
 const byId=new Map(cards.map(c=>[c.id,c]));
 const rows=[...stats.values()].map(x=>{const c=byId.get(x.id);return {...x,name:c.name,domain:c.domain,type:c.type,cost:c.cost,
  deckRate:x.decks?x.deckWins/x.decks:0,playedRate:x.played?x.playedWins/x.played:0,interval:wilson(x.deckWins,x.decks)};});
 const missing=cards.filter(c=>supported(c)&&!stats.has(c.id)).map(c=>c.id);
 return {games,seed,bot,decided,draws,unfinished,firstSeatRate:decided?firstSeat/decided:0,avgRounds:games?rounds/games:0,domains:dom,rows,missing};
}

// A card's baseline is the deck win rate of the domains whose decks held it
// (a Moonless card is weighted by where it went). It is an outlier when its
// whole 95% interval sits more than `band` away from that baseline, with at
// least `min` decks. One card is a thirtieth of a random deck, so even strong
// cards move deck win rate by only a few points; the default band is 2.
export function outliers(r,{band=.02,min=200}={}){
 const base=d=>{const x=r.domains[d];return x?.games?x.wins/x.games:.5;};
 const ref=c=>{const n=Object.values(c.byDomain).reduce((a,b)=>a+b,0);return n?Object.entries(c.byDomain).reduce((t,[d,k])=>t+k*base(d),0)/n:.5;};
 const hot=[],cold=[];
 for(const c of r.rows){if(c.decks<min)continue;const b=ref(c);
  if(c.interval[0]>b+band)hot.push({...c,base:b});else if(c.interval[1]<b-band)cold.push({...c,base:b});}
 hot.sort((a,b)=>b.deckRate-a.deckRate);cold.sort((a,b)=>a.deckRate-b.deckRate);
 return {hot,cold};
}

export function cardReport(r,opts){
 const pct=x=>(100*x).toFixed(1)+'%',{hot,cold}=outliers(r,opts);
 const line=c=>'  '+c.id.padEnd(7)+' '+c.name.padEnd(26).slice(0,26)+' '+c.domain.padEnd(10)+' '+c.type.padEnd(9)+' cost '+String(c.cost).padStart(2)+
  '  deck '+pct(c.deckRate).padStart(6)+' ('+c.decks+', 95% '+pct(c.interval[0])+'-'+pct(c.interval[1])+', baseline '+pct(c.base)+')  played '+pct(c.playedRate)+' ('+c.played+')';
 const lines=['Card self-play: '+r.games+' duels of random legal decks, seed '+r.seed+', '+(r.bot==='greedy'?'greedy bot':(r.bot+' practice AI'))+' on both seats',
  'First-seat win rate '+pct(r.firstSeatRate)+'   draws '+r.draws+'   unfinished '+r.unfinished+'   average rounds '+r.avgRounds.toFixed(1),
  'Domain deck win rates: '+domains.map(d=>d+' '+pct(r.domains[d].games?r.domains[d].wins/r.domains[d].games:0)).join(', '),
  'Cards seen: '+r.rows.length+(r.missing.length?' (never drawn into a deck: '+r.missing.length+')':''),'',
  'Outliers: whole 95% interval more than '+(100*(opts?.band??.02)).toFixed(0)+' points from the baseline of the domains that ran the card.','',
  'Strong outliers ('+hot.length+'):',...hot.map(line),'','Weak outliers ('+cold.length+'):',...cold.map(line)];
 return lines.join('\n');
}

export function parseCardArgs(argv){
 const json=argv.includes('--json'),flags=argv.filter(a=>a.startsWith('--bot=')),rest=argv.filter(a=>a!=='--json'&&!a.startsWith('--bot='));
 if(flags.length>1)throw new RangeError('give --bot once');
 const bot=flags.length?flags[0].slice(6):'greedy';
 if(!bots.includes(bot))throw new RangeError('--bot must be one of '+bots.join(', ')+', got '+JSON.stringify(bot));
 if(rest.length>2)throw new RangeError('expected at most games and seed, got '+rest.length+' arguments');
 const num=(raw,fallback,name)=>{if(raw===undefined)return fallback;if(!/^\d+$/.test(String(raw)))throw new RangeError(name+' must be a positive whole number, got '+JSON.stringify(raw));return checkCount(name,Number(raw));};
 return {games:num(rest[0],3000,'games'),seed:num(rest[1],1,'seed'),json,bot};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let args;
 try{args=parseCardArgs(process.argv.slice(2));}
 catch(e){console.error(e.message+'\nUsage: node tools/card-sim.mjs [games=3000] [seed=1] [--json] [--bot=greedy|easy|normal|hard]');process.exit(2);}
 const r=simulateCards(fullCatalog(),args.games,args.seed,args.bot);
 console.log(args.json?JSON.stringify(r):cardReport(r));
}
