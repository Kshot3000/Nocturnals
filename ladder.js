// The Night Ladder: ranked tiers, seasons, daily win rewards, daily quests
// and Nightcaller levels. Pure rules shared by the match server and the
// browser, so both describe progress the same way. Everything here is free
// and off-chain: it grants XP and cosmetic titles, never cards, currency or
// anything with a price. Card rules are untouched.

// Five tiers of three divisions (III → I), then the Long Night at the top.
export const tiers = Object.freeze(['Gloam', 'Dusk', 'Gravelight', 'Midnight', 'Deep Night', 'Long Night']);
export const TOP = 15; // steps 0..14 are divisioned; 15 is the Long Night
export const POINTS = 100; // rank points per division
// Points lost on a defeat, by tier. Gloam never loses points.
const LOSS = [0, 10, 15, 20, 20, 25];
const WIN = 25, STREAK = 10, UNDERDOG = 5;

export const tierOf = step => Math.min(Math.floor(step / 3), 5);
export function rankLabel({step, points}) {
  if (step >= TOP) return 'Long Night · ' + points + ' pts';
  return tiers[tierOf(step)] + ' ' + ['III', 'II', 'I'][step % 3];
}
export const newRank = season => ({season, step: 0, points: 0, streak: 0, peak: 0, wins: 0, losses: 0, draws: 0});

// One ranked result. Wins climb, a win streak below Midnight adds a bonus,
// and beating a higher-ranked opponent adds a little more. Defeats cost
// points; dropping below 0 falls a division, but never below the floor of
// the tier you are in (division III) and never out of the Long Night.
export function applyResult(rank, outcome, opponentStep = rank.step) {
  const r = {...rank};
  const before = {step: r.step, points: r.points};
  if (outcome === 'win') {
    let gain = WIN;
    if (r.streak >= 2 && r.step < 9) gain += STREAK;
    if (opponentStep > r.step) gain += UNDERDOG;
    r.points += gain; r.streak++; r.wins++;
    while (r.step < TOP && r.points >= POINTS) { r.points -= POINTS; r.step++; }
    r.peak = Math.max(r.peak, r.step);
  } else if (outcome === 'loss') {
    r.streak = 0; r.losses++;
    r.points -= LOSS[tierOf(r.step)];
    if (r.points < 0) {
      if (r.step >= TOP || r.step % 3 === 0) r.points = 0;
      else { r.step--; r.points = POINTS - 25; }
    }
  } else { r.streak = 0; r.draws++; }
  const delta = (r.step - before.step) * POINTS + r.points - before.points;
  return {rank: r, delta, promoted: r.step > before.step, demoted: r.step < before.step};
}

// Seasons are calendar months (UTC). A new season starts one tier lower.
export const seasonOf = (now = Date.now()) => new Date(now).toISOString().slice(0, 7);
export const dayOf = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export function seasonReset(previous, season) {
  // Start of the tier below the one you finished in.
  return {...newRank(season), step: previous ? Math.max(0, (tierOf(Math.min(previous.step, TOP)) - 1) * 3) : 0};
}
export function seasonEnds(now = Date.now()) {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

// Daily win rewards: the first wins of each UTC day grant bonus XP.
export const winTrack = Object.freeze([
  Object.freeze({wins: 1, xp: 100, label: 'First win of the night'}),
  Object.freeze({wins: 3, xp: 150, label: 'Third win'}),
  Object.freeze({wins: 5, xp: 250, label: 'Fifth win'})
]);
export const matchXp = outcome => outcome === 'win' ? 30 : 10;

// Daily quests. Three a day, chosen per player per day, one swap allowed.
// Progress comes from the match's public event stream (engine s.events).
export const questPool = Object.freeze([
  {id: 'win2', text: 'Win 2 duels', stat: 'wins', goal: 2, xp: 120},
  {id: 'play3', text: 'Finish 3 duels', stat: 'played', goal: 3, xp: 80},
  {id: 'summon12', text: 'Summon 12 monsters', stat: 'summons', goal: 12, xp: 90},
  {id: 'kill8', text: 'Destroy 8 enemy monsters', stat: 'kills', goal: 8, xp: 100},
  {id: 'face30', text: 'Deal 30 damage to enemy Nightcallers', stat: 'heroDamage', goal: 30, xp: 100},
  {id: 'ascend2', text: 'Ascend 2 monsters', stat: 'ascends', goal: 2, xp: 110},
  {id: 'rites4', text: 'Cast 4 Rites or Nightmares', stat: 'rites', goal: 4, xp: 90},
  {id: 'power5', text: 'Invoke your Moonrite 5 times', stat: 'powers', goal: 5, xp: 80},
  ...['Gravebloom', 'Bloodmoon', 'Umbral', 'Abyssal', 'Stormhowl', 'Ironcrypt'].map(domain =>
    ({id: 'win-' + domain.toLowerCase(), text: 'Win a duel as ' + domain, stat: 'wins', domain, goal: 1, xp: 120}))
].map(Object.freeze));

function hash(text) {
  let h = 2166136261;
  for (const ch of text) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
// Deterministic: the same player sees the same three quests all day.
export function dailyQuests(day, player, exclude = []) {
  const pool = questPool.filter(q => !exclude.includes(q.id));
  const picked = [];
  let seed = hash(day + ':' + player);
  while (picked.length < 3 && pool.length) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0;
    const q = pool.splice(seed % pool.length, 1)[0];
    // At most one "win as" quest a day.
    if (q.domain && picked.some(x => questPool.find(p => p.id === x.id).domain)) continue;
    picked.push({id: q.id, progress: 0, done: false});
  }
  return picked;
}
export const questInfo = id => questPool.find(q => q.id === id);

// Fold one match into a player's daily quests. Returns the XP earned.
export function advanceQuests(quests, stats, domain) {
  let xp = 0;
  for (const q of quests) {
    const info = questInfo(q.id);
    if (!info || q.done) continue;
    if (info.domain && info.domain !== domain) continue;
    q.progress = Math.min(info.goal, q.progress + (stats[info.stat] || 0));
    if (q.progress >= info.goal) { q.done = true; xp += info.xp; }
  }
  return xp;
}

// Per-seat match statistics, built from public engine events.
export const emptyStats = () => ({played: 0, wins: 0, summons: 0, kills: 0, heroDamage: 0, ascends: 0, rites: 0, powers: 0});
export function tally(stats, events, seat) {
  for (const e of events) {
    if (e.type === 'summon' && e.seat === seat) stats.summons++;
    // Copies (Mirror Twin, The Understudy) change form too, but only an
    // ascension counts toward "Ascend 2 monsters".
    else if (e.type === 'evolve' && e.seat === seat && !e.copy) stats.ascends++;
    else if (e.type === 'death' && e.seat !== seat) stats.kills++;
    else if (e.type === 'damage' && e.unit === null && e.seat !== seat) stats.heroDamage += e.amount;
    else if (e.type === 'play' && e.seat === seat && (e.kind === 'rite' || e.kind === 'nightmare')) stats.rites++;
    else if (e.type === 'power' && e.seat === seat) stats.powers++;
  }
  return stats;
}

// Nightcaller levels: XP from matches, daily wins and quests. Each level
// costs a little more; some levels unlock a cosmetic title.
export function levelFor(xp) {
  let level = 1, need = 300, left = Math.max(0, xp);
  while (left >= need) { left -= need; level++; need = 300 + 50 * (level - 1); }
  return {level, into: left, need};
}
export const levelRewards = Object.freeze({
  2: 'Title: Lamplighter', 3: 'Card back: Moth Wing', 5: 'Title: Grave Walker', 7: 'Board sigil: Crescent',
  10: 'Title: Night Warden', 15: 'Card back: Black Tide', 20: 'Title: Keeper of the Long Night'
});
export const rewardsBetween = (fromLevel, toLevel) =>
  Object.entries(levelRewards).filter(([l]) => l > fromLevel && l <= toLevel).map(([, r]) => r);
