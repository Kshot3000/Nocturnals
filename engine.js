// Nocturnals First Night — deterministic, UI-independent offline duel.
export const domains = ['Gravebloom','Bloodmoon'];
const forms = ['Spawn','Stalker','Dreadform'];
export function starter(cards, domain) {
  // Prototype uses monsters only, with neutral reinforcements; no unsupported text is silently enabled.
  const pool = cards.filter(c=>c.type==='Monster' && (c.domain===domain || c.domain==='Moonless') && supported(c));
  const deck=[];
  for(const c of pool) for(let i=0;i<c.maxCopies && deck.length<30;i++) deck.push(c);
  if(deck.length!==30) throw Error('Starter pool must yield 30 cards');
  return deck;
}
const allowed = new Set(['FN-017','FN-018','FN-019','FN-020','FN-021','FN-022','FN-023','FN-024','FN-026','FN-033','FN-034','FN-035','FN-036','FN-039','FN-040','FN-041','FN-042','FN-097','FN-098','FN-099','FN-101','FN-103','FN-104','FN-107','FN-108']);
export const supported = c=>allowed.has(c.id);
export function game(cards, domain='Gravebloom', random=Math.random) {
  const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  const player=d=>({domain:d,hp:30,moon:0,max:0,turn:0,fatigue:0,deck:shuffle(starter(cards,d)),hand:[],board:Array(5).fill(null),discard:[],rite:false,shard:false});
  const s={players:[player(domain),player(domains.find(d=>d!==domain))],active:0,winner:null,phase:'mulligan',log:[],serial:0};
  const say=m=>{s.log.push(m);if(s.log.length>100)s.log.shift();};
  const heal=(p,n)=>p.hp=Math.min(30,p.hp+n);
  const draw=p=>{if(p.deck.length)p.hand.push(p.deck.pop());else {p.hp-=++p.fatigue;say(p.domain+' suffers '+p.fatigue+' fatigue.');}};
  const finish=()=>{if(s.players.some(p=>p.hp<=0)){s.winner=s.players.every(p=>p.hp<=0)?'draw':s.players[0].hp<=0?1:0;s.phase='finished';say(s.winner==='draw'?'Both Nightcallers fall.':s.players[s.winner].domain+' claims the Long Night.');}};
  const summon=(p,c,token=false)=>{const i=p.board.indexOf(null);if(i<0)return false;p.board[i]={card:c,id:++s.serial,hp:c.health,atk:c.attack,ready:c.keywords.includes('Frenzy'),born:p.turn,stalk:c.keywords.includes('Stalk'),token};return true;};
  const rot={...cards.find(c=>c.id==='FN-036'),attack:1,health:1};
  const has=(m,k)=>m && (m.card.keywords.includes(k)||(k==='Guard'&&m.card.id==='FN-026'));
  function cleanup(){
    // Remove the entire lethal batch before processing triggers.
    let dead=s.players.flatMap((p,pi)=>p.board.flatMap((m,i)=>m&&m.hp<=0?[{p,pi,m,i}]:[]));
    for(const {p,m,i} of dead){p.board[i]=null;if(!m.token)p.discard.push(m.card);say(m.card.name+' falls.');}
    for(const {p,pi,m} of dead){
      const id=m.card.id,e=s.players[1-pi];
      if(id==='FN-033'){const i=p.discard.findIndex(c=>c.rarity==='Common');if(i>=0)p.deck.push(p.discard.splice(i,1)[0]);}
      if(id==='FN-034')summon(p,rot,true);
      if(id==='FN-035'){for(const c of [...p.discard])if(c.domain==='Gravebloom'&&c.form==='Spawn'&&summon(p,c))p.discard.splice(p.discard.indexOf(c),1);}
      if(id==='FN-036')heal(p,1);
      for(const g of p.board)if(g?.card.id==='FN-040')draw(p);
      for(const g of e.board)if(g?.card.id==='FN-019')heal(e,2);
    }
    finish();
  }
  function begin(i){s.active=i;const p=s.players[i];p.turn++;p.max=Math.min(9,p.max+1);p.moon=p.max;p.rite=false;for(const m of p.board)if(m)m.ready=true;draw(p);say(p.domain+' · turn '+p.turn);finish();}
  for(let i=0;i<3;i++)draw(s.players[0]);for(let i=0;i<4;i++)draw(s.players[1]);s.players[1].shard=true;
  function start(indices=[]){if(s.phase!=='mulligan')return false;const p=s.players[0];const chosen=[...new Set(indices)].filter(i=>Number.isInteger(i)&&i>=0&&i<p.hand.length).sort((a,b)=>b-a);const returned=chosen.map(i=>p.hand.splice(i,1)[0]);for(const c of returned)draw(p);p.deck=shuffle([...p.deck,...returned]);s.phase='duel';begin(0);return true;}
  function options(i){const p=s.players[s.active],c=p.hand[i];if(s.phase!=='duel'||!c)return [];const out=[];if(p.moon>=c.cost&&p.board.includes(null))out.push({kind:'summon',cost:c.cost});
    p.board.forEach((m,slot)=>{if(!m||!c.line||c.line!==m.card.line||forms.indexOf(c.form)!==forms.indexOf(m.card.form)+1||m.born>=p.turn)return;const cost=c.cost-m.card.cost;if(cost>p.moon)return;if(c.form!=='Dreadform'||p.turn>=6)out.push({kind:'ascend',slot,cost});else p.board.forEach((other,offering)=>{if(other&&offering!==slot)out.push({kind:'ascend',slot,cost,offering});});});return out;}
  function play(i,choice=0){const p=s.players[s.active],c=p.hand[i],o=options(i)[choice];if(!o)return false;p.moon-=o.cost;p.hand.splice(i,1);if(o.kind==='summon'){summon(p,c);if(c.id==='FN-098')s.players.forEach(draw);if(c.id==='FN-103'){if(p.hand.length)p.discard.push(p.hand.splice(Math.floor(random()*p.hand.length),1)[0]);draw(p);}}else{const m=p.board[o.slot];const damage=m.card.health-m.hp;m.hp=c.health-damage;m.atk=c.attack;m.card=c;m.born=p.turn;m.stalk=c.keywords.includes('Stalk');if(o.offering!==undefined)p.board[o.offering].hp=0;}say(p.domain+' '+(o.kind==='summon'?'summons ':'ascends to ')+c.name);cleanup();return true;}
  function targets(slot){const p=s.players[s.active],e=s.players[1-s.active],m=p.board[slot];if(s.phase!=='duel'||!m?.ready||m.atk<=0)return [];const visible=e.board.flatMap((v,i)=>v&&!v.stalk?[i]:[]);const guards=visible.filter(i=>has(e.board[i],'Guard'));return guards.length?guards:[...visible,-1];}
  const wheel=['Shadow','Spirit','Bone','Iron','Frost','Moon','Ember','Venom','Grave','Abyss','Storm','Blood'];
  const damage=(a,b)=>a.atk+(a.card.elements.some(el=>b.card.elements.includes(wheel[(wheel.indexOf(el)+1)%wheel.length]))?1:0);
  function attack(slot,target){if(!targets(slot).includes(target))return false;const p=s.players[s.active],e=s.players[1-s.active],a=p.board[slot];a.ready=false;a.stalk=false;let dealt=a.atk;
    if(target===-1)e.hp-=dealt;else{const b=e.board[target];dealt=damage(a,b);const back=damage(b,a);b.hp-=dealt;a.hp-=back;if(b.card.id==='FN-024'&&dealt>0)b.atk++;if(a.card.id==='FN-024'&&back>0)a.atk++;if(has(b,'Drain')||(b.card.elements.includes('Blood')&&e.board.some(m=>m?.card.id==='FN-022')))heal(e,back);}
    if(has(a,'Drain')||(a.card.elements.includes('Blood')&&p.board.some(m=>m?.card.id==='FN-022')))heal(p,dealt);say(a.card.name+' strikes '+(target===-1?'the Nightcaller':e.board[target].card.name)+' for '+dealt);cleanup();return true;}
  function rite(target){const p=s.players[s.active],e=s.players[1-s.active];if(s.phase!=='duel'||p.rite||p.moon<2)return false;if(p.domain==='Bloodmoon'){const m=e.board[target];if(!m||m.stalk)return false;m.hp--;if(m.hp<=0)heal(p,2);}else{if(!p.deck.length)return false;const c=p.deck.pop();p.discard.push(c);heal(p,1);}p.moon-=2;p.rite=true;cleanup();return true;}
  function shard(){const p=s.players[s.active];if(s.phase!=='duel'||!p.shard)return false;p.shard=false;p.moon++;return true;}
  function end(){if(s.phase!=='duel')return false;const p=s.players[s.active];for(const m of p.board)if(m?.card.id==='FN-108')for(const ally of p.board)if(ally)ally.hp=Math.min(ally.card.health,ally.hp+1);begin(1-s.active);return true;}
  function ai(){if(s.active!==1||s.phase!=='duel')return;shard();for(let n=0;n<30&&s.phase==='duel';n++){let plays=s.players[1].hand.flatMap((c,i)=>options(i).map((o,j)=>({i,j,o,c}))).sort((a,b)=>(b.o.kind==='ascend'?5:0)+b.c.cost-(a.o.kind==='ascend'?5:0)-a.c.cost);if(!plays.length)break;play(plays[0].i,plays[0].j);}for(let i=0;i<5&&s.phase==='duel';i++){const t=targets(i);if(t.length)attack(i,t.includes(-1)?-1:t[0]);}if(s.phase==='duel'){const e=s.players[0];rite(e.board.findIndex(m=>m&&!m.stalk));end();}}
  return {s,start,options,play,targets,attack,rite,shard,end,ai};
}
