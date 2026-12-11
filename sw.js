const CACHE='nocturnals-first-night-v6';
const FILES=['./','./index.html','./style.css?v=3','./app.js?v=3','./engine.js','./data/first-night.json','./design/key-art.webp','./design/gravepup.webp','./design/undertaker-wolf.webp','./design/icon-192.png','./design/icon-512.png','./manifest.webmanifest','./ownership/ui.mjs','./ownership/wallets.mjs','./ownership/registry.json','./payments/config.json','./payments/validate.mjs'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nocturnals-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||Response.error())));});
