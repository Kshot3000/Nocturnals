// Game feel: turns the engine's public event stream (s.events) into
// animation, floating numbers, banners and sound. planFeel is pure and
// tested in Node; createFeel touches the DOM and is browser-only.
//
// Board elements opt in with data attributes the clients set when they
// render: units carry data-seat and data-unit (the unit's serial id), and
// each Nightcaller carries data-hero (its seat) with an optional portrait
// anchor. Clients call capture()
// before an action, render the new state, then play() the new events, so a
// monster that died can still be drawn as a fading ghost where it stood.

const WAIT = {lunge: 420, number: 90, toast: 650, rise: 260, evolve: 420, dissolve: 240, banner: 750, result: 1400};

export function planFeel(events, {you = null, names = [], reduced = false} = {}) {
  const who = seat => names[seat] ?? 'Nightcaller ' + (seat + 1);
  const steps = [];
  const add = (kind, extra) => steps.push({kind, ...extra, wait: reduced ? (kind === 'banner' ? 500 : 0) : (extra.wait ?? WAIT[kind])});
  let ascension;
  for (const e of events) {
    switch (e.type) {
      case 'attack': add('lunge', {seat: e.seat, unit: e.unit, target: e.target, targetSeat: e.targetSeat}); break;
      case 'damage': case 'heal':
        add('number', {seat: e.seat, unit: e.unit, hero: e.unit === null ? e.seat : null,
          tone: e.type === 'damage' ? 'hurt' : 'heal', text: (e.type === 'damage' ? '−' : '+') + e.amount});
        break;
      case 'play': {
        ascension = e.kind === 'ascend' ? {seat: e.seat, card: e.card.id} : null;
        const verb = {rite: 'casts', nightmare: 'unleashes', relic: 'equips'}[e.kind];
        if (verb) add('toast', {seat: e.seat, text: who(e.seat) + ' ' + verb + ' ' + e.card.name, tone: e.kind});
        break;
      }
      case 'power': add('toast', {seat: e.seat, text: who(e.seat) + ' invokes ' + e.name, tone: 'power', invocation: true}); break;
      case 'offer': add('toast', {seat: e.seat, text: who(e.seat) + ' makes an Eclipse offering', tone: 'power'}); break;
      case 'summon': add('rise', {seat: e.seat, unit: e.unit}); break;
      // The engine also emits evolve when a Mirror Twin changes or sheds its
      // copy. Only a matching public Ascend play gets the ascension treatment.
      case 'evolve': {
        const ascends = ascension?.seat === e.seat && ascension.card === e.card;
        if (ascends) ascension = null;
        add('evolve', {seat: e.seat, unit: e.unit, card: e.card, ascends});
        break;
      }
      case 'endTurn': ascension = null; break;
      case 'death': case 'leave': add('dissolve', {seat: e.seat, unit: e.unit, leave: e.type === 'leave'}); break;
      case 'turn':
        add('banner', {seat: e.seat, tone: 'turn',
          text: you === null ? who(e.seat) + '’s turn' : e.seat === you ? 'Your turn' : 'Opponent’s turn'});
        break;
      case 'result':
        add('banner', {tone: 'result', wait: WAIT.result,
          text: e.winner === 'draw' ? 'Both Nightcallers fall' : you === null ? who(e.winner) + ' claims the Long Night' : e.winner === you ? 'Victory' : 'Defeat'});
        break;
    }
  }
  return steps;
}

// Keep feedback visible long enough to read without moving or resizing text.
const stillCue = [{opacity: 1, offset: 0}, {opacity: 1, offset: .8}, {opacity: 0}];

const STYLE = `
.feel-shrine-health{position:absolute;inset:3% 3% 6%;border-radius:50%;pointer-events:none;border:2px dashed #ffc2ca;box-shadow:0 0 8px #ff4d6c,inset 0 0 5px #ff4d6c;opacity:0}
.feel-shrine-health[data-tone=heal]{border:2px solid #d5ffe6;box-shadow:0 0 8px #55e9a2,inset 0 0 5px #55e9a2}
.feel-ghost{position:fixed;margin:0;pointer-events:none;z-index:40;box-sizing:border-box}
.feel-number{position:fixed;z-index:70;pointer-events:none;transform:translate(-50%,-50%);font:700 2rem/1 Cinzel,Georgia,serif;color:#ff4d5e;text-shadow:0 0 6px #000,0 2px 10px #000}
.feel-number.heal{color:#7dffb0}
.feel-toast{position:fixed;left:50%;top:34%;z-index:65;pointer-events:none;transform:translate(-50%,-50%);padding:.7rem 1.4rem;border:1px solid rgba(214,180,110,.6);border-radius:10px;background:rgba(14,10,22,.9);color:#f2e6cf;font:600 1.15rem/1.3 Cinzel,Georgia,serif;box-shadow:0 8px 30px rgba(0,0,0,.6);box-sizing:border-box;width:max-content;max-width:calc(100% - 2rem);text-align:center;overflow-wrap:anywhere}
.feel-toast.nightmare{border-color:#c43a4c;color:#ffd5da}
.feel-banner.result{position:fixed;inset:0;z-index:80;pointer-events:none;display:grid;place-items:center;box-sizing:border-box;padding:1rem;text-align:center;overflow-wrap:anywhere;font:700 clamp(2rem,9vw,6rem)/1.15 Cinzel,Georgia,serif;letter-spacing:.08em;color:#f6e7c8;text-shadow:0 0 18px rgba(150,110,255,.8),0 4px 16px #000;background:radial-gradient(ellipse at center,rgba(10,6,20,.55),transparent 65%)}
/* Short, viewport-anchored marks. Never hit-test, dim the playfield, or
   layer above its damage numbers. Shapes and edges, not color alone. */
.feel-action-mark{position:fixed;z-index:39;pointer-events:none;display:block;aspect-ratio:1;width:var(--mark-size);left:var(--mark-x);top:var(--mark-y);transform:translate(-50%,-50%);border-radius:50%;opacity:0;contain:layout style}
.feel-action-mark::before,.feel-action-mark::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit}
.feel-action-mark[data-mark=strike]{border:1px solid #f5a281;box-shadow:0 0 11px #db5f4e88,inset 0 0 7px #cf4f4e59}
.feel-action-mark[data-mark=strike]::before{inset:13%;border:1px dashed #ffd1a39e}
.feel-action-mark[data-mark=strike]::after{inset:17%;border-radius:0;transform:rotate(var(--mark-angle));background:linear-gradient(90deg,#f48c6000,#ffd7adcc,#fff2c9,#ec6b5000);clip-path:polygon(0 52%,46% 47%,100% 29%,65% 53%,100% 50%,45% 58%,9% 70%,36% 54%)}
.feel-action-mark[data-mark=summon]{border:1px dashed #bbddc7;box-shadow:0 0 10px #96bd9d59,inset 0 0 6px #e3e9af55}
.feel-action-mark[data-mark=summon]::before{inset:-4px;border-block:2px solid #e5d5a4}
.feel-action-mark[data-mark=ascend]{border:2px solid #fee0a0;box-shadow:0 0 16px #ecaa568f,inset 0 0 8px #d7ad7760}
.feel-action-mark[data-mark=ascend]::before{inset:-6px;border:1px dashed #ffedbf;transform:rotate(45deg);border-radius:4px}
.feel-action-mark[data-mark=ascend]::after{inset:9%;border-block:2px solid #ffe8a6}
.feel-lifted{position:relative;z-index:30}
.nc-unit>.feel-ascend-old{z-index:1;pointer-events:none}
.feel-ascend-seal{position:absolute;z-index:2;pointer-events:none;left:50%;top:calc(100% + 2px);transform:translateX(-50%);padding:.25em .45em;border:1px solid #d6ad67;border-radius:4px;background:#170f21;color:#ffedc7;font:700 clamp(8px,10cqw,12px)/1.15 Georgia,serif;white-space:nowrap;letter-spacing:.06em}
`;

/* Small original percussion and resonant-metal instruments. Generate a
   bounded mono sample only on first use; no asset downloads, device input,
   or game RNG. Frequency and peak roles differ deliberately by action. */
export const CUE_RATE = 32000;
// These authored mixes are bundled/pre-cached on the same origin. The
// procedural score remains available if a browser cannot decode Vorbis.
const FOLEY = new Set(['lunge','impact','rise','dissolve','heal','ascend']);

const SCORE = {
  // layer: [start, length, peak, low Hz, high Hz, texture]
  lunge: [[0,.177,.23,310,1300,'air'],[.019,.145,.12,430,950,'air']],
  impact: [[0,.12,.38,1400,235,'grit'],[0,.23,.52,220,67,'body'],[.006,.23,.19,297,184,'metal'],[.032,.12,.10,960,370,'grit']],
  rise: [[0,.22,.24,115,590,'air'],[.13,.18,.35,187,98,'body'],[.13,.32,.16,385,385,'metal']],
  dissolve: [[0,.31,.19,790,160,'grit'],[.07,.30,.17,158,55,'body'],[.13,.23,.11,420,160,'air']],
  toast: [[0,.34,.23,247,196,'metal'],[.055,.28,.13,400,710,'air']],
  evolve: [[0,.22,.22,220,296,'metal'],[.10,.33,.25,331,331,'metal']],
  ascend: [[0,.32,.23,210,1160,'air'],[.16,.35,.23,220,220,'metal'],[.26,.46,.33,330,330,'metal'],
           [.28,.30,.38,205,82,'body'],[.31,.52,.22,494,494,'metal'],[.42,.41,.13,660,660,'metal']],
  heal: [[0,.25,.19,328,392,'air'],[.055,.33,.16,432,432,'metal'],[.14,.31,.11,648,648,'metal']],
  turn: [[0,.24,.17,236,150,'body'],[.026,.30,.14,394,394,'metal']],
  victory: [[0,.49,.23,196,196,'metal'],[.145,.55,.18,294,294,'metal'],
            [.29,.62,.21,440,440,'metal'],[.29,.70,.24,175,93,'body']],
  defeat: [[0,.53,.21,179,160,'metal'],[.17,.65,.22,117,96,'metal'],[.20,.60,.24,155,68,'body']]
};
export function renderCombatCue(name) {
  const score = Object.hasOwn(SCORE, name) ? SCORE[name] : null;
  if (!score) return null;
  const buffer = new Float32Array(Math.ceil(Math.max(...score.map(([s,d])=>s+d))*CUE_RATE));
  let salt = 1417;
  const random = () => ((salt = (Math.imul(salt,1664525)+1013904223)>>>0)/4294967296)*2-1;
  for (const [start,length,amp,from,to,kind] of score) {
    const offset=Math.round(start*CUE_RATE), count=Math.min(buffer.length-offset,Math.round(length*CUE_RATE));
    let phase=0, slow=0, fast=0;
    for (let i=0; i<count; i++) {
      const t=i/count, hz=from*(to/from)**t;
      phase+=2*Math.PI*hz/CUE_RATE;
      const swelling=kind==='air';
      const attack=Math.min(1,t*(swelling?3.8:120));
      const tail=(1-t)**(swelling?1.6:2.65), env=attack*tail;
      let sample;
      if (kind==='air'||kind==='grit') {
        const n=random();
        fast+=(1-Math.exp(-2*Math.PI*Math.min(7500,hz*(swelling?2.25:3.8))/CUE_RATE))*(n-fast);
        slow+=(1-Math.exp(-2*Math.PI*(hz*.42)/CUE_RATE))*(fast-slow);
        sample=(fast-slow)*(swelling?2.8:1.65);
      } else if (kind==='body') {
        sample=.71*Math.sin(phase)+.24*Math.sin(phase*1.93)*tail+.05*Math.sin(phase*3.46)*(1-t);
      } else {
        sample=.54*Math.sin(phase)+.23*Math.sin(phase*1.489)*tail+
          .15*Math.sin(phase*2.318)*tail*tail+.08*Math.sin(phase*3.579)*tail**3;
      }
      buffer[offset+i]+=env*amp*sample;
    }
  }
  // Soft limiting maintains some headroom before multiple cues overlap.
  for (let i=0;i<buffer.length;i++) buffer[i]=.65*Math.tanh(buffer[i]*1.5);
  return buffer;
}

export function createFeel({root = globalThis.document, storage = null} = {}) {
  const doc = root?.ownerDocument ?? root;
  const win = doc?.defaultView ?? globalThis;
  let audio = null, bus = null, pending = 0;
  const samples = new Map(), encoded = new Map(), decoded = new Map();
  let soundOn = true;
  try { soundOn = (storage ?? win.localStorage)?.getItem('nocturnals-sound') !== 'off'; } catch { /* default on */ }
  function preloadFoley() {
    if (!win.fetch) return;
    for (const name of FOLEY) if (!encoded.has(name)) {
      const url = new URL('./design/audio/combat/' + name + '.ogg',import.meta.url);
      encoded.set(name,win.fetch(url).then(r=>r.ok ? r.arrayBuffer() : null).catch(()=>null));
    }
  }
  if (soundOn) preloadFoley();
  if (doc && !doc.getElementById('feel-style')) {
    const style = doc.createElement('style');
    style.id = 'feel-style';
    style.textContent = STYLE;
    doc.head.append(style);
  }
  const reduced = () => !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const unitEl = (seat, unit) => root.querySelector('[data-seat="' + seat + '"][data-unit="' + unit + '"]');
  const portraitOf = el => el?.querySelector('[data-feel-portrait]') ?? el;
  const heroEl = seat => portraitOf(root.querySelector('[data-hero="' + seat + '"]'));
  const stageGod = seat => root.querySelector('[data-stage-god="' + seat + '"]');
  const center = r => ({x: r.left + r.width / 2, y: r.top + r.height / 2});

  function sound(name) {
    if (!soundOn || !Object.hasOwn(SCORE,name)) return;
    try {
      audio ??= new (win.AudioContext || win.webkitAudioContext)();
      if (!bus) {
        bus=audio.createGain();
        bus.gain.value=.84;
        bus.connect(audio.destination);
      }
      const serial=++pending;
      const started=win.performance?.now?.() ?? Date.now();
      const playClip = (clip) => {
        if (!soundOn || audio.state!=='running') return;
        const source=audio.createBufferSource();
        source.buffer=clip;
        source.connect(bus);
        source.onended=()=>source.disconnect();
        source.start();
      };
      const fallback = () => {
        if (!samples.has(name)) {
          const wave=renderCombatCue(name);
          const clip=audio.createBuffer(1,wave.length,CUE_RATE);
          clip.getChannelData(0).set(wave);
          samples.set(name,clip);
        }
        playClip(samples.get(name));
      };
      const fire = () => {
        if (!soundOn || audio.state!=='running') return;
        if (!encoded.has(name)) { fallback(); return; }
        if (!decoded.has(name)) {
          decoded.set(name,encoded.get(name).then(bytes=>bytes ? audio.decodeAudioData(bytes.slice(0)) : null).catch(()=>null));
        }
        decoded.get(name).then(clip=>{
          const elapsed=(win.performance?.now?.() ?? Date.now())-started;
          // Never play catch-up Foley after a blocked or very late load.
          if (!soundOn || elapsed>220) return;
          if (clip) playClip(clip); else fallback();
        }).catch(()=>{});
      };
      if (audio.state==='suspended') audio.resume().then(()=>{if (serial===pending) fire();}).catch(()=>{});
      else fire();
    } catch { /* Audio is optional. */ }
  }

  // Remember where every unit and Nightcaller is, and what it looks like.
  function capture() {
    const units = new Map(), heroes = new Map();
    for (const el of root.querySelectorAll('[data-unit]')) units.set(el.dataset.seat + ':' + el.dataset.unit, {rect: el.getBoundingClientRect(), node: el.cloneNode(true)});
    for (const el of root.querySelectorAll('[data-hero]')) heroes.set(el.dataset.hero, portraitOf(el).getBoundingClientRect());
    return {units, heroes};
  }

  async function play(events, before = capture(), options = {}) {
    if (!events?.length || !doc) return;
    const motion = !reduced();
    const ghosts = new Map(), temp = [];
    const ghost = (seat, unit) => {
      const key = seat + ':' + unit;
      if (ghosts.has(key)) return ghosts.get(key);
      const old = before.units.get(key);
      if (!old) return null;
      const g = old.node.cloneNode(true);
      g.classList.add('feel-ghost');
      g.removeAttribute('data-unit');
      g.disabled = true;
      Object.assign(g.style, {left: old.rect.left + 'px', top: old.rect.top + 'px', width: old.rect.width + 'px', height: old.rect.height + 'px'});
      doc.body.append(g);
      ghosts.set(key, g);
      return g;
    };
    const find = (seat, unit) => unitEl(seat, unit) ?? ghost(seat, unit);
    const rectOf = (seat, unit, hero) => {
      if (hero !== null && hero !== undefined) return heroEl(hero)?.getBoundingClientRect() ?? before.heroes.get(String(hero));
      return unitEl(seat, unit)?.getBoundingClientRect() ?? before.units.get(seat + ':' + unit)?.rect;
    };
    const overlay = (cls, text, life, keyframes, at) => {
      const el = doc.createElement('div');
      el.className = cls;
      el.textContent = text;
      if (at) Object.assign(el.style, {left: at.x + 'px', top: at.y + 'px'});
      doc.body.append(el);
      temp.push(el);
      const anim = el.animate?.(keyframes, {duration: life, easing: 'ease-out', fill: 'forwards'});
      const gone = () => el.remove();
      if (anim) anim.onfinish = gone; else setTimeout(gone, life);
    };
    // A hit or heal also reaches the shrine, without altering the portrait,
    // card lanes, or the HUD anchor used for the numeric change.
    const shrineHealth = (seat, tone) => {
      const stage = stageGod(seat);
      if (!stage) return;
      stage.querySelector('.feel-shrine-health')?.remove();
      const cue = doc.createElement('span');
      cue.className = 'feel-shrine-health';
      cue.dataset.tone = tone;
      stage.insertBefore(cue, stage.querySelector('.stage-god-name'));
      const frames = motion
        ? [{opacity: .95, transform: tone === 'hurt' ? 'scale(1.04)' : 'scale(.92)'},
           {opacity: .82, transform: 'scale(1)', offset: .34}, {opacity: 0, transform: 'scale(1.04)'}]
        : stillCue;
      const duration = motion ? 540 : 500;
      const effect = cue.animate?.(frames, {duration, easing: 'ease-out'});
      if (effect) effect.onfinish = effect.oncancel = () => cue.remove();
      else { cue.style.opacity = '.8'; setTimeout(() => cue.remove(), duration); }
    };
    const actionMark = (kind, target, from = null) => {
      const r = target?.getBoundingClientRect();
      if (!r?.width || !r.height || r.right<0 || r.left>win.innerWidth ||
          r.bottom<0 || r.top>win.innerHeight) return;
      const {x,y}=center(r), mark=doc.createElement('span');
      mark.className='feel-action-mark';
      mark.dataset.mark=kind;
      mark.setAttribute('aria-hidden','true');
      const size=Math.max(26,Math.min(76,r.width*(kind==='ascend' ? .95 : .85),r.height));
      for (const [key,value] of Object.entries({
        size:size+'px',x:x+'px',y:y+'px',
        angle:(from?Math.atan2(y-from.y,x-from.x):-.5)+'rad'
      })) mark.style.setProperty('--mark-'+key,value);
      doc.body.append(mark);
      const duration=kind==='ascend'?580:kind==='summon'?330:270;
      const frames=motion?[
        {opacity:.12,transform:'translate(-50%,-50%) scale(.72)'},
        {opacity:.95,transform:'translate(-50%,-50%) scale(1)',offset:.22},
        {opacity:0,transform:'translate(-50%,-50%) scale(1.3)'}
      ]:stillCue;
      const flare=mark.animate?.(frames,{duration,easing:'ease-out'});
      if(flare) flare.onfinish=flare.oncancel=()=>mark.remove();
      else {mark.style.opacity='.75';setTimeout(()=>mark.remove(),duration);}
    };
    const shake = el => motion && el?.animate?.([
      {transform: 'translateX(0)', filter: 'brightness(1)'}, {transform: 'translateX(-7px)', filter: 'brightness(1.9)'},
      {transform: 'translateX(6px)'}, {transform: 'translateX(-3px)'}, {transform: 'translateX(0)', filter: 'brightness(1)'}], {duration: 280});

    for (const step of planFeel(events, {...options, reduced: !motion})) {
      switch (step.kind) {
        case 'lunge': {
          const a = find(step.seat, step.unit);
          const target = step.target === null ? heroEl(step.targetSeat) : find(step.targetSeat, step.target);
          sound('lunge');
          if (a && target && motion) {
            const from = center(a.getBoundingClientRect()), to = center(target.getBoundingClientRect());
            const dx = (to.x - from.x) * .72, dy = (to.y - from.y) * .72;
            a.classList.add('feel-lifted');
            const anim = a.animate([{transform: 'none'}, {transform: `translate(${dx}px,${dy}px) scale(1.08)`, offset: .45}, {transform: 'none'}],
              {duration: WAIT.lunge, easing: 'cubic-bezier(.35,0,.25,1)'});
            anim.onfinish = () => a.classList.remove('feel-lifted');
            setTimeout(() => {
              sound('impact');
              actionMark('strike',target,from);
              if (step.target !== null) shake(target);
            }, WAIT.lunge * .45);
          } else {
            sound('impact');
            actionMark('strike',target,a ? center(a.getBoundingClientRect()) : null);
          }
          break;
        }
        case 'number': {
          const r = rectOf(step.seat, step.unit, step.hero);
          if (!r) break;
          const c = center(r);
          overlay('feel-number ' + step.tone, step.text, 1100,
            motion ? [{opacity: 0, transform: 'translate(-50%,-30%) scale(.6)'}, {opacity: 1, transform: 'translate(-50%,-60%) scale(1.15)', offset: .18},
             {opacity: 1, transform: 'translate(-50%,-90%) scale(1)', offset: .7}, {opacity: 0, transform: 'translate(-50%,-140%) scale(1)'}] : [{opacity: 1, offset: 0}, {opacity: 1, offset: .72}, {opacity: 0}], c);
          if (step.hero !== null) {
            shrineHealth(step.hero, step.tone);
            if (step.tone === 'hurt') shake(heroEl(step.hero));
          }
          if (step.tone === 'heal') sound('heal');
          break;
        }
        case 'toast':
          sound('toast');
          if (step.invocation) {
            const flare = stageGod(step.seat)?.querySelector('.stage-god-cast');
            flare?.animate?.(motion
              ? [{opacity: .05, transform: 'scale(.7)'}, {opacity: .87, transform: 'scale(1.04)', offset: .35}, {opacity: 0, transform: 'scale(1.32)'}]
              : [{opacity: .58, offset: 0}, {opacity: .58, offset: .63}, {opacity: 0}],
              {duration: motion ? 800 : 450, easing: 'ease-out'});
          }
          overlay('feel-toast ' + (step.tone || ''), step.text, 1300,
            motion ? [{opacity: 0, transform: 'translate(-50%,-30%) scale(.92)'}, {opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: .15},
             {opacity: 1, offset: .8}, {opacity: 0, transform: 'translate(-50%,-62%)'}] : stillCue);
          break;
        case 'rise': {
          const el = unitEl(step.seat, step.unit);
          sound('rise');
          actionMark('summon',el);
          if (el && motion) el.animate([{opacity: 0, transform: 'translateY(-34px) scale(1.18)'}, {opacity: 1, transform: 'translateY(4px) scale(.98)', offset: .75}, {opacity: 1, transform: 'none'}],
            {duration: 360, easing: 'ease-out'});
          break;
        }
        case 'evolve': {
          const face = unitEl(step.seat, step.unit)?.querySelector('.nc-unit');
          // A batch of online events may describe a form that is no longer on
          // screen. Never badge the wrong form, nor draw anything after death.
          if (!face || face.dataset.card !== step.card || !face.animate) break;
          sound(step.ascends ? 'ascend' : 'evolve');
          if (!step.ascends) {
            face.animate([{outline: '1px solid #c39ee8'}, {outline: '1px solid transparent'}], {duration: 400});
            break;
          }
          actionMark('ascend',face);
          const previous = before.units.get(step.seat + ':' + step.unit)?.node.querySelector('.nc-unit');
          const previousArt = previous?.querySelector('.nc-art');
          if (motion && previousArt && previous.dataset.card !== step.card) {
            // Swap the artwork in place; the new title, form and live gems
            // never move or go behind an overlay.
            const oldArt = previousArt.cloneNode(true);
            oldArt.classList.add('feel-ascend-old');
            face.append(oldArt);
            const sweep = oldArt.animate([
              {clipPath: 'inset(0 0 0 0)'},
              {clipPath: 'inset(0 0 0 0)', offset: .18},
              {clipPath: 'inset(100% 0 0 0)'}
            ], {duration: 480, easing: 'ease-in-out', fill: 'forwards'});
            sweep.onfinish = sweep.oncancel = () => oldArt.remove();
          }
          const seal = doc.createElement('span');
          seal.className = 'feel-ascend-seal';
          seal.textContent = 'Ascended';
          face.append(seal);
          const glow = '2px solid #e5bc74';
          face.animate([{outline: glow}, {outline: glow, offset: .62}, {outline: '2px solid transparent'}],
            {duration: 820, easing: 'ease-out'});
          const linger = seal.animate([{opacity: 1}, {opacity: 1, offset: .64}, {opacity: 0}],
            {duration: 820, fill: 'forwards'});
          linger.onfinish = linger.oncancel = () => seal.remove();
          break;
        }
        case 'dissolve': {
          const g = ghost(step.seat, step.unit);
          sound(step.leave ? 'toast' : 'dissolve');
          if (g) {
            const anim = g.animate?.(step.leave
              ? [{opacity: 1, transform: 'none'}, {opacity: 0, transform: motion ? 'translateY(-40px) scale(.9)' : 'none'}]
              : [{opacity: 1, filter: 'grayscale(0) blur(0)', transform: 'none'},
                 {opacity: 0, filter: 'grayscale(1) blur(3px)', transform: motion ? 'translateY(12px) scale(.82) rotate(-4deg)' : 'none'}],
              {duration: motion ? 700 : 250, easing: 'ease-in', fill: 'forwards'});
            if (anim) anim.onfinish = () => g.remove(); else g.remove();
            ghosts.set(step.seat + ':' + step.unit, null);
          }
          break;
        }
        case 'banner': {
          if (step.tone === 'turn') {
            sound('turn');
            const ribbon = root.querySelector('.turn-ribbon');
            if (motion && ribbon?.textContent === step.text) ribbon.animate?.([
              {boxShadow:'0 0 0 1px #fff3c9, 0 0 15px #e8bc72b8'},
              {boxShadow:'0 0 0 0 transparent, 0 0 0 transparent'}
            ],{duration:650,easing:'ease-out'});
          } else {
            sound(step.text === 'Defeat' ? 'defeat' : 'victory');
            overlay('feel-banner result', step.text, 2600,
              motion ? [{opacity: 0, letterSpacing: '.3em'}, {opacity: 1, letterSpacing: '.08em', offset: .25}, {opacity: 1, offset: .75}, {opacity: 0}] : stillCue);
          }
          break;
        }
      }
      if (step.wait) await sleep(step.wait);
    }
    // Ghosts used only for a lunge (the attacker survived) can go now.
    setTimeout(() => { for (const g of ghosts.values()) if (g && !g.getAnimations?.().length) g.remove(); }, 50);
  }

  return {
    capture, play, sound,
    get soundOn() { return soundOn; },
    toggleSound() {
      soundOn = !soundOn;
      if (soundOn) preloadFoley();
      if (bus) bus.gain.setTargetAtTime(soundOn ? .84 : 0,audio.currentTime,.014);
      try { (storage ?? win.localStorage)?.setItem('nocturnals-sound', soundOn ? 'on' : 'off'); } catch { /* session only */ }
      return soundOn;
    }
  };
}
