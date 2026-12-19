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
.feel-shock,.feel-spark{position:fixed;z-index:36;pointer-events:none}
.feel-shock{width:clamp(58px,9vw,112px);aspect-ratio:1;border-radius:50%;border:2px solid #ffe19c;box-shadow:0 0 15px #f64,inset 0 0 16px #ffa335;background:radial-gradient(#fff6cc,transparent 62%)}
.feel-spark{height:2px;width:16px;background:linear-gradient(90deg,transparent,#ffb342,#fffde9);box-shadow:0 0 6px #ff7233;transform-origin:left}
.feel-lifted{position:relative;z-index:30}
.nc-unit>.feel-ascend-old{z-index:1;pointer-events:none}
.feel-ascend-seal{position:absolute;z-index:2;pointer-events:none;left:50%;top:calc(100% + 2px);transform:translateX(-50%);padding:.25em .45em;border:1px solid #d6ad67;border-radius:4px;background:#170f21;color:#ffedc7;font:700 clamp(8px,10cqw,12px)/1.15 Georgia,serif;white-space:nowrap;letter-spacing:.06em}
`;

const SOUNDS = {
  lunge: [{noise:true, filter:520, sweep:2800, attack:.065, d:.19, v:.13}, {f:215,to:76,d:.21,type:'triangle',v:.046}],
  impact: [{noise:true,filter:3800,sweep:340,d:.24,v:.24}, {f:163,to:48,d:.46,type:'sine',v:.23},
    {f:303,to:142,d:.23,type:'triangle',v:.075}, {f:1397,d:.57,type:'sine',v:.028,at:.015}],
  rise: [{noise:true,filter:290,sweep:1250,attack:.07,d:.34,v:.125},{f:73,to:55,d:.47,v:.15,type:'sine'},
    {f:294,d:.51,type:'triangle',v:.056,at:.058},{f:440,d:.65,type:'sine',v:.044,at:.12}],
  dissolve: [{noise:true,filter:1650,sweep:125,attack:.05,d:.72,v:.092},{f:147,to:39,d:.65,type:'triangle',v:.073}],
  toast: [{f:440,d:.38,type:'sine',v:.044},{f:659,d:.57,type:'sine',v:.032,at:.065}],
  evolve: [294,440,587,880].map((f,i)=>({f,d:.84,type:'triangle',v:.058,at:i*.075})),
  heal: [{f:587,d:.52,type:'sine',v:.042},{f:880,d:.66,type:'sine',v:.033,at:.082}],
  turn: [{f: 523, d: .3, type: 'sine', v: .05}, {f: 784, d: .45, type: 'sine', v: .04, at: .1}],
  victory: [{f: 392, d: .5, type: 'triangle', v: .06}, {f: 494, d: .5, type: 'triangle', v: .05, at: .15}, {f: 587, d: .9, type: 'triangle', v: .05, at: .3}],
  defeat: [{f: 220, to: 110, d: 1.1, type: 'sawtooth', v: .04}]
};

export function createFeel({root = globalThis.document, storage = null} = {}) {
  const doc = root?.ownerDocument ?? root;
  const win = doc?.defaultView ?? globalThis;
  let audio = null;
  // Cosmetic noise must not advance the shuffle sequence.
  let seed = 11438;
  let soundOn = true;
  try { soundOn = (storage ?? win.localStorage)?.getItem('nocturnals-sound') !== 'off'; } catch { /* default on */ }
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
    if (doc.hidden || !soundOn || !SOUNDS[name]) return;
    try {
      audio ??= new (win.AudioContext || win.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const now = audio.currentTime;
      for (const s of SOUNDS[name]) {
        const t = now + (s.at || 0), gain = audio.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(s.v, t + (s.attack ?? .004));
        gain.gain.exponentialRampToValueAtTime(.0001, t + s.d);
        gain.connect(audio.destination);
        let src;
        if (s.noise) {
          const buf = audio.createBuffer(1, Math.ceil(audio.sampleRate * s.d), audio.sampleRate), data = buf.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
          src = audio.createBufferSource(); src.buffer = buf;
        } else {
          src = audio.createOscillator(); src.type = s.type;
          src.frequency.setValueAtTime(s.f, t);
          if (s.to) src.frequency.exponentialRampToValueAtTime(s.to, t + s.d);
        }
        if (s.filter) {
          const filter = audio.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(s.filter, t);
          filter.frequency.exponentialRampToValueAtTime(s.sweep, t + s.d);
          src.connect(filter).connect(gain);
        } else src.connect(gain);
        src.start(t); src.stop(t + s.d + .02);
      }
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
              if (step.target !== null) shake(target);
              const point = target.isConnected ? center(target.getBoundingClientRect()) : to;
              overlay('feel-shock', '', 370, [
                {opacity:1,transform:'translate(-50%,-50%) scale(.15)'},
                {opacity:0,transform:'translate(-50%,-50%) scale(1.35)'}
              ],point);
              for (let i=0;i<9;i++) {
                const angle=i*40+13, reach=32+(i%3)*13;
                overlay('feel-spark','',290+i*17,[
                  {transform:'rotate('+angle+'deg) translateX(5px)',opacity:1},
                  {transform:'rotate('+angle+'deg) translateX('+reach+'px) scaleX(.2)',opacity:0}
                ],point);
              }
            }, WAIT.lunge * .45);
          } else sound('impact');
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
          if (el && motion) el.animate([{opacity: 0, transform: 'translateY(-34px) scale(1.18)'}, {opacity: 1, transform: 'translateY(4px) scale(.98)', offset: .75}, {opacity: 1, transform: 'none'}],
            {duration: 360, easing: 'ease-out'});
          break;
        }
        case 'evolve': {
          const face = unitEl(step.seat, step.unit)?.querySelector('.nc-unit');
          // A batch of online events may describe a form that is no longer on
          // screen. Never badge the wrong form, nor draw anything after death.
          if (!face || face.dataset.card !== step.card || !face.animate) break;
          sound('evolve');
          if (!step.ascends) {
            face.animate([{outline: '1px solid #c39ee8'}, {outline: '1px solid transparent'}], {duration: 400});
            break;
          }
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
      try { (storage ?? win.localStorage)?.setItem('nocturnals-sound', soundOn ? 'on' : 'off'); } catch { /* session only */ }
      return soundOn;
    }
  };
}
