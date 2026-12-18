import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {existsSync, readFileSync} from 'node:fs';
import {cardArt, waveSheet} from '../card-art.js';

// Later waves: every card has a brief, sheets hold twelve cards in ID order,
// and only sheets that were painted and ingested are mapped to art.
const file = path => new URL('../' + path, import.meta.url);
const cache = readFileSync(file('sw.js'), 'utf8');
const listed = new Set([...readFileSync(file('card-art.js'), 'utf8')
  .match(/const ILLUSTRATED_SHEETS=new Set\(\[(.*?)\]\);/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
let total = 0, painted = 0;
for (const slug of ['witching-hour', 'long-procession', 'lantern-fair', 'before-dawn']) {
  const cards = JSON.parse(readFileSync(file(`data/${slug}.json`), 'utf8')).cards.sort((a, b) => a.id.localeCompare(b.id));
  const subjects = JSON.parse(readFileSync(file(`art-source/briefs/${slug}.json`), 'utf8'));
  const briefs = readFileSync(file(`art-source/briefs/${slug}.md`), 'utf8');
  assert.deepEqual(Object.keys(subjects).sort(), cards.map(c => c.id), `${slug}: one subject per card`);
  cards.forEach((card, index) => {
    assert.ok(subjects[card.id].trim().length > 20, card.id + ' brief too thin');
    const where = waveSheet(card.id);
    assert.deepEqual(where, {sheet: `${slug}-${String(Math.floor(index / 12) + 1).padStart(2, '0')}`, column: index % 3, row: Math.floor(index % 12 / 3)});
    assert.ok(briefs.includes(`## ${where.sheet} `), `${slug}.md missing ${where.sheet}; rerun tools/art_briefs.py`);
    assert.ok(briefs.includes(subjects[card.id]), `${slug}.md is stale for ${card.id}; rerun tools/art_briefs.py`);
    if (index % 3 === 0) {
      const row = cards.slice(index, index + 3);
      assert.ok(row.every(c => c.domain === card.domain), `${slug} row at ${card.id} mixes domains`);
    }
    const art = cardArt(card.id);
    if (index % 12 === 0 && existsSync(file(`design/${where.sheet}.webp`))) {
      assert.ok(listed.has(where.sheet), where.sheet + ' packaged but missing from the renderer');
    }
    if (listed.has(where.sheet)) {
      painted++;
      assert.deepEqual(art, {file: `design/${where.sheet}.webp`, columns: 3, rows: 4, column: where.column, row: where.row});
    } else assert.equal(art, null, card.id + ' maps to an unpainted sheet');
    total++;
  });
}
for (const sheet of listed) {
  assert.ok(existsSync(file(`design/${sheet}.webp`)), sheet + '.webp missing');
  assert.ok(existsSync(file(`art-source/masters/${sheet}.png`)), sheet + ' master missing');
  assert.ok(cache.includes(`'./design/${sheet}.webp'`), sheet + ' missing from offline cache');
}
for (const id of ['WH-000', 'WH-1', 'XX-001', null]) assert.equal(cardArt(id), null);
assert.equal(total, 444);
console.log(`444 later-wave cards briefed across 37 sheets; ${painted} illustrated from ${listed.size} ingested sheets`);

// Exercise the service worker's install and offline fetch paths for every atlas.
const origin = 'https://example.org';
const base = origin + '/Nocturnals/';
const events = {}, stored = new Map();
runInNewContext(cache, {
  URL,
  self: {location: {origin}, addEventListener(type, handler) { events[type] = handler; }},
  caches: {
    async open() {
      return {async addAll(paths) {
        for (const path of paths) {
          if (path.endsWith('.webp')) stored.set(new URL(path, base).href, readFileSync(file(path)));
        }
      }};
    },
    async match(request) { return stored.get(request.url); }
  },
  async fetch() { throw new Error('offline'); }
});
await new Promise(resolve => events.install({waitUntil: resolve}));

// Protect shipped portraits even if a sheet disappears from both the
// renderer and the offline cache in the same change.
const portraits = new Set();
for (const [prefix, count] of [['WH', 120], ['LP', 120], ['LF', 120], ['BD', 48]]) {
  for (let i = 1; i <= count; i++) {
    const id = prefix + '-' + String(i).padStart(3, '0');
    const art = cardArt(id);
    assert.ok(art, id + ' lost its artwork');
    const tile = [art.file, art.column, art.row].join('/');
    assert.ok(!portraits.has(tile), id + ' reuses ' + tile);
    portraits.add(tile);
  }
}
for (let i = 73; i <= 84; i++) {
  const id = 'BD-' + String(i).padStart(3, '0');
  const art = cardArt(id);
  assert.ok(art, id + ' lost its artwork');
  const tile = [art.file, art.column, art.row].join('/');
  assert.ok(!portraits.has(tile), id + ' reuses ' + tile);
  portraits.add(tile);
}

for (const sheet of listed) {
  const path = 'design/' + sheet + '.webp';
  const request = {method: 'GET', url: base + path};
  let response;
  events.fetch({request, respondWith(value) { response = value; }});
  assert.deepEqual(await response, readFileSync(file(path)), sheet + ' unavailable offline');
}

// Every illustrated evolution occupies a single row in form order.
const procession = JSON.parse(readFileSync(file('data/long-procession.json'), 'utf8')).cards;
const processionLines = [
  ['Train Line', '01', 0],
  ['Wake Line', '02', 2],
  ['Wreath Line', '04', 0],
  ['Lantern-Fish Line', '05', 2],
  ['Herald Line', '07', 0],
  ['Hearse Line', '08', 2]
];
const fair = JSON.parse(readFileSync(file('data/lantern-fair.json'), 'utf8')).cards;
const fairLines = [
  ['Mask Line', '01', 0],
  ['Strongman Line', '02', 2],
  ['Pumpkin Line', '04', 0],
  ['Carousel Line', '05', 2],
  ['Firework Line', '07', 0],
  ['Automaton Line', '08', 2]
];
const dawn = JSON.parse(readFileSync(file('data/before-dawn.json'), 'utf8')).cards;
const dawnLines = [
  ['Twilight Line', '01', 0],
  ['Sunrise Line', '02', 0],
  ['Morning Glory Line', '03', 0],
  ['Ebb Line', '04', 0]
];
for (const [slug, cards, lines, complete] of [
  ['lantern-fair', fair, fairLines, true],
  ['long-procession', procession, processionLines, true],
  ['before-dawn', dawn, dawnLines, false]
]) {
  const planned = new Set(cards.map(c => c.line).filter(Boolean));
  const illustrated = new Set(lines.map(([line]) => line));
  if (complete) assert.deepEqual(planned, illustrated, slug);
  else for (const line of illustrated) assert.ok(planned.has(line), slug + ' includes ' + line);
  for (const [line, sheet, row] of lines) {
    const forms = cards.filter(c => c.line === line).sort((a,b) => a.id.localeCompare(b.id));
    assert.deepEqual(forms.map(c => c.form), ['Spawn', 'Stalker', 'Dreadform'], line);
    forms.forEach((card, column) => {
      assert.deepEqual(cardArt(card.id), {
        file: 'design/' + slug + '-' + sheet + '.webp', columns: 3, rows: 4, column, row
      }, card.name);
    });
  }
}
