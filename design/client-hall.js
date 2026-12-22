import {installPatronPicker} from './client-patrons.js';

// The existing wrappers serve the shared game from these two local origins.
// This layer only changes which existing screen is visible and how it is framed.
const sections = Object.freeze({
  'client-home': 'client-home',
  starters: 'starters',
  battle: 'battle',
  trainingStart: 'battle',
  campaign: 'campaign',
  deckbuilder: 'deckbuilder',
  collection: 'collection',
});

const nav = document.getElementById('client-nav');
const views = [...document.querySelectorAll('body > section')];
const currentId = () => location.hash.slice(1);
const refreshPatron = installPatronPicker();

function showView(moveFocus) {
  const requested = currentId();
  const screen = Object.hasOwn(sections, requested) ? sections[requested] : 'client-home';
  if (screen === 'battle') refreshPatron();
  for (const view of views) view.toggleAttribute('data-client-current', view.id === screen);
  for (const link of nav.querySelectorAll('a')) {
    const active = sections[link.hash.slice(1)] === screen;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (!moveFocus) return;
  const view = document.getElementById(screen);
  const target = requested === 'trainingStart' ? document.getElementById(requested) :
    view.querySelector('h1,h2');
  if (target && !target.matches('button,[href]')) target.tabIndex = -1;
  target?.focus({preventScroll:true});
  if (requested === 'trainingStart') target?.scrollIntoView({block:'center',behavior:'instant'});
  else window.scrollTo({top:0,behavior:'instant'});
}

// Story and a validated Forge deck already focus the battle on success.
// Temporarily expose that screen for those handlers, then follow their focus
// instead of reimplementing how either action creates a duel.
document.addEventListener('click', event => {
  if (!event.target.closest('#storyStart,#deckApply')) return;
  const battle = document.getElementById('battle');
  battle.setAttribute('data-client-current', '');
  setTimeout(() => {
    if (battle.contains(document.activeElement)) {
      history.pushState(null, '', '#battle');
      showView(false);
      document.activeElement.scrollIntoView({block:'center',behavior:'instant'});
    } else {
      showView(false);
    }
  }, 0);
}, {capture:true});

showView(false);
nav.hidden = false;
document.getElementById('client-home').hidden = false;
document.body.classList.add('game-client');
window.addEventListener('hashchange', () => showView(true));
