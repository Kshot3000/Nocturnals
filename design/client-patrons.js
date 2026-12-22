import {freeStarters,gods} from '../engine.js';

const arenaNames = {
  Gravebloom:'Garden That Keeps', Bloodmoon:'Crimson Hunting Grounds',
  Umbral:'Veiled Observatory', Abyssal:'Drowned Cathedral',
  Stormhowl:'Howling Spires', Ironcrypt:'Bound Foundry',
};

// The existing select remains the value consumed by the duel engine. The
// picker only presents its choices, previews their art and hands off focus.
export function installPatronPicker() {
  const root = document.querySelector('[data-patron-picker]');
  const select = document.getElementById('domain');
  const prepare = document.getElementById('newBtn');
  const opening = document.getElementById('startBtn');
  const stage = root.querySelector('[data-patron-preview]');
  const choices = root.querySelector('[data-patron-choices]');
  const fields = Object.fromEntries([...stage.querySelectorAll('[data-patron-field]')]
    .map(el => [el.dataset.patronField, el]));
  const radios = new Map();

  for (const option of select.options) {
    const domain = option.value;
    const god = gods[domain];
    if (!god) continue;
    const item = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'client-patron';
    radio.value = domain;
    radio.disabled = option.disabled;
    const face = document.createElement('span');
    face.className = 'patron-chip';
    face.dataset.portrait = domain.toLowerCase();
    const icon = document.createElement('span');
    icon.className = 'patron-avatar';
    icon.setAttribute('aria-hidden','true');
    const name = document.createElement('span');
    name.textContent = domain;
    const mark = document.createElement('span');
    mark.className = 'patron-selected';
    mark.textContent = '✓';
    mark.setAttribute('aria-hidden','true');
    face.append(icon,name,mark);
    item.append(radio,face);
    choices.append(item);
    radios.set(domain,radio);
  }

  function refresh() {
    const domain = select.value;
    const god = gods[domain], radio = radios.get(domain);
    if (!god || !radio) return;
    radio.checked = true;
    const key = domain.toLowerCase();
    if (stage.dataset.domain === key) return;
    stage.dataset.domain = stage.dataset.portrait = key;
    fields.name.textContent = god.name;
    fields.title.textContent = god.title;
    fields.power.textContent = god.power;
    fields.description.textContent = god.description;
    fields.arena.textContent = arenaNames[domain];
    const starter = freeStarters.find(deck => deck.domain === domain);
    fields.starter.textContent = starter?.name ?? '';
    fields.style.textContent = starter?.style ?? '';
  }

  choices.addEventListener('change', event => {
    if (event.target.name !== 'client-patron' || !event.target.checked) return;
    select.value = event.target.value;
    select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  select.addEventListener('change',refresh);
  prepare.textContent = 'Prepare duel';
  prepare.addEventListener('click', () => {
    // The existing client owns the action. Wait for its opening hand to render.
    setTimeout(() => {
      if (opening.hidden || !document.getElementById('battle').hasAttribute('data-client-current')) return;
      opening.focus({preventScroll:true});
      opening.scrollIntoView({block:'center',behavior:'instant'});
    },0);
  });
  refresh();
  if (radios.size) {
    select.closest('label').hidden = true;
    const battle = root.closest('#battle');
    battle.querySelector(':scope > .kicker').textContent = 'Duel setup';
    battle.querySelector(':scope > h2').textContent = 'Choose your Nightcaller';
    root.hidden = false;
  }
  return refresh;
}
