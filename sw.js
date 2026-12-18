const CACHE='nocturnals-first-night-v101';
const FILES = [
  './codex.js',
  './deck-code.js',
  './deck-tools.js',
  './design/moonless-1.webp', './design/moonless-2.webp',
  './design/awakening-01.webp',
  './design/awakening-02.webp',
  './design/twelve-beasts.webp',
  './design/lantern-fair-02.webp',
  './design/lantern-fair-01.webp',
  './design/long-procession-03.webp',
  './design/witching-hour-10.webp',
  './design/witching-hour-09.webp',
  './design/long-procession-02.webp',
  './design/witching-hour-08.webp',
  './design/witching-hour-07.webp',
  './design/long-procession-01.webp',
  './design/witching-hour-06.webp',
  './design/witching-hour-05.webp',
  './design/witching-hour-04.webp',
  './design/witching-hour-03.webp',
  './design/witching-hour-02.webp',
  './design/witching-hour-01.webp',
  './', './index.html', './style.css?v=32', './app.js?v=36', './engine.js', './ai.js', './effects.js', './feel.js', './ladder.js', './ladder-ui.js', './academy-voice.js', './card-art.js', './duel-hud.js', './campaign.js',
  './design/umbral-cards.webp', './design/bloodmoon-cards.webp', './design/gravebloom-cards.webp',
  './design/abyssal-cards.webp', './design/stormhowl-cards.webp', './design/ironcrypt-cards.webp',
  './design/nightcallers.webp',
  './design/arenas/gravebloom.svg', './design/arenas/gravebloom-cathedral.webp', './design/arenas/bloodmoon.svg', './design/arenas/bloodmoon-hunting-grounds.webp', './design/arenas/umbral.svg', './design/arenas/umbral-veiled-observatory.webp',
  './design/arenas/abyssal.svg', './design/arenas/abyssal-drowned-cathedral.webp', './design/arenas/stormhowl.svg', './design/arenas/stormhowl-howling-spires.webp', './design/arenas/ironcrypt.svg', './design/arenas/ironcrypt-bound-foundry.webp',
  './data/first-night.json', './data/awakening.json', './data/witching-hour.json', './data/long-procession.json', './data/lantern-fair.json', './data/before-dawn.json', './design/key-art.webp',
  './design/gravepup.webp', './design/undertaker-wolf.webp', './design/icon-192.png', './design/icon-512.png',
  './manifest.webmanifest', './ownership/ui.mjs', './ownership/wallets.mjs', './ownership/registry.json',
  './payments/config.json', './payments/validate.mjs'
];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nocturnals-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||Response.error())));});
