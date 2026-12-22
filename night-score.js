// Original score in D minor. Schedule against the audio clock so game renders
// do not set the tempo. No streaming, samples, or game RNG.
const roots = [38,34,41,36,38,31,34,33,38,41,36,34,31,34,33,33];
const melody = [74,69,72,76,77,74,70,69,65,69,67,65,62,65,64,61];
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

export function createScore(doc) {
  const win = doc.defaultView;
  let enabled = true, battle = false, context, bus, timer, beat = 0, next = 0;
  const controls = [];
  try {
    const saved = win.localStorage.getItem('night-score');
    enabled = (saved ?? win.localStorage.getItem('nocturnals-sound')) !== 'off';
  } catch {}
  function voice(time, pitch, length, level, attack, type = 'sine', drop = false) {
    const tone = context.createOscillator(), gain = context.createGain();
    tone.type = type;
    tone.frequency.setValueAtTime(hz(pitch), time);
    if (drop) tone.frequency.exponentialRampToValueAtTime(46, time + .14);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + attack);
    gain.gain.exponentialRampToValueAtTime(.00001, time + length);
    tone.connect(gain).connect(bus);
    tone.start(time);
    tone.stop(time + length);
  }
  function playBeat(time, step, period) {
    const bar = Math.floor(step / 4) % roots.length;
    const root = roots[bar], count = step % 4;
    if (!count) {
      // Bowed fifths, with slight detuning and overlapping releases.
      for (const interval of [0, 7, 12, 19]) {
        voice(time, root + interval, period * 10, .044, period * 1.6, 'triangle');
        voice(time, root + interval + .07, period * 9, .027, period * 1.9);
      }
    }
    if (!count || (count === 3 && bar % 2)) {
      const note = count ? root + 24 : melody[bar] + (step % 128 >= 64 ? -12 : 0);
      for (const [offset, volume, decay] of [[0,.053,5],[12,.021,3],[19.1,.01,1.5],[24,.006,.6]]) {
        voice(time, note + offset, decay, volume, .012);
        voice(time + period * .75, note + offset, decay, volume * .19, .02);
      }
    }
    if (!battle) return;
    for (const half of [0,1]) {
      const pitch = root + [12,19,24,19,12,24,19,31][count * 2 + half];
      voice(time + half * period / 2, pitch, .49, half ? .024 : .046, .026, 'triangle');
    }
    if (count !== 1) {
      voice(time, 48, .88, count ? .095 : .15, .006, 'sine', true);
      voice(time, 42, .54, .064, .01, 'triangle');
    }
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    if (!bus) return;
    const tail = bus;
    bus = null;
    tail.gain.setTargetAtTime(0, context.currentTime, .04);
    setTimeout(() => tail.disconnect(), 250);
  }
  function tick() {
    const period = battle ? .64 : .94;
    if (next < context.currentTime) next = context.currentTime + .03;
    while (next < context.currentTime + .24) {
      playBeat(next, beat++, period);
      next += period;
    }
  }
  function start() {
    if (!enabled || doc.hidden) return;
    try {
      context ??= new (win.AudioContext || win.webkitAudioContext)();
      if (context.state === 'suspended') context.resume().catch(() => {});
      if (timer) return;
      bus = context.createGain();
      bus.gain.value = .62;
      bus.connect(context.destination);
      next = context.currentTime + .045;
      tick();
      timer = setInterval(tick, 100);
    } catch { stop(); }
  }
  function label() {
    for (const button of controls) {
      button.textContent = enabled ? 'Music on' : 'Music off';
      button.setAttribute('aria-pressed', String(enabled));
    }
  }
  // Activate only from user input. A first click on mute must stay silent.
  doc.addEventListener('click', event => {
    if (!event.isTrusted || controls.includes(event.target)) return;
    start();
  }, true);
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) stop();
    else if (context) start();
  });
  win.addEventListener('pagehide', stop);
  win.addEventListener('pageshow', () => { if (context) start(); });
  return {
    mount(anchor) {
      const b = doc.createElement('button');
      b.className = 'btn btn-ghost music-toggle';
      b.type = 'button';
      b.onclick = () => {
        enabled = !enabled;
        try { win.localStorage.setItem('night-score', enabled ? 'on' : 'off'); } catch {}
        if (enabled) start(); else stop();
        label();
      };
      controls.push(b);
      label();
      anchor.after(b);
    },
    setBattle(value) { battle = value; }
  };
}
