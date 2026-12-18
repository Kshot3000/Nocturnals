// One decorative surface per duel. All coordinates are CSS pixels, including
// on high density screens. Keep weather away from faces, names and targets.
const realms = {
  abyssal: ['#49dfe8','#cefffe'],
  gravebloom: ['#91ee99','#fff5a1'],
  bloodmoon: ['#ff3359','#ffb776'],
  umbral: ['#b68aff','#e4dfff'],
  stormhowl: ['#86afff','#e2f3ff'],
  ironcrypt: ['#ff8235','#ffe59b']
};
const tau = 2*Math.PI;
const lights = Array.from({length:64},(_,i)=>({
  seed:(i*.618034)%1, speed:.06+(i*17%23)*.004,
  size:1+(i*13%7)*.44, edge:(i*29%67)/67
}));

function glow(ctx,x,y,r,color,opacity) {
  const beam=ctx.createRadialGradient(x,y,0,x,y,r);
  beam.addColorStop(0,color);
  beam.addColorStop(1,color+'00');
  ctx.globalAlpha=opacity;
  ctx.fillStyle=beam;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}

// Particle halos have the same radial falloff on every frame. Rasterize each
// palette color once; varying the stamp's radius and alpha keeps the drift
// unchanged without building 36–64 new gradients per frame.
function particleGlow(ctx,stamps,x,y,r,color,opacity) {
  if(!stamps.has(color)){
    const stamp=ctx.canvas.ownerDocument.createElement('canvas');
    stamp.width=stamp.height=48;
    const paint=stamp.getContext('2d');
    if(paint)glow(paint,24,24,24,color,1);
    stamps.set(color,paint?stamp:null);
  }
  const stamp=stamps.get(color);
  if(!stamp)return glow(ctx,x,y,r,color,opacity);
  ctx.globalAlpha=opacity;
  ctx.drawImage(stamp,x-r,y-r,r*2,r*2);
}

function paint(ctx,stamps,w,h,t,realm,phase) {
  const [tint,hot]=realms[realm] || realms.umbral;
  const moon=phase==='eclipse'?'#ff5261':phase==='full-moon'?'#fff0bc':tint;
  ctx.clearRect(0,0,w,h);
  ctx.globalCompositeOperation='lighter';
  // The engraved lunar dial sits under the two front lines.
  ctx.save();
  ctx.translate(w/2,h/2);
  const radius=Math.min(h*.37,w*.24);
  glow(ctx,0,0,radius*1.55,moon,phase==='new-moon'?.045:.115);
  ctx.strokeStyle=moon;
  ctx.lineWidth=1;
  ctx.globalAlpha=.24;
  for(const scale of [.68,.94,1]){
    ctx.beginPath();ctx.arc(0,0,radius*scale,0,tau);ctx.stroke();
  }
  ctx.rotate(t*.026);
  ctx.beginPath();
  for(let i=0;i<72;i++){
    ctx.rotate(tau/72);
    ctx.moveTo(0,radius*.95);
    ctx.lineTo(0,radius*(i%6?.99:1.065));
  }
  ctx.stroke();
  ctx.restore();

  for(const side of [0,1]){
    const pulse=.5+.5*Math.sin(t*1.4+side*3);
    glow(ctx,side*w,h*(.43+.14*pulse),Math.min(w*.32,h*.66),tint,.18+.14*pulse);
    if(realm==='abyssal'){
      // Light shafts refract across the upper stone arches.
      ctx.save();
      ctx.translate(side*w,0);
      ctx.scale(side?-1:1,1);
      const ray=ctx.createLinearGradient(0,0,0,h*.83);
      ray.addColorStop(0,hot);ray.addColorStop(1,hot+'00');
      ctx.fillStyle=ray;
      for(let j=0;j<5;j++){
        const x=w*(.04+.036*j+.018*Math.sin(t*.5+j)),end=x+w*(.06+.07*pulse);
        ctx.globalAlpha=.09;
        ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+w*.012,0);
        ctx.lineTo(end+w*.041,h*.83);ctx.lineTo(end,h*.83);ctx.fill();
      }
      ctx.restore();
    }
  }
  for(const [i,p] of lights.entries()){
    if(w<600 && i>=36)break;
    const life=(p.seed+t*p.speed)%1,angle=t+p.seed*tau;
    const alpha=Math.sin(Math.PI*life),r=p.size;
    let x=(i%2?w:0)+(i%2?-1:1)*w*(.015+.175*p.edge)+Math.sin(angle)*7;
    let y=(1-life)*h;
    const color=i%3?hot:tint;
    ctx.fillStyle=ctx.strokeStyle=color;
    ctx.globalAlpha=alpha*.82;
    ctx.lineWidth=1;
    ctx.beginPath();
    switch(realm){
      case 'stormhowl':
        y=life*h;
        x+=h*.24*(.5-life);
        ctx.globalAlpha=alpha*.44;
        ctx.moveTo(x,y);ctx.lineTo(x-r*1.6,y+r*6);ctx.stroke();
        break;
      case 'abyssal':
        ctx.arc(x,y,r,0,tau);ctx.globalAlpha=alpha*.35;ctx.stroke();
        ctx.fillStyle=hot;ctx.globalAlpha=alpha;ctx.fillRect(x-r*.6,y-r*.7,1.4,1);
        break;
      case 'bloodmoon':
        ctx.save();ctx.translate(x,h-y);ctx.rotate(angle*1.4);
        ctx.ellipse(0,0,r*1.65,r*.62,0,0,tau);ctx.fillStyle=i%4?tint:hot;ctx.fill();ctx.restore();
        break;
      case 'ironcrypt':
        ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(angle)*2,y+r*2.4);ctx.stroke();
        particleGlow(ctx,stamps,x,y,r*3,tint,alpha*.55);
        break;
      case 'gravebloom':
        y=p.seed*h+Math.sin(angle*.83)*17;
        particleGlow(ctx,stamps,x,y,r*4,tint,alpha*.5);
        ctx.fillStyle=hot;ctx.globalAlpha=alpha;ctx.arc(x,y,r*.48,0,tau);ctx.fill();
        break;
      default:
        y=p.seed*h+12*Math.sin(angle*.4);
        ctx.moveTo(x-r,y);ctx.lineTo(x+r,y);ctx.moveTo(x,y-r*1.6);ctx.lineTo(x,y+r*1.6);ctx.stroke();
        particleGlow(ctx,stamps,x,y,r*3,tint,alpha*.36);
    }
  }
}

export function lightArena(table){
  const field=table.querySelector('.painted-playfield');
  if(!field || field.querySelector('.arena-light') || !window.IntersectionObserver || !window.ResizeObserver)return;
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  canvas.className='arena-light';
  canvas.setAttribute('aria-hidden','true');
  field.prepend(canvas);
  const stamps=new Map();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=false,frame=0,last=0,w=0,h=0;
  function draw(now){
    frame=requestAnimationFrame(draw);
    if(now-last<1000/24)return;
    last=now;
    paint(ctx,stamps,w,h,now/1000,table.dataset.player,table.dataset.phase);
  }
  function sync(){
    cancelAnimationFrame(frame);
    canvas.hidden=reduced.matches;
    if(visible && w && h && !document.hidden && !reduced.matches)frame=requestAnimationFrame(draw);
  }
  new ResizeObserver(([entry])=>{
    ({width:w,height:h}=entry.contentRect);
    const scale=Math.min(devicePixelRatio,1.5,1400/(w||1));
    canvas.width=Math.round(w*scale);
    canvas.height=Math.round(h*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    sync();
  }).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();}).observe(field);
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
}
