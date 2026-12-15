import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {arenas, arenaFor, moonPips, zoneModel, STARTING_HEALTH} from '../board.js';
import {domains, game} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';
import {arenaKeys, arenaSvg, arenaTitles} from '../tools/generate-arenas.mjs';

const file = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const cards = ['first-night', 'awakening'].flatMap(set => JSON.parse(file('data/' + set + '.json')).cards);

// Every playable faction has its own arena, and the committed SVGs are exactly
// what the generator draws, so the boards can be rebuilt from source.
for (const domain of domains) {
  const key = domain.toLowerCase();
  assert.ok(arenas[domain], 'arena for ' + domain);
  assert.ok(arenaKeys.includes(key), 'generator draws ' + domain);
  assert.equal(arenaTitles[key], arenas[domain].scene, domain + ' scene title matches');
  const svg = file('design/arenas/' + key + '.svg');
  assert.equal(svg, arenaSvg(key), domain + ' arena is up to date; run node tools/generate-arenas.mjs');
  assert.match(svg, /^<svg [^>]*viewBox="0 0 1600 460"/);
  assert.ok(svg.includes('<title>' + arenas[domain].scene + '</title>'));
  assert.ok(!/<(script|image|foreignObject)\b|href=/.test(svg), domain + ' arena is self-contained vector art');
  assert.ok(Buffer.byteLength(svg) < 20000, domain + ' arena stays light for mobile');
}
assert.equal(new Set(Object.values(arenas).map(a => a.scene)).size, Object.keys(arenas).length, 'scene names are unique');
assert.equal(arenaFor('Unknown'), arenas.Moonless);

// Moonlight pips show spent and unspent Moonlight.
assert.deepEqual(moonPips(2, 4), ['full', 'full', 'spent', 'spent']);
assert.deepEqual(moonPips(0, 0), []);
assert.equal(moonPips(30, 30).length, 12, 'pips are capped');

// Local game: zones read the full engine player.
const duel = game(cards, 'Abyssal', () => 0.42, null, 'Stormhowl');
duel.start([]);
const [own, enemy] = duel.s.players;
let z = zoneModel(own);
assert.equal(z.hp, STARTING_HEALTH);
assert.equal(z.hpPercent, 100);
assert.equal(z.deck, own.deck.length);
assert.equal(z.hand, own.hand.length);
assert.equal(z.mulch, 0);
assert.equal(z.mulchTop, null);
assert.equal(z.scene, 'The Drowned Cathedral');
own.discard.push(own.deck.pop());
own.hp = 9;
z = zoneModel(own);
assert.equal(z.mulch, 1);
assert.equal(z.mulchTop, own.discard[0].name);
assert.equal(z.danger, true);
assert.equal(z.hpPercent, 30);
own.deck.length = 0;
assert.equal(zoneModel(own).fatigue, true);
own.hp = 40;
assert.equal(zoneModel(own).hpPercent, 100, 'health above the start fills the bar');
assert.equal(zoneModel(enemy).scene, 'The Howling Spires');

// Online: the server sends counts and the public top of each Mulch, never the
// opponent's hand or deck order, and the board reads them the same way.
const rooms = new MatchRooms(cards);
const host = rooms.create({domain: 'Gravebloom'});
const guest = rooms.join(host.room, {domain: 'Bloodmoon'});
const r = rooms.rooms.get(host.room);
const gravePlayer = r.duel.s.players[0];
gravePlayer.discard.push(gravePlayer.deck.pop());
const view = rooms.state(host.room, guest.token);
const pub = view.players[0];
assert.equal(pub.hand, undefined);
assert.equal(pub.deck, undefined);
assert.equal(pub.discard, undefined);
assert.equal(pub.mulchTop, gravePlayer.discard[0].name);
const remote = zoneModel(pub);
assert.equal(remote.deck, gravePlayer.deck.length);
assert.equal(remote.hand, gravePlayer.hand.length);
assert.equal(remote.mulch, 1);
assert.equal(remote.mulchTop, gravePlayer.discard[0].name);
assert.equal(zoneModel(view.players[1]).mulchTop, null);

// Both clients mount the board, and it ships with the offline cache, the
// match server's static files and native staging.
for (const page of ['index.html', 'online.html']) {
  const html = file(page);
  for (const id of page === 'index.html' ? ['enemyZones', 'playerZones'] : ['enemyZones', 'ownZones']) assert.ok(html.includes('id="' + id + '"'), page + ' has #' + id);
}
for (const client of ['app.js', 'online.js']) assert.match(file(client), /from '\.\/board\.js'/);
assert.ok(file('sw.js').includes("'./board.js'"));
for (const domain of domains) assert.ok(file('sw.js').includes('./design/arenas/' + domain.toLowerCase() + '.svg'));
assert.ok(file('server/multiplayer.mjs').includes("'board.js'"));
assert.ok(file('tools/stage-client.mjs').includes("'board.js'"));
assert.match(file('style.css'), /prefers-reduced-motion:reduce\)\{\.arena-half i/);

console.log('board tests passed');
