// Tournament lobby, client side: turns the public tournament API into a
// plain render model, and reads a cup id from a link hash (#cup=<16 hex>).
// Pure and DOM-free, so it runs in tests. It never copies entry tokens,
// seat tokens, profile ids, or hidden decks.
export const CUP = /^[a-f0-9]{16}$/;
export const ENTRY = /^[a-f0-9]{64}$/;
const SIZES = new Set([4, 8, 16]);
const PHASES = new Set(['open', 'running', 'finished']);

export function parseTournamentHash(hash) {
  if (typeof hash !== 'string') return null;
  const m = hash.trim().match(/^#?cup=([a-fA-F0-9]{16})$/);
  return m ? m[1].toLowerCase() : null;
}
export const isCupId = id => typeof id === 'string' && CUP.test(id);
export const isEntryToken = t => typeof t === 'string' && ENTRY.test(t);
export function tournamentLink(id) {
  if (!isCupId(id)) throw Error('Invalid tournament');
  return 'tournament.html#cup=' + id;
}

const num = x => Number.isFinite(x) ? x : 0;
const str = x => typeof x === 'string' ? x : '';
const hex = (x, n) => typeof x === 'string' && new RegExp('^[a-f0-9]{' + n + '}$').test(x) ? x : '';

export function listModel(data) {
  const rows = Array.isArray(data?.tournaments) ? data.tournaments : [];
  return rows.flatMap(t => {
    const id = hex(t?.tournament, 16), size = num(t?.size), entrants = num(t?.entrants);
    if (!id || !SIZES.has(size) || entrants < 0 || entrants > size) return [];
    return [{tournament: id, name: str(t.name).slice(0, 40), size, entrants, seatsLeft: size - entrants}];
  });
}

function playerOf(p, finished) {
  const number = num(p?.number);
  if (!Number.isInteger(number) || number < 1) return null;
  const row = {number, domain: str(p.domain), commitment: hex(p.commitment, 64), out: !!p.out};
  if (finished && Array.isArray(p.deck) && typeof p.salt === 'string') {
    row.deck = p.deck.filter(id => typeof id === 'string');
    row.salt = p.salt;
  }
  return row;
}

function matchOf(m) {
  const players = Array.isArray(m?.players) ? m.players.map(num).filter(n => Number.isInteger(n) && n > 0) : [];
  const winner = m?.winner === null || m?.winner === undefined ? null : num(m.winner);
  return {players, winner: winner && winner > 0 ? winner : null, started: !!m?.started};
}

// Public bracket plus your own seat, without the seat token used to enter
// the live room. The page keeps that token from the raw view for handoff.
export function lobbyModel(view) {
  if (!view || typeof view !== 'object' || !isCupId(view.tournament)) throw Error('Not a tournament view');
  const phase = PHASES.has(view.phase) ? view.phase : 'open';
  const finished = phase === 'finished';
  const size = SIZES.has(view.size) ? view.size : 0;
  const players = (Array.isArray(view.players) ? view.players : []).map(p => playerOf(p, finished)).filter(Boolean);
  const rounds = (Array.isArray(view.rounds) ? view.rounds : []).map(round => (Array.isArray(round) ? round : []).map(matchOf));
  const you = view.you && typeof view.you === 'object' ? {
    number: num(view.you.number),
    out: !!view.you.out,
    champion: !!view.you.champion,
    canPlay: !!(view.you.match && typeof view.you.match.room === 'string' && /^[A-F0-9]{12}$/.test(view.you.match.room)),
    room: view.you.match && /^[A-F0-9]{12}$/.test(view.you.match.room) ? view.you.match.room : null,
    seat: view.you.match && (view.you.match.seat === 0 || view.you.match.seat === 1) ? view.you.match.seat : null
  } : null;
  return {
    tournament: view.tournament,
    name: str(view.name).slice(0, 40),
    size,
    phase,
    entrants: num(view.entrants),
    round: num(view.round),
    champion: view.champion === null || view.champion === undefined ? null : num(view.champion),
    players,
    rounds,
    you
  };
}

export function commitmentPayload(domain, deck, salt) {
  return JSON.stringify({domain, deck, salt});
}
