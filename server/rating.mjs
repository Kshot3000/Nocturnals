// Glicko-2 skill estimate (Glickman, "Example of the Glicko-2 system", 2013).
// Pure functions, no I/O. This is a hidden skill estimate shown on the guest
// profile; it sits beside the visible Night Ladder rank (ladder.js, #15) and
// never changes tiers, points or rewards. It moves on every guest-vs-guest
// result, casual or ranked, so it settles faster than ranked points do.
const SCALE=173.7178;
export const DEFAULT_RATING=Object.freeze({rating:1500,rd:350,volatility:0.06});
export const RATING_LIMITS=Object.freeze({tau:0.5,minRd:30,maxRd:350,provisionalRd:110,epsilon:1e-6});
const g=phi=>1/Math.sqrt(1+3*phi*phi/(Math.PI*Math.PI));
const expected=(mu,muj,phij)=>1/(1+Math.exp(-g(phij)*(mu-muj)));
const check=p=>{for(const k of ['rating','rd','volatility'])if(!Number.isFinite(p?.[k]))throw new TypeError('Invalid rating field: '+k);if(p.rd<=0||p.volatility<=0)throw new RangeError('rd and volatility must be positive');return p;};
const clampRd=rd=>Math.min(RATING_LIMITS.maxRd,Math.max(RATING_LIMITS.minRd,rd));
// Update one player for one rating period. games: [{rating, rd, score}] with score 1, 0.5 or 0.
export function updateRating(player,games=[],{tau=RATING_LIMITS.tau,clamp=true}={}){
 check(player);if(!Number.isFinite(tau)||tau<=0)throw new RangeError('tau must be positive');const mu=(player.rating-1500)/SCALE,phi=player.rd/SCALE,sigma=player.volatility;
 if(!games.length){const rd=Math.sqrt(phi*phi+sigma*sigma)*SCALE;return {rating:player.rating,rd:clamp?clampRd(rd):rd,volatility:sigma};}
 // E is kept off exactly 0/1: a saturated expectation makes v infinite and
 // the update NaN (observed at a 10,000-point gap), not a usable rating.
 let vInv=0,delta=0;
 for(const o of games){check({...o,volatility:1});if(![0,0.5,1].includes(o.score))throw new RangeError('score must be 0, 0.5 or 1');const muj=(o.rating-1500)/SCALE,phij=o.rd/SCALE,E=Math.min(1-1e-12,Math.max(1e-12,expected(mu,muj,phij))),gj=g(phij);vInv+=gj*gj*E*(1-E);delta+=gj*(o.score-E);}
 const v=1/vInv;delta*=v;
 const a=Math.log(sigma*sigma),D2=delta*delta,P2=phi*phi;
 const f=x=>{const ex=Math.exp(x);return ex*(D2-P2-v-ex)/(2*(P2+v+ex)**2)-(x-a)/(tau*tau);};
 let A=a,B;if(D2>P2+v)B=Math.log(D2-P2-v);else{let k=1;while(f(a-k*tau)<0)k++;B=a-k*tau;}
 let fA=f(A),fB=f(B);
 for(let i=0;Math.abs(B-A)>RATING_LIMITS.epsilon&&i<100;i++){const C=A+(A-B)*fA/(fB-fA),fC=f(C);if(fC*fB<=0){A=B;fA=fB;}else fA/=2;B=C;fB=fC;}
 const sigmaNew=Math.exp(A/2),phiStar=Math.sqrt(P2+sigmaNew*sigmaNew),phiNew=1/Math.sqrt(1/(phiStar*phiStar)+1/v);
 const muNew=mu+phiNew*phiNew*(delta/v);const rd=phiNew*SCALE;
 return {rating:muNew*SCALE+1500,rd:clamp?clampRd(rd):rd,volatility:sigmaNew};
}
// Rate one finished two-player match as its own rating period. winner: 0, 1 or 'draw'.
export function rateMatch(first,second,winner,options){
 if(![0,1,'draw'].includes(winner))throw new RangeError('winner must be 0, 1 or draw');
 const s=winner==='draw'?0.5:winner===0?1:0;
 return [updateRating(first,[{rating:second.rating,rd:second.rd,score:s}],options),updateRating(second,[{rating:first.rating,rd:first.rd,score:1-s}],options)];
}
// Probability that a beats b, accounting for both deviations.
export function winProbability(a,b){check(a);check(b);const phi=Math.sqrt(a.rd*a.rd+b.rd*b.rd)/SCALE;return expected((a.rating-1500)/SCALE,(b.rating-1500)/SCALE,phi);}
export const isProvisional=p=>p.rd>RATING_LIMITS.provisionalRd;
export const displayRating=p=>({rating:Math.round(p.rating),rd:Math.round(p.rd),provisional:isProvisional(p)});
