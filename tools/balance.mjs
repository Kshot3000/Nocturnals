// AI-vs-AI starter balance report: node tools/balance.mjs [games per pairing]
// Both seats use the practice AI. Seat 0 plays by mirroring the state so the
// AI (which plays seat 1) can act for it. Results are deterministic per seed.
import {readFileSync} from 'node:fs';
import {game,domains} from '../engine.js';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const swap=s=>{[s.players[0],s.players[1]]=[s.players[1],s.players[0]];s.active^=1;if(s.pending)s.pending.seat^=1;if(s.winner===0||s.winner===1)s.winner^=1;};
export function playout(A,B,seed){
  let x=seed*7919+A.length*31+B.length;const rng=()=>((x=(x*16807)%2147483647)/2147483647);
  const d=game(cards,A,rng,null,B,null);d.start();const s=d.s;
  for(let t=0;t<400&&s.phase==='duel';t++){
    if(s.pending)d.settle();
    else if(s.active===1)d.ai();
    else{swap(s);d.ai();swap(s);}
  }
  return {winner:s.winner,rounds:s.round};
}
if(import.meta.url===`file://${process.argv[1]}`){
  const n=Number(process.argv[2]||100),wins={},games={},pair={};let first=0,total=0,rounds=0;
  for(const d of domains){wins[d]=0;games[d]=0;}
  for(const A of domains)for(const B of domains){if(A===B)continue;
    for(let seed=1;seed<=n;seed++){const r=playout(A,B,seed);total++;rounds+=r.rounds;games[A]++;games[B]++;
      if(r.winner===0){wins[A]++;first++;pair[A+' vs '+B]=(pair[A+' vs '+B]||0)+1;}else if(r.winner===1)wins[B]++;}}
  console.log('Win rate by starter ('+total+' duels, '+n+' per ordered pairing):');
  for(const d of domains)console.log('  '+d.padEnd(11)+(100*wins[d]/games[d]).toFixed(1)+'%');
  console.log('First seat wins '+(100*first/total).toFixed(1)+'%, average '+(rounds/total).toFixed(1)+' rounds');
}
