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
for (const id of [null, "FN-121", "FN-999", 'FN-000', 'FN-65', 'FN-0801', 'AW-000', 'AW-01', 'AW-0010', '__proto__']) assert.equal(cardArt(id), null);
console.log('96 illustrated First Night IDs, six faction masters, atlas positions, assets and offline cache verified');
for(let i=0;i<12;i++){
 const art=cardArt('AW-0'+(25+i));
 assert.deepEqual(art,{file:'design/twelve-beasts.webp',columns:3,rows:4,column:i%3,row:Math.floor(i/3)});
 assert.ok(existsSync(projectFile(art.file)));
 assert.ok(offlineCache.includes("'./"+art.file+"'"));
}
assert.equal(cardArt('AW-037'),null);

const awakening = JSON.parse(readFileSync(projectFile('data/awakening.json'))).cards;
const rows = [
  ['Whisperglass Prowler', 'Hushborne Sentinel', 'Veilfang Marauder'],
  ['Crimson Ravager', 'Sanguine Needle', 'Red Warden'],
  ['Mossbone Cub', 'Tombroot Predator', 'Sepulcher Colossus'],
  ['Lanternjaw', 'Rimefin Guardian', 'Hollow Leviathan']
];
const file = 'design/awakening-01.webp';
assert.ok(offlineCache.includes("'./" + file + "'"));
assert.ok(existsSync(projectFile(file)));
const master = readFileSync(projectFile('art-source/masters/awakening-01.png'));
assert.equal(master.readUInt32BE(16) / 3, master.readUInt32BE(20) / 4);
rows.forEach((names, row) => names.forEach((name, column) => {
  const id = 'AW-' + String(1 + row * 3 + column).padStart(3, '0');
  assert.equal(awakening.find(c => c.id === id)?.name, name);
  assert.deepEqual(cardArt(id), {file, columns: 3, rows: 4, column, row});
}));
console.log('AW-001 through AW-012 portrait names, tile placement, master and cache verified');

const second = [
  ['Sparksnout', 'Cinderwing', 'Voltback Charger'],
  ['Bronze Scarab', 'Cryptgate Sentinel', 'Adamant Behemoth'],
  ['Silence the Watch', 'Crimson Bargain', 'Roots of Remembrance'],
  ['Receding Tide', 'Forked Lightning', 'Gilded Restoration']
];
const secondFile = 'design/awakening-02.webp';
const png = readFileSync(projectFile('art-source/masters/awakening-02.png'));
assert.equal(png.readUInt32BE(16)/3, png.readUInt32BE(20)/4);
assert.ok(existsSync(projectFile(secondFile)));
assert.ok(offlineCache.includes("'./" + secondFile + "'"));
second.forEach((names, row) => names.forEach((name, column) => {
  const id = 'AW-0' + (13 + row * 3 + column);
  assert.equal(awakening.find(c => c.id === id)?.name, name);
  assert.deepEqual(cardArt(id), {file:secondFile, columns:3, rows:4, column, row});
}));
const artKeys = awakening.map(c => JSON.stringify(cardArt(c.id)));
assert.ok(!artKeys.includes('null'));
assert.equal(new Set(artKeys).size, awakening.length);
console.log('All Awakening cards have distinct illustrations');

const moonless = [
  ['Doorstep Cat', 'Nameless Guest', 'Polite Skeleton'],
  ['The Tenant', 'Road Ghost', 'Seventh Child'],
  ['Blank Page Imp', 'Cold Spot', 'The Understudy'],
  ['Mirror Twin', 'Lost Umbrella Beast', 'Janitor of the Dark'],
  ['Salt Line', 'Knock Twice', 'Leave a Light On'],
  ["Don't Answer", 'Borrowed Time', 'Small Hours'],
  ['Rule of Three', 'House Key to Nowhere', 'Guest Book'],
  ['Last Candle', 'It Knows Your Name', 'The Rent Is Due']
];
for (const sheet of [1,2]) {
  const source = readFileSync(projectFile('art-source/masters/moonless-' + sheet + '.png'));
  assert.equal(source.readUInt32BE(16)/3, source.readUInt32BE(20)/4);
  const file = 'design/moonless-' + sheet + '.webp';
  assert.ok(existsSync(projectFile(file)));
  assert.ok(offlineCache.includes("'./" + file + "'"));
  moonless.slice((sheet-1)*4, sheet*4).forEach((names,row) => names.forEach((name,column) => {
    const id = 'FN-' + String(97 + (sheet-1)*12 + row*3 + column).padStart(3,'0');
    assert.equal(cards.find(c => c.id === id)?.name,name);
    assert.deepEqual(cardArt(id),{file,columns:3,rows:4,column,row});
  }));
}
const catalog = [...cards,...awakening];
const assignments = catalog.map(({id}) => {
  const art = cardArt(id);
  assert.ok(art, 'Missing artwork for ' + id);
  return JSON.stringify(art);
});
assert.equal(new Set(assignments).size,catalog.length);
console.log(catalog.length + ' distinct catalog illustrations verified');
