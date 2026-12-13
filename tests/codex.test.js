import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findCards} from '../codex.js';
import {supported} from '../engine.js';
const cards=['first-night','awakening'].flatMap(set=>
 JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
assert.deepEqual(findCards(cards,{status:'duel'}),cards.filter(supported));
assert.deepEqual(findCards(cards,{status:'preview'}),cards.filter(c=>!supported(c)));
assert.deepEqual(findCards(cards,{query:' FN-001   shadow ',domain:'Umbral',type:'Monster'}),[cards[0]]);
assert.equal(findCards(cards,{query:'FN-001',type:'Rite'}).length,0);
for(const line of new Set(cards.map(c=>c.line).filter(Boolean))){
 assert.deepEqual(findCards(cards,{line,query:'unmatched'}).map(c=>c.form),['Spawn','Stalker','Dreadform']);
}
console.log('Codex filters and evolution comparisons passed');
