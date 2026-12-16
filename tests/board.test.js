import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {arenas, arenaFor, diffSide, moonPips, renderZones, snapshot, trackBoard, zoneModel, STARTING_HEALTH} from '../board.js';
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
own.shield = 3;
own.immune = true;
assert.equal(zoneModel(own).shield, 3, 'Still Water shield is shown');
assert.equal(zoneModel(own).immune, true);
delete own.immune;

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
gravePlayer.shield = 3;
const shielded = rooms.state(host.room, guest.token).players[0];
assert.equal(shielded.shield, 3, 'server sends the public Nightcaller shield');
assert.equal(zoneModel(shielded).shield, 3);
assert.equal(shielded.immune, false);

// renderZones builds labelled groups; negative engine health reads as 0.
class Node {
  constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.dataset = {}; this.textContent = ''; const set = new Set(); this.classList = {toggle: (c, on) => on ? set.add(c) : set.delete(c), contains: c => set.has(c)}; this.style = {setProperty: (k, v) => { this.style[k] = v; }}; }
  set className(v) { this._class = v; } get className() { return this._class; }
  append(...n) { this.children.push(...n); } replaceChildren() { this.children = []; }
  setAttribute(k, v) { this.attrs[k] = v; }
}
const doc = {createElement: tag => new Node(tag)};
const rail = new Node('div');
renderZones(rail, {...zoneModel(own), domain: 'Abyssal', hp: -3, shield: 2, deckCount: 5, handCount: 2, discardCount: 0}, {side: 'enemy', doc});
assert.equal(rail.attrs.role, 'group');
assert.equal(rail.children.length, 6);
const healthBox = rail.children[0];
assert.equal(healthBox.attrs.role, 'group');
assert.equal(healthBox.children[1].textContent, '0');
assert.match(healthBox.attrs['aria-label'], /health 0 of 30, shield prevents the next 2 damage/);
assert.equal(healthBox.classList.contains('warded'), true);
assert.equal(healthBox.children[2].textContent, 'Shield 2');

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

// Every god's board has its own sigil and the CSS animates each domain.
const css = file('style.css');
assert.equal(new Set(Object.values(arenas).map(a => a.sigil)).size, Object.keys(arenas).length, 'each god has its own sigil');
for (const domain of domains) {
  const key = domain.toLowerCase();
  assert.ok(css.includes(`.table[data-enemy=${key}] .arena-enemy .fx-a`) && css.includes(`.table[data-player=${key}] .arena-player .fx-a`), domain + ' board has animated scenery for both sides');
}

// Board animations are derived from state changes.
const unit = (id, card, hp, attacked = false) => ({id, card: {id: card, name: card}, hp, attacked});
const before = snapshot({hp: 30, board: [unit(1, 'A', 3), unit(2, 'B', 4), null, unit(3, 'C', 2), null]});
const after = snapshot({hp: 25, board: [unit(1, 'A2', 3), unit(2, 'B', 1, true), unit(4, 'D', 2), null, null]});
const kinds = diffSide(before, after, 'player').map(e => e.kind + (e.slot ?? '') + (e.amount ? ':' + e.amount : ''));
assert.deepEqual(kinds.sort(), ['attack1', 'damage1:3', 'death3', 'evolve0', 'hero-damage:5', 'summon2'].sort());
assert.deepEqual(diffSide(before, before, 'enemy'), [], 'no change, no animation');
const healed = diffSide(snapshot({hp: 20, board: [unit(1, 'A', 1)]}), snapshot({hp: 23, board: [unit(1, 'A', 3)]}), 'enemy');
assert.deepEqual(healed.map(e => e.kind), ['hero-heal', 'heal']);

// trackBoard ignores the first render and any new match, then plays changes.
const fakeTable = {querySelector: () => null};
const seat = (board, hp = 30) => [{seat: 0, side: 'player', player: {hp, board}}];
assert.deepEqual(trackBoard(fakeTable, {key: 'm1', players: seat([null])}, doc), []);
assert.equal(trackBoard(fakeTable, {key: 'm1', players: seat([unit(9, 'X', 2)])}, doc)[0].kind, 'summon');
assert.deepEqual(trackBoard(fakeTable, {key: 'm2', players: seat([null], 10)}, doc), [], 'a new match starts clean');

console.log('board tests passed');
