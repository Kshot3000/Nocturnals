import {supported,cardPatron} from './engine.js';

// Search syntax for the codex and deck builder. Plain words match anywhere in
// a card (id, name, god, text, keywords...). Filter tokens narrow further:
//   cost<=3  atk>=4  hp=2  c:5          numbers: : = < <= > >=
//   r:rare  kw:stalk  kw:"last scream"  text fields: contains, any case
//   el:shadow  set:"first night"  t:rite  god:umbral  form:spawn  line:vesper
//   -guard  -kw:frenzy                   a leading - excludes
// A token whose key isn't listed below stays a plain word, so ids like FN-001
// and words with colons still search as text. A numeric filter never matches a
// card without that stat (Rites have no attack).
const numberKeys={cost:'cost',c:'cost',mv:'cost',atk:'attack',attack:'attack',a:'attack',
 hp:'health',health:'health',h:'health'};
const textKeys={r:'rarity',rarity:'rarity',kw:'keywords',keyword:'keywords',el:'elements',element:'elements',
 set:'set',s:'set',t:'type',type:'type',god:'domain',d:'domain',domain:'domain',form:'form',line:'line',
 o:'text',text:'text',name:'name',n:'name'};
const compare={':':(a,b)=>a===b,'=':(a,b)=>a===b,'<':(a,b)=>a<b,'<=':(a,b)=>a<=b,'>':(a,b)=>a>b,'>=':(a,b)=>a>=b};

// Split a query into tokens, keeping "quoted values" (with or without a key) together.
// A key with nothing after it yet (kw: or cost<=, mid-typing) is its own token with
// an empty value, not a plain word.
export function tokenize(query=''){
 const out=[];const re=/(-?)([a-z]+)(<=|>=|:|=|<|>)(?=\s|$)|(-?)(?:([a-z]+)(<=|>=|:|=|<|>))?(?:"([^"]*)"?|(\S+))/gi;let m;
 const text=String(query);
 while((m=re.exec(text))){const neg=m[1]??m[4],key=m[2]??m[5],op=m[3]??m[6];const value=(m[7]??m[8]??'').trim();if(!value&&!key)continue;out.push({neg:neg==='-',key:key?.toLowerCase()??'',op:op??'',value});}
 return out;
}
// Each token becomes a test on a card, or null if it says nothing (an empty value).
export function parseQuery(query=''){
 return tokenize(query).map(({neg,key,op,value})=>{
  let test=null;const v=value.toLowerCase(),num=Object.hasOwn(numberKeys,key),txt=Object.hasOwn(textKeys,key);
  if((num||txt)&&!v)return null;
  if(num&&/^\d+$/.test(value)){const field=numberKeys[key],n=Number(value),cmp=compare[op];test=c=>typeof c[field]==='number'&&cmp(c[field],n);}
  else if(txt&&op!=='<'&&op!=='>'&&op!=='<='&&op!=='>='){const field=textKeys[key];test=c=>{const f=field==='domain'?[c.domain,cardPatron(c)?.name]:c[field];return [].concat(f??[]).some(x=>String(x).toLowerCase().includes(v));};}
  else{const word=((key?key+op:'')+value).toLowerCase();if(!word)return null;test=c=>searchText(c).includes(word);}
  return neg?c=>!test(c):test;
 }).filter(Boolean);
}
function searchText(c){
 return [c.id,c.name,c.domain,c.type,c.text,c.flavour,c.rarity,c.set,c.line,c.form,
  cardPatron(c)?.name,...(c.keywords||[]),...(c.elements||[])].join(' ').toLowerCase();
}

export function findCards(cards,{query='',domain='',type='',status='',line='',sort=''}={}) {
 const tests=parseQuery(query);
 const found=cards.filter(c=>{
  if(line) return c.line===line;
  if(domain && c.domain!==domain || type && c.type!==type) return false;
  if(status && Boolean(supported(c))!==(status==='duel')) return false;
  return tests.every(test=>test(c));
 });
 return sort?sortCards(found,sort):found;
}

// Stable sorts for the codex and deck lists. Ties keep the given order. A card
// without the sorted stat goes last. Prefix '-' reverses (e.g. '-cost').
const rarityRank={Common:0,Rare:1,Epic:2,Mythic:3};
const sortKeys={name:c=>c.name.toLowerCase(),cost:c=>c.cost,attack:c=>c.attack,health:c=>c.health,
 rarity:c=>rarityRank[c.rarity],id:c=>c.id};
export const SORTS=Object.freeze(Object.keys(sortKeys));
export function sortCards(cards,by='cost'){
 const desc=by.startsWith('-'),name=desc?by.slice(1):by,key=Object.hasOwn(sortKeys,name)?sortKeys[name]:undefined;
 if(!key)throw Error('Unknown sort '+by);
 return cards.map((c,i)=>[c,i,key(c)]).sort((x,y)=>{
  const a=x[2],b=y[2],am=a===undefined||a===null,bm=b===undefined||b===null;
  if(am||bm)return am===bm?x[1]-y[1]:am?1:-1;
  const d=a<b?-1:a>b?1:0;return (desc?-d:d)||x[1]-y[1];
 }).map(x=>x[0]);
}
