const CACHE = 'cabinshop-shell-v8';
const ASSETS = ['./','./index.html','./cabinshop.css','./liquid-glass.css','./liquid-glass.js','./invoice-export.js','./dashboard.js','./sync.js','./gestures.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png','./icons/favicon.png','./icons/logo-circle.png','./icons/logo-horizontal.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('cabinshop-shell-')&& key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', event=>{
  if(new URL(event.request.url).pathname.startsWith('/api/'))return;
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  if(event.request.mode==='navigate'){
    event.respondWith(fetch(event.request).then(response=>{if(response.ok){let copy=response.clone();caches.open(CACHE).then(cache=>cache.put('./index.html',copy));}return response;}).catch(()=>caches.match('./index.html')));
  } else {
    event.respondWith(fetch(event.request).then(response=>{if(response.ok&&ASSETS.some(p=>new URL(p,self.location.href).pathname===new URL(event.request.url).pathname)){let copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}return response;}).catch(()=>caches.match(event.request)));
  }
});
