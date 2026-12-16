// Data-driven card effects. A card's `effect` object names one generic action,
// so new cards need data, a test and no per-card engine code. The engine passes
// in its own helpers, so armour, shields, Bells and death checks behave exactly
// as they do for hand-written cards.
//
// Rites and Nightmares resolve `effect` when cast. Relics resolve it at the
// start of their owner's turn and spend 1 durability each time it affects
// something. Monsters resolve it on a trigger named by `when`:
//   summon  when summoned from hand (not on ascension) — the default
//   death   when this monster dies (tokens and returns to hand do not count)
//   dawn    at the start of its controller's turn
//   strike  after this monster attacks
// An optional `name` gives the ability a printed name ("Grave Toll: ...").
export const effectKinds = Object.freeze({
  Rite: ['damage','destroy','bounce','buff','mend','armour','stalk','draw','heal','drain','sweep','rally','raise'],
  Nightmare: ['sweep','rally','drain','draw'],
  Monster: Object.freeze({
    summon: ['ping','shock','draw','heal','mend','spawn','fortify','reveal','rally','drain','weaken'],
    death: ['ping','shock','draw','heal','mend','spawn','drain','sweep','weaken'],
    dawn: ['ping','shock','draw','heal','mend','grow','fortify','spawn','drain'],
    strike: ['shock','heal','draw','grow','ping','drain','mend','weaken']
  }),
  Relic: ['ping','shock','draw','heal','mend']
});
export const monsterTriggers = Object.freeze(Object.keys(effectKinds.Monster));

const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const lead = Object.freeze({summon: 'When summoned, ', death: 'When this dies, ', dawn: 'At the start of your turn, ', strike: 'After this attacks, '});

// Token monsters made by `spawn`. They vanish when they leave the board.
export function tokenCard(source, t) {
  const keywords = t.keywords || [];
  return {id: source.id + '-token', name: t.name, set: source.set, type: 'Monster', domain: source.domain,
    elements: source.elements, cost: 1, rarity: 'Common', keywords, text: keywords.map(k => k + '.').join(' '),
    flavour: 'Called up by ' + source.name + '.', maxCopies: 0, attack: t.attack, health: t.health};
}

// Printed rules text, generated so the card can never say something else.
export function effectText(card) {
  const f = card.effect, n = f.amount, monster = card.type === 'Monster';
  const when = monster ? lead[f.when || 'summon'] : card.type === 'Relic' ? lead.dawn : '';
  let text;
  switch (f.do) {
    case 'damage': text = 'Deal ' + n + ' damage to an enemy monster' + (f.hero ? ' or the enemy Nightcaller.' : '.'); break;
    case 'destroy': text = 'Destroy an enemy monster with cost ' + f.maxCost + ' or less.'; break;
    case 'bounce': text = 'Return an enemy monster with cost ' + f.maxCost + ' or less to its owner’s hand.'; break;
    case 'buff': text = 'A friendly monster gains +' + f.attack + ' Attack this turn.'; break;
    case 'rally': text = 'Your monsters gain +' + f.attack + ' Attack this turn.'; break;
    case 'mend': text = card.type === 'Rite' ? 'Restore ' + n + ' Health to a friendly monster.' : 'Restore ' + n + ' Health to each friendly monster.'; break;
    case 'armour': text = 'Give a friendly monster Armoured ' + n + ' until your next turn.'; break;
    case 'stalk': text = 'Give a friendly monster Stalk until your next turn.'; break;
    case 'draw': text = 'Draw ' + plural(n, 'card') + '.' + (f.selfDamage ? ' Your Nightcaller takes ' + f.selfDamage + ' damage.' : ''); break;
    case 'heal': text = 'Restore ' + n + ' Health to your Nightcaller.'; break;
    case 'drain': text = 'Deal ' + n + ' damage to the enemy Nightcaller. Restore ' + n + ' Health to yours.'; break;
    case 'sweep': text = 'Deal ' + n + ' damage to every ' + (f.side === 'all' ? 'monster.' : 'enemy monster.'); break;
    case 'raise': text = 'Return a monster from your Mulch to your hand.'; break;
    case 'ping': text = 'Deal ' + n + ' damage to a random enemy monster.'; break;
    case 'shock': text = 'Deal ' + n + ' damage to the enemy Nightcaller.'; break;
    case 'spawn': { const t = f.token, k = t.keywords || []; text = 'Summon a ' + t.attack + '/' + t.health + ' ' + t.name + (k.length ? ' with ' + k.join(' and ') : '') + '.'; break; }
    case 'fortify': text = 'Give your monsters Armoured ' + n + ' until your next turn.'; break;
    case 'reveal': text = 'Enemy monsters lose Stalk.'; break;
    case 'grow': text = 'This gains +' + n + ' Attack.'; break;
    case 'weaken': text = 'A random enemy monster loses ' + n + ' Attack.'; break;
    default: throw Error('Unknown effect ' + f.do);
  }
  const rule = when ? when + text.charAt(0).toLowerCase() + text.slice(1) : text;
  return f.name ? f.name + ': ' + rule : rule;
}

export function cardEffects({s, random, say, hurt, heroHurt, heal, draw, bounce, visible, maxHealth, spendDurability, stormDamage, summon, cleanup, lastScreams = () => 1}) {
  // Stormhowl effects grow with the same aura that boosts other storm damage.
  const power = (c, p, n) => c.domain === 'Stormhowl' ? stormDamage(p, n) : n;
  const enemyUnits = (e, ok = () => true) => e.board.flatMap((m, i) => m && m.hp > 0 && !m.stalk && ok(m) ? [{m, i}] : []);
  const friendlyUnits = (p, ok = () => true) => p.board.flatMap((m, i) => m && m.hp > 0 && ok(m) ? [{m, i}] : []);
  const pick = list => list[Math.floor(random() * list.length)];
  const when = c => c.effect.when || 'summon';
  const sayAbility = (c, unit) => { if (c.effect.name) say((unit ? unit.card.name : c.name) + ' · ' + c.effect.name + '.'); };

  function options(c, p, e) {
    const f = c.effect, out = [];
    const enemy = ok => enemyUnits(e, ok).forEach(({m, i}) => out.push({label: m.card.name + ' · enemy slot ' + (i + 1), target: i, side: 1}));
    const friend = ok => friendlyUnits(p, ok).forEach(({m, i}) => out.push({label: m.card.name + ' · friendly slot ' + (i + 1), target: i, side: 0}));
    switch (f.do) {
      case 'damage': enemy(); if (f.hero) out.push({label: 'Enemy Nightcaller', target: -1, side: 1}); break;
      case 'destroy': enemy(m => m.card.cost <= f.maxCost); break;
      case 'bounce': enemy(m => m.card.cost <= f.maxCost); break;
      case 'buff': case 'armour': friend(); break;
      case 'stalk': friend(m => !m.stalk); break;
      case 'mend': friend(m => m.hp < maxHealth(m)); break;
      case 'raise': p.discard.forEach((card, i) => { if (card.type === 'Monster') out.push({label: card.name + ' · Mulch', target: i, side: null}); }); break;
      case 'rally': if (p.board.some(Boolean)) out.push({label: 'Rally your monsters', target: null, side: null}); break;
      default: out.push({label: c.type === 'Nightmare' ? 'Unleash Nightmare' : 'Cast rite', target: null, side: null});
    }
    return out;
  }

  const raiseArmour = (m, n, p) => { m.extraArmour = Math.max(m.extraArmour || 0, n); m.armour = Math.max(m.armour || 0, n); m.armourUntil = p.turn + 1; };
  const tempAttack = (m, n) => { m.atk += n; m.tempAtk = (m.tempAtk || 0) + n; };

  function cast(c, o, p, e) {
    const f = c.effect, n = f.amount;
    const unit = o.side === 1 ? e.board[o.target] : o.side === 0 ? p.board[o.target] : null;
    switch (f.do) {
      case 'damage': if (o.target === -1) heroHurt(e, power(c, p, n)); else hurt(unit, power(c, p, n)); break;
      case 'destroy': unit.hp = 0; break;
      case 'bounce': bounce(e, unit); break;
      case 'buff': tempAttack(unit, f.attack); break;
      case 'rally': for (const m of p.board) if (m) tempAttack(m, f.attack); break;
      case 'mend': unit.hp = Math.min(maxHealth(unit), unit.hp + n); break;
      case 'armour': raiseArmour(unit, n, p); break;
      case 'stalk': unit.stalk = true; unit.stalkUntil = p.turn + 1; break;
      case 'draw': for (let i = 0; i < n; i++) draw(p); if (f.selfDamage) heroHurt(p, f.selfDamage); break;
      case 'heal': heal(p, n); break;
      case 'drain': { const amount = power(c, p, n); heroHurt(e, amount); heal(p, amount); break; }
      case 'sweep': for (const x of f.side === 'all' ? s.players : [e]) for (const m of x.board) if (m) hurt(m, power(c, p, n)); break;
      case 'raise': p.hand.push(p.discard.splice(o.target, 1)[0]); break;
    }
  }

  // Shared by monster triggers and relic upkeep: no choices, so the AI and
  // online clients need nothing new. Returns false when there was nothing to
  // affect (no visible enemy, no wounded ally, full Health, no free slot), so
  // a Relic does not waste durability on an empty trigger.
  function trigger(c, p, e, unit = null) {
    const f = c.effect, n = f.amount;
    switch (f.do) {
      case 'ping': { const t = enemyUnits(e); if (!t.length) return false; hurt(pick(t).m, power(c, p, n)); return true; }
      case 'weaken': { const t = enemyUnits(e, m => m.atk > 0); if (!t.length) return false; const m = pick(t).m; m.atk = Math.max(0, m.atk - n); return true; }
      case 'sweep': { const t = e.board.filter(m => m && m.hp > 0); for (const m of t) hurt(m, power(c, p, n)); return t.length > 0; }
      case 'shock': heroHurt(e, power(c, p, n)); return true;
      case 'drain': { const amount = power(c, p, n); heroHurt(e, amount); heal(p, amount); return true; }
      case 'draw': for (let i = 0; i < n; i++) draw(p); return true;
      case 'heal': if (p.hp >= 30) return false; heal(p, n); return true;
      case 'mend': {
        const wounded = p.board.filter(m => m && m.hp > 0 && m.hp < maxHealth(m));
        for (const m of wounded) m.hp = Math.min(maxHealth(m), m.hp + n);
        return wounded.length > 0;
      }
      case 'spawn': return summon(p, tokenCard(c, f.token), true);
      case 'fortify': { const t = p.board.filter(m => m && m.hp > 0); for (const m of t) raiseArmour(m, n, p); return t.length > 0; }
      case 'reveal': { const t = e.board.filter(m => m?.stalk && m.hp > 0); for (const m of t) { m.stalk = false; delete m.stalkUntil; } return t.length > 0; }
      case 'rally': { const t = p.board.filter(m => m && m.hp > 0); for (const m of t) tempAttack(m, f.attack); return t.length > 0; }
      case 'grow': if (!unit || unit.hp <= 0) return false; unit.atk += n; return true;
    }
    return false;
  }

  function summoned(c, p, e) { if (c.effect && when(c) === 'summon' && trigger(c, p, e)) sayAbility(c); }

  // After an attack resolves, before deaths are cleaned up.
  function struck(unit, p, e) {
    const c = unit.card;
    if (c.effect && when(c) === 'strike' && trigger(c, p, e, unit)) sayAbility(c, unit);
  }

  // Called by cleanup with the batch of fallen monsters. Returns true when the
  // triggers left more monsters at 0 Health, so cleanup runs again.
  function died(dead) {
    for (const {p, pi, m} of dead) {
      const c = m.card;
      if (m.token || !c.effect || when(c) !== 'death') continue;
      // "When this dies" is a Last Scream, so Grandmother Mulch doubles it.
      for (let i = 0; i < lastScreams(p); i++) if (trigger(c, p, s.players[1 - pi])) sayAbility(c);
    }
    return s.players.some(x => x.board.some(m => m && m.hp <= 0));
  }

  function upkeep(p, e) {
    let fired = false;
    for (const relic of [...p.relics]) {
      if (!relic.card.effect || relic.locked) continue;
      if (!trigger(relic.card, p, e)) continue;
      fired = true;
      say(relic.card.name + ' stirs.');
      spendDurability(p, relic);
    }
    for (const unit of [...p.board]) {
      if (!unit || unit.hp <= 0 || !unit.card.effect || when(unit.card) !== 'dawn') continue;
      if (trigger(unit.card, p, e, unit)) { fired = true; sayAbility(unit.card, unit); }
    }
    if (fired) cleanup();
  }

  return {options, cast, summoned, struck, died, upkeep};
}
