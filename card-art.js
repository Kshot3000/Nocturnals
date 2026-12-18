// One shared card-art renderer for offline, online, collection and marketplace.
const originals=Object.freeze({'FN-033':'design/gravepup.webp','FN-035':'design/undertaker-wolf.webp'});
const firstNightSheets = ['umbral', 'bloodmoon', 'gravebloom', 'abyssal', 'stormhowl', 'ironcrypt'];
// Later-wave sheets (3x4, twelve cards each in ID order) that have been painted
// and ingested. tools/ingest_art.py adds names here; see art-source/briefs/.
const ILLUSTRATED_SHEETS=new Set(['before-dawn-01','before-dawn-02','before-dawn-03','before-dawn-04','before-dawn-05','before-dawn-06','before-dawn-07','lantern-fair-01','lantern-fair-02','lantern-fair-03','lantern-fair-04','lantern-fair-05','lantern-fair-06','lantern-fair-07','lantern-fair-08','lantern-fair-09','lantern-fair-10','long-procession-01','long-procession-02','long-procession-03','long-procession-04','long-procession-05','long-procession-06','long-procession-07','long-procession-08','long-procession-09','long-procession-10','witching-hour-01','witching-hour-02','witching-hour-03','witching-hour-04','witching-hour-05','witching-hour-06','witching-hour-07','witching-hour-08','witching-hour-09','witching-hour-10']);
const waveSlugs=Object.freeze({WH:'witching-hour',LP:'long-procession',LF:'lantern-fair',BD:'before-dawn'});
export function waveSheet(id){
 const match=typeof id==='string'&&/^(WH|LP|LF|BD)-(\d{3})$/.exec(id);if(!match||match[2]==='000')return null;
 const index=Number(match[2])-1,tile=index%12;
 return {sheet:waveSlugs[match[1]]+'-'+String(Math.floor(index/12)+1).padStart(2,'0'),column:tile%3,row:Math.floor(tile/3)};
}
// Vertical crop positions for portraits whose heads sit high in the atlas.
// 0% keeps the top edge. Unlisted and original art retain the default frame.
const portraitFocus=Object.freeze({
 'WH-014':'0%', 'WH-016':'12%', 'WH-017':'24%',
 'WH-021':'4%', 'WH-023':'6%', 'WH-024':'6%',
 'WH-026':'20%', 'WH-027':'15%', 'WH-028':'8%', 'WH-029':'10%',
 'WH-030':'5%', 'WH-031':'14%', 'WH-032':'0%', 'WH-033':'8%', 'WH-036':'8%',
 'WH-037':'15%', 'WH-038':'0%', 'WH-039':'0%', 'WH-041':'0%',
 'WH-042':'16%', 'WH-043':'10%', 'WH-044':'5%', 'WH-045':'0%',
 'WH-047':'0%', 'WH-048':'14%',
 'WH-062':'6%', 'WH-063':'0%', 'WH-064':'8%', 'WH-065':'12%', 'WH-066':'12%',
 'WH-067':'0%', 'WH-068':'20%', 'WH-070':'26%', 'WH-071':'56%', 'WH-072':'25%',
 'WH-073':'50%', 'WH-074':'10%', 'WH-075':'0%', 'WH-076':'40%',
 'WH-077':'0%', 'WH-078':'0%', 'WH-079':'10%', 'WH-080':'18%',
 'WH-081':'8%', 'WH-082':'0%', 'WH-083':'25%', 'WH-084':'32%',
 'WH-085':'65%', 'WH-086':'18%', 'WH-087':'48%', 'WH-088':'20%',
 'WH-089':'54%', 'WH-090':'32%', 'WH-091':'34%', 'WH-092':'0%',
 'WH-093':'0%', 'WH-094':'5%', 'WH-095':'4%', 'WH-096':'0%',
 'WH-097':'50%', 'WH-098':'48%', 'WH-099':'0%', 'WH-100':'8%',
 'WH-101':'42%', 'WH-102':'0%', 'WH-103':'32%', 'WH-104':'8%',
 'WH-105':'0%', 'WH-106':'10%', 'WH-107':'0%', 'WH-108':'46%',
 'WH-109':'4%', 'WH-110':'0%', 'WH-111':'0%', 'WH-112':'0%',
 'WH-113':'0%', 'WH-114':'0%', 'WH-115':'40%', 'WH-116':'0%',
 'WH-117':'0%', 'WH-118':'32%', 'WH-119':'46%', 'WH-120':'0%',
 'LF-001':'58%', 'LF-002':'12%', 'LF-003':'0%', 'LF-004':'20%',
 'LF-005':'30%', 'LF-006':'10%', 'LF-007':'0%', 'LF-008':'18%',
 'LF-009':'40%', 'LF-010':'30%', 'LF-011':'22%', 'LF-012':'34%',
 'LF-013':'30%', 'LF-014':'50%', 'LF-015':'0%', 'LF-016':'86%',
 'LF-017':'45%', 'LF-018':'48%', 'LF-019':'42%', 'LF-020':'0%',
 'LF-021':'5%', 'LF-022':'18%', 'LF-023':'0%', 'LF-024':'30%',
 'LF-025':'52%', 'LF-026':'23%', 'LF-027':'0%', 'LF-028':'0%',
 'LF-029':'42%', 'LF-030':'26%', 'LF-031':'55%', 'LF-032':'6%',
 'LF-033':'0%', 'LF-034':'57%', 'LF-035':'73%', 'LF-036':'68%',
 'LF-037':'54%', 'LF-038':'42%', 'LF-039':'0%', 'LF-040':'0%',
 'LF-041':'23%', 'LF-042':'45%', 'LF-043':'21%', 'LF-044':'12%',
 'LF-045':'12%', 'LF-046':'21%', 'LF-047':'25%', 'LF-048':'55%',
 'LF-049':'50%', 'LF-050':'14%', 'LF-051':'32%', 'LF-052':'52%',
 'LF-053':'12%', 'LF-054':'48%', 'LF-055':'34%', 'LF-056':'0%',
 'LF-057':'6%', 'LF-058':'67%', 'LF-059':'38%', 'LF-060':'0%',
 'LF-061':'60%', 'LF-062':'0%', 'LF-063':'22%', 'LF-064':'28%',
 'LF-065':'30%', 'LF-066':'24%', 'LF-067':'28%', 'LF-068':'48%',
 'LF-069':'32%', 'LF-070':'50%', 'LF-071':'0%', 'LF-072':'42%',
 'LF-073':'56%', 'LF-074':'46%', 'LF-075':'0%', 'LF-076':'0%',
 'LF-077':'8%', 'LF-078':'17%', 'LF-079':'0%', 'LF-080':'0%',
 'LF-081':'36%', 'LF-082':'10%', 'LF-083':'34%', 'LF-084':'0%',
 'LF-085':'44%', 'LF-086':'14%', 'LF-087':'23%', 'LF-088':'36%',
 'LF-089':'28%', 'LF-090':'52%', 'LF-091':'24%', 'LF-092':'0%',
 'LF-093':'0%', 'LF-094':'26%', 'LF-095':'34%', 'LF-096':'0%',
 'LF-097':'0%', 'LF-098':'0%', 'LF-099':'25%', 'LF-100':'0%',
 'LF-101':'32%', 'LF-102':'8%', 'LF-103':'48%', 'LF-104':'31%',
 'LF-105':'26%', 'LF-106':'72%', 'LF-107':'19%', 'LF-108':'42%',
 'LF-109':'27%', 'LF-110':'6%', 'LF-111':'10%', 'LF-112':'24%',
 'LF-113':'16%', 'LF-114':'42%', 'LF-115':'31%', 'LF-116':'42%',
 'LF-117':'22%', 'LF-118':'42%', 'LF-119':'48%', 'LF-120':'17%',
 'LP-001':'14%', 'LP-002':'5%', 'LP-003':'0%', 'LP-007':'0%',
 'LP-008':'8%', 'LP-009':'6%', 'LP-012':'14%',
 'LP-013':'0%', 'LP-014':'14%', 'LP-015':'25%', 'LP-016':'26%',
 'LP-017':'34%', 'LP-018':'15%', 'LP-019':'22%', 'LP-020':'0%',
 'LP-021':'0%', 'LP-022':'21%', 'LP-023':'0%', 'LP-024':'27%',
 'LP-025':'2%', 'LP-026':'0%', 'LP-027':'33%', 'LP-028':'0%',
 'LP-029':'18%', 'LP-030':'0%', 'LP-031':'0%', 'LP-032':'10%',
 'LP-033':'14%', 'LP-034':'28%', 'LP-035':'20%', 'LP-036':'22%',
 'LP-037':'14%', 'LP-038':'6%', 'LP-039':'0%', 'LP-040':'0%',
 'LP-041':'24%', 'LP-042':'0%', 'LP-043':'10%', 'LP-044':'0%',
 'LP-045':'20%', 'LP-046':'0%', 'LP-047':'0%', 'LP-048':'22%',
 'LP-049':'36%', 'LP-050':'0%', 'LP-051':'0%', 'LP-052':'0%',
 'LP-053':'12%', 'LP-054':'20%', 'LP-055':'47%', 'LP-056':'4%',
 'LP-057':'0%', 'LP-058':'0%', 'LP-059':'4%', 'LP-060':'8%',
 'LP-061':'10%', 'LP-062':'0%', 'LP-063':'38%', 'LP-064':'0%',
 'LP-065':'37%', 'LP-066':'0%', 'LP-067':'12%', 'LP-068':'58%',
 'LP-069':'0%', 'LP-070':'60%', 'LP-071':'28%', 'LP-072':'30%',
 'LP-073':'14%', 'LP-074':'10%', 'LP-075':'5%', 'LP-076':'0%',
 'LP-077':'42%', 'LP-078':'0%', 'LP-079':'34%', 'LP-080':'0%',
 'LP-081':'8%', 'LP-082':'22%', 'LP-083':'14%', 'LP-084':'30%',
 'LP-085':'76%', 'LP-086':'6%', 'LP-087':'34%', 'LP-088':'38%',
 'LP-089':'43%', 'LP-090':'42%', 'LP-091':'38%', 'LP-092':'10%',
 'LP-093':'22%', 'LP-094':'35%', 'LP-095':'16%', 'LP-096':'32%',
 'LP-097':'0%', 'LP-098':'20%', 'LP-099':'19%', 'LP-100':'54%',
 'LP-101':'39%', 'LP-102':'0%', 'LP-103':'40%', 'LP-104':'26%',
 'LP-105':'78%', 'LP-106':'0%', 'LP-107':'48%', 'LP-108':'49%',
 'LP-109':'16%', 'LP-110':'11%', 'LP-111':'0%', 'LP-112':'9%',
 'LP-113':'26%', 'LP-114':'9%', 'LP-115':'29%', 'LP-116':'45%',
 'LP-117':'10%', 'LP-118':'0%', 'LP-119':'6%', 'LP-120':'52%',
 'BD-001':'50%', 'BD-002':'15%', 'BD-003':'10%', 'BD-004':'25%',
 'BD-005':'15%', 'BD-006':'20%', 'BD-007':'15%', 'BD-008':'15%',
 'BD-009':'40%', 'BD-010':'35%', 'BD-011':'30%', 'BD-012':'70%',
 'BD-013':'35%', 'BD-014':'20%', 'BD-015':'15%', 'BD-016':'75%',
 'BD-017':'15%', 'BD-018':'5%', 'BD-019':'10%', 'BD-020':'30%',
 'BD-021':'5%', 'BD-022':'30%', 'BD-023':'50%', 'BD-024':'10%',
 'BD-025':'25%', 'BD-026':'10%', 'BD-027':'20%', 'BD-028':'30%',
 'BD-029':'10%', 'BD-030':'0%', 'BD-031':'5%', 'BD-032':'15%',
 'BD-033':'35%', 'BD-034':'45%', 'BD-035':'45%', 'BD-036':'50%',
 'BD-037':'50%', 'BD-038':'25%', 'BD-039':'25%', 'BD-040':'5%',
 'BD-041':'35%', 'BD-042':'10%', 'BD-043':'0%', 'BD-044':'10%',
 'BD-045':'25%', 'BD-046':'20%', 'BD-047':'35%', 'BD-048':'45%',
 'BD-049':'10%', 'BD-050':'35%', 'BD-051':'20%', 'BD-052':'25%',
 'BD-053':'20%', 'BD-054':'15%', 'BD-055':'10%', 'BD-056':'20%',
 'BD-057':'55%', 'BD-058':'20%', 'BD-059':'15%', 'BD-060':'35%',
 'BD-061':'10%', 'BD-062':'10%', 'BD-063':'20%', 'BD-064':'20%',
 'BD-065':'10%', 'BD-066':'15%', 'BD-067':'10%', 'BD-068':'5%',
 'BD-069':'40%', 'BD-070':'5%', 'BD-071':'30%', 'BD-072':'25%',
 'BD-073':'8%', 'BD-074':'36%', 'BD-075':'12%', 'BD-076':'65%',
 'BD-077':'44%', 'BD-078':'28%', 'BD-079':'46%', 'BD-080':'50%',
 'BD-081':'50%', 'BD-082':'28%', 'BD-083':'58%', 'BD-084':'46%'
});
const symbols=Object.freeze({Gravebloom:'♰',Bloodmoon:'☽',Umbral:'◐',Abyssal:'≈',Stormhowl:'ϟ',Ironcrypt:'⬢',Moonless:'◇'});
export function cardArt(id){
 if (typeof id === 'string' && /^AW-0(0[1-9]|[12][0-9]|3[0-6])$/.test(id)) {
   const index = Number(id.slice(3)) - 1;
   const sheet = ['awakening-01', 'awakening-02', 'twelve-beasts'][Math.floor(index / 12)];
   const tile = index % 12;
   return {file: 'design/' + sheet + '.webp', columns: 3, rows: 4, column: tile % 3, row: Math.floor(tile / 3)};
 }
 const wave = waveSheet(id);
 if (wave) return ILLUSTRATED_SHEETS.has(wave.sheet) ? {file: 'design/' + wave.sheet + '.webp', columns: 3, rows: 4, column: wave.column, row: wave.row} : null;
 if (typeof id !== 'string' || !/^FN-\d{3}$/.test(id)) return null;
 if (Object.hasOwn(originals, id)) return {file: originals[id]};
 const offset = Number(id.slice(3)) - 1;
 if (offset >= 96 && offset < 120) {
   const tile = (offset - 96) % 12;
   const file = offset < 108 ? 'design/moonless-1.webp' : 'design/moonless-2.webp';
   return {file, columns: 3, rows: 4, column: tile % 3, row: Math.floor(tile / 3)};
 }
 const sheet = firstNightSheets[Math.floor(offset / 16)];
 if (!sheet) return null;
 const tile = offset % 16;
 return {file: `design/${sheet}-cards.webp`, columns: 4, rows: 4, column: tile % 4, row: Math.floor(tile / 4)};
}
export function cardArtNode(card,{fallback=true}={}){
 const art=cardArt(card.id);if(!art&&!fallback)return null;
 const outer=document.createElement('span');outer.className='card-artlet';outer.setAttribute('aria-hidden','true');
 if(art?.columns){const tile=document.createElement('span');tile.className='card-atlas-tile';if(Object.hasOwn(portraitFocus,card.id))tile.style.setProperty('--nc-atlas-focus',portraitFocus[card.id]);tile.style.backgroundImage=`url('${art.file}')`;tile.style.backgroundSize=`${art.columns*100}% ${art.rows*100}%`;tile.style.backgroundPosition=`${100*art.column/(art.columns-1)}% ${100*art.row/(art.rows-1)}%`;outer.append(tile);}
 else if(art){const img=document.createElement('img');img.src=art.file;img.alt='';outer.append(img);}
 else outer.textContent=symbols[card.domain]||'✦';
 return outer;
}
export function paintAscend(button,base,next){
 const portraits=document.createElement('span');
 portraits.className='ascend-pair';
 portraits.setAttribute('aria-hidden','true');
 portraits.append(cardArtNode(base.card),'→',cardArtNode(next));
 const caption=document.createElement('span');
 const detail=document.createElement('small');
 detail.textContent=base.card.name+(base.token?' token dissolves':' enters the Mulch');
 caption.append(button.textContent,detail);
 button.classList.add('ascend-choice');
 button.replaceChildren(portraits,caption);
}
export function renderRelics(container,player){
 if(!container)return;
 container.replaceChildren();
 for(const relic of player.relics||[]){
  const item=document.createElement('div');item.className='relic'+(relic.locked?' locked':'');
  item.append(cardArtNode(relic.card));
  const copy=document.createElement('span');copy.innerHTML=`<strong></strong><small></small>`;copy.querySelector('strong').textContent=relic.card.name;copy.querySelector('small').textContent=relic.locked?`Locked · ${relic.locked} turn${relic.locked===1?'':'s'}`:`Durability ${relic.durability}/3`;item.append(copy);container.append(item);
 }
 container.hidden=!container.childElementCount;
}

export function showCard(card,context='',live='',{codex=false,duel=false,browse=Boolean(context)}={}){
 const $=id=>document.getElementById(id);
 const name=document.createElement('h2');
 name.id='featuredName';
 name.textContent=card.name;
 const detail=document.createElement('p');
 detail.textContent=[card.domain,card.form||card.type,card.rarity,card.cost==null?null:card.cost+' ☾ base'].filter(Boolean).join(' · ');
 const stats=document.createElement('p');
 stats.textContent=live||(card.attack!=null?card.attack+' attack · '+card.health+' health':'');
 const copy=document.createElement('section');
 copy.className='inspect-copy';
 const heading=document.createElement('h3');
 heading.textContent='Card rules';
 const rules=document.createElement('p');
 rules.className='inspect-rules';
 rules.append(...(card.text?rulesNodes(card):['No special ability.']));
 copy.append(heading,rules);
 if(card.flavour){
  const lore=document.createElement('p');
  lore.className='inspect-lore';
  const loreLabel=document.createElement('strong');
  loreLabel.textContent='Lore';
  const flavour=document.createElement('em');
  flavour.textContent=card.flavour;
  lore.append(loreLabel,flavour);
  copy.append(lore);
 }
 const label=document.createElement('p');
 label.textContent=context;
 label.className='inspect-context';
 label.setAttribute('aria-live','polite');
 $('browseCards').hidden=!browse;
 const featured=$('featuredDetail'),viewer=$('cardViewer');
 viewer.classList.toggle('codex-inspector',codex||duel);
 viewer.classList.toggle('duel-inspector',duel);
 if(codex||duel){
  const info=document.createElement('div');
  info.className='codex-inspector-info';
  info.append(name);
  if(context)info.append(label);
  info.append(detail);
  if(stats.textContent){
   if(duel&&live){
    stats.className='inspect-live';
    stats.prepend('On board · ');
   }
   info.append(stats);
  }
  info.append(copy);
  featured.replaceChildren(info,cardFace(card));
 }else{
  featured.replaceChildren(label,cardFace(card),name,detail,stats,copy);
 }
 if(!viewer.open)viewer.showModal();
 viewer.scrollTop=0;
}

// Premium card frame shared by hand, codex, viewer and boards. Pure DOM, no
// images beyond the card art, so every card reads as a real card even before
// Sol paints it (unpainted cards show a faction sigil medallion in the window).
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const slug=s=>String(s||'').toLowerCase();
// Bold named abilities ("Last Scream:", "Toll:") and listed keywords.
export function rulesNodes(card){
 const text=card.text||'',keys=new Set(card.keywords||[]),out=[];
 const re=/(^|[.!]\s+)([A-Z][A-Za-z'’ -]{1,24}?)(:|\.(?=\s|$))/g;let last=0,m;
 while((m=re.exec(text))){const start=m.index+m[1].length,word=m[2];if(m[3]==='.'&&!keys.has(word))continue;
  if(start>last)out.push(text.slice(last,start));out.push(el('b','',word+m[3]));last=start+word.length+1;}
 if(last<text.length)out.push(text.slice(last));
 return out;
}
function gem(cls,value,base){const g=el('span','nc-gem '+cls);g.append(el('span','nc-val',String(value)));
 if(base!=null&&value!==base)g.classList.add(value>base?'up':'down');return g;}
export function cardFace(card,{attack=card.attack,health=card.health,cost=card.cost}={}){
 const face=el('span','nc-card');face.setAttribute('aria-hidden','true');
 face.dataset.domain=slug(card.domain);face.dataset.rarity=slug(card.rarity);face.dataset.type=slug(card.type);
 const art=el('span','nc-art');art.append(cardArtNode(card));if(!cardArt(card.id))art.classList.add('unpainted');
 const plate=el('span','nc-name');plate.append(el('span','',card.name));if(card.name.length>16)plate.classList.add('long');
 const type=el('span','nc-type');type.append(el('span','',[card.type,card.form].filter(Boolean).join(' · ')),el('i','nc-rarity'));
 const text=el('span','nc-text');const len=(card.text||'').length;text.classList.add(len>110?'xl':len>70?'lg':'sm');
 const rules=el('span','nc-rules');rules.append(...(card.text?rulesNodes(card):[el('i','',card.flavour||'')]));text.append(rules,el('span','nc-watermark',symbols[card.domain]||'✦'));
 face.append(el('span','nc-rim'),art,plate,type,text,gem('nc-cost',cost??'–',card.cost),el('span','nc-domain',symbols[card.domain]||'✦'));
 if(card.type==='Monster'&&attack!=null){face.append(gem('nc-atk',attack,card.attack),gem('nc-hp',health,card.health));}
 else face.append(el('span','nc-kind',card.type==='Relic'?'⚱':card.type==='Nightmare'?'☠':'✧'));
 return face;
}
// Played cards keep the recognizable card frame, with a compact live stat rail.
export function unitFace(unit,{attack,health}={}){
 const card=unit.card||unit,face=el('span','nc-unit');face.setAttribute('aria-hidden','true');
 face.dataset.card=card.id;face.dataset.domain=slug(card.domain);face.dataset.rarity=slug(card.rarity);if(card.form)face.dataset.form=slug(card.form);
 if(unit.armour)face.classList.add('armoured');if(unit.stalk)face.classList.add('stalking');
 const art=el('span','nc-art');art.append(cardArtNode(card));if(!cardArt(card.id))art.classList.add('unpainted');
 const plate=el('span','nc-uname');plate.append(el('span','',card.name));
 face.append(el('span','nc-rim'),art,plate,el('span','nc-board-seal',symbols[card.domain]||'✦'),el('i','nc-rarity'));
 if(card.form)face.append(el('span','nc-form',card.form==='Spawn'?'I':card.form==='Stalker'?'II':'III'));
 face.append(gem('nc-atk',attack??card.attack,card.attack),gem('nc-hp',health??card.health,card.health));
 if(unit.armour)face.append(gem('nc-armour',unit.armour));
 return face;
}
