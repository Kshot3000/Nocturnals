// Nocturnals First Night — deterministic, UI-independent offline duel.
import {cardEffects} from './effects.js';
export const domains = ['Gravebloom','Bloodmoon','Umbral','Abyssal','Stormhowl','Ironcrypt'];
export const relicDurability = 3;
export const freeStarters = Object.freeze([Object.freeze({domain:'Gravebloom',name:'What the Garden Keeps',style:'Attrition · rebirth · evolution'}),Object.freeze({domain:'Bloodmoon',name:'The Hunt Begins',style:'Aggression · frenzy · drain'}),Object.freeze({domain:'Umbral',name:'The Unseen Court',style:'Stalk · disruption · concealment'}),Object.freeze({domain:'Abyssal',name:'Below the Black Tide',style:'Control · guard · resource denial'}),Object.freeze({domain:'Stormhowl',name:'The Gathering Tempest',style:'Direct damage · speed · frenzy'}),Object.freeze({domain:'Ironcrypt',name:'The Eternal Vault',style:'Armour · guard · endurance'})]);
// Original pantheon; each deity grants exclusive access to its Domain plus Moonless.
export const gods=Object.freeze(Object.fromEntries([
 ['Gravebloom','Mother Mulch','Goddess of Rot and Renewal','The Garden Remembers','Put the top card of your deck into the Mulch; heal 1 if it is a Monster.','♰','Every grave is a seed.'],
 ['Bloodmoon','Sanguina, the Red Confessor','Goddess of Hunger and Sacrifice','Blood Confession','Deal 1 damage to an enemy Monster; heal 2 if it dies.','☽','Blood remembers every oath.'],
 ['Umbral','Vesper, Who Listens Back','God of Secrets and Shadows','Veil of Silence','Give a friendly Monster Stalk until your next turn.','◐','Even silence has a shadow.'],
 ['Abyssal','The Drowned Abbott','God of the Sunken Deep','Undertow','Return a Monster costing 2 or less to its owner’s hand.','≈','All things sink in time.'],
 ['Stormhowl','Ilsa Stormhowl','Goddess of Thunder and Tempests','Thunder’s Judgment','Deal 1 damage to a target, including a Nightcaller.','ϟ','When she speaks, the sky breaks.'],
 ['Ironcrypt','Brother Ferric','God of Iron and Ancient Tombs','Iron Benediction','Give a friendly Monster Armoured 1 until your next turn.','⬢','Iron outlasts flesh.']
].map(([domain,name,title,power,description,sigil,lore])=>[domain,Object.freeze({domain,name,title,power,description,sigil,lore,cost:2})])));
export function cardPatron(card){return card.domain==='Moonless'?null:gods[card.domain]??null;}
export const moonPhases=Object.freeze([
 Object.freeze({name:'Waxing Moon',icon:'◔',rule:'First Monster summon this turn costs 1 less (minimum 1).'}),
 Object.freeze({name:'Full Moon',icon:'●',rule:'Ascension costs 1 less (minimum 1).'}),
 Object.freeze({name:'Eclipse',icon:'◉',rule:'Offer one friendly Monster to gain 2 Moonlight, once this turn.'}),
 Object.freeze({name:'New Moon',icon:'○',rule:'Your god’s Moonrite costs 1 instead of 2.'})
]);
export function phaseForRound(round){return moonPhases[(Math.max(1,round)-1)%moonPhases.length];}
const forms = ['Spawn','Stalker','Dreadform'];
export function starter(cards, domain) {
  // Start with monsters, add supported faction Rites and neutral reinforcements; no unsupported text is silently enabled.
  const pool = cards.filter(c=>c.set==='First Night'&&c.type==='Monster' && (c.domain===domain || c.domain==='Moonless') && (c.id!=='FN-100'||domain==='Ironcrypt') && !['FN-025','FN-105','FN-106'].includes(c.id) && supported(c));
  const deck=[];
  const rites=cards.filter(c=>c.set==='First Night'&&c.type==='Rite'&&c.domain===domain&&c.id!=='FN-060'&&supported(c)).slice(0,2).flatMap(c=>[c,c]);
  const relics=cards.filter(c=>c.set==='First Night'&&c.type==='Relic'&&c.domain===domain&&['FN-094','FN-095'].includes(c.id));
  for(const c of pool) for(let i=0;i<c.maxCopies && deck.length<30-rites.length-relics.length;i++) deck.push(c);
  deck.push(...rites,...relics);
  if(deck.length!==30) throw Error('Starter pool must yield 30 cards');
  // Balance pass 2026-12-17 (docs/PLAYTEST.md): deck-list swaps only, no card
  // changes. Each swap replaces one copy of the first id with the second.
  const ids=deck.map(c=>c.id);
  for(const [from,to] of starterSwaps[domain]||[]){const i=ids.indexOf(from);if(i<0)throw Error('Starter swap needs '+from);ids[i]=to;}
  return validateDeck(cards,domain,ids);
}
// One Janitor of the Dark (FN-108), in place of one Polite Skeleton (FN-099),
// gives the slower starters a late Guard that outlasts aggressive openings;
// Second Spring (FN-045) replaces Fertile Ground (FN-043) in Gravebloom.
// Bloodmoon and Stormhowl are unchanged. The campaign swaps Doorstep Cat and
// Nameless Guest for its champions, so those two must stay in every starter.
export const starterSwaps=Object.freeze({
  Gravebloom:[['FN-043','FN-045'],['FN-043','FN-045'],['FN-099','FN-108']],
  Umbral:[['FN-099','FN-108']],
  Abyssal:[['FN-099','FN-108']],
  Ironcrypt:[['FN-099','FN-108']],
});
const allowed = new Set(['AW-001','AW-002','AW-003','AW-004','AW-005','AW-006','AW-007','AW-008','AW-009','AW-010','AW-011','AW-012','AW-013','AW-014','AW-015','AW-016','AW-017','AW-018','AW-019','AW-020','AW-021','AW-022','AW-023','AW-024','FN-003','FN-005','FN-006','FN-037','FN-038','FN-051','FN-057','FN-067','FN-071','FN-074','FN-083','FN-102','FN-109','FN-113','FN-115','FN-001','FN-002','FN-004','FN-010','FN-007','FN-008','FN-009','FN-011','FN-012','FN-013','FN-049','FN-052','FN-054','FN-053','FN-055','FN-056','FN-058','FN-059','FN-061','FN-065','FN-066','FN-070','FN-068','FN-069','FN-072','FN-073','FN-075','FN-076','FN-081','FN-082','FN-084','FN-085','FN-087','FN-088','FN-089','FN-090','FN-091','FN-092','FN-027','FN-028','FN-029','FN-043','FN-044','FN-045','FN-110','FN-111','FN-114','FN-017','FN-018','FN-019','FN-020','FN-021','FN-022','FN-023','FN-024','FN-026','FN-033','FN-034','FN-035','FN-036','FN-039','FN-040','FN-041','FN-042','FN-097','FN-098','FN-099','FN-101','FN-103','FN-104','FN-107','FN-108']);
for(const id of ['FN-046','FN-079','FN-077','FN-120','FN-025','FN-112','FN-015','FN-078','FN-117','FN-105','FN-116','FN-106','FN-062','FN-050','FN-060','FN-014','FN-030','FN-031','FN-047','FN-063','FN-118','FN-016','FN-032','FN-048','FN-064','FN-080','FN-086','FN-093','FN-094','FN-095','FN-096','FN-100','FN-119'])allowed.add(id);
for(let i=25;i<=36;i++)allowed.add('AW-0'+i);
// The Witching Hour uses only generic stats, keywords and evolution lines.
for(let i=1;i<=120;i++)allowed.add('WH-'+String(i).padStart(3,'0'));
// The Long Procession, The Lantern Fair and Before Dawn use only generic
// keywords and data-driven effects (effects.js).
for(const [prefix,count] of [['LP',120],['LF',120],['BD',84]])for(let i=1;i<=count;i++)allowed.add(prefix+'-'+String(i).padStart(3,'0'));
export const supported = c=>allowed.has(c.id);
export const deckWeight = deck=>deck.reduce((total,c)=>total+(c.type==='Nightmare'?2:1),0);
// A unit's keyword, including one its card grants only in rules text: Leech
// Monk FN-026 prints "Drain. Guard." but lists only Drain. Code outside the
// engine (ai.js) must use this rather than card.keywords.
export const hasKeyword=(m,k)=>!!m && (m.card.keywords.includes(k)||(k==='Guard'&&m.card.id==='FN-026'));
export function validateDeck(cards,domain,ids){
 const byId=new Map(cards.map(c=>[c.id,c])), counts=new Map();
 if(!domains.includes(domain)||!Array.isArray(ids)||ids.length>30)throw Error('Select exactly 30 deck slots in a supported domain');
 const deck=ids.map(id=>{const c=byId.get(id);if(!c||!supported(c)||(c.domain!==domain&&c.domain!=='Moonless'))throw Error('Invalid card for this domain: '+id);const n=(counts.get(id)||0)+1;counts.set(id,n);if(n>c.maxCopies)throw Error('Too many copies of '+c.name);return c;});
 if(deckWeight(deck)!==30)throw Error('Select exactly 30 deck slots; Nightmares use 2 slots');
 return deck;
}
export function game(cards, domain='Gravebloom', random=Math.random, deckIds=null, opponentDomain=null, opponentDeckIds=null) {
  const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  const player=(d,ids)=>({domain:d,god:gods[d],hp:30,moon:0,max:0,turn:0,fatigue:0,deck:shuffle(ids?validateDeck(cards,d,ids):starter(cards,d)),hand:[],board:Array(5).fill(null),relics:[],discard:[],rite:false,shard:false,keyUsed:false,nightmareUsed:false,attackLocked:false});
  const opponent = domains.includes(opponentDomain) ? opponentDomain : domains[(domains.indexOf(domain)+1)%domains.length];
  const s={players:[player(domain,deckIds),player(opponent,opponentDeckIds)],active:0,winner:null,phase:'mulligan',log:[],serial:0,round:1,moonPhase:phaseForRound(1)};
  const say=m=>{s.log.push(m);if(s.log.length>100)s.log.shift();};
  const heal=(p,n)=>p.hp=Math.min(30,p.hp+n);
  const draw=p=>{if(p.deck.length)p.hand.push(p.deck.pop());else {heroHurt(p,++p.fatigue);say(p.domain+' suffers '+p.fatigue+' fatigue.');}};
  const finish=()=>{if(s.players.some(p=>p.hp<=0)){s.winner=s.players.every(p=>p.hp<=0)?'draw':s.players[0].hp<=0?1:0;s.phase='finished';say(s.winner==='draw'?'Both Nightcallers fall.':s.players[s.winner].domain+' claims the Long Night.');}};
  // Keep printed stats immutable. Change current and maximum health together
  // so gaining or losing a Bell never erases damage or revives a fallen unit.
  const maxHealth=m=>m.card.health+(m.bellBonus||0);
  function syncBells(p){
    const count=p.relics.filter(r=>r.card.id==='FN-062'&&!r.locked).length;
    for(const m of p.board){
      if(!m || m.hp<=0)continue;
      const bonus=m.card.domain==='Abyssal'?count:0;
      if(bonus===(m.bellBonus||0))continue;
      m.hp+=bonus-(m.bellBonus||0);
      m.bellBonus=bonus;
    }
  }
  // Mirror Twin copies the printed enemy card, not its damage or buffs. The
  // copy keeps its own unit, takes Bell bonuses for the copied domain and
  // reverts at end of turn with its damage carried over.
  function becomeCopy(p,m,c){
    const damage=maxHealth(m)-m.hp,wasReady=m.ready;
    m.mirror=m.mirror||m.card;m.card=c;m.atk=c.attack+(m.tempAtk||0);m.hp=c.health+(m.bellBonus||0)-damage;
    m.stalk=c.keywords.includes('Stalk')&&!m.attacked;m.ready=m.ready||(!m.attacked&&(!!p.frenzy||c.keywords.includes('Frenzy')));
    m.armour=formArmour(p,m);
    syncBells(p);if(!wasReady)checkChain(p,m);
  }
  function revertCopies(){
    for(const p of s.players)for(const m of p.board){
      if(!m?.mirror||m.hp<=0)continue;
      const damage=maxHealth(m)-m.hp,twin=m.mirror;delete m.mirror;
      m.card=twin;m.atk=twin.attack;m.hp=twin.health+(m.bellBonus||0)-damage;
      m.stalk=false;m.armour=formArmour(p,m);
      syncBells(p);say(m.card.name+' lets the reflection go.');
    }
  }
  // Guest Book: the first enemy monster to enter makes its controller
  // discard at random, once per game for each opponent, spending durability.
  function signGuestBook(p,c){
    const host=s.players[1-s.players.indexOf(p)],book=activeRelic(host,'FN-117');
    if(!book||p.signedGuestBook||!p.hand.length)return;
    p.signedGuestBook=true;
    const lost=p.hand.splice(Math.floor(random()*p.hand.length),1)[0];p.discard.push(lost);
    say(c.name+' signs the Guest Book. '+p.domain+' discards '+lost.name+'.');
    spendDurability(host,book);
  }
  const summon=(p,c,token=false)=>{const i=p.board.indexOf(null);if(i<0)return false;p.board[i]={card:c,id:++s.serial,hp:c.health,atk:c.attack,ready:!!p.frenzy||c.keywords.includes('Frenzy'),attacked:false,born:p.turn,stalk:c.keywords.includes('Stalk'),token,armour:Math.max(Number(c.keywords.find(k=>k.startsWith('Armoured '))?.split(' ')[1]||0),p.board.some(m=>m?.card.id==='FN-083')?1:0)};syncBells(p);checkChain(p,p.board[i]);signGuestBook(p,c);return true;};
  const rot={...cards.find(c=>c.id==='FN-036'),attack:1,health:1};
  const owns=(p,id)=>p.board.some(m=>m?.card.id===id);
  const attackValue=(m,p,e,active=s.players[s.active])=>Math.max(0,m.atk+(m.card.domain==='Umbral'?p.board.filter(x=>x&&x!==m&&x.card.id==='FN-003').length:0)-(active===e?e.board.filter(x=>x?.card.id==='FN-071').length:0));
  const armour=m=>Number(m.card.keywords.find(k=>k.startsWith('Armoured '))?.split(' ')[1]||0);
  // Armour after a form change (Ascend, a Mirror Twin copy or its revert):
  // the new form's Armoured value, Iron Saint's aura, and whatever is left of
  // a temporary armour attachment (Moonrite, Rite or ability "until your next
  // turn"). An attachment already spent this turn is not refreshed.
  const formArmour=(p,m)=>Math.max(armour(m),m.extraArmour?Math.min(m.extraArmour,m.armour??0):0,p.board.some(z=>z&&z!==m&&z.card.id==='FN-083')?1:0);
  const hurt=(m,n)=>{const shield=m.armour??0;const blocked=Math.min(shield,n);m.armour=shield-blocked;m.hp-=n-blocked;return n-blocked;};
  // Lightning Rod Halo that would take n damage aimed at p's Nightcaller now.
  function haloFor(p,n){const turn=s.players[0].turn+s.players[1].turn;return n>0&&p.relics.find(r=>r.card.id==='FN-078'&&!r.locked&&r.usedTurn!==turn&&p.board.some(m=>m?.id===r.bearer));}
  function heroHurt(p,n){
    if(p.immune)return 0;
    // Lightning Rod Halo takes the first damage to its Nightcaller each turn.
    const turn=s.players[0].turn+s.players[1].turn;
    const halo=haloFor(p,n);
    if(halo){
      const bearer=p.board.find(m=>m?.id===halo.bearer);halo.usedTurn=turn;
      hurt(bearer,n);say(halo.card.name+' draws '+n+' damage into '+bearer.card.name+'.');
      spendDurability(p,halo);return 0;
    }
    const absorbed=Math.min(p.shield||0,n);
    p.shield=(p.shield||0)-absorbed;
    const hit=n-absorbed;
    const candle=activeRelic(p,'FN-118');
    if(candle&&p.hp>0&&hit>=p.hp){
      say('Last Candle prevents '+hit+' damage.');
      destroyRelic(p,candle);
      return 0;
    }
    p.hp-=hit;
    return hit;
  }
  const visible=(x)=>x.board.filter(m=>m&&!m.stalk);
  const stormDamage=(p,n)=>n+p.board.filter(m=>m?.card.id==='FN-074').length;
  const mill=p=>{if(p.deck.length)p.discard.push(p.deck.pop());};
  // Weathervane Crown: once per turn its owner re-rolls a random hit that
  // would not be lethal, when another target exists. The new roll stands.
  const lethal=(m,n)=>n-Math.min(m.armour??0,n)>=m.hp;
  const ping=(x,n)=>{
    const a=visible(x);if(!a.length)return;
    let target=a[Math.floor(random()*a.length)];
    const owner=s.players[1-s.players.indexOf(x)],turn=s.players[0].turn+s.players[1].turn;
    const crown=owner.relics.find(r=>r.card.id==='FN-079'&&!r.locked&&r.usedTurn!==turn);
    if(crown&&a.length>1&&!lethal(target,n)){
      crown.usedTurn=turn;target=a[Math.floor(random()*a.length)];
      say(crown.card.name+' turns; the strike veers to '+target.card.name+'.');
      spendDurability(owner,crown);
    }
    hurt(target,n);
  };
  const bounce=(x,m)=>{x.board[x.board.indexOf(m)]=null;if(!m.token)x.hand.push(m.mirror||m.card);};
  const has=hasKeyword;
  const destroyRelic=(owner,relic)=>{const i=owner.relics.indexOf(relic);if(i<0)return false;owner.relics.splice(i,1);syncBells(owner);owner.discard.push(relic.card);say(relic.card.name+' breaks.');for(const m of owner.board)if(m?.card.id==='FN-089')draw(owner);return true;};
  const spendDurability=(owner,relic)=>{relic.durability--;if(relic.durability<=0)destroyRelic(owner,relic);};
  const activeRelic=(p,id)=>p.relics.find(r=>r.card.id===id&&!r.locked);
  function drain(p,n){
    if(!n)return;
    const cup=activeRelic(p,'FN-031');
    heal(p,cup?2*n:n);
    if(cup)spendDurability(p,cup);
  }
  function checkChain(p,m){
    if(!m.ready||p!==s.players[s.active])return;
    const enemy=s.players[1-s.active],chain=activeRelic(enemy,'FN-063');
    if(chain&&!m.anchored){
      m.anchored=true;
      spendDurability(enemy,chain);
      say('Anchor Chain holds '+m.card.name+'.');
    }
    if(m.anchored)m.ready=false;
  }
  function relicUpkeep(p,e){
    fx.upkeep(p,e);
    for(const vault of [...p.relics]){
      if(vault.card.id==='FN-047'&&!vault.locked&&p.deck.length){
        mill(p);
        spendDurability(p,vault);
        say('Seed Vault sends a card to the Mulch.');
      }
    }
    const heart=activeRelic(p,'FN-095');if(heart){p.moon++;spendDurability(p,heart);say('Heart of the Vault grants 1 Moonlight.');}
    if(p.relics.length)for(const tenant of p.board.filter(m=>m?.card.id==='FN-100')){heroHurt(e,1);say(tenant.card.name+' collects 1 Health.');}
  }
  function cleanup(){
    // Remove the entire lethal batch before processing triggers.
    let dead=s.players.flatMap((p,pi)=>p.board.flatMap((m,i)=>m&&m.hp<=0?[{p,pi,m,i}]:[]));
    for(const {p,m,i} of dead){p.board[i]=null;if(!m.token)p.discard.push(m.mirror||m.card);say(m.card.name+' falls.');}
    for(const {p,pi,m} of dead){
      for(const owner of s.players){
        for(const bell of [...owner.relics]){
          if(bell.card.id!=='FN-030'||bell.locked)continue;
          heroHurt(p,1);
          spendDurability(owner,bell);
        }
      }
      const id=m.card.id,e=s.players[1-pi];
      for(let repeat=0;repeat<(owns(p,'FN-038')?2:1);repeat++){if(id==='FN-033'){const i=p.discard.findIndex(c=>c.rarity==='Common');if(i>=0)p.deck.push(p.discard.splice(i,1)[0]);}
      if(id==='FN-034')summon(p,rot,true);
      if(id==='FN-035'){for(const c of [...p.discard])if(c.domain==='Gravebloom'&&c.form==='Spawn'&&summon(p,c))p.discard.splice(p.discard.indexOf(c),1);}
      if(id==='FN-036')heal(p,1);}

      for(const g of p.board)if(g?.card.id==='FN-040')draw(p);
      for(const g of e.board)if(g?.card.id==='FN-019')heal(e,2);else if(g?.card.id==='FN-069')draw(e);
    }
    // Data-driven death abilities (effects.js) fire for the whole batch.
    fx.died(dead);
    // The Understudy takes the role of the last friendly monster to fall in
    // the batch, keeping its own damage, until end of turn.
    for(const [pi,p] of s.players.entries()){
      const fallen=dead.filter(x=>x.pi===pi).at(-1);if(!fallen)continue;
      for(const u of p.board)if(u&&u.hp>0&&(u.mirror||u.card).id==='FN-105'){becomeCopy(p,u,fallen.m.card);say('The Understudy takes the role of '+fallen.m.card.name+'.');}
    }
    if(s.players.some(p=>p.board.some(m=>m&&m.hp<=0)))return cleanup();
    // Lantern Thief: while it stands, enemy monsters lose Stalk, including
    // Stalk they gain later. Every action ends here, so nothing stays hidden.
    for(const [pi,x] of s.players.entries())if(owns(s.players[1-pi],'FN-010'))for(const m of x.board)if(m?.stalk){m.stalk=false;delete m.stalkUntil;}
    // A Dustmoth glimpse names the top card, so it ends the moment that card
    // is no longer on top (drawn, milled or shuffled away the same turn).
    for(const p of s.players)if(p.seen&&p.deck.at(-1)?.name!==p.seen.cards[0])delete p.seen;
    finish();
  }
  const fx=cardEffects({s,random,say,hurt,heroHurt,heal,draw,bounce,visible,maxHealth,spendDurability,stormDamage,summon,cleanup,lastScreams:p=>owns(p,'FN-038')?2:1});
  // A turn spans both boards. Ascending keeps the same unit ID, unlike a fresh summon.
  let turnStartSerial=0;
  function begin(i){
    turnStartSerial=s.serial;
    s.active=i;const p=s.players[i],e=s.players[1-i];p.turn++;s.round=Math.max(...s.players.map(x=>x.turn));s.moonPhase=phaseForRound(s.round);p.summoned=false;p.offered=false;p.played=0;p.immune=false;p.debt=0;p.max=Math.min(9,p.max+1);p.moon=p.max;p.rite=false;p.keyUsed=false;for(const x of s.players)for(const m of x.board)if(m){m.armour=Math.max(armour(m),m.extraArmour||0,x.board.some(z=>z&&z!==m&&z.card.id==='FN-083')?1:0);}for(const m of p.board)if(m){delete m.anchored;m.ready=true;m.attacked=false;if(m.stalkUntil===p.turn){m.stalk=false;delete m.stalkUntil;}if(m.armourUntil===p.turn){m.extraArmour=0;m.armour=formArmour(p,m);delete m.armourUntil;}}for(const deity of p.board.filter(m=>m?.card.id==='FN-006')){const target=p.board.find(m=>m&&m!==deity&&!m.stalk);if(target)target.stalk=true;}relicUpkeep(p,e);if(s.phase==='finished')return;if(p.skipDraw)p.skipDraw=false;else draw(p);say(p.domain+' · turn '+p.turn);cleanup();}
  for(let i=0;i<3;i++)draw(s.players[0]);for(let i=0;i<4;i++)draw(s.players[1]);s.players[1].shard=true;
  // SPEC-1 §2: one mulligan, any number of opening cards. Seat 0 replaces
  // before the duel. Seat 1 may do the same once, off-turn, until its own
  // first turn begins; otherwise it keeps its hand.
  s.mulled=[false,false];
  function swapOpening(p,indices){
    const chosen=[...new Set(indices)].filter(i=>Number.isInteger(i)&&i>=0&&i<p.hand.length).sort((a,b)=>b-a);
    const returned=chosen.map(i=>p.hand.splice(i,1)[0]);for(const c of returned)draw(p);p.deck=shuffle([...p.deck,...returned]);return returned.length;
  }
  function mulligan(indices=[]){
    const p=s.players[1];if(s.phase!=='duel'||s.mulled[1]||p.turn>0||!Array.isArray(indices))return false;
    const replaced=swapOpening(p,indices);s.mulled[1]=true;say(p.domain+' replaces '+replaced+' opening card'+(replaced===1?'':'s')+'.');return true;
  }
  function start(indices=[]){if(s.phase!=='mulligan')return false;swapOpening(s.players[0],indices);s.mulled[0]=true;s.phase='duel';begin(0);return true;}
  function spellOptions(c,p,e){
 const out=[],add=(label,target=null,side=null,relic=false)=>out.push({kind:'rite',cost:c.cost+e.board.filter(m=>m?.card.id==='FN-005').length,label,target,side,relic});
 const monsters=(predicate)=>[p,e].forEach((x,side)=>x.board.forEach((m,i)=>{if(m&&(side===0||!m.stalk)&&predicate(m))add(m.card.name+' · '+(side===0?'friendly':'enemy')+' slot '+(i+1),i,side);}));
 switch(c.id){
 case 'FN-077':add('Split '+stormDamage(p,4)+' damage, one point at a time');break;
 case 'FN-016':case 'FN-032':case 'FN-048':case 'FN-064':case 'FN-080':case 'FN-096':case 'FN-120':add('Unleash Nightmare');break;
 case 'FN-119':if(e.hand.length)add('Look at the enemy hand');break;
 case 'AW-019':case 'FN-011':p.board.forEach((m,i)=>{if(m)add(m.card.name,i,0);});break;
 case 'FN-060':monsters(m=>m.id>turnStartSerial);break;
 case 'FN-112':add('Wait for the next enemy Rite costing 3 or less');break;
 case 'FN-012':monsters(m=>m.atk<=2);break;
 case 'FN-013':case 'FN-061':case 'FN-109':case 'FN-113':add('Cast rite');break;
 case 'FN-115':if(p.played===2)add('Draw three cards');break;
 case 'AW-022':case 'FN-059':case 'AW-023':case 'FN-075':case 'FN-076':case 'AW-024':monsters(()=>true);break;
 case 'FN-092':monsters(m=>m.hp<maxHealth(m));p.relics.forEach((r,i)=>{if(r.durability<relicDurability)add(r.card.name+' · damaged Relic',i,0,true);});break;
 case 'FN-093':e.relics.forEach((r,i)=>add(r.card.name+' · enemy Relic',i,1,true));monsters(m=>m.card.elements.includes('Iron'));break;
 case 'FN-091':p.board.forEach((m,i)=>{if(m)add(m.card.name,i,0);});break;
 case 'FN-027':monsters(m=>m.hp<maxHealth(m));break;
 case 'AW-020':case 'FN-028':monsters(()=>true);break;
 case 'FN-029':case 'FN-043':case 'FN-110':case 'FN-114':add('Cast rite');break;
 case 'AW-021':case 'FN-044':case 'FN-045':p.discard.forEach((m,i)=>{if(m.type==='Monster'&&((c.id==='FN-044'||c.id==='AW-021')||(m.form==='Spawn'&&p.board.includes(null))))add(m.name+' · Mulch',i);});break;
 case 'FN-111':monsters(()=>true);add('Restore 2 Health');break;
 default:if(c.effect)for(const o of fx.options(c,p,e))add(o.label,o.target,o.side);
 }return out;
 }
 function cast(c,o,p,e){
 const owner=o.side===null?null:[p,e][o.side],m=o.relic?null:owner?.board[o.target],relic=o.relic?owner?.relics[o.target]:null;
 switch(c.id){
 case 'FN-016':for(const x of [p,e]){x.discard.push(...x.hand.splice(0));draw(x);draw(x);}break;
 case 'FN-032':for(const x of s.players)for(const unit of x.board)if(unit)hurt(unit,3);break;
 case 'FN-048':{let fallen=0;for(const x of s.players)for(const unit of x.board)if(unit&&unit.card.cost<=2){unit.hp=0;fallen++;}cleanup();for(let i=0;i<fallen;i++)summon(i%2?e:p,rot,true);break;}
 case 'FN-064':for(const x of s.players)for(const unit of [...x.board])if(unit?.card.form==='Stalker')bounce(x,unit);break;
 case 'FN-080':for(const unit of e.board)if(unit)hurt(unit,3);heroHurt(e,3);break;
 case 'FN-096':e.attackLocked=true;break;
 case 'FN-119':if(e.hand.length)s.pending={seat:s.active,kind:'look',card:c.name};break;
 case 'AW-019':case 'FN-011':m.stalk=true;m.stalkUntil=p.turn+1;break;
 case 'FN-060':case 'FN-012':m.hp=0;break;
 case 'FN-109':p.immune=true;break;
 case 'FN-113':p.moon+=2;p.debt=(p.debt||0)+2;break;
 case 'FN-115':draw(p);draw(p);draw(p);break;
 case 'FN-013':draw(p);heroHurt(p,1);break;
 case 'AW-022':case 'FN-059':bounce([p,e][o.side],m);break;
 case 'FN-061':p.shield=(p.shield||0)+3;break;
 case 'AW-023':case 'FN-075':hurt(m,stormDamage(p,2));break;
 case 'FN-076':hurt(m,stormDamage(p,1));heroHurt([p,e][o.side],stormDamage(p,1));break;
 case 'FN-091':m.extraArmour=Math.max(m.extraArmour||0,2);m.armour=Math.max(m.armour||0,2);m.armourUntil=p.turn+1;break;
 case 'AW-024':m.hp=Math.min(maxHealth(m),m.hp+3);break;
 case 'FN-092':if(relic)relic.durability=Math.min(relicDurability,relic.durability+3);else m.hp=Math.min(maxHealth(m),m.hp+3);break;
 case 'FN-093':if(relic)destroyRelic(owner,relic);else hurt(m,3);break;
 case 'FN-027':m.atk+=2;m.tempAtk=(m.tempAtk||0)+2;break;
 case 'AW-020':case 'FN-028':hurt(m,2);if(m.hp<=0)draw(p);break;
 case 'FN-029':for(const ally of p.board)if(ally&&ally.born===p.turn&&!ally.attacked){ally.ready=true;checkChain(p,ally);}p.frenzy=true;break;
 case 'FN-043':for(let i=0;i<3&&p.deck.length;i++){const card=p.deck.pop();p.discard.push(card);if(card.type==='Monster')heal(p,1);}break;
 case 'AW-021':case 'FN-044':p.hand.push(p.discard.splice(o.target,1)[0]);break;
 case 'FN-045':summon(p,p.discard.splice(o.target,1)[0]);break;
 case 'FN-110':draw(p);draw(p);if(p.hand.length)p.discard.push(p.hand.splice(Math.floor(random()*p.hand.length),1)[0]);break;
 case 'FN-111':if(m)hurt(m,1);else heal(p,2);break;
 case 'FN-112':p.answers=(p.answers||0)+1;break;
 case 'FN-077':s.pending={seat:s.active,kind:'split',left:stormDamage(p,4),card:c.name};break;
 case 'FN-120':s.pending={seat:s.active,kind:'rent',queue:[s.active,1-s.active],card:c.name};settleRent();break;
 case 'FN-114':s.players.forEach(draw);break;
 default:if(c.effect)fx.cast(c,o,p,e);
 }p.discard.push(c);
 }
 // A direct summon must choose a legal target if one exists. Ascension
 // keeps the existing unit and does not fire on-summon effects.
 function mirrorTwinOptions(e,cost){
   const choices=[];
   e.board.forEach((unit,target)=>{if(unit&&!unit.stalk)choices.push({kind:'summon',cost,side:1,target,label:'Summon · Copy '+unit.card.name+' · enemy slot '+(target+1)});});
   return choices.length?choices:[{kind:'summon',cost,label:'Summon · No enemy to copy'}];
 }
 function deepcallerOptions(p,e,cost){
   const choices=[];
   for(const side of [1,0]){
     const owner=side?e:p;
     owner.board.forEach((unit,target)=>{
       if(!unit || unit.card.cost>2 || (side && unit.stalk))return;
       const label='Summon · Return '+unit.card.name+' · '+(side?'enemy':'friendly')+' slot '+(target+1);
       choices.push({kind:'summon',cost,side,target,label});
     });
   }
   return choices.length?choices:[{kind:'summon',cost,label:'Summon · No eligible target'}];
 }
 function options(i){const p=s.players[s.active],e=s.players[1-s.active],c=p.hand[i];if(s.phase!=='duel'||!c||s.pending)return [];if(c.type==='Rite'||c.type==='Nightmare'){if(c.type==='Nightmare'&&p.nightmareUsed)return [];return spellOptions(c,p,e).filter(o=>o.cost<=p.moon).map(o=>c.type==='Nightmare'?{...o,kind:'nightmare'}:o);}const out=[];const tax=c.type==='Monster'?e.board.filter(m=>m?.card.id==='FN-051').length:0;const discount=c.type==='Monster'&&c.keywords.includes('Stalk')&&activeRelic(p,'FN-014')?1:0;
    const price=Math.max(0,(c.type==='Monster'&&s.moonPhase.name==='Waxing Moon'&&!p.summoned?Math.max(1,c.cost-1):c.cost)+tax-discount);if(c.type==='Relic'){if(p.moon>=price&&p.relics.length<2){if(c.id==='FN-078')p.board.forEach((m,bearer)=>{if(m)out.push({kind:'relic',cost:price,bearer,label:'Equip · Bearer '+m.card.name+' · slot '+(bearer+1)});});else out.push({kind:'relic',cost:price});}return out;}if(p.moon>=price&&p.board.includes(null)){
      if(c.id==='FN-050')out.push(...deepcallerOptions(p,e,price));
      else if(c.id==='FN-106')out.push(...mirrorTwinOptions(e,price));
      else if(c.id==='FN-025'){const prey=e.board.flatMap((m,target)=>m&&!m.stalk&&m.hp<maxHealth(m)?[{kind:'summon',cost:price,side:1,target,label:'Summon · Hunt '+m.card.name+' · enemy slot '+(target+1)}]:[]);out.push(...(prey.length?prey:[{kind:'summon',cost:price,label:'Summon · No wounded prey'}]));}
      else if(c.id==='FN-086'&&e.relics.length)e.relics.forEach((r,relic)=>out.push({kind:'summon',cost:price,relic,label:'Lock '+r.card.name}));else out.push({kind:'summon',cost:price,discount});}
    p.board.forEach((m,slot)=>{if(!m||m.mirror||!c.line||c.line!==m.card.line||forms.indexOf(c.form)!==forms.indexOf(m.card.form)+1||m.born>=p.turn)return;const cost=Math.max(1,c.cost-m.card.cost-(s.moonPhase.name==='Full Moon'?1:0));if(cost>p.moon)return;if(c.form!=='Dreadform'||p.turn>=6)out.push({kind:'ascend',slot,cost});else p.board.forEach((other,offering)=>{if(other&&offering!==slot)out.push({kind:'ascend',slot,cost,offering});});});return out;}
  function play(i,choice=0){const p=s.players[s.active],c=p.hand[i],o=options(i)[choice];if(!o)return false;p.moon-=o.cost;p.hand.splice(i,1);p.played=(p.played||0)+1;if(o.kind==='rite'&&c.cost<=3&&s.players[1-s.active].answers>0){s.players[1-s.active].answers--;p.discard.push(c);say(p.domain+' casts '+c.name+', but nobody answers. It is countered.');cleanup();return true;}if(o.kind==='rite'||o.kind==='nightmare'){cast(c,o,p,s.players[1-s.active]);if(o.kind==='rite')watchMirror(s.players[1-s.active],p);if(o.kind==='nightmare')p.nightmareUsed=true;stormTrigger(p,c);say(p.domain+(o.kind==='nightmare'?' unleashes ':' casts ')+c.name);cleanup();return true;}if(o.kind==='relic'){p.relics.push({card:c,durability:relicDurability,locked:0,...(o.bearer!==undefined?{bearer:p.board[o.bearer].id}:{})});syncBells(p);say(p.domain+' equips '+c.name);return true;}if(o.kind==='summon'){p.summoned=true;if(o.discount)spendDurability(p,activeRelic(p,'FN-014'));const born=p.board.indexOf(null);summon(p,c);const e=s.players[1-s.active];
      if(c.id==='FN-025' && o.target!==undefined){const prey=e.board[o.target];prey.huntedOn=e.turn+1;say(prey.card.name+' is hunted and must attack next turn.');}
      if(c.id==='FN-106' && o.target!==undefined && p.board[born]){
        const model=e.board[o.target].card;
        becomeCopy(p,p.board[born],model);
        say('Mirror Twin becomes '+model.name+' until end of turn.');
      }
      if(c.id==='FN-050' && o.target!==undefined){
        const owner=o.side?e:p,unit=owner.board[o.target];
        bounce(owner,unit);
        say(unit.token?unit.card.name+' dissolves.':'Deepcaller returns '+unit.card.name+' to hand.');
      }
      if(c.id==='FN-004'&&p.deck.length){say('Dustmoth sees '+p.deck.at(-1).name);p.seen={turn:p.turn,cards:[p.deck.at(-1).name]};}if(c.id==='FN-008'&&visible(e).length)say('Mirror Imp echoes: '+visible(e)[0].card.flavour);if(c.id==='FN-010')for(const m of e.board)if(m)m.stalk=false;if(c.id==='FN-083')for(const m of p.board)if(m&&m.card.id!=='FN-083')m.armour=Math.max(m.armour||0,1);if(c.id==='FN-086'&&e.relics.length){const target=e.relics[o.relic??0];target.locked=2;syncBells(e);say(c.name+' locks '+target.card.name+' for 2 turns.');}if(c.id==='FN-054')e.skipDraw=true;if(c.id==='FN-068')ping(e,stormDamage(p,1));if(c.id==='FN-070')for(const m of e.board)if(m&&m.card.cost<=3)hurt(m,stormDamage(p,2));if(c.id==='FN-098')s.players.forEach(draw);if(c.id==='FN-103'){if(p.hand.length)p.discard.push(p.hand.splice(Math.floor(random()*p.hand.length),1)[0]);draw(p);}if(c.effect)fx.summoned(c,p,e);}else{
      const m=p.board[o.slot],damage=maxHealth(m)-m.hp;
      // Ascend sheds the previous card without a death. A token base dissolves,
      // but the new form paid from hand is always a real card.
      if(!m.token)p.discard.push(m.card);
      m.token=false;
      m.card=c;m.hp=maxHealth(m)-damage;m.atk=c.attack+(m.tempAtk||0);m.armour=formArmour(p,m);if(c.id==='FN-083')for(const z of p.board)if(z&&z!==m)z.armour=Math.max(z.armour||0,1);m.born=p.turn;m.stalk=c.keywords.includes('Stalk')||(m.stalk&&m.stalkUntil!==undefined);if(o.offering!==undefined)p.board[o.offering].hp=0;}stormTrigger(p,c);say(p.domain+' '+(o.kind==='summon'?'summons ':'ascends to ')+c.name);cleanup();return true;}
  function stormTrigger(p,c){if(c.elements.includes('Storm'))for(const m of p.board.filter(m=>m?.card.id==='FN-067'))ping(s.players[1-s.active],stormDamage(p,1));}
  function targets(slot){const p=s.players[s.active],e=s.players[1-s.active],m=p.board[slot];if(s.phase!=='duel'||s.pending||p.attackLocked||!m?.ready||attackValue(m,p,e)<=0)return [];const visible=e.board.flatMap((v,i)=>v&&!v.stalk?[i]:[]);const guards=visible.filter(i=>has(e.board[i],'Guard'));const key=activeRelic(p,'FN-094');return guards.length&&(!key||p.keyUsed)?guards:[...visible,-1];}
  const wheel=['Shadow','Spirit','Bone','Iron','Frost','Moon','Ember','Venom','Grave','Abyss','Storm','Blood'];
  const damage=(a,b,p,e,active)=>attackValue(a,p,e,active)+(a.card.elements.some(el=>b.card.elements.includes(wheel[(wheel.indexOf(el)+1)%wheel.length]))?1:0);
  // Combat preview: what attack(slot,target) would do, before it is made,
  // with the same math (Attack value, element wheel, armour, Venom, and for a
  // Nightcaller: immunity, Lightning Rod Halo, shield, Last Candle). It changes
  // nothing and reads only public board facts, so clients and the AI may call
  // it freely. Effects that follow the blow (strike and death triggers, Drain,
  // Corpsebloom, Tuskfrenzy) are not included. null when the attack is illegal.
  function strikePreview(slot,target){
    if(!targets(slot).includes(target))return null;
    const p=s.players[s.active],e=s.players[1-s.active],a=p.board[slot],n=attackValue(a,p,e);
    if(target===-1){
      let dealt=0;
      if(!e.immune&&!haloFor(e,n)){dealt=n-Math.min(e.shield||0,n);if(activeRelic(e,'FN-118')&&e.hp>0&&dealt>=e.hp)dealt=0;}
      return {target,dealt,back:0,kills:dealt>=e.hp,dies:false};
    }
    const b=e.board[target];
    const dealt=Math.max(0,damage(a,b,p,e)-(b.armour??0)),back=Math.max(0,damage(b,a,e,p)-(a.armour??0));
    return {target,dealt,back,kills:dealt>=b.hp||(dealt>0&&has(a,'Venom')),dies:back>=a.hp||(back>0&&has(b,'Venom'))};
  }
  // Venom (SPEC-1 §6): combat damage a Venom monster deals to a monster, after
  // armour, destroys it. Fully prevented damage does not; Nightcallers are
  // unaffected. Counterattacks count, so two Venom monsters trade.
  function attack(slot,target){if(!targets(slot).includes(target))return false;const p=s.players[s.active],e=s.players[1-s.active],a=p.board[slot],guards=visible(e).filter(m=>has(m,'Guard'));if(guards.length&&!has(e.board[target],'Guard')){const key=activeRelic(p,'FN-094');if(!key)return false;p.keyUsed=true;spendDurability(p,key);}a.ready=false;a.attacked=true;a.stalk=false;let dealt=attackValue(a,p,e);
    if(target===-1){dealt=heroHurt(e,dealt);if(a.card.id==='FN-002'&&e.hand.length)e.discard.push(e.hand.splice(Math.floor(random()*e.hand.length),1)[0]);}else{const b=e.board[target];dealt=damage(a,b,p,e);let back=damage(b,a,e,p);dealt=hurt(b,dealt);back=hurt(a,back);if(dealt>0&&has(a,'Venom'))b.hp=Math.min(b.hp,0);if(back>0&&has(b,'Venom'))a.hp=Math.min(a.hp,0);if(b.card.id==='FN-037')a.atk=Math.max(0,a.atk-1);if(b.card.id==='FN-024'&&dealt>0)b.atk++;if(a.card.id==='FN-024'&&back>0)a.atk++;if(has(b,'Drain')||(b.card.elements.includes('Blood')&&e.board.some(m=>m?.card.id==='FN-022')))drain(e,back);}
    if(has(a,'Drain')||(a.card.elements.includes('Blood')&&p.board.some(m=>m?.card.id==='FN-022')))drain(p,dealt);fx.struck(a,p,e);say(a.card.name+' strikes '+(target===-1?'the Nightcaller':e.board[target].card.name)+' for '+dealt);cleanup();return true;}
  function riteCost(){return Math.max(0,(s.moonPhase.name==='New Moon'?1:2)-s.players[s.active].board.filter(m=>m?.card.id==='FN-102').length);}
  function riteOptions(){
    const p=s.players[s.active],e=s.players[1-s.active];if(s.phase!=='duel'||s.pending||p.rite||p.moon<riteCost())return [];
    const opts=[],add=(side,slot,label)=>opts.push({side,slot,label});
    const targets=(side,predicate)=>[p,e][side].board.forEach((m,i)=>{if(m&&(side===0||!m.stalk)&&predicate(m))add(side,i,m.card.name+' · '+(side===0?'friendly':'enemy'));});
    switch(p.domain){
      case 'Gravebloom':if(p.deck.length)add(null,null,'Offer the top card');break;
      case 'Bloodmoon':targets(1,()=>true);break;
      case 'Umbral':targets(0,m=>!m.stalk);break;
      case 'Abyssal':targets(1,m=>m.card.cost<=2);targets(0,m=>m.card.cost<=2);break;
      case 'Stormhowl':targets(1,()=>true);add(1,-1,'Enemy Nightcaller');targets(0,()=>true);add(0,-1,'Your Nightcaller');break;
      case 'Ironcrypt':targets(0,m=>Math.max(armour(m),m.extraArmour||0)<1);break;
    }return opts;
  }
  // House Key: each unlocked Key may return one friendly Spawn per turn,
  // spending 1 durability. Hidden allies count; a token dissolves.
  // One-Way Mirror: once per turn, an enemy Rite shows its caster's hand to
  // the Mirror's owner only. The chronicle stays silent about the cards.
  function watchMirror(owner,caster){
    const turn=s.players[0].turn+s.players[1].turn;
    const mirror=owner.relics.find(r=>r.card.id==='FN-015'&&!r.locked&&r.usedTurn!==turn);
    if(!mirror)return;
    mirror.usedTurn=turn;owner.peek={turn,cards:caster.hand.map(c=>c.name)};
    say(mirror.card.name+' glimpses '+caster.domain+"'s hand.");
    spendDurability(owner,mirror);
  }
  // Some effects pause the turn for a decision: Skysplit assigns damage one
  // point at a time, The Rent Is Due asks each Nightcaller in turn order, and
  // It Knows Your Name shows the caster the enemy hand only once it is cast
  // (listing the names as cast options would reveal the hand to anyone holding
  // the card). Nothing else can happen until every choice is made.
  function pendingOptions(){
    const q=s.pending;if(!q||s.phase!=='duel')return [];
    const me=s.players[q.seat],foe=s.players[1-q.seat],out=[];
    if(q.kind==='split'){
      foe.board.forEach((m,slot)=>{if(m&&!m.stalk)out.push({side:1,slot,label:'1 damage · '+m.card.name+' · enemy slot '+(slot+1)});});
      out.push({side:1,slot:-1,label:'1 damage · enemy Nightcaller'});
      me.board.forEach((m,slot)=>{if(m)out.push({side:0,slot,label:'1 damage · '+m.card.name+' · your slot '+(slot+1)});});
      out.push({side:0,slot:-1,label:'1 damage · your Nightcaller'});
    }else if(q.kind==='look'){
      foe.hand.forEach((card,slot)=>out.push({slot,label:'Discard '+card.name}));
    }else if(q.kind==='rent'){
      out.push({pay:true,label:'Pay 4 Health'});
      me.board.forEach((m,slot)=>{if(m)out.push({slot,label:'Sacrifice '+m.card.name+' · slot '+(slot+1)});});
    }
    return out;
  }
  function settleRent(){
    const q=s.pending;
    while(q===s.pending&&q?.kind==='rent'&&s.phase==='duel'&&!s.players[q.seat].board.some(Boolean))choose(0);
  }
  function choose(choice=0){
    const q=s.pending,o=pendingOptions()[choice];if(!o)return false;
    const me=s.players[q.seat],foe=s.players[1-q.seat];
    if(q.kind==='split'){
      const x=o.side?foe:me;if(o.slot<0)heroHurt(x,1);else hurt(x.board[o.slot],1);
      q.left--;say(q.card+' strikes '+(o.slot<0?x.domain+"'s Nightcaller":x.board[o.slot].card.name)+' for 1.');
      if(q.left<=0)s.pending=null;
      cleanup();
    }else if(q.kind==='look'){
      const card=foe.hand.splice(o.slot,1)[0];foe.discard.push(card);s.pending=null;
      say(foe.domain+' discards '+card.name+'.');
    }else{
      if(o.pay){me.hp-=4;say(me.domain+' pays 4 Health.');}
      else{const m=me.board[o.slot];m.hp=0;say(me.domain+' sacrifices '+m.card.name+'.');}
      q.queue.shift();if(q.queue.length)q.seat=q.queue[0];else s.pending=null;
      cleanup();settleRent();
    }
    if(s.phase!=='duel')s.pending=null;
    return true;
  }
  // The practice AI's answer to a pending choice for its own seat.
  function aiChoice(){
    const q=s.pending,opts=pendingOptions(),me=s.players[q.seat],foe=s.players[1-q.seat];
    // Skysplit: each point is a separate 1 damage, so armour soaks one point
    // per point of armour. Win if the points left reach the enemy Nightcaller
    // (a shield, Lightning Rod Halo or Last Candle each soak points). Otherwise kill the most valuable
    // set of enemy monsters the points can finish, then aim the rest at the
    // enemy Nightcaller.
    if(q.kind==='split'){
      const face=opts.findIndex(o=>o.side===1&&o.slot<0);
      if(!foe.immune&&foe.hp+(foe.shield||0)+(haloFor(foe,1)?1:0)+(activeRelic(foe,'FN-118')?1:0)<=q.left)return face;
      const units=opts.filter(o=>o.side===1&&o.slot>=0).map(o=>{const m=foe.board[o.slot];return {o,need:m.hp+(m.armour??0),worth:m.card.cost+Math.max(0,m.atk)};});
      let best=null;
      for(let set=1;set<1<<units.length;set++){
        const pick=units.filter((_,k)=>set>>k&1),need=pick.reduce((n,u)=>n+u.need,0),worth=pick.reduce((n,u)=>n+u.worth,0);
        if(need<=q.left&&(!best||worth>best.worth||(worth===best.worth&&need<best.need)))best={pick,need,worth};
      }
      if(best)return opts.indexOf(best.pick.reduce((a,b)=>b.need<a.need?b:a).o);
      if(foe.immune&&units.length)return opts.indexOf(units.reduce((a,b)=>b.need<a.need?b:a).o);
      return face;
    }
    // It Knows Your Name: take the costliest card (a Nightmare counts double, as in a deck).
    if(q.kind==='look'){const worth=c=>c.cost*(c.type==='Nightmare'?2:1);let best=0;foe.hand.forEach((c,i)=>{if(worth(c)>worth(foe.hand[best]))best=i;});return best;}
    const cheap=opts.filter(o=>!o.pay).sort((a,b)=>me.board[a.slot].card.cost-me.board[b.slot].card.cost)[0];
    return cheap&&(me.hp<=8||me.board[cheap.slot].card.cost<=3)?opts.indexOf(cheap):0;
  }
  function settle(seat){while(s.pending&&(seat===undefined||s.pending.seat===seat)&&s.phase==='duel')choose(aiChoice());}
  function relicActions(){
    const p=s.players[s.active];if(s.phase!=='duel'||s.pending)return [];
    const out=[];
    p.relics.forEach((r,relic)=>{
      if(r.card.id!=='FN-116'||r.locked||r.usedTurn===p.turn)return;
      p.board.forEach((m,slot)=>{if(m&&m.card.form==='Spawn')out.push({relic,slot,label:r.card.name+' · Return '+m.card.name+' · slot '+(slot+1)});});
    });
    return out;
  }
  function useRelic(choice=0){
    const p=s.players[s.active],o=relicActions()[choice];if(!o)return false;
    const key=p.relics[o.relic],m=p.board[o.slot];
    key.usedTurn=p.turn;bounce(p,m);
    say(m.token?m.card.name+' dissolves.':key.card.name+' returns '+m.card.name+' to hand.');
    spendDurability(p,key);cleanup();return true;
  }
  function rite(choice=0){
    const p=s.players[s.active],e=s.players[1-s.active],o=riteOptions()[choice];if(!o)return false;
    const price=riteCost();const owner=o.side===null?null:[p,e][o.side],m=o.slot>=0&&owner?owner.board[o.slot]:null;
    switch(p.domain){
      case 'Gravebloom':{const c=p.deck.pop();p.discard.push(c);if(c.type==='Monster')heal(p,1);break;}
      case 'Bloodmoon':hurt(m,1);if(m.hp<=0)heal(p,2);break;
      case 'Umbral':m.stalk=true;m.stalkUntil=p.turn+1;break;
      case 'Abyssal':bounce(owner,m);break;
      case 'Stormhowl':if(m)hurt(m,stormDamage(p,1));else heroHurt(owner,stormDamage(p,1));break;
      case 'Ironcrypt':m.extraArmour=1;m.armour=Math.max(m.armour||0,1);m.armourUntil=p.turn+1;break;
    }
    p.moon-=price;p.rite=true;say(p.god.name+' invokes '+p.god.power);cleanup();return true;
  }
  function offeringOptions(){
    const p=s.players[s.active];if(s.phase!=='duel'||s.pending||s.moonPhase.name!=='Eclipse'||p.offered||p.moon>=9)return [];
    return p.board.flatMap((m,i)=>m?[{slot:i,label:m.card.name}]:[]);
  }
  function offer(slot){const p=s.players[s.active];if(!offeringOptions().some(o=>o.slot===slot))return false;p.offered=true;p.moon=Math.min(9,p.moon+2);const name=p.board[slot].card.name;p.board[slot].hp=0;say(p.god.name+' offers '+name+' to the Eclipse');cleanup();return true;}
  function shard(){const p=s.players[s.active];if(s.phase!=='duel'||s.pending||!p.shard)return false;p.shard=false;p.moon++;return true;}
  // Huntcaller Doe: a hunted monster that has not attacked by end of turn
  // strikes the enemy Nightcaller if it can, otherwise a legal Guard.
  function forcedAttacks(){
    const p=s.players[s.active];
    p.board.forEach((m,slot)=>{
      if(s.phase!=='duel'||!m||m.huntedOn!==p.turn||m.attacked)return;
      const t=targets(slot);if(!t.length)return;
      say(m.card.name+' is driven to attack.');attack(slot,t.includes(-1)?-1:t[0]);
    });
  }
  function end(){if(s.phase!=='duel'||s.pending)return false;forcedAttacks();if(s.phase!=='duel')return true;const p=s.players[s.active];for(const m of p.board)if(m?.card.id==='FN-072')ping(s.players[1-s.active],stormDamage(p,1));else if(m?.card.id==='FN-057')s.players.forEach(mill);else if(m?.card.id==='FN-108')for(const ally of p.board)if(ally)ally.hp=Math.min(maxHealth(ally),ally.hp+1);for(const x of s.players)for(const m of x.board)if(m?.tempAtk){m.atk=Math.max(0,m.atk-m.tempAtk);m.tempAtk=0;}for(const spade of p.relics.filter(r=>r.card.id==='FN-046'&&!r.locked))if(p.discard.length>=5&&p.hp<30){heal(p,1);say(spade.card.name+' turns the Mulch: '+p.domain+' heals 1.');spendDurability(p,spade);}delete p.peek;delete p.seen;for(const relic of p.relics)if(relic.locked>0)relic.locked--;syncBells(p);p.attackLocked=false;p.frenzy=false;p.immune=false;if(p.debt)heroHurt(p,p.debt);p.debt=0;cleanup();
    // Copies revert after every end-of-turn death has resolved, so a role taken from one never outlasts the turn.
    for(let k=0;k<3&&s.phase==='duel'&&s.players.some(x=>x.board.some(m=>m?.mirror));k++){revertCopies();cleanup();}
    if(s.phase==='duel')begin(1-s.active);return true;}
  // Direct attacks leave board bonuses intact. A Guard bypass lasts one strike.
  function winningStrikes(){
    const p=s.players[s.active],e=s.players[1-s.active];
    if(s.phase!=='duel'||e.immune)return [];
    const strikes=p.board.flatMap((m,slot)=>targets(slot).includes(-1)?
      [{slot,power:attackValue(m,p,e)}]:[]).sort((a,b)=>b.power-a.power);
    if(visible(e).some(m=>has(m,'Guard')))strikes.splice(1);
    let hp=e.hp,shield=e.shield||0;
    let candles=e.relics.filter(r=>!r.locked&&r.card.id==='FN-118').length;
    for(const [i,strike] of strikes.entries()){
      const absorbed=Math.min(shield,strike.power);
      shield-=absorbed;
      const hit=strike.power-absorbed;
      if(hit>=hp&&candles){candles--;continue;}
      hp-=hit;
      if(hp<=0)return strikes.slice(0,i+1);
    }
    return [];
  }
  function takeWin(){
    for(const {slot} of winningStrikes())attack(slot,-1);
    return s.phase==='finished';
  }
  // Practice AI attacks: race when the enemy Nightcaller is in reach,
  // otherwise take trades that kill a monster and survive, or that trade
  // up into a costlier monster. Anything else goes face when it can.
  function aiTarget(slot,t){
    const p=s.players[s.active],e=s.players[1-s.active],a=p.board[slot];
    const reach=p.board.reduce((sum,m,i)=>sum+(m&&targets(i).includes(-1)?attackValue(m,p,e):0),0);
    if(t.includes(-1)&&reach>=e.hp)return -1;
    const trades=t.filter(i=>i>=0).map(i=>{const b=e.board[i],{kills,dies}=strikePreview(slot,i);
      return {i,kills,survives:!dies,gain:b.card.cost-(dies?a.card.cost:0),threat:attackValue(b,e,p)};})
      .filter(x=>x.kills&&(x.survives||x.gain>0)).sort((x,y)=>y.gain-x.gain||y.threat-x.threat);
    if(trades.length)return trades[0].i;
    return t.includes(-1)?-1:t[0];
  }
  // Moonrite target for the practice AI (index into riteOptions(), or -1 to
  // skip). Damage powers take a kill they can make, then chip the enemy's
  // strongest monster (Storm: the enemy Nightcaller); Undertow sends back the
  // strongest enemy, never its own monster; Veil covers the strongest friendly
  // monster that has no Guard, and Benediction the strongest friendly monster. It never aims a power at its own side for harm.
  function aiRite(){
    const opts=riteOptions(),p=s.players[s.active],e=s.players[1-s.active];if(!opts.length)return -1;
    const unit=o=>o.slot>=0&&o.side!==null?[p,e][o.side].board[o.slot]:null;
    const power=o=>{const m=unit(o);return m?attackValue(m,o.side===0?p:e,o.side===0?e:p)*2+m.hp+m.card.cost:0;};
    const best=list=>list.length?opts.indexOf(list.reduce((a,b)=>power(b)>power(a)?b:a)):-1;
    const enemies=opts.filter(o=>o.side===1&&o.slot>=0),friends=opts.filter(o=>o.side===0&&o.slot>=0);
    switch(p.domain){
      case 'Bloodmoon':case 'Stormhowl':{
        const dmg=p.domain==='Stormhowl'?stormDamage(p,1):1,lands=m=>dmg-(m.armour??0);
        const kill=best(enemies.filter(o=>lands(unit(o))>=unit(o).hp));if(kill>=0)return kill;
        if(p.domain==='Stormhowl'){const face=opts.findIndex(o=>o.side===1&&o.slot===-1);if(face>=0)return face;}
        return best(enemies.filter(o=>lands(unit(o))>0));
      }
      case 'Abyssal':return best(enemies);
      case 'Umbral':return best(friends.filter(o=>!has(unit(o),'Guard')));
      case 'Ironcrypt':return best(friends);
      default:return 0;
    }
  }
  // The practice AI plays one visible action per step, so a client can pace
  // and animate the opponent's turn. ai() runs every step at once.
  // Spell choice for the practice AI and the balance bots: for a Rite or
  // Nightmare, try each legal option on a private copy and keep the one that
  // leaves the best material swing (both Nightcallers, both boards, own hand).
  // Returns the option index, or -1 when every option leaves the caster worse
  // off than not casting at all. Monsters and Relics keep option 0. This stops
  // a damage Rite from landing on the caster's own monster just because
  // friendly targets are listed first.
  function aiOption(i){
    const p=s.players[s.active],c=p.hand[i],opts=options(i);
    if(!c||!opts.length)return -1;
    if((c.type!=='Rite'&&c.type!=='Nightmare'))return 0;
    const seat=s.active,worth=x=>{const me=x.players[seat],foe=x.players[1-seat],side=q=>q.board.reduce((n,m)=>n+(m&&m.hp>0?m.atk+m.hp:0),0);
      if(x.phase==='finished')return x.winner===seat?1e6:x.winner==='draw'?0:-1e6;
      return me.hp-foe.hp+side(me)-side(foe)+2*me.hand.length;};
    let n=(s.serial*2654435761+i*40503)>>>0;const rand=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
    const base=worth(s)-2;   // casting spends the card itself
    let best=-1,bestValue=-Infinity;
    opts.forEach((_,j)=>{
      const f=fork(rand);if(!f.play(i,j))return;f.settle();
      const v=worth(f.s);if(v>bestValue+1e-9){bestValue=v;best=j;}
    });
    return bestValue<base?-1:best;
  }
  // Attack before a sweeper: a Rite or Nightmare that would remove one of
  // the caster's own monsters that can still attack this turn is held until
  // after the attacks (Everyone Bleeds, The Pier Collapses, The Garden Takes
  // All...), so those monsters strike first instead of dying unused. The
  // spell is then judged again by aiOption() on the post-combat board.
  function aiHoldsFire(i,j){
    const p=s.players[s.active],c=p.hand[i];
    if(!c||(c.type!=='Rite'&&c.type!=='Nightmare'))return false;
    const ready=p.board.flatMap((m,slot)=>m&&targets(slot).length?[m.id]:[]);
    if(!ready.length)return false;
    let n=(s.serial*2246822519+i*3266489917+j)>>>0;const rand=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
    const f=fork(rand);if(!f.play(i,j))return false;f.settle();
    const left=new Set(f.s.players[s.active].board.filter(Boolean).map(m=>m.id));
    return ready.some(id=>!left.has(id));
  }
  // held: cards held for the attacks (first pass adds, second pass casts them first).
  function* aiCasts(holdFire,held,seat){
    const me=s.players[seat];
    for(let n=0;n<30&&s.phase==='duel';n++){
      const spells=new Map(),keep=new Map();
      const plays=me.hand.flatMap((c,i)=>options(i).map((o,j)=>({i,j,o,c})))
        .filter(({c,o})=>c.id!=='FN-060'||o.side===1)
        .filter(({c,o})=>c.id!=='FN-050'||o.side!==0)
        .filter(({c,i,j,o})=>{if(c.type!=='Rite'&&c.type!=='Nightmare')return true;if(!spells.has(i))spells.set(i,aiOption(i));if(spells.get(i)!==j)return false;if(holdFire&&aiHoldsFire(i,j)){held.add(c);keep.set(i,Math.max(keep.get(i)||0,o.cost));return false;}return true;})
        // Keep the Moonlight every held spell needs for after the attacks.
        .filter(({o})=>o.cost<=me.moon-[...keep.values()].reduce((x,y)=>x+y,0))
        .sort((a,b)=>(held.has(b.c)?100:0)-(held.has(a.c)?100:0)+(b.o.kind==='ascend'?5:0)+b.c.cost-(a.o.kind==='ascend'?5:0)-a.c.cost);
      if(!plays.length)break;
      if(!holdFire)held.delete(plays[0].c);
      play(plays[0].i,plays[0].j);settle(seat);yield;
      if(s.pending||s.phase!=='duel')return;
      for(const {slot} of winningStrikes()){attack(slot,-1);yield;}
      if(s.phase==='finished')return;
    }
  }
  // The practice AI plays seat 1 unless told otherwise. Simulation tools may
  // pass seat 0 to let the same policy play both sides; it never acts on a
  // turn that is not that seat's.
  function* aiSteps(seat=1){
    if(s.active!==seat||s.phase!=='duel')return;
    settle(seat);yield;
    if(s.pending||s.phase!=='duel')return;
    for(const {slot} of winningStrikes()){attack(slot,-1);yield;}
    if(s.phase==='finished')return;
    if(aiShard()&&shard())yield;
    {const gift=aiOffer();if(gift>=0&&offer(gift))yield;}
    if(s.pending||s.phase!=='duel')return;
    const held=new Set();
    yield* aiCasts(true,held,seat);
    if(s.pending||s.phase!=='duel')return;
    for(let i=0;i<5&&s.phase==='duel';i++){const t=targets(i);if(t.length){attack(i,aiTarget(i,t));yield;}}
    // Spells held for the attacks above get their turn now.
    if(s.phase==='duel'&&!s.pending){yield* aiCasts(false,held,seat);if(s.pending||s.phase!=='duel')return;}
    for(let k=keyRescue();k>=0&&s.phase==='duel';k=keyRescue()){useRelic(k);yield;}
    if(s.phase==='duel'){const r=aiRite();if(r>=0&&rite(r))yield;end();yield;}
  }
  // Most Moonlight the active player's hand (plus the Moonrite) can use this
  // turn in duel g: a subset sum over each card's cheapest option. Waxing
  // Moon takes 1 off only the first summon, so a subset pays printed prices
  // less 1 if it holds any summon that discount covers.
  function usableMoon(g){
    const q=g.s.players[g.s.active],wax=g.s.moonPhase.name==='Waxing Moon'&&!q.summoned,items=[];
    q.hand.forEach((c,i)=>{const o=g.options(i);if(!o.length)return;const cost=Math.min(...o.map(x=>x.cost));
      const waxed=wax&&c.cost>1&&o.some(x=>x.kind==='summon'&&x.cost===cost);items.push({full:waxed?cost+1:cost,waxed});});
    if(!q.rite&&g.riteOptions().length)items.push({full:g.riteCost(),waxed:false});
    const fits=new Map([['0:0',0]]);
    for(const {full,waxed} of items)for(const [k] of [...fits]){
      const [n,w]=k.split(':').map(Number),m=n+full,v=w||waxed?1:0,paid=m-v;
      if(paid<=q.moon)fits.set(m+':'+v,paid);
    }
    return Math.max(...fits.values());
  }
  // Eclipse Shard: the practice AI spends it only when the extra Moonlight
  // lets this turn's hand (plus the Moonrite) use more Moonlight than it
  // could without it. The shard lasts all game, so spending it on a turn
  // where it buys nothing wastes it.
  function aiShard(){
    const p=s.players[s.active];if(!p.shard||s.phase!=='duel'||s.pending)return false;
    const f=fork(()=>0.5);f.shard();
    return usableMoon(f)>usableMoon({s,options,riteOptions,riteCost});
  }
  // Eclipse Offering: the practice AI offers a monster for 2 Moonlight only
  // when it raises the Moonlight this turn's hand (plus the Moonrite) can use,
  // and the monster's printed cost is below that gain (a token counts as 0).
  // So a Cat goes for a play 2 Moonlight bigger, and even a 2-cost monster
  // goes when 3 Moonlight would otherwise buy nothing but 5 buys a 5-drop.
  // Bot sims found trading a monster for an equal gain slightly worse than
  // never offering. Offering frees the slot, so a full board counts.
  // Among those it offers the cheapest, then one that cannot attack this turn,
  // then the weakest. Returns a board slot, or -1 to keep the board.
  function aiOffer(){
    const opts=offeringOptions();if(!opts.length)return -1;
    const p=s.players[s.active],before=usableMoon({s,options,riteOptions,riteCost});
    let best=-1,bestKey=null;
    for(const {slot} of opts){
      const m=p.board[slot],worth=m.token?0:m.card.cost;
      const f=fork(()=>0.5);if(!f.offer(slot))continue;
      if(f.s.phase!=='duel'||f.s.pending||f.s.active!==s.active)continue;
      const gain=usableMoon(f)-before;
      if(gain<=0||(!m.token&&worth>=gain))continue;
      const key=[worth,targets(slot).length?1:0,m.atk+m.hp];
      const k=key.findIndex((x,i)=>x!==bestKey?.[i]);
      if(!bestKey||k>=0&&key[k]<bestKey[k]){best=slot;bestKey=key;}
    }
    return best;
  }
  // House Key: after attacking, the practice AI saves a wounded Spawn that the
  // enemy board could kill next turn by returning it to hand. Tokens would
  // dissolve, so they are never chosen.
  function keyRescue(){
    const me=s.players[s.active],e=s.players[1-s.active];
    if(e.attackLocked)return -1;
    // Judge next turn, not this one: temporary Attack and Gale Hag's
    // on-your-turn reduction have expired, armour has refreshed, and the
    // element bonus applies. Stalk cannot be attacked, and a visible Guard
    // shelters the rest unless the enemy holds an unlocked Master Key.
    const attackers=e.board.filter(Boolean).filter(x=>attackValue(x,e,me,e)-(x.tempAtk||0)>0);
    const sheltered=visible(me).some(m=>has(m,'Guard'))&&!activeRelic(e,'FN-094');
    return relicActions().findIndex(({slot})=>{
      const m=me.board[slot];
      if(m.token||m.stalk||m.hp>=maxHealth(m)||(sheltered&&!has(m,'Guard')))return false;
      const armourNext=Math.max(armour(m),m.extraArmour||0,me.board.some(z=>z&&z!==m&&z.card.id==='FN-083')?1:0);
      return attackers.some(x=>{const n=damage(x,m,e,me,e)-(x.tempAtk||0);return n>=m.hp+armourNext||(has(x,'Venom')&&n>armourNext);});
    });
  }
  function ai(){for(const _ of aiSteps());}
  // Game feel: every public action appends what visibly changed to s.events
  // (intent, damage, healing, deaths, summons, evolutions, turn, result) so
  // clients can animate it. Events hold only public facts: no hand or deck
  // contents. Nested actions (AI, settle) record once, at the outermost call.
  // An evolve event with copy:true is a Mirror Twin or Understudy taking or
  // shedding a copied form, not an ascension.
  s.events=[];s.eventSeq=0;
  const emit=e=>{s.events.push({seq:++s.eventSeq,...e});if(s.events.length>200)s.events.shift();};
  const snapshot=()=>({phase:s.phase,active:s.active,players:s.players.map(p=>({hp:p.hp,turn:p.turn,units:new Map(p.board.flatMap((m,slot)=>m?[[m.id,{slot,hp:m.hp,card:m.card.id,name:m.card.name,copy:!!m.mirror,ref:m}]]:[]))}))});
  function changes(before){
    const after=snapshot(),later=[];
    after.players.forEach((now,seat)=>{
      const was=before.players[seat];
      if(now.hp!==was.hp)emit({type:now.hp<was.hp?'damage':'heal',seat,unit:null,amount:Math.abs(now.hp-was.hp)});
      for(const [unit,old] of was.units){
        const cur=now.units.get(unit);
        if(!cur){const fell=old.ref.hp<=0;if(fell&&old.ref.hp<old.hp)emit({type:'damage',seat,unit,amount:old.hp-old.ref.hp});later.push({type:fell?'death':'leave',seat,unit,slot:old.slot,name:old.name});continue;}
        if(cur.card!==old.card)later.push({type:'evolve',seat,unit,slot:cur.slot,name:cur.name,card:cur.card,...(old.copy||cur.copy?{copy:true}:{})});
        if(cur.hp!==old.hp)emit({type:cur.hp<old.hp?'damage':'heal',seat,unit,amount:Math.abs(cur.hp-old.hp)});
      }
      for(const [unit,cur] of now.units)if(!was.units.has(unit))later.push({type:'summon',seat,unit,slot:cur.slot,name:cur.name,card:cur.card});
    });
    later.sort((a,b)=>(a.type==='summon'?1:0)-(b.type==='summon'?1:0)).forEach(emit);
    const t=s.players[s.active].turn;
    if(s.phase==='duel'&&(before.phase!=='duel'||before.active!==s.active||before.players[s.active].turn!==t))emit({type:'turn',seat:s.active,turn:t,round:s.round});
    if(s.phase==='finished'&&before.phase!=='finished')emit({type:'result',winner:s.winner});
  }
  let acting=0;
  const recorded=(fn,intent)=>(...args)=>{
    if(acting)return fn(...args);
    const before=snapshot(),seat=s.pending?.seat??s.active,what=intent?.(...args);
    acting++;let ok;
    try{ok=fn(...args);}finally{acting--;}
    if(ok!==false){if(what)emit({...what,seat});changes(before);}
    return ok;
  };
  const unitAt=(seat,slot)=>s.players[seat]?.board[slot]?.id??null;
  play=recorded(play,(i,choice=0)=>{const c=s.players[s.active].hand[i],o=c&&options(i)[choice];return o&&{type:'play',kind:o.kind,card:{id:c.id,name:c.name,type:c.type}};});
  attack=recorded(attack,(slot,target)=>({type:'attack',unit:unitAt(s.active,slot),target:target===-1?null:unitAt(1-s.active,target),targetSeat:1-s.active}));
  rite=recorded(rite,()=>({type:'power',name:s.players[s.active].god.power}));
  offer=recorded(offer,slot=>({type:'offer',unit:unitAt(s.active,slot)}));
  useRelic=recorded(useRelic,()=>({type:'relic'}));
  shard=recorded(shard,()=>({type:'shard'}));
  end=recorded(end,()=>({type:'endTurn'}));
  start=recorded(start);mulligan=recorded(mulligan);choose=recorded(choose);settle=recorded(settle);
  // A private copy of this duel for AI lookahead: same rules, cloned state,
  // its own random source. Changes to the copy never touch this duel.
  function fork(rand=random){
    const g=game(cards,domain,rand,deckIds,opponentDomain,opponentDeckIds);
    g.adopt(structuredClone(s),turnStartSerial);
    return g;
  }
  function adopt(state,serial){for(const k of Object.keys(s))delete s[k];Object.assign(s,state);turnStartSerial=serial;}
  return {s,fork,adopt,mulligan,winningStrikes,attackValue:(seat,slot)=>{const p=s.players[seat],m=p.board[slot];return m?attackValue(m,p,s.players[1-seat]):0;},start,options,aiOption,aiHoldsFire,aiShard,aiOffer,play,targets,attack,strikePreview,riteOptions,riteCost,rite,relicActions,useRelic,pendingOptions,choose,settle,offeringOptions,offer,shard,end,ai,aiSteps};
}

// Coach observes the same legal actions as the duel UI; it never changes the rules.
export function trainingHint(duel){
 const {s}=duel,p=s.players[s.active];
 if(s.phase==='finished')return {title:'Duel complete',hint:'Review the battle chronicle, then start another training duel to practice a new god.'};
 if(s.phase==='mulligan')return {title:'Prepare your hand',hint:'Keep inexpensive monsters for early turns. Select unwanted cards to replace them, then Start duel.'};
 const strikes=duel.winningStrikes();
 if(strikes.length){
   const first=strikes[0],shield=s.players[1-s.active].shield||0;
   return {title:'Win in '+strikes.length+(strikes.length===1?' strike':' strikes'),
     hint:'Attack the enemy Nightcaller with '+p.board[first.slot].card.name+' in slot '+(first.slot+1)+
       ' for '+first.power+' attack.'+(shield?' Their shield absorbs '+Math.min(first.power,shield)+'.':'')};
 }
 const choices=p.hand.flatMap((c,i)=>duel.options(i).map(o=>({c,o})));
 const ascend=choices.find(x=>x.o.kind==='ascend');
 if(ascend)return {title:'Evolve a monster',hint:'Select '+ascend.c.name+' and choose Ascend. The old card goes to the Mulch without dying. A token base dissolves.'};
 const attack=p.board.findIndex((_,i)=>duel.targets(i).length);
 if(attack>=0)return {title:'Attack with a ready monster',hint:'Select a highlighted friendly monster, then a legal target. Guard enemies protect their god.'};
 const summon=choices.find(x=>x.o.kind==='summon');
 if(summon)return {title:'Summon a monster',hint:'Select '+summon.c.name+' and choose Summon for '+summon.o.cost+' Moonlight. Most monsters attack next turn.'};
 const relic=choices.find(x=>x.o.kind==='relic');
 if(relic)return {title:'Equip a Relic',hint:'Select '+relic.c.name+' and equip it for '+relic.o.cost+' Moonlight. '+relic.c.text};
 const spell=choices.find(x=>x.o.kind==='rite');
 if(spell)return {title:'Cast a Rite',hint:'Choose '+spell.c.name+' and review its legal targets and Moonlight cost.'};
 if(duel.riteOptions().length)return {title:'Invoke your god',hint:'Use '+p.god.power+' for '+duel.riteCost()+' Moonlight. '+p.god.description};
 if(duel.offeringOptions().length&&p.moon<=2)return {title:'Consider an Eclipse offering',hint:'You may sacrifice a friendly monster for 2 Moonlight. This is optional; consider the tradeoff.'};
 return {title:'Pass the turn',hint:'End your turn to let the AI respond. Moonlight refills on your next turn. '+s.moonPhase.rule};
}
