import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {cardArt} from '../card-art.js';
import {domains} from '../engine.js';

const projectFile = path => new URL('../' + path, import.meta.url);
const {cards} = JSON.parse(readFileSync(projectFile('data/first-night.json'), 'utf8'));
const offlineCache = readFileSync(projectFile('sw.js'), 'utf8');
const illustrated = new Set(domains);
const portraits = new Map([['FN-033', 'design/gravepup.webp'], ['FN-035', 'design/undertaker-wolf.webp']]);
const tiles = new Set();

for (const domain of illustrated) {
  const master = projectFile('art-source/masters/' + domain.toLowerCase() + '-cards.png');
  assert.ok(existsSync(master), 'Missing illustration master for ' + domain);
  const faction = cards.filter(c => c.domain === domain).sort((a,b) => a.id.localeCompare(b.id));
  assert.equal(faction.length, 16);
  faction.forEach(({id}, index) => {
    const art = cardArt(id);
    if (portraits.has(id)) {
      assert.deepEqual(art, {file: portraits.get(id)});
    } else {
      assert.deepEqual(art, {file: 'design/' + domain.toLowerCase() + '-cards.webp',
        columns: 4, rows: 4, column: index % 4, row: Math.floor(index / 4)});
    }
    assert.ok(existsSync(projectFile(art.file)), art.file);
    assert.ok(offlineCache.includes("'./" + art.file + "'"), 'Missing from offline cache: ' + art.file);
    tiles.add(JSON.stringify(art));
  });
}
assert.equal(tiles.size, 96);
for (const {id, domain} of cards) if (!illustrated.has(domain)) assert.equal(cardArt(id), null);
for (const id of [null, 'FN-000', 'FN-65', 'FN-0801', 'AW-001', '__proto__']) assert.equal(cardArt(id), null);
console.log('96 illustrated First Night IDs, six faction masters, atlas positions, assets and offline cache verified');
for(let i=0;i<12;i++){
 const art=cardArt('AW-0'+(25+i));
 assert.deepEqual(art,{file:'design/twelve-beasts.webp',columns:3,rows:4,column:i%3,row:Math.floor(i/3)});
 assert.ok(existsSync(projectFile(art.file)));
 assert.ok(offlineCache.includes("'./"+art.file+"'"));
}
assert.equal(cardArt('AW-037'),null);
