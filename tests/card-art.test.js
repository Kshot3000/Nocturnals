import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {cardArt} from '../card-art.js';
for(let i=1;i<=32;i++){
 const art=cardArt(`FN-${String(i).padStart(3,'0')}`);
 assert.deepEqual(art,{file:`design/${i<=16?'umbral':'bloodmoon'}-cards.webp`,columns:4,rows:4,column:(i-1)%4,row:Math.floor(((i-1)%16)/4)});
 assert.ok(existsSync(new URL('../'+art.file,import.meta.url)));
}
for(const id of ['FN-033','FN-035'])assert.ok(existsSync(new URL('../'+cardArt(id).file,import.meta.url)));
for(const id of ['FN-034','FN-048','AW-001','__proto__'])assert.equal(cardArt(id),null);
console.log('34 unique illustrated card IDs, atlas positions and asset existence passed');
