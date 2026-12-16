// Night Ladder panel for the online lobby: rank, season, daily win rewards,
// daily quests, level and the season's top Nightcallers.
import {POINTS, TOP} from './ladder.js';

const STYLE = `
.ladder{margin-top:1rem;display:grid;gap:.6rem}
.ladder .rank-badge{justify-self:start;display:inline-block;padding:.35rem .9rem;border-radius:999px;border:1px solid rgba(214,180,110,.55);background:rgba(20,14,32,.8);font:700 1.25rem/1.2 Cinzel,Georgia,serif;letter-spacing:.04em}
.ladder .rank-badge[data-tier="dusk"]{border-color:#8f7bd6}.ladder .rank-badge[data-tier="gravelight"]{border-color:#6fcf97}
.ladder .rank-badge[data-tier="midnight"]{border-color:#5aa9ff}.ladder .rank-badge[data-tier="deep-night"]{border-color:#c084fc}
.ladder .rank-badge[data-tier="long-night"]{border-color:#f4d58d;box-shadow:0 0 18px rgba(244,213,141,.35)}
.ladder .bar{height:.55rem;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden}
.ladder .bar>span{display:block;height:100%;background:linear-gradient(90deg,#7c5cff,#e3b8ff)}
.ladder .track{display:flex;gap:.4rem;flex-wrap:wrap}
.ladder .track span{padding:.25rem .6rem;border-radius:8px;border:1px solid rgba(255,255,255,.15);font-size:.85rem;opacity:.65}
.ladder .track span.earned{opacity:1;border-color:#f4d58d;color:#f4d58d}
.ladder .quest{display:grid;grid-template-columns:1fr auto auto;gap:.2rem .6rem;align-items:center}
.ladder .quest.done{opacity:.7}.ladder .quest .bar{grid-column:1/-1}
.ladder .quest .btn{padding:.2rem .7rem;font-size:.8rem;min-height:0}
.ladder ol{margin:.3rem 0 0 1.2rem;padding:0}
`;

const el = (tag, text, cls) => { const x = document.createElement(tag); if (text !== undefined) x.textContent = text; if (cls) x.className = cls; return x; };
const bar = fraction => { const b = el('div', undefined, 'bar'), s = el('span'); s.style.width = Math.round(Math.max(0, Math.min(1, fraction)) * 100) + '%'; b.append(s); return b; };
const until = (ms, now = Date.now()) => {
  const h = Math.max(0, Math.round((ms - now) / 3600000));
  return h >= 48 ? Math.round(h / 24) + ' days' : h + 'h';
};

export function renderLadder(root, view, top = [], {onSwap} = {}) {
  if (!document.getElementById('ladder-style')) {
    const s = el('style', STYLE); s.id = 'ladder-style'; document.head.append(s);
  }
  root.replaceChildren();
  root.className = 'ladder';
  if (!view) return;
  const month = new Date(view.season + '-01T00:00:00Z').toLocaleDateString(undefined, {month: 'long', year: 'numeric', timeZone: 'UTC'});
  root.append(el('p', 'NIGHT LADDER · ' + month + ' season · ends in ' + until(view.seasonEnds), 'kicker'));
  const badge = el('strong', view.rank.label, 'rank-badge');
  badge.dataset.tier = view.rank.tier.toLowerCase().replace(' ', '-');
  root.append(badge);
  if (view.rank.step < TOP) {
    root.append(bar(view.rank.points / POINTS));
    root.append(el('small', view.rank.points + ' / ' + POINTS + ' rank points' + (view.rank.streak >= 2 ? ' · ' + view.rank.streak + ' win streak' : '') +
      ' · ' + view.rank.wins + 'W ' + view.rank.losses + 'L'));
  }
  root.append(el('p', 'Level ' + view.level.level + ' · ' + view.level.into + ' / ' + view.level.need + ' XP', 'kicker'), bar(view.level.into / view.level.need));
  root.append(el('p', 'DAILY WINS · ' + view.daily.wins + ' today · resets in ' + until(view.daily.nextReset), 'kicker'));
  const track = el('div', undefined, 'track');
  for (const t of view.daily.track) track.append(el('span', (t.earned ? '✓ ' : t.wins + ' win' + (t.wins > 1 ? 's' : '') + ' · ') + t.label + ' · +' + t.xp + ' XP', t.earned ? 'earned' : ''));
  root.append(track);
  root.append(el('p', 'DAILY QUESTS', 'kicker'));
  view.quests.forEach((q, i) => {
    const row = el('div', undefined, 'quest' + (q.done ? ' done' : ''));
    row.append(el('span', (q.done ? '✓ ' : '') + q.text + ' · ' + q.progress + '/' + q.goal), el('small', '+' + q.xp + ' XP'));
    if (view.canSwap && !q.done && onSwap) {
      const b = el('button', 'Swap', 'btn btn-ghost'); b.onclick = () => onSwap(i); row.append(b);
    }
    row.append(bar(q.progress / q.goal));
    root.append(row);
  });
  if (top.length) {
    const d = el('details'); d.append(el('summary', 'Top Nightcallers this season'));
    const ol = el('ol'); for (const r of top) ol.append(el('li', r.name + ' · ' + r.label + ' · ' + r.wins + 'W ' + r.losses + 'L'));
    d.append(ol); root.append(d);
  }
}

// One line for the end-of-match screen.
export function describeResult(summary) {
  if (!summary) return '';
  const parts = [];
  if (summary.ranked && summary.after) {
    parts.push('Ranked ' + (summary.delta >= 0 ? '+' : '−') + Math.abs(summary.delta) + ' · ' + summary.after +
      (summary.promoted ? ' (promoted!)' : summary.demoted ? ' (demoted)' : ''));
  }
  parts.push('+' + summary.xp + ' XP');
  parts.push(...summary.rewards, ...summary.quests.map(q => 'Quest done: ' + q));
  if (summary.levelUp) parts.push('Level ' + summary.levelUp + '!' + (summary.unlocked?.length ? ' Unlocked ' + summary.unlocked.join(', ') : ''));
  return parts.join(' · ');
}
