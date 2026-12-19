const CACHE="jarvis-shell-v2";
const files=["./","./index.html","./style.css","./app.js","./manifest.webmanifest","./icon.png","./icon512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{
  if (e.request.method!=="GET" || new URL(e.request.url).origin!==self.location.origin) return;
  e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});
