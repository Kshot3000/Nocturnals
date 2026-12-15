// Data-driven card effects. A card's `effect` object names one generic action,
// so new cards need data, a test and no per-card engine code. The engine passes
// in its own helpers, so armour, shields, Bells and death checks behave exactly
// as they do for hand-written cards.
//
// Rites and Nightmares resolve `effect` when cast. Monsters resolve it when
// summoned (not when ascending). Relics resolve it at the start of their
// owner's turn and spend 1 durability each time it affects something.
export const effectKinds = Object.freeze({
  Rite: ['damage','destroy','bounce','buff','mend','armour','stalk','draw','heal','drain','sweep','rally','raise'],
  Nightmare: ['sweep','rally','drain','draw'],
  Monster: ['ping','shock','draw','heal','mend'],
  Relic: ['ping','shock','draw','heal','mend']
});

const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

// Printed rules text, generated so the card can never say something else.
export function effectText(card) {
  const f = card.effect, n = f.amount;
  const when = card.type === 'Monster' ? 'When summoned, ' : card.type === 'Relic' ? 'At the start of your turn, ' : '';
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
    default: throw Error('Unknown effect ' + f.do);
  }
  return when ? when + text.charAt(0).toLowerCase() + text.slice(1) : text;
}

export function cardEffects({s, random, say, hurt, heroHurt, heal, draw, bounce, visible, maxHealth, spendDurability, stormDamage, cleanup}) {
  // Stormhowl effects grow with the same aura that boosts other storm damage.
  const power = (c, p, n) => c.domain === 'Stormhowl' ? stormDamage(p, n) : n;
  const enemyUnits = (e, ok = () => true) => e.board.flatMap((m, i) => m && !m.stalk && ok(m) ? [{m, i}] : []);
  const friendlyUnits = (p, ok = () => true) => p.board.flatMap((m, i) => m && ok(m) ? [{m, i}] : []);
  const pick = list => list[Math.floor(random() * list.length)];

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

  function cast(c, o, p, e) {
    const f = c.effect, n = f.amount;
    const unit = o.side === 1 ? e.board[o.target] : o.side === 0 ? p.board[o.target] : null;
    switch (f.do) {
      case 'damage': if (o.target === -1) heroHurt(e, power(c, p, n)); else hurt(unit, power(c, p, n)); break;
      case 'destroy': unit.hp = 0; break;
      case 'bounce': bounce(e, unit); break;
      case 'buff': unit.atk += f.attack; unit.tempAtk = (unit.tempAtk || 0) + f.attack; break;
      case 'rally': for (const m of p.board) if (m) { m.atk += f.attack; m.tempAtk = (m.tempAtk || 0) + f.attack; } break;
      case 'mend': unit.hp = Math.min(maxHealth(unit), unit.hp + n); break;
      case 'armour': unit.extraArmour = Math.max(unit.extraArmour || 0, n); unit.armour = Math.max(unit.armour || 0, n); unit.armourUntil = p.turn + 1; break;
      case 'stalk': unit.stalk = true; unit.stalkUntil = p.turn + 1; break;
      case 'draw': for (let i = 0; i < n; i++) draw(p); if (f.selfDamage) heroHurt(p, f.selfDamage); break;
      case 'heal': heal(p, n); break;
      case 'drain': { const amount = power(c, p, n); heroHurt(e, amount); heal(p, amount); break; }
      case 'sweep': for (const x of f.side === 'all' ? s.players : [e]) for (const m of x.board) if (m) hurt(m, power(c, p, n)); break;
      case 'raise': p.hand.push(p.discard.splice(o.target, 1)[0]); break;
    }
  }

  // Shared by summon and relic upkeep: no choices, so the AI and online
  // clients need nothing new. Returns false when there was nothing to affect
  // (no visible enemy to hit, no wounded ally, full Health), so a Relic does
  // not waste durability on an empty trigger.
  function trigger(c, p, e) {
    const f = c.effect, n = f.amount;
    switch (f.do) {
      case 'ping': { const t = enemyUnits(e); if (!t.length) return false; hurt(pick(t).m, power(c, p, n)); return true; }
      case 'shock': heroHurt(e, power(c, p, n)); return true;
      case 'draw': for (let i = 0; i < n; i++) draw(p); return true;
      case 'heal': if (p.hp >= 30) return false; heal(p, n); return true;
      case 'mend': {
        const hurtUnits = p.board.filter(m => m && m.hp > 0 && m.hp < maxHealth(m));
        for (const m of hurtUnits) m.hp = Math.min(maxHealth(m), m.hp + n);
        return hurtUnits.length > 0;
      }
    }
    return false;
  }

  function summoned(c, p, e) { if (c.effect) trigger(c, p, e); }

  function upkeep(p, e) {
    let fired = false;
    for (const relic of [...p.relics]) {
      if (!relic.card.effect || relic.locked) continue;
      if (!trigger(relic.card, p, e)) continue;
      fired = true;
      say(relic.card.name + ' stirs.');
      spendDurability(p, relic);
    }
    if (fired) cleanup();
  }

  return {options, cast, summoned, upkeep};
}
