// Opening-hand (mulligan) evidence for the starters:
//   node tools/mulligan-sim.mjs [games per ordered pairing] [first seed]
// Both seats use the practice AI on the six starter decks, as tools/balance.mjs
// does. Each policy is played twice per duel seed, once from each seat, against
// an opponent that keeps its hand, so the report is the policy's win rate over
// keeping (50% means no difference). It also reports how often a kept opening
// hand wins depending on what it holds. Nothing here changes a rule or a card.
import {readFileSync} from 'node:fs';
import {game,domains} from '../engine.js';

export const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const swap=s=>{[s.players[0],s.players[1]]=[s.players[1],s.players[0]];s.active^=1;if(s.pending)s.pending.seat^=1;if(s.winner===0||s.winner===1)s.winner^=1;};
const replaceAtLeast=n=>hand=>hand.flatMap((c,i)=>c.cost>=n?[i]:[]);
const cheapMonster=hand=>hand.some(c=>c.type==='Monster'&&c.cost<=2);
// Mulligan policies: each returns the opening-hand indices to replace.
export const policies=Object.freeze({
  keep:()=>[],
  'replace cost 3+':replaceAtLeast(3),
  'replace cost 4+':replaceAtLeast(4),
  'replace cost 5+':replaceAtLeast(5),
  'replace cost 6+':replaceAtLeast(6),
  'no 1-2 drop: replace cost 4+':hand=>cheapMonster(hand)?[]:replaceAtLeast(4)(hand),
});

// One AI-vs-AI duel. pick0 and pick1 choose each seat's mulligan from its own
// opening hand. Returns the winner and both opening hands as dealt.
export function duel(A,B,seed,pick0=policies.keep,pick1=policies.keep){
  let x=seed*7919+A.length*31+B.length;const rng=()=>((x=(x*16807)%2147483647)/2147483647);
  const d=game(cards,A,rng,null,B,null),s=d.s,dealt=s.players.map(p=>[...p.hand]);
  d.start(pick0(dealt[0]));d.mulligan(pick1(dealt[1]));
  for(let t=0;t<400&&s.phase==='duel';t++){
    if(s.pending)d.settle();
    else if(s.active===1)d.ai();
    else{swap(s);d.ai();swap(s);}
  }
  return {winner:s.phase==='finished'?s.winner:null,dealt};
}

export function parseArgs(argv){
  const [games='30',seed='1',...rest]=argv;
  const whole=v=>/^[1-9]\d*$/.test(v)?Number(v):NaN;
  if(rest.length||!Number.isSafeInteger(whole(games))||!Number.isSafeInteger(whole(seed)))throw RangeError('Usage: node tools/mulligan-sim.mjs [games per pairing] [first seed], each a positive whole number');
  return {games:whole(games),seed:whole(seed)};
}

// Win rate of each policy against keeping, from both seats, plus kept-hand
// win rates by what the hand holds (from the keep-vs-keep duels).
export function simulate(games,first=1){
  if(!Number.isSafeInteger(games)||games<1||!Number.isSafeInteger(first)||first<1)throw RangeError('games and seed must be positive whole numbers');
  const out={duels:0,policies:{},hands:{}};
  const hand=(key,won)=>{const h=out.hands[key]??={games:0,wins:0};h.games++;if(won)h.wins++;};
  for(const name of Object.keys(policies))out.policies[name]={games:0,points:0};
  for(const A of domains)for(const B of domains){if(A===B)continue;
    for(let seed=first;seed<first+games;seed++){
      const base=duel(A,B,seed);out.duels++;
      base.dealt.forEach((h,seat)=>{
        const won=base.winner===seat,big=h.filter(c=>c.cost>=5).length;
        hand(cheapMonster(h)?'has a 1-2 cost monster':'no 1-2 cost monster',won);
        hand(big>=2?'two or more cards cost 5+':big?'one card cost 5+':'no card cost 5+',won);
      });
      for(const [name,pick] of Object.entries(policies)){
        const p=out.policies[name];
        // keep-vs-keep is the same duel from both seats: exactly 50% by construction.
        const r0=name==='keep'?base:duel(A,B,seed,pick,policies.keep),r1=name==='keep'?base:duel(A,B,seed,policies.keep,pick);
        if(name!=='keep')out.duels+=2;
        for(const [r,seat] of [[r0,0],[r1,1]]){p.games++;p.points+=r.winner===seat?1:r.winner===1-seat?0:0.5;}
      }
    }
  }
  return out;
}

export function report(r){
  const pct=(a,b)=>(100*a/b).toFixed(1)+'%',lines=['Mulligan policy vs keeping the opening hand ('+r.duels+' duels):'];
  for(const [name,p] of Object.entries(r.policies))lines.push('  '+name.padEnd(30)+pct(p.points,p.games)+'  ('+p.games+' games)');
  lines.push('Kept opening hands, win rate by what they hold:');
  for(const [key,h] of Object.entries(r.hands))lines.push('  '+key.padEnd(30)+pct(h.wins,h.games)+'  ('+h.games+' hands)');
  return lines.join('\n');
}

if(import.meta.url===`file://${process.argv[1]}`){
  let args;try{args=parseArgs(process.argv.slice(2));}catch(e){console.error(e.message);process.exit(2);}
  console.log(report(simulate(args.games,args.seed)));
}
