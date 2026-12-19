import {chapters} from '../campaign.js';

const positions = [[16.4,69.4],[27.2,39.4],[42.9,68],[56.2,33],[71.8,65.5],[84.9,27.8]];
const ordinals = ['I','II','III','IV','V','VI'];

function installAtlas() {
  const atlas = document.getElementById('chapterAtlas');
  const menu = document.getElementById('storyChapter');
  const scene = document.querySelector('#campaign .story-panel');
  if (!atlas || !menu || !scene) return;
  const map = atlas.querySelector('[data-atlas-pins]');
  const feedback = atlas.querySelector('[data-atlas-feedback]');
  const tally = atlas.querySelector('[data-atlas-tally]');
  const progress = atlas.querySelector('[data-atlas-progress]');
  const pins = chapters.map((chapter,index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'atlas-pin';
    btn.style.left = positions[index][0]+'%';
    btn.style.top = positions[index][1]+'%';
    const rune = document.createElement('span');
    rune.textContent = ordinals[index];
    rune.setAttribute('aria-hidden','true');
    const state = document.createElement('span');
    state.className = 'atlas-mark';
    state.setAttribute('aria-hidden','true');
    btn.append(rune,state);
    btn.addEventListener('click', () => {
      const option = menu.options[index];
      if (!option || option.disabled) return;
      menu.value = String(index);
      menu.dispatchEvent(new Event('change',{bubbles:true}));
    });
    map.append(btn);
    return {btn,state,chapter};
  });

  function paint() {
    if (menu.options.length !== chapters.length) return;
    let cleared = 0;
    pins.forEach(({btn,state,chapter},index) => {
      const option = menu.options[index];
      const locked = option.disabled;
      // Read the same status that the existing chapter control exposes.
      const done = option.textContent.endsWith(' · Cleared');
      if (done) cleared++;
      btn.disabled = locked;
      btn.dataset.state = locked?'locked':done?'cleared':'ready';
      btn.setAttribute('aria-pressed',String(option.selected));
      btn.setAttribute('aria-label','Chapter '+(index+1)+': '+chapter.title+' · '+(locked?'Locked':done?'Cleared':'Available'));
      state.textContent = locked?'⊘':done?'✓':'';
    });
    const index = menu.selectedIndex;
    const chapter = chapters[index];
    if (!chapter) return;
    scene.dataset.chapterRealm = chapter.domain.toLowerCase();
    progress.value = cleared;
    tally.textContent = cleared+' / '+chapters.length+' chapters cleared';
    feedback.textContent = 'Chapter '+ordinals[index]+' · '+chapter.title;
    if (atlas.hidden) {
      menu.closest('label').hidden = true;
      atlas.hidden = false;
    }
  }

  atlas.querySelector('[data-atlas-jump]').addEventListener('click', () => {
    const title = document.getElementById('storyTitle');
    title.tabIndex = -1;
    title.focus({preventScroll:true});
    title.scrollIntoView({block:'center',behavior:'instant'});
  });
  menu.addEventListener('change',paint);
  new MutationObserver(paint).observe(menu,{childList:true});
  paint();
}

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./client-story-atlas.css',import.meta.url).href;
css.addEventListener('load',installAtlas,{once:true});
document.head.append(css);
