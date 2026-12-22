// A PWA can be installed without storing any private Olympics data offline.
const CACHE='el-regreso-offline-v1';
const OFFLINE='/offline.html';
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.add(OFFLINE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('el-regreso-offline-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||event.request.mode!=='navigate'||new URL(event.request.url).origin!==self.location.origin||new URL(event.request.url).pathname.startsWith('/api/'))return;
  event.respondWith(fetch(event.request).catch(()=>caches.match(OFFLINE).then(response=>response||new Response('Sin conexión. Volvé a intentar.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}}))));
});


// Real Web Push: the browser/OS displays this even when El Regreso is closed.
self.addEventListener('push',event=>{
  let data={};
  try{data=event.data?.json()||{}}catch{}
  let target='/';
  try{const url=new URL(data.url||'/',self.location.origin);if(url.origin===self.location.origin)target=url.pathname+url.search}catch{}
  event.waitUntil(self.registration.showNotification(String(data.title||'El Regreso').slice(0,180),{
    body:String(data.body||'Hay novedades en las Olimpiadas.').slice(0,300),
    icon:'/icon-192.png',badge:'/icon-192.png',
    tag:data.tag, data:{url:target}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const target=new URL(event.notification.data?.url||'/',self.location.origin);
    if(target.origin!==self.location.origin)return;
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of windows){
      if(new URL(client.url).origin===self.location.origin){
        try{const next=await client.navigate(target.href);if(next){await next.focus();return}}catch{}
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
self.addEventListener('pushsubscriptionchange',event=>{
  if(!event.newSubscription)return;
  event.waitUntil(fetch('/api/push',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'subscribe',subscription:event.newSubscription.toJSON()})}).catch(()=>{}));
});
