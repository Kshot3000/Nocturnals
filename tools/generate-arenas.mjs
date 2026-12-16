// Generates the six original faction duel boards in design/arenas/.
// Each board keeps a wide, quiet playable centre and puts its scenery at the
// edges, so slots, stats and target highlights stay readable over it.
// Run: node tools/generate-arenas.mjs
import {writeFileSync} from 'node:fs';

const W = 1600, H = 460;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const f = n => Math.round(n * 10) / 10;

// Mirror a list of shapes built for the left edge onto the right edge.
const mirrored = body => `<g>${body}</g><g transform="translate(${W} 0) scale(-1 1)">${body}</g>`;

function stars(r, colour, n = 70) {
  let out = '';
  for (let i = 0; i < n; i++) out += `<circle cx="${f(r() * W)}" cy="${f(r() * H * 0.45)}" r="${f(0.6 + r() * 1.3)}" fill="${colour}" opacity="${f(0.2 + r() * 0.6)}"/>`;
  return out;
}

// Perspective floor lane shared by every board: faint lines converging on the
// vanishing point behind the centre, plus the halfway divide.
function floor(line) {
  let out = '';
  for (let i = -8; i <= 8; i++) out += `<path d="M${800 + i * 22} 250L${800 + i * 170} ${H}" stroke="${line}" stroke-width="1" opacity=".16"/>`;
  for (const y of [280, 318, 368, 430]) out += `<path d="M0 ${y}H${W}" stroke="${line}" stroke-width="1" opacity="${f((y - 230) / 1600)}"/>`;
  return out;
}

const scenes = {
  umbral: {
    title: 'The Veiled Observatory',
    sky: ['#05040b', '#1a1230', '#2c1f4d'], moon: '#d9c6ff', line: '#ac88df', seed: 11,
    far(r) {
      // Ruined observatory dome and broken arches along the horizon.
      let s = `<path d="M560 250V196Q800 70 1040 196V250Z" fill="#140e24" opacity=".85"/><path d="M640 196Q800 110 960 196" stroke="#ac88df" stroke-width="2" fill="none" opacity=".35"/>`;
      for (let i = 0; i < 9; i++) { const x = 60 + i * 180; s += `<path d="M${x} 250V${200 - (i % 3) * 14}Q${x + 45} ${150 - (i % 3) * 14} ${x + 90} ${200 - (i % 3) * 14}V250H${x + 74}V${208 - (i % 3) * 14}Q${x + 45} ${176 - (i % 3) * 14} ${x + 16} ${208 - (i % 3) * 14}V250Z" fill="#110b1f" opacity=".7"/>`; }
      return s;
    },
    edge(r) {
      // Veiled arches with hanging shadow cloth.
      let s = '<path d="M0 0H170V460H0Z" fill="#0b0715"/><path d="M40 460V120Q105 30 170 120V460H150V130Q105 66 60 130V460Z" fill="#1a1130"/>';
      s += '<path d="M60 130Q90 220 70 330Q100 260 120 340Q130 240 150 130Q105 66 60 130Z" fill="#2c1f4d" opacity=".55"/>';
      s += '<path d="M170 0Q250 60 230 170Q215 90 170 60Z" fill="#1d1535" opacity=".8"/>';
      for (let i = 0; i < 5; i++) s += `<circle cx="${f(30 + r() * 230)}" cy="${f(60 + r() * 300)}" r="${f(2 + r() * 2)}" fill="#d9c6ff" opacity=".5"/>`;
      return s;
    }
  },
  bloodmoon: {
    title: 'The Crimson Hunting Grounds',
    sky: ['#080306', '#2a0a14', '#4d1220'], moon: '#ff6f7f', line: '#df7b8d', seed: 23, eclipse: true,
    far(r) {
      // Gothic spires and a distant cathedral of the hunt.
      let s = '<path d="M0 250V230L120 220 240 236 380 214 520 232 700 210 900 226 1080 212 1260 230 1440 216 1600 232V250Z" fill="#1b070d"/>';
      for (const [x, h] of [[640, 140], [700, 190], [760, 120], [840, 120], [900, 190], [960, 140]]) s += `<path d="M${x - 18} 250V${250 - h + 40}L${x} ${250 - h}L${x + 18} ${250 - h + 40}V250Z" fill="#1f080f"/>`;
      return s;
    },
    edge(r) {
      // Black iron gate, spikes and a long scarlet banner.
      let s = '<path d="M0 0H140V460H0Z" fill="#0c0306"/>';
      for (let x = 10; x < 230; x += 26) s += `<path d="M${x} 460V${110 + (x % 52)}L${x + 5} ${92 + (x % 52)}L${x + 10} ${110 + (x % 52)}V460Z" fill="#1a0a10"/>`;
      s += '<path d="M0 150H240" stroke="#1a0a10" stroke-width="8"/><path d="M0 300H240" stroke="#1a0a10" stroke-width="8"/>';
      s += '<path d="M150 40H205V300L178 270 150 300Z" fill="#7a1426"/><path d="M160 60H195V250L178 232 160 250Z" fill="#a51d36" opacity=".55"/><path d="M178 100L188 130 178 150 168 130Z" fill="#ff9aa6" opacity=".55"/>';
      return s;
    }
  },
  gravebloom: {
    title: 'The Garden That Keeps',
    sky: ['#030806', '#0d1f17', '#173426'], moon: '#c9f2d4', line: '#80b992', seed: 37,
    far(r) {
      // Overgrown crypt rooftops and drooping willows on the horizon.
      let s = '<path d="M0 250V226Q200 200 400 224T800 214T1200 222T1600 216V250Z" fill="#0b1a13"/>';
      for (const x of [520, 1000]) s += `<path d="M${x} 250V196L${x + 40} 160 ${x + 80} 196V250Z" fill="#102419"/><path d="M${x + 34} 178H${x + 46}M${x + 40} 170V192" stroke="#80b992" stroke-width="2" opacity=".4"/>`;
      return s;
    },
    edge(r) {
      // Gnarled roots, tombstones and luminous fungi.
      let s = '<path d="M0 0H120V460H0Z" fill="#06110b"/>';
      s += '<path d="M0 60Q140 110 120 240T220 460H0Z" fill="#0f2419"/><path d="M60 0Q90 140 190 200Q120 210 70 160Z" fill="#14301f" opacity=".8"/><path d="M0 320Q120 300 260 380Q140 360 0 380Z" fill="#14301f"/>';
      s += '<path d="M150 460V380Q180 350 210 380V460Z" fill="#1d3a2a"/><path d="M180 384V420M168 396H192" stroke="#80b992" stroke-width="3" opacity=".5"/>';
      for (let i = 0; i < 7; i++) { const x = f(20 + r() * 220), y = f(330 + r() * 110); s += `<path d="M${x} ${y}v-12" stroke="#a8e6b8" stroke-width="2" opacity=".5"/><ellipse cx="${x}" cy="${f(y - 13)}" rx="7" ry="4" fill="#7df0b0" opacity=".7"/>`; }
      return s;
    }
  },
  abyssal: {
    title: 'The Drowned Cathedral',
    sky: ['#020a0e', '#08232c', '#0e3a44'], moon: '#a8f2f4', line: '#77d2d8', seed: 41, underwater: true,
    far(r) {
      // Submerged nave with a rose window and drowned columns.
      let s = '<path d="M520 250V170Q800 40 1080 170V250Z" fill="#0a2a33" opacity=".9"/><circle cx="800" cy="150" r="48" fill="none" stroke="#77d2d8" stroke-width="3" opacity=".45"/>';
      for (let i = 0; i < 8; i++) s += `<path d="M800 150L${f(800 + 48 * Math.cos(i * Math.PI / 4))} ${f(150 + 48 * Math.sin(i * Math.PI / 4))}" stroke="#77d2d8" stroke-width="2" opacity=".35"/>`;
      for (let i = 0; i < 7; i++) s += `<path d="M${80 + i * 230} 250V${180 + (i % 2) * 20}H${104 + i * 230}V250Z" fill="#0a2830" opacity=".8"/>`;
      return s;
    },
    edge(r) {
      // Brass-ribbed arch, kelp and bioluminescent lights.
      let s = '<path d="M0 0H150V460H0Z" fill="#031216"/><path d="M30 460V140Q100 40 170 140V460H150V150Q100 80 50 150V460Z" fill="#0c3038"/><path d="M30 140Q100 40 170 140" stroke="#b08d4d" stroke-width="4" fill="none" opacity=".5"/>';
      for (let i = 0; i < 4; i++) { const x = 180 + i * 22; s += `<path d="M${x} 460Q${x - 20} 380 ${x} 320T${x} ${200 + i * 20}" stroke="#145247" stroke-width="7" fill="none" opacity=".8"/>`; }
      for (let i = 0; i < 9; i++) s += `<circle cx="${f(20 + r() * 240)}" cy="${f(80 + r() * 360)}" r="${f(2 + r() * 3)}" fill="#8ff6ee" opacity=".55"/>`;
      return s;
    }
  },
  stormhowl: {
    title: 'The Howling Spires',
    sky: ['#04050c', '#161a33', '#2a3156'], moon: '#dfe6ff', line: '#a9bbff', seed: 53, storm: true,
    far(r) {
      // Jagged mountain range with a ruined watchtower.
      let s = '<path d="M0 250L90 190 170 220 260 150 360 210 450 170 560 230 680 160 760 200 860 140 960 210 1060 170 1160 220 1260 150 1360 210 1470 170 1600 220V250Z" fill="#13162b"/>';
      s += '<path d="M780 250V150L796 132 812 150V250Z" fill="#1a1f3b"/><path d="M786 160H806" stroke="#a9bbff" opacity=".4"/>';
      return s;
    },
    edge(r) {
      // Broken spire, wind-torn clouds and an omen bird.
      let s = '<path d="M0 0H130V460H0Z" fill="#06070f"/><path d="M40 460L70 60 92 40 110 70 150 460Z" fill="#161a33"/><path d="M70 60L92 40 110 70" stroke="#a9bbff" stroke-width="2" fill="none" opacity=".45"/>';
      s += '<path d="M0 90Q120 60 260 100Q140 110 0 120Z" fill="#2a3156" opacity=".6"/><path d="M0 200Q90 180 200 210Q100 220 0 225Z" fill="#2a3156" opacity=".4"/>';
      s += '<path d="M200 160q14-12 28 0q14-12 28 0q-14-4-28 6q-14-10-28-6Z" fill="#0c0e1c"/>';
      return s;
    }
  },
  ironcrypt: {
    title: 'The Bound Foundry',
    sky: ['#070605', '#1d1813', '#33291e'], moon: '#ffd9a3', line: '#cfb28b', seed: 67,
    far(r) {
      // Tomb machinery: chimneys and a furnace mouth on the horizon.
      let s = '<path d="M0 250V220H220V200H420V226H640V196H960V226H1180V204H1380V222H1600V250Z" fill="#17130f"/>';
      for (const x of [300, 700, 1240]) s += `<path d="M${x} 250V130H${x + 30}V250Z" fill="#1d1813"/>`;
      s += '<path d="M740 250V210Q800 176 860 210V250Z" fill="#ff9d3d" opacity=".28"/>';
      return s;
    },
    edge(r) {
      // A great brass gear, rivets and glowing seams.
      const teeth = Array.from({length: 12}, (_, i) => { const a = i * Math.PI / 6; return `<rect x="-11" y="-118" width="22" height="26" fill="#3a2f22" transform="rotate(${f(a * 180 / Math.PI)})"/>`; }).join('');
      let s = '<path d="M0 0H150V460H0Z" fill="#0d0b08"/>';
      s += `<g transform="translate(60 240)">${teeth}<circle r="96" fill="#2a2219"/><circle r="96" fill="none" stroke="#cfb28b" stroke-width="2" opacity=".35"/><circle r="30" fill="#0d0b08"/></g>`;
      s += '<path d="M150 0V460M190 0V460" stroke="#2a2219" stroke-width="16"/><path d="M150 0V460" stroke="#ff9d3d" stroke-width="2" opacity=".45"/>';
      for (let y = 30; y < 460; y += 46) s += `<circle cx="190" cy="${y}" r="3" fill="#cfb28b" opacity=".45"/>`;
      return s;
    }
  }
};

export function arenaSvg(key) {
  const sc = scenes[key], r = rng(sc.seed), [top, mid, low] = sc.sky;
  const moon = sc.eclipse
    ? `<circle cx="800" cy="92" r="58" fill="${sc.moon}" opacity=".9"/><circle cx="812" cy="86" r="54" fill="${mid}"/>`
    : `<circle cx="800" cy="92" r="52" fill="${sc.moon}" opacity="${sc.underwater ? '.35' : '.75'}"/>`;
  const extra = sc.underwater
    ? '<g opacity=".12" fill="#a8f2f4"><path d="M700 0L620 460H700L760 0Z"/><path d="M860 0L900 460H980L900 0Z"/></g>'
    : sc.storm ? `<path d="M1180 0L1150 70 1172 74 1136 160" stroke="${sc.moon}" stroke-width="3" fill="none" opacity=".35"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${sc.title}">
<title>${sc.title}</title>
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${top}"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".2" r=".5"><stop offset="0" stop-color="${sc.moon}" stop-opacity=".35"/><stop offset="1" stop-color="${sc.moon}" stop-opacity="0"/></radialGradient>
<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></radialGradient>
<linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${low}" stop-opacity=".25"/><stop offset="1" stop-color="${top}"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
${stars(r, sc.moon)}${moon}${extra}
<g>${sc.far(r)}</g>
<rect y="250" width="${W}" height="${H - 250}" fill="url(#ground)"/>
<g fill="none">${floor(sc.line)}</g>
${mirrored(sc.edge(r))}
<rect width="${W}" height="${H}" fill="url(#vig)"/>
</svg>
`;
}

export const arenaKeys = Object.keys(scenes);
export const arenaTitles = Object.fromEntries(arenaKeys.map(k => [k, scenes[k].title]));

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const key of arenaKeys) writeFileSync(new URL(`../design/arenas/${key}.svg`, import.meta.url), arenaSvg(key));
  console.log('Wrote', arenaKeys.length, 'arenas');
}
