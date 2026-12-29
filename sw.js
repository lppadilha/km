importScripts('./reminders.js')
const local=['127.0.0.1','localhost'].includes(location.hostname)
const version=local?'fiorino-dev-104':'fiorino-104'
self.onmessage=e=>{if(e.data==='ACTIVATE')e.waitUntil(self.skipWaiting())}
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['./','index.html','app.js','optimizer.js','native.js','store.js','store-location.js','leaflet.js','leaflet.css','native-link.js','calendar.js','clients.js','actions.js','reminders.js','controls.js','settings.js','drive.js','exceljs.min.js','excel.js','style.css','app.webmanifest','van.svg','outfit.woff2','192.png','512.png'].map(path=>new Request(path,{cache:'reload'})))).then(()=>local?self.skipWaiting():undefined))
self.onactivate=e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('fiorino-')&&key!==version)await caches.delete(key)
 await clients.claim()
})())
self.onfetch=e=>{
 const path=new URL(e.request.url).pathname
 if(path.startsWith('/api/')||path.endsWith('.apk')||path.startsWith('/.well-known/'))return
 if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)
 e.respondWith(caches.open(version).then(async c=>{
   if(local){
     try{
       const response=await fetch(e.request,{cache:'no-store'})
       if(response.ok && await c.match(e.request)) await c.put(e.request,response.clone())
       return response
     }catch{}
   }
   return (await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)
 }))
}

self.addEventListener('periodicsync',event=>{
 if(event.tag==='route-reminder')event.waitUntil(notifyOpenRoute(self.registration))
})
self.addEventListener('notificationclick',event=>{
 if(event.notification.tag!=='fiorino-return')return
 event.notification.close()
 event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(windows=>windows.length?windows[0].focus():clients.openWindow('./')))
})
