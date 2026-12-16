// Shared duel board for the local game and the online client: the faction
// arena behind each side, ambient motion, and the public zones (Health,
// Moonlight, Deck, Hand, Mulch) beside each frontline.
export const STARTING_HEALTH = 30;

export const arenas = Object.freeze({
  Umbral: Object.freeze({scene: 'The Veiled Observatory', motion: 'fog', sigil: '◐'}),
  Bloodmoon: Object.freeze({scene: 'The Crimson Hunting Grounds', motion: 'embers', sigil: '☽'}),
  Gravebloom: Object.freeze({scene: 'The Garden That Keeps', motion: 'spores', sigil: '♰'}),
  Abyssal: Object.freeze({scene: 'The Drowned Cathedral', motion: 'bubbles', sigil: '≈'}),
  Stormhowl: Object.freeze({scene: 'The Howling Spires', motion: 'wind', sigil: 'ϟ'}),
  Ironcrypt: Object.freeze({scene: 'The Bound Foundry', motion: 'sparks', sigil: '⬢'}),
  Moonless: Object.freeze({scene: 'The Missing Hour', motion: 'fog', sigil: '◇'})
});

export const arenaFor = domain => arenas[domain] || arenas.Moonless;

const size = (list, count) => Array.isArray(list) ? list.length : Number.isSafeInteger(count) ? count : 0;

// Accepts a full engine player (local game) or the public player the match
// server sends (counts only), and returns what the board shows for it.
export function zoneModel(player) {
  const hp = Number.isFinite(player?.hp) ? player.hp : STARTING_HEALTH;
  const deck = size(player?.deck, player?.deckCount);
  const mulchTop = Array.isArray(player?.discard) ? player.discard.at(-1)?.name ?? null : player?.mulchTop ?? null;
  return {
    domain: player?.domain ?? 'Moonless',
    scene: arenaFor(player?.domain).scene,
    hp,
    hpPercent: Math.max(0, Math.min(100, Math.round(hp / STARTING_HEALTH * 100))),
    danger: hp <= 10,
    moon: player?.moon ?? 0,
    max: player?.max ?? 0,
    deck,
    fatigue: deck === 0,
    hand: size(player?.hand, player?.handCount),
    mulch: size(player?.discard, player?.discardCount),
    mulchTop,
    relics: Array.isArray(player?.relics) ? player.relics.length : 0,
    shield: Math.max(0, player?.shield ?? 0),
    immune: !!player?.immune
  };
}

// Moonlight pips: filled for unspent Moonlight, hollow for spent this round.
export function moonPips(moon, max) {
  const cap = Math.max(0, Math.min(12, Math.max(moon, max)));
  return Array.from({length: cap}, (_, i) => i < moon ? 'full' : 'spent');
}

function zone(doc, kind, label, value, detail) {
  const box = doc.createElement('div');
  box.className = 'zone zone-' + kind;
  box.setAttribute('role', 'group');
  const name = doc.createElement('span');
  name.className = 'zone-label';
  name.textContent = label;
  const strong = doc.createElement('strong');
  strong.textContent = value;
  box.append(name, strong);
  if (detail) {
    const small = doc.createElement('small');
    small.textContent = detail;
    box.append(small);
  }
  return box;
}

export function renderZones(el, player, {side = 'player', doc = globalThis.document} = {}) {
  const z = zoneModel(player);
  el.replaceChildren();
  el.setAttribute('role', 'group');
  el.dataset.side = side;
  el.dataset.domain = z.domain.toLowerCase();
  const who = side === 'enemy' ? 'Opponent' : 'Your';

  const shown = Math.max(0, z.hp);
  const ward = [z.shield ? 'Shield ' + z.shield : '', z.immune ? 'Immune' : ''].filter(Boolean).join(' · ');
  const health = zone(doc, 'health', 'Health', String(shown), ward || null);
  health.classList.toggle('danger', z.danger);
  const bar = doc.createElement('span');
  bar.className = 'hp-bar';
  bar.style.setProperty('--hp', z.hpPercent + '%');
  health.append(bar);
  health.classList.toggle('warded', !!ward);
  health.setAttribute('aria-label', `${who} Nightcaller health ${shown} of ${STARTING_HEALTH}` + (z.shield ? `, shield prevents the next ${z.shield} damage` : '') + (z.immune ? ', immune to damage' : ''));

  const moon = zone(doc, 'moon', 'Moonlight', z.moon + '/' + z.max);
  const pips = doc.createElement('span');
  pips.className = 'pips';
  for (const state of moonPips(z.moon, z.max)) {
    const pip = doc.createElement('i');
    pip.className = state;
    pips.append(pip);
  }
  moon.append(pips);
  moon.setAttribute('aria-label', `${who} Moonlight ${z.moon} of ${z.max}`);

  const deck = zone(doc, 'deck', 'Deck', String(z.deck), z.fatigue ? 'Empty · fatigue' : null);
  deck.classList.toggle('danger', z.fatigue);
  deck.style.setProperty('--stack', String(Math.min(4, Math.ceil(z.deck / 8))));
  deck.setAttribute('aria-label', `${who} deck: ${z.deck} cards`);

  const hand = zone(doc, 'hand', 'Hand', String(z.hand));
  hand.setAttribute('aria-label', `${who} hand: ${z.hand} cards`);

  const mulch = zone(doc, 'mulch', 'Mulch', String(z.mulch), z.mulchTop ? 'Top: ' + z.mulchTop : null);
  mulch.setAttribute('aria-label', `${who} Mulch: ${z.mulch} cards` + (z.mulchTop ? `, top card ${z.mulchTop}` : ''));

  const scene = doc.createElement('div');
  scene.className = 'zone zone-scene';
  scene.textContent = z.scene;

  el.append(health, moon, deck, hand, mulch, scene);
  return z;
}

const PARTICLES = 14;

// Adds the split faction stage and ambient particles behind a .table once.
// The motion comes from CSS keyed on data-player/data-enemy, so a domain
// change only needs the table's data attributes updated. Reduced motion is
// handled by the global prefers-reduced-motion rule.
export function mountArena(table, doc = globalThis.document) {
  if (table.querySelector(':scope > .arena-stage')) return;
  const stage = doc.createElement('div');
  stage.className = 'arena-stage';
  stage.setAttribute('aria-hidden', 'true');
  for (const side of ['enemy', 'player']) {
    const half = doc.createElement('div');
    half.className = 'arena-half arena-' + side;
    // God-specific animated scenery: CSS draws each layer per domain.
    for (const layer of ['fx-sky', 'fx-a', 'fx-b', 'fx-sigil']) {
      const fx = doc.createElement('div');
      fx.className = 'fx ' + layer;
      half.append(fx);
    }
    for (let i = 0; i < PARTICLES; i++) {
      const p = doc.createElement('i');
      // Deterministic spread so both clients draw the same scene.
      p.style.setProperty('--x', ((i * 37 + (side === 'enemy' ? 11 : 0)) % 100) + '%');
      p.style.setProperty('--y', ((i * 53 + 17) % 100) + '%');
      p.style.setProperty('--d', (6 + (i * 7) % 9) + 's');
      p.style.setProperty('--delay', (-(i * 1.3) % 9).toFixed(1) + 's');
      half.append(p);
    }
    stage.append(half);
  }
  table.prepend(stage);
  const divide = () => placeDivide(table);
  if (globalThis.ResizeObserver) new ResizeObserver(divide).observe(table);
}

// Puts the border between the two arenas halfway between the frontlines.
export function placeDivide(table) {
  const enemy = table.querySelector('.enemy-line'), own = table.querySelector('.player-line');
  if (!enemy || !own || !own.offsetHeight) return;
  const top = table.getBoundingClientRect().top;
  const mid = (enemy.getBoundingClientRect().bottom + own.getBoundingClientRect().top) / 2 - top;
  table.style.setProperty('--divide', Math.round(mid) + 'px');
}

// Keeps the stage's labels in step with the duel without re-creating it.
export function updateArena(table, own, enemy) {
  table.dataset.player = (own?.domain ?? 'Moonless').toLowerCase();
  table.dataset.enemy = (enemy?.domain ?? 'Moonless').toLowerCase();
  table.dataset.playerMotion = arenaFor(own?.domain).motion;
  table.dataset.enemyMotion = arenaFor(enemy?.domain).motion;
  for (const [side, who] of [['player', own], ['enemy', enemy]]) {
    const sigil = table.querySelector(`:scope > .arena-stage .arena-${side} .fx-sigil`);
    if (sigil) sigil.textContent = arenaFor(who?.domain).sigil;
  }
  (globalThis.requestAnimationFrame ?? (fn => fn()))(() => placeDivide(table));
}

// ---- Board animations -------------------------------------------------
// The duel state is authoritative; animations are derived by comparing the
// board before and after each render, so local and online play look the same
// and nothing in the rules depends on them.

export function snapshot(player) {
  return {
    hp: player?.hp ?? STARTING_HEALTH,
    slots: (player?.board ?? []).map(m => m ? {id: m.id, card: m.card?.id, name: m.card?.name, hp: m.hp, attacked: !!m.attacked} : null)
  };
}

// Compares two snapshots of one side and lists what happened to it.
export function diffSide(before, after, side) {
  const events = [];
  if (!before || !after) return events;
  if (after.hp < before.hp) events.push({kind: 'hero-damage', side, amount: before.hp - after.hp});
  if (after.hp > before.hp) events.push({kind: 'hero-heal', side, amount: after.hp - before.hp});
  const where = new Map();
  after.slots.forEach((m, i) => { if (m) where.set(m.id, i); });
  before.slots.forEach((m, i) => {
    if (m && !where.has(m.id)) events.push({kind: 'death', side, slot: i, name: m.name});
  });
  const earlier = new Map();
  before.slots.forEach(m => { if (m) earlier.set(m.id, m); });
  after.slots.forEach((m, slot) => {
    if (!m) return;
    const was = earlier.get(m.id);
    if (!was) { events.push({kind: 'summon', side, slot, name: m.name}); return; }
    if (was.card !== m.card) events.push({kind: 'evolve', side, slot, name: m.name});
    if (m.attacked && !was.attacked) events.push({kind: 'attack', side, slot, name: m.name});
    if (m.hp < was.hp) events.push({kind: 'damage', side, slot, amount: was.hp - m.hp});
    if (m.hp > was.hp) events.push({kind: 'heal', side, slot, amount: m.hp - was.hp});
  });
  return events;
}

const tracked = new WeakMap();

// Call after each render with both sides. `key` identifies the match, so a
// new duel starts clean; `players` maps a stable seat key to its side.
export function trackBoard(table, {key, players}, doc = globalThis.document) {
  const prev = tracked.get(table);
  const next = {key, seats: Object.fromEntries(players.map(({seat, player}) => [seat, snapshot(player)]))};
  tracked.set(table, next);
  if (!prev || prev.key !== key) return [];
  const events = players.flatMap(({seat, side}) => diffSide(prev.seats[seat], next.seats[seat], side));
  playEvents(table, events, doc);
  return events;
}

const lineFor = (table, side) => table.querySelector(side === 'player' ? '.player-line' : '.enemy-line');

function floatText(doc, host, text, kind) {
  const f = doc.createElement('span');
  f.className = 'fx-float ' + kind;
  f.textContent = text;
  f.setAttribute('aria-hidden', 'true');
  host.append(f);
  setTimeout(() => f.remove(), 1400);
}

export function playEvents(table, events, doc = globalThis.document) {
  for (const ev of events) {
    if (ev.kind === 'hero-damage' || ev.kind === 'hero-heal') {
      const hp = table.querySelector(`.zone-rail[data-side=${ev.side}] .zone-health`);
      if (!hp) continue;
      hp.classList.add(ev.kind === 'hero-damage' ? 'anim-hit' : 'anim-heal');
      floatText(doc, hp, (ev.kind === 'hero-damage' ? '-' : '+') + ev.amount, ev.kind === 'hero-damage' ? 'harm' : 'mend');
      continue;
    }
    const line = lineFor(table, ev.side);
    const slot = line?.children[ev.slot];
    if (!slot) continue;
    if (ev.kind === 'death') {
      // The unit is gone from the new board; leave a fading ghost over its slot.
      const ghost = doc.createElement('span');
      ghost.className = 'fx-ghost';
      ghost.textContent = ev.name ?? '';
      ghost.setAttribute('aria-hidden', 'true');
      slot.append(ghost);
      setTimeout(() => ghost.remove(), 1200);
      continue;
    }
    slot.classList.add('anim-' + ev.kind);
    if (ev.kind === 'damage') floatText(doc, slot, '-' + ev.amount, 'harm');
    if (ev.kind === 'heal') floatText(doc, slot, '+' + ev.amount, 'mend');
  }
}
