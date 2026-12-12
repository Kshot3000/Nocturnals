import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {cardArt} from '../card-art.js';
for(let i=1;i<=64;i++){
 if(i===33||i===35)continue;
 const art=cardArt(`FN-${String(i).padStart(3,'0')}`);
 assert.deepEqual(art,{file:`design/${['umbral','bloodmoon','gravebloom','abyssal'][Math.floor((i-1)/16)]}-cards.webp`,columns:4,rows:4,column:(i-1)%4,row:Math.floor(((i-1)%16)/4)});
 assert.ok(existsSync(new URL('../'+art.file,import.meta.url)));
}
for(const id of ['FN-033','FN-035'])assert.ok(existsSync(new URL('../'+cardArt(id).file,import.meta.url)));
assert.equal(cardArt('FN-033').file,'design/gravepup.webp');
assert.equal(cardArt('FN-035').file,'design/undertaker-wolf.webp');
for(const id of ['FN-065','FN-080','AW-001','__proto__'])assert.equal(cardArt(id),null);
console.log('64 unique illustrated card IDs, atlas positions and asset existence passed');
