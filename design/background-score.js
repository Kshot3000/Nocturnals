// Presentation only: observe the existing public turn ribbon rather than
// modifying duel state. No sound is played until the player opts in.
const tracks = {
  menu:{name:'Sunken Shrine',path:'./audio/music/sunken-shrine.ogg',level:.39},
  match:{name:'Torchlit Halls',path:'./audio/music/torchlit-halls.ogg',level:.28}
};

function setupScore(panel) {
  const button=panel.querySelector('button'), fader=panel.querySelector('input');
  const status=panel.querySelector('output');
  const table=document.getElementById('table');
  const arena=document.getElementById('arena');
  const ribbon=document.getElementById('turnRibbon');
  const coach=document.getElementById('trainingCoach');
  const storyActions=document.getElementById('storyActions');
  const voice=document.getElementById('voiceToggle');
  const battle=document.getElementById('battle');
  const offline=!!table;
  const key='nocturnals-music-v1';
  let enabled=false, level=45, armed=false, visible=false, ticket=0, queued='';
  let ctx=null, master=null, current=null;
  const buffers=new Map();
  try {
    const saved=JSON.parse(localStorage.getItem(key)||'null');
    if (saved) {
      enabled=saved.enabled===true;
      if (Number.isInteger(saved.level)) level=Math.max(0,Math.min(100,saved.level));
    }
  } catch {}
  const save=()=>{try {localStorage.setItem(key,JSON.stringify({enabled,level}));} catch {}};
  const knownHash=()=>location.hash.toLowerCase()==='#battle';
  const desired=()=>{
    const active=['local','remote','handoff'].includes(ribbon?.dataset.turn);
    if (!offline) return active && !arena?.hidden && !document.getElementById('match')?.hidden?'match':'menu';
    if (document.documentElement.classList.contains('game-client') || document.body.classList.contains('game-client'))
      return active && battle?.hasAttribute('data-client-current')?'match':'menu';
    // Story and Forge can scroll to the table without rewriting the hash.
    return active && (visible||knownHash())?'match':'menu';
  };
  const duck=()=>desired()==='match' && coach && !coach.hidden &&
    storyActions?.hidden && voice?.getAttribute('aria-pressed')==='true';
  const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paint=(text)=>{
    button.textContent=enabled?'Music on':'Music off';
    button.setAttribute('aria-pressed',String(enabled));
    fader.value=String(level);
    if(status.value!==text)status.value=text;
  };
  const setMix=()=>{
    if (master) {
      const target=(level/100)*(duck() ? .20 : 1);
      master.gain.setTargetAtTime(target,ctx.currentTime,.07);
    }
  };
  const retire=(fade)=>{
    const old=current;
    current=null;
    if (!old) return;
    const now=ctx.currentTime;
    old.gain.gain.cancelScheduledValues(now);
    old.gain.gain.setTargetAtTime(0,now,fade/4);
    try {old.source.stop(now+fade);} catch {}
  };
  const load=(scene)=>{
    if (!buffers.has(scene)) {
      const url=new URL(tracks[scene].path,import.meta.url);
      buffers.set(scene,fetch(url).then(r=>{
        if(!r.ok)throw Error('Score unavailable');
        return r.arrayBuffer();
      }).then(bytes=>ctx.decodeAudioData(bytes)).catch(e=>{buffers.delete(scene);throw e;}));
    }
    return buffers.get(scene);
  };
  function sync() {
    setMix();
    if (!enabled || !armed || !ctx || ctx.state!=='running' || document.hidden) {
      if (queued || current) {++ticket;queued='';retire(.16);}
      paint(!enabled?'Paused':document.hidden?'Paused':'Tap to play');
      return;
    }
    const scene=desired(), track=tracks[scene];
    if(current?.scene===scene) {
      // Scrolling back while a different loop is loading cancels that swap.
      if (queued) {++ticket;queued='';}
      paint(track.name+(duck()?' · lowered for guide':''));
      return;
    }
    if (queued===scene) return;
    const seq=++ticket;queued=scene;
    paint('Loading '+track.name+'…');
    load(scene).then(buffer=>{
      if(seq!==ticket || !enabled || document.hidden || desired()!==scene || ctx.state!=='running') return;
      queued='';
      const at=ctx.currentTime, fade=reduce() ? .16 : .46;
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      source.buffer=buffer;
      source.loop=true;
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(track.level,at+fade);
      source.connect(gain).connect(master);
      source.onended=()=>{source.disconnect();gain.disconnect();};
      retire(fade);
      current={source,gain,scene};
      source.start(at);
      paint(track.name+(duck()?' · lowered for guide':''));
    }).catch(()=>{
      if(seq!==ticket)return;
      queued='';
      paint('Track unavailable · tap Music to retry');
    });
  }
  function unlock() {
    if(!enabled || document.hidden)return;
    try {
      if(!ctx){
        const Audio=window.AudioContext||window.webkitAudioContext;
        ctx=new Audio();
        master=ctx.createGain();
        master.gain.value=(level/100);
        master.connect(ctx.destination);
        ctx.addEventListener('statechange',sync);
      }
      armed=true;
      ctx.resume().then(sync).catch(()=>paint('Tap Music to retry'));
    }catch {paint('Music unavailable');}
  }
  button.addEventListener('click',()=>{
    enabled=!enabled;save();
    if(enabled)unlock();
    sync();
  });
  fader.addEventListener('input',()=>{level=Number(fader.value);save();setMix();});
  // A returning player who opted in can unlock on their first game action.
  for(const event of ['pointerdown','keydown']) window.addEventListener(event,()=>{
    if(enabled && (!armed || ctx?.state==='suspended'))unlock();
  },{passive:true});
  for(const event of ['hashchange','pageshow']) window.addEventListener(event,sync);
  window.addEventListener('pagehide',()=>{++ticket;queued='';retire(.08);});
  document.addEventListener('visibilitychange',sync);
  const observer=new MutationObserver(sync);
  for(const [el,attributes] of [
    [ribbon,['data-turn']],[coach,['hidden']],[storyActions,['hidden']],
    [voice,['aria-pressed']],[arena,['hidden']],[document.getElementById('match'),['hidden']],
    [battle,['data-client-current']],[document.body,['class']],[document.documentElement,['class']]
  ]) if(el)observer.observe(el,{attributes:true,attributeFilter:attributes});
  if(offline && table && 'IntersectionObserver' in window){
    new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);sync();})
      .observe(table);
  }
  sync();
}
const panel=document.getElementById('scoreControls');
if(panel)setupScore(panel);
