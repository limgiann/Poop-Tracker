const CACHE='poop-tracker-v18';
const FILES=['./','index.html','config.js','game.js','manifest.webmanifest','apple-touch-icon.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('poop-tracker-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
/* A reminder arrives with no message in it, so the wording lives here. */
self.addEventListener('push',e=>e.waitUntil(self.registration.showNotification('Poop Tracker',{body:'Have you logged your poop today? 💩',icon:'apple-touch-icon.png',tag:'poop-reminder'})));
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(open=>open.length?open[0].focus():self.clients.openWindow('./')));
});
/* Newest copy when online, saved copy when offline or slow. Calendar data is never cached here. */
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  const saved=()=>caches.match(r,{ignoreSearch:true});
  const fresh=fetch(r.url,{cache:'no-cache'}).then(async res=>{
    if(!res.ok)throw Error(res.status);
    const c=await caches.open(CACHE);await c.put(r.url.split('?')[0],res.clone());return res;
  });
  const slow=new Promise(done=>setTimeout(done,3000)).then(saved).then(hit=>hit||fresh);
  e.respondWith(Promise.race([fresh,slow]).catch(()=>saved().then(hit=>hit||fresh)));
  e.waitUntil(fresh.catch(()=>{}));
});
