// Codex search syntax: filter tokens, negation, quoting, plain-word fallback, sorting.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findCards,sortCards,tokenize,parseQuery,SORTS} from '../codex.js';
import {cardPatron} from '../engine.js';
const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>
 JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const ids=list=>list.map(c=>c.id);
const q=query=>findCards(cards,{query});
const kw=(c,k)=>(c.keywords||[]).some(x=>x.toLowerCase().includes(k));

// Tokens.
assert.deepEqual(tokenize('kw:"last scream" -guard cost<=3 FN-001 set:"first night'),[
 {neg:false,key:'kw',op:':',value:'last scream'},{neg:true,key:'',op:'',value:'guard'},
 {neg:false,key:'cost',op:'<=',value:'3'},{neg:false,key:'',op:'',value:'FN-001'},
 {neg:false,key:'set',op:':',value:'first night'}],'an unclosed quote runs to the end');
assert.deepEqual(tokenize('   '),[]);assert.deepEqual(parseQuery(String.raw`"" god:""`),[],'empty values say nothing');
// A known key with nothing after it yet is mid-typing, not a plain word: it must
// not empty the codex (kw: / cost<=) or match card text by accident (r:).
for(const partial of ['kw:','cost<=','cost:','r:','-kw:','atk>='])assert.equal(q(partial).length,cards.length,partial);
assert.deepEqual(ids(q('kw: guard')),ids(q('guard')),'partial token beside a real one');
assert.deepEqual(q('zz:'),[],'unknown key stays a plain word even with no value');
assert.ok(q('dawn:').length>0,'card-text colon word still searches as text');

// Numbers: every operator matches a brute-force filter, and cards without the stat never match.
const ops={':':(a,b)=>a===b,'=':(a,b)=>a===b,'<':(a,b)=>a<b,'<=':(a,b)=>a<=b,'>':(a,b)=>a>b,'>=':(a,b)=>a>=b};
for(const [key,field] of [['cost','cost'],['c','cost'],['atk','attack'],['a','attack'],['hp','health'],['h','health']])
 for(const [op,cmp] of Object.entries(ops)) for(const n of [0,2,5]){
  const want=cards.filter(c=>typeof c[field]==='number'&&cmp(c[field],n));
  assert.deepEqual(ids(q(key+op+n)),ids(want),key+op+n);
 }
assert.ok(q('atk>=0').every(c=>c.type!=='Rite'||typeof c.attack==='number'),'no stat, no match');
assert.ok(q('atk>=0').length<cards.length);

// Text keys: contains, any case; god matches the domain or the patron god's name.
assert.deepEqual(ids(q('kw:STALK')),ids(cards.filter(c=>kw(c,'stalk'))));
assert.deepEqual(ids(q('kw:"last scream"')),ids(cards.filter(c=>kw(c,'last scream'))));
assert.ok(q('kw:"last scream"').length>0);
assert.deepEqual(ids(q('kw:armoured')),ids(cards.filter(c=>kw(c,'armoured'))),'Armoured 1 and 2');
assert.deepEqual(ids(q('r:mythic')),ids(cards.filter(c=>c.rarity==='Mythic')));
assert.deepEqual(ids(q('t:rite')),ids(cards.filter(c=>c.type==='Rite')));
assert.deepEqual(ids(q('set:"first night"')),ids(cards.filter(c=>c.set==='First Night')));
assert.deepEqual(ids(q('el:shadow')),ids(cards.filter(c=>(c.elements||[]).includes('Shadow'))));
assert.deepEqual(ids(q('form:spawn')),ids(cards.filter(c=>c.form==='Spawn')));
const patron=cards.map(cardPatron).find(Boolean);
assert.ok(patron&&q('god:"'+patron.name+'"').length>0,'patron god name works');
assert.deepEqual(ids(q('god:umbral')),ids(cards.filter(c=>c.domain.toLowerCase().includes('umbral')||cardPatron(c)?.name.toLowerCase().includes('umbral'))));

// Negation and combinations.
assert.deepEqual(ids(q('t:monster -kw:guard cost<=2')),ids(cards.filter(c=>c.type==='Monster'&&!kw(c,'guard')&&c.cost<=2)));
assert.equal(q('t:rite').length+q('-t:rite').length,cards.length);
assert.equal(q('guard').length+q('-guard').length,cards.length);

// Plain words still search everywhere, and unknown keys or non-numeric values stay plain words.
assert.deepEqual(ids(q(' FN-001   shadow ')),['FN-001']);
assert.deepEqual(q('zz:top'),[]);assert.deepEqual(q('cost:abc'),[]);
assert.deepEqual(ids(q('Stalk.')),ids(findCards(cards,{query:'stalk.'})),'any case');

// Existing filters still combine with the query.
assert.deepEqual(ids(findCards(cards,{query:'cost<=1',domain:'Umbral',type:'Monster'})),ids(cards.filter(c=>c.domain==='Umbral'&&c.type==='Monster'&&c.cost<=1)));

// Sorting: stable, '-' reverses, missing stats last, unknown sorts refused.
assert.deepEqual(SORTS,['name','cost','attack','health','rarity','id']);
const byCost=sortCards(cards,'cost');
for(let i=1;i<byCost.length;i++){assert.ok(byCost[i-1].cost<=byCost[i].cost);if(byCost[i-1].cost===byCost[i].cost)assert.ok(cards.indexOf(byCost[i-1])<cards.indexOf(byCost[i]),'stable');}
const byAtk=sortCards(cards,'-attack'),firstMissing=byAtk.findIndex(c=>typeof c.attack!=='number');
assert.ok(firstMissing>0&&byAtk.slice(firstMissing).every(c=>typeof c.attack!=='number'),'missing attack last');
for(let i=1;i<firstMissing;i++)assert.ok(byAtk[i-1].attack>=byAtk[i].attack);
const rank={Common:0,Rare:1,Epic:2,Mythic:3};const byR=sortCards(cards,'rarity');
for(let i=1;i<byR.length;i++)assert.ok(rank[byR[i-1].rarity]<=rank[byR[i].rarity]);
assert.deepEqual(findCards(cards,{query:'t:monster',sort:'name'}),sortCards(q('t:monster'),'name'));
assert.equal(sortCards(cards,'cost').length,cards.length);assert.notEqual(sortCards(cards,'cost'),cards,'returns a new array');
assert.throws(()=>sortCards(cards,'colour'),/Unknown sort/);
for(const inherited of ['constructor','toString','hasOwnProperty','__proto__','-constructor'])assert.throws(()=>sortCards(cards,inherited),/Unknown sort/,inherited);
console.log('Codex search: numeric and text filters, negation, quotes, plain-word fallback, combined filters and stable sorts over '+cards.length+' cards passed');
