const local=['127.0.0.1','localhost'].includes(location.hostname)
const version=local?'fiorino-dev-45':'fiorino-44'
self.onmessage=e=>{if(e.data==='ACTIVATE')e.waitUntil(self.skipWaiting())}
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['./','index.html','app.js','calendar.js','clients.js','controls.js','settings.js','drive.js','exceljs.min.js','excel.js','style.css','app.webmanifest','van.svg','outfit.woff2','192.png','512.png'].map(path=>new Request(path,{cache:'reload'})))).then(()=>local?self.skipWaiting():undefined))
self.onactivate=e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('fiorino-')&&key!==version)await caches.delete(key)
 await clients.claim()
})())
self.onfetch=e=>{
 if(new URL(e.request.url).pathname.startsWith('/api/'))return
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
