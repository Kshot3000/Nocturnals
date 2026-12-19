// Playable tournament lobby (tournament.html). Uses the existing cup API;
// live matches hand off to online.html through the same room session key.
import {gods, domains, starter, validateDeck, deckWeight} from './engine.js';
import {parseTournamentHash, tournamentLink, listModel, lobbyModel, commitmentPayload, isEntryToken} from './tournament-view.js';

const $ = id => document.getElementById(id);
const POLL = 1500, MAX_WAIT = 30000;
const status = t => { $('cupStatus').textContent = t; };
let library = [], profile = null, cup = parseTournamentHash(location.hash), view = null, wait = POLL, timer = null, busy = false;

for (const d of domains) {
  const o = document.createElement('option');
  o.value = d;
  o.textContent = gods[d].name;
  $('cupFaction').append(o);
}

function entries() {
  try { return JSON.parse(localStorage.getItem('nocturnals-cups') || '{}') || {}; } catch { return {}; }
}
function saveEntry(id, token) {
  const all = entries();
  if (token) all[id] = token; else delete all[id];
  try { localStorage.setItem('nocturnals-cups', JSON.stringify(all)); } catch {}
}
function myEntry(id = cup) {
  const token = entries()[id];
  return isEntryToken(token) ? token : null;
}

async function request(path, body, auth) {
  const res = await fetch('./api/tournaments' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {...(body === undefined ? {} : {'content-type': 'application/json'}), ...(auth ? {authorization: 'Bearer ' + auth} : {})},
    ...(body === undefined ? {} : {body: JSON.stringify(body)}),
    cache: 'no-store'
  });
  let data; try { data = await res.json(); } catch { throw Error('Match server unavailable on this host.'); }
  if (res.status === 429) {
    const waitSec = Math.min(120, Math.max(1, Number(res.headers.get('retry-after')) || Number(data.retryAfter) || 5));
    throw Object.assign(Error((data.error || 'Too many requests') + ' · try again in ' + waitSec + 's'), {retry: waitSec * 1000});
  }
  if (!res.ok) throw Error(data.error || 'Request failed');
  return data;
}

function deckIds() {
  const domain = $('cupFaction').value;
  if ($('cupDeck').value === 'saved') {
    const raw = localStorage.getItem('nocturnals.deck.v1.' + domain);
    if (raw === null) throw Error('No saved deck for ' + domain + ' on this device. Save one in Deck Forge or choose the free starter.');
    return validateDeck(library, domain, JSON.parse(raw)).map(c => c.id);
  }
  return starter(library, domain).map(c => c.id);
}

function paintDeck() {
  if (!library.length) { $('cupDeckSummary').textContent = 'Card data unavailable.'; return; }
  try {
    const ids = deckIds();
    const cards = ids.map(id => library.find(c => c.id === id));
    $('cupDeckSummary').textContent = $('cupFaction').value + ' · ' + ids.length + ' cards · ' + deckWeight(cards) + ' slots';
  } catch (e) { $('cupDeckSummary').textContent = e.message; }
}

function renderList(rows) {
  const root = $('cupList');
  root.replaceChildren();
  if (!rows.length) { root.textContent = 'No cups are signing up right now.'; return; }
  for (const row of rows) {
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = tournamentLink(row.tournament);
    a.textContent = row.name + ' · ' + row.entrants + '/' + row.size + ' · ' + row.seatsLeft + ' seat' + (row.seatsLeft === 1 ? '' : 's') + ' left';
    p.append(a);
    root.append(p);
  }
}

function renderLobby(model) {
  $('cupLobby').hidden = false;
  $('cupTitle').textContent = model.name || 'Tournament';
  $('cupMeta').textContent = model.phase + ' · ' + model.entrants + '/' + model.size + (model.round ? ' · round ' + model.round : '') + (model.champion ? ' · champion #' + model.champion : '');
  const entered = !!myEntry();
  $('cupJoin').hidden = model.phase !== 'open' || entered;
  $('cupLeave').hidden = model.phase !== 'open' || !entered;
  $('cupJoinRow').hidden = model.phase !== 'open' && !entered;
  $('cupPlay').hidden = !model.you?.canPlay;
  $('cupVerify').hidden = model.phase !== 'finished';
  if (model.you) {
    $('cupYou').textContent = 'You are #' + model.you.number + (model.you.champion ? ' · champion' : model.you.out ? ' · eliminated' : model.you.canPlay ? ' · your match is ready' : model.phase === 'running' ? ' · waiting for the next pairing' : ' · signed up');
  } else $('cupYou').textContent = entered ? 'Signed up on this device.' : 'Watching the public bracket.';
  const players = $('cupPlayers');
  players.replaceChildren();
  const head = document.createElement('p');
  head.textContent = 'Entrants';
  players.append(head);
  for (const p of model.players) {
    const line = document.createElement('p');
    line.textContent = '#' + p.number + ' · ' + p.domain + (p.out ? ' · out' : '') + ' · commit ' + p.commitment.slice(0, 12) + '…' + (p.deck ? ' · deck revealed (' + p.deck.length + ' cards)' : '');
    players.append(line);
  }
  const rounds = $('cupRounds');
  rounds.replaceChildren();
  model.rounds.forEach((round, i) => {
    const title = document.createElement('p');
    title.textContent = 'Round ' + (i + 1);
    rounds.append(title);
    for (const m of round) {
      const line = document.createElement('p');
      line.textContent = '#' + m.players.join(' vs #') + (m.winner ? ' · winner #' + m.winner : m.started ? ' · in play' : ' · waiting');
      rounds.append(line);
    }
  });
}

async function refreshList() {
  renderList(listModel(await request('')));
}

async function refreshCup() {
  if (!cup) { $('cupLobby').hidden = true; return; }
  const raw = await request('/' + cup, undefined, myEntry() || undefined);
  view = raw;
  renderLobby(lobbyModel(raw));
}

async function tick() {
  if (busy) { timer = setTimeout(tick, wait); return; }
  let next = POLL;
  try {
    await refreshList();
    await refreshCup();
    wait = POLL;
    status(cup ? 'Watching cup ' + cup + '.' : 'Open a cup from the list, or host one.');
  } catch (e) {
    next = e.retry || Math.min(MAX_WAIT, Math.max(POLL, wait * 2));
    wait = next;
    status(e.message + ' · reconnecting');
  } finally { timer = setTimeout(tick, next); }
}

$('cupProfileCreate').onclick = async () => {
  if (profile) return;
  $('cupProfileCreate').disabled = true;
  try {
    const res = await fetch('./api/profile', {method: 'POST', headers: {'content-type': 'application/json'}, body: '{}', cache: 'no-store'});
    const data = await res.json();
    if (!res.ok) throw Error(data.error || 'Could not create a profile');
    profile = data;
    try { localStorage.setItem('nocturnals-profile', JSON.stringify(profile)); } catch {}
    $('cupProfileStats').textContent = 'Guest profile ready. You can enter a cup.';
    $('cupProfileCreate').hidden = true;
  } catch (e) { $('cupProfileStats').textContent = e.message; }
  finally { $('cupProfileCreate').disabled = false; }
};

$('cupCreateBtn').onclick = async () => {
  if (busy) return;
  busy = true;
  try {
    const made = await request('', {name: $('cupName').value, size: Number($('cupSize').value)});
    location.hash = 'cup=' + made.tournament;
  } catch (e) { status(e.message); }
  finally { busy = false; }
};

$('cupJoin').onclick = async () => {
  if (busy || !cup) return;
  if (!profile?.token) { status('Create a free guest profile to enter a tournament.'); return; }
  busy = true;
  try {
    const joined = await request('/' + cup + '/join', {domain: $('cupFaction').value, deck: deckIds(), profileToken: profile.token});
    saveEntry(cup, joined.entry);
    $('cupCommit').textContent = 'Deck locked. Commitment ' + joined.commitment;
    await refreshCup();
  } catch (e) { status(e.message); }
  finally { busy = false; }
};

$('cupLeave').onclick = async () => {
  if (busy || !cup || !myEntry()) return;
  busy = true;
  try {
    await request('/' + cup + '/leave', {}, myEntry());
    saveEntry(cup, null);
    await refreshCup();
  } catch (e) { status(e.message); }
  finally { busy = false; }
};

$('cupPlay').onclick = async () => {
  if (!cup || !myEntry()) return;
  try {
    const raw = await request('/' + cup, undefined, myEntry());
    const match = raw.you?.match;
    if (!match?.room || !match?.token) throw Error('Your match is not ready yet.');
    sessionStorage.setItem('nocturnals-room', JSON.stringify({room: match.room, seat: match.seat, token: match.token}));
    sessionStorage.setItem('nocturnals-tournament', cup);
    location.href = 'online.html';
  } catch (e) { status(e.message); }
};

$('cupShare').onclick = async () => {
  if (!cup) return;
  const url = new URL(tournamentLink(cup), location.href).href;
  try { await navigator.clipboard.writeText(url); status('Cup link copied. Anyone with it can watch the public bracket.'); }
  catch { status('Share this cup link manually: ' + url); }
};

$('cupVerify').onclick = async () => {
  if (!view || view.phase !== 'finished') return;
  try {
    const bad = [];
    for (const p of view.players) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(commitmentPayload(p.domain, p.deck, p.salt)));
      const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
      if (hex !== p.commitment) bad.push('#' + p.number);
    }
    $('cupCommit').textContent = bad.length ? 'Commitment mismatch: ' + bad.join(', ') : 'Every revealed deck matches its commitment.';
  } catch (e) { $('cupCommit').textContent = e.message; }
};

$('cupFaction').onchange = $('cupDeck').onchange = paintDeck;
window.addEventListener('hashchange', () => { cup = parseTournamentHash(location.hash); view = null; });

try { profile = JSON.parse(localStorage.getItem('nocturnals-profile')); } catch { profile = null; }
if (profile?.token) {
  $('cupProfileStats').textContent = 'Guest profile ready. You can enter a cup.';
  $('cupProfileCreate').hidden = true;
}

Promise.all(['first-night', 'awakening', 'witching-hour', 'long-procession', 'lantern-fair', 'before-dawn'].map(async set => {
  const result = await fetch('./data/' + set + '.json');
  if (!result.ok) throw Error('Card data unavailable');
  return (await result.json()).cards;
})).then(sets => { library = sets.flat(); }).catch(() => {}).finally(() => { paintDeck(); tick(); });
