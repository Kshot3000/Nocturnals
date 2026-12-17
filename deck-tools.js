// Deck Forge helpers (gap 6 in docs/GU-GAP-ANALYSIS.md): mana-curve stats
// and a "complete my deck" filler. Pure functions with no DOM, so the Deck
// Forge UI (or a bot) can call them; the UI hookup is left to whoever owns it.
import {domains,supported,deckWeight,validateDeck} from './engine.js';

// Cost buckets 0..6 and 7+ (index 7).
export const CURVE_BUCKETS=8;
const bucket=c=>Math.min(CURVE_BUCKETS-1,Math.max(0,c.cost|0));
// A plain midrange target for 30 slots, by cost bucket (sums to 30).
export const DEFAULT_CURVE=Object.freeze([0,4,6,6,5,4,3,2]);
const MONSTER_TARGET=22;

export function deckStats(cards,ids){
 if(!Array.isArray(ids))throw Error('Deck must be a list of card ids');
 const byId=new Map(cards.map(c=>[c.id,c]));
 const deck=ids.map(id=>{const c=byId.get(id);if(!c)throw Error('Unknown card: '+id);return c;});
 const curve=Array(CURVE_BUCKETS).fill(0),byType={};
 for(const c of deck){curve[bucket(c)]++;byType[c.type]=(byType[c.type]||0)+1;}
 const avgCost=deck.length?Math.round(10*deck.reduce((t,c)=>t+c.cost,0)/deck.length)/10:0;
 return {cards:deck.length,slots:deckWeight(deck),curve,byType,avgCost};
}

// Checks a draft that may be short of 30 slots: known, supported cards of the
// patron's domain or Moonless, copy limits, and no more than 30 slots.
function checkDraft(cards,domain,ids){
 if(!domains.includes(domain))throw Error('Unknown patron domain: '+domain);
 if(!Array.isArray(ids))throw Error('Deck draft must be a list of card ids');
 const byId=new Map(cards.map(c=>[c.id,c])),counts=new Map();
 const deck=ids.map(id=>{const c=byId.get(id);if(!c||!supported(c)||(c.domain!==domain&&c.domain!=='Moonless'))throw Error('Invalid card for this domain: '+id);const n=(counts.get(id)||0)+1;counts.set(id,n);if(n>c.maxCopies)throw Error('Too many copies of '+c.name);return c;});
 if(deckWeight(deck)>30)throw Error('Deck draft is over 30 slots');
 return {deck,counts};
}

// Fill a draft up to a legal 30-slot deck, keeping every card already in it.
// Each pick goes to the cost bucket furthest below the target curve, prefers
// the patron's own cards over Moonless ones, and keeps roughly 22 Monsters.
// random is injectable so results are reproducible in tests.
export function completeDeck(cards,domain,ids=[],{random=Math.random,curve=DEFAULT_CURVE}={}){
 if(!Array.isArray(curve)||curve.length!==CURVE_BUCKETS||curve.some(n=>!Number.isInteger(n)||n<0))throw Error('Curve needs '+CURVE_BUCKETS+' buckets of whole, non-negative counts');
 if(typeof random!=='function')throw Error('random must be a function');
 const {deck,counts}=checkDraft(cards,domain,ids);
 const out=[...ids],have=Array(CURVE_BUCKETS).fill(0);let monsters=0,slots=deckWeight(deck);
 for(const c of deck){have[bucket(c)]++;if(c.type==='Monster')monsters++;}
 const pool=cards.filter(c=>supported(c)&&(c.domain===domain||c.domain==='Moonless'));
 while(slots<30){
  const left=30-slots;
  const open=pool.filter(c=>(counts.get(c.id)||0)<c.maxCopies&&(c.type==='Nightmare'?2:1)<=left);
  if(!open.length)throw Error('Not enough legal cards to complete this deck');
  const wantMonster=monsters<MONSTER_TARGET;
  const score=c=>(curve[bucket(c)]-have[bucket(c)])*4+(c.domain===domain?2:0)+((c.type==='Monster')===wantMonster?3:0)-(c.type==='Nightmare'&&left<4?5:0);
  let best=-Infinity,ties=[];
  for(const c of open){const s=score(c);if(s>best){best=s;ties=[c];}else if(s===best)ties.push(c);}
  const r=random();if(!Number.isFinite(r)||r<0||r>1)throw Error('random must return a number from 0 to 1');
  const pick=ties[Math.min(ties.length-1,Math.floor(r*ties.length))];
  out.push(pick.id);counts.set(pick.id,(counts.get(pick.id)||0)+1);have[bucket(pick)]++;if(pick.type==='Monster')monsters++;slots+=pick.type==='Nightmare'?2:1;
 }
 validateDeck(cards,domain,out);
 return out;
}
