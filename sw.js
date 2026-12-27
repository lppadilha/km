const version='fiorino-1'
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['./','index.html','app.js','style.css','app.webmanifest','van.svg','192.png','512.png'])))
self.onactivate=e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('fiorino-')&&key!==version)await caches.delete(key)
 await clients.claim()
})())
self.onfetch=e=>{
 if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)
 e.respondWith(caches.open(version).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)))
}
