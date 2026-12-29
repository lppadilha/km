// Android talks only to this verified origin. Keep IndexedDB as the offline journal.
const androidDiary=(()=>{
 const el=id=>document.getElementById(id)
 const [major,minor]=(sessionStorage.installedVersion||'').split('.').map(Number)
 const apk=sessionStorage.apkLaunch==='1' && (major>1||major===1&&minor>=4)
 const patch=parseInt((sessionStorage.installedVersion||'').split('.')[2],10)
 const nativeOrigin=apk&&(major>1||minor>6||minor===6&&patch>=3)
 async function routeOrigin(){
  if(!nativeOrigin)return null
  if(!port)await Promise.race([connection,delay(4000)])
  return call('routeOrigin',{},90000)
 }
 const pending=new Map(), hashes=new WeakMap()
 let port,seq=0,base=0,ready=false,booted=false,running=false,dirty=false,latest,scheduled='',allowed=false
 let clock=0
 const delay=t=>new Promise(resolve=>setTimeout(resolve,t))
 const panel=el('nativePanel')
 panel.hidden=!apk
 const status=text=>{el('nativeState').textContent=text}
 function call(op,args={},timeout=12000){
  return new Promise((resolve,reject)=>{
   if(!port)return reject(Error('offline'))
   const id=++seq
   const timer=setTimeout(()=>{pending.delete(id);reject(Error('timeout'))},timeout)
   pending.set(id,msg=>{
    clearTimeout(timer)
    pending.delete(id)
    if(msg.error)reject(Error(msg.error));else resolve(msg.value)
   })
   port.postMessage(JSON.stringify({...args,op,id}))
  })
 }
 let connected
 const connection=new Promise(resolve=>connected=resolve)
 let stage='O Chrome não entregou o canal do aplicativo.'
 function adopt(candidate){
  if(!apk){candidate.close();return}
  port?.close()
  port=candidate
  port.onmessage=event=>{
   try{const msg=JSON.parse(event.data);pending.get(msg.id)?.(msg)}catch{}
  }
  connected()
  if(!ready)status('Android conectado. Lendo os registros…')
  if(booted&&!ready)initialize()
 }
 nativeLink.listen(adopt,message=>{
  if(!port){
   stage=message
   if(booted)status(stage+' Reabra pelo ícone do aplicativo.')
  }
 })
 function read(key){
  return new Promise((resolve,reject)=>{
   const q=db.transaction('routes').objectStore('routes').get(key)
   q.onsuccess=()=>resolve(q.result)
   q.onerror=()=>reject(q.error)
  })
 }
 function stamp(){
  clock=Math.max(clock+1,Date.now())
  return clock
 }
 function write(key,value){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('routes','readwrite')
   tx.objectStore('routes').put(value,key)
   tx.oncomplete=resolve
   tx.onabort=()=>reject(tx.error)
  })
 }
 function binary(text){return Uint8Array.from(atob(text),c=>c.charCodeAt(0))}
 const size=49152
 async function hash(blob){
  if(!hashes.has(blob)){
   const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
   hashes.set(blob,Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''))
  }
  return hashes.get(blob)
 }
 const known=new Set()
 async function upload(file,images){
  const name=await hash(file),count=Math.ceil(file.size/size)
  images[name]=count
  if(known.has(name))return name
  if(!await call('has',{name,count})){
   for(let part=0;part<count;part++){
    const bytes=new Uint8Array(await file.slice(part*size,(part+1)*size).arrayBuffer())
    await call('put',{name,part,body:btoa(String.fromCharCode(...bytes))})
   }
  }
  known.add(name)
  return name
 }
 async function persist(diary,options){
  // Serialize the frozen snapshot once. Never replace live photo handles.
  const images={},photos=new Map()
  for(const r of [diary.current,...diary.history,...(diary.trash||[])]){
   for(const side of ['a','b']){
    const file=r[side]?.file
    if(file instanceof Blob&&!photos.has(file)){
     photos.set(file,{image:await upload(file,images),type:file.type})
    }
   }
  }
  const body=JSON.stringify({diary,images,options,requirePhoto:requirePhoto.checked,vibrate:el('vibrate').checked},
   (key,value)=>value instanceof Blob?photos.get(value):value)
  const name='doc-'+crypto.randomUUID()
  let count=0
  for(let i=0;i<body.length;){
   let end=Math.min(i+32000,body.length)
   if(/[\uD800-\uDBFF]/.test(body[end-1]))end--
   await call('put',{name,part:count++,body:body.slice(i,end)})
   i=end
  }
  const revision=diary.nativeRevision
  await call('commit',{name,count,base,revision})
  base=revision
  known.clear()
  Object.keys(images).forEach(name=>known.add(name))
 }
 async function recover(head){
  status('Recuperando os registros do Android…')
  let raw=''
  for(let part=0;part<head.count;part++)raw+=await call('read',{name:head.name,part})
  const {diary,images,options,requirePhoto:required,vibrate}=JSON.parse(raw)
  if(!diary.current || !Array.isArray(diary.history) || diary.nativeRevision!==head.revision)throw Error('invalid')
  for(const r of [diary.current,...diary.history,...(diary.trash||[])]){
   for(const p of [r.a,r.b])if(p?.file){
    const name=p.file.image,blocks=[]
    for(let part=0;part<images[name];part++)blocks.push(binary(await call('read',{name,part})))
    const file=new Blob(blocks,{type:p.file.type})
    if(await hash(file)!==name)throw Error('image')
    p.file=file
   }
  }
  const before=await read('diary')
  if(before && (!before.nativeRevision||before.nativeRevision>=head.revision))throw Error('conflict')
  await write('diary',diary)
  if(options)await write('reminders',options)
  requirePhoto.checked=!!required
  localStorage.setItem('requirePhoto',required?'1':'0')
  el('vibrate').checked=vibrate!==false
  localStorage.setItem('haptics',vibrate===false?'0':'1')
  return diary
 }
 function showAllowed(){
  if(!ready)return
  el('reminderStatus').textContent=allowed?'Aviso do Android. O sistema pode atrasar a entrega em economia de bateria.':'Avisos do Android desativados. Toque em Testar notificação para permitir.'
 }
 async function alarm(diary,options){
  const params={start:diary?.current?.active?diary.current.a.t:0,enabled:!!options?.enabled,times:(options?.times||defaultTimes).join(',')}
  const signature=JSON.stringify(params)
  if(signature===scheduled)return
  allowed=await call('alarm',params)
  scheduled=signature
  showAllowed()
  if(options && options.native!==allowed){
   const tx=db.transaction('routes','readwrite'),store=tx.objectStore('routes'),q=store.get('reminders')
   q.onsuccess=()=>{if(q.result)store.put({...q.result,native:allowed},'reminders')}
  }
 }
 async function flush(){
  if(running||!ready||!dirty)return
  running=true
  try{
   while(dirty){
    dirty=false
    const snapshot=latest
    status('Salvando no Android…')
    const options=await read('reminders')
    await alarm(snapshot,options)
    if(snapshot.nativeRevision>base)await persist(snapshot,options)
   }
   status('Banco Android sincronizado · '+latest.history.length+' rotas concluídas')
  }catch(error){
   dirty=true
   status(error.message==='conflict'?'Outra versão dos dados foi salva. Reabra o app para conferir.':'Gravação pendente no Android. Cópia mantida no navegador.')
  }finally{running=false}
 }
 function freezeEntry(entry){
  const copy=structuredClone(entry)
  // Blob contents are immutable. Reuse the file handles and their cached digests.
  const source=[entry.current,...entry.history,...(entry.trash||[])]
  const target=[copy.current,...copy.history,...(copy.trash||[])]
  source.forEach((r,i)=>{
   for(const side of ['a','b'])if(r[side]?.file)target[i][side].file=r[side].file
  })
  return copy
 }
 let lastFences,clientSequence=0
 async function syncClients(diary,force=false){
  if(!diary||diary.testMode||!(major>1||minor>=6))return
  const clients=localStorage.clientAlerts==='1'?deliveryPins(diary):[]
  const start=clients.length?diary.current.a.t:0
  const args={start,clients:clients.slice(0,99)} // reserve one slot for the store
  const key=JSON.stringify(args)
  if(!force&&key===lastFences)return
  const changed=lastFences!==key
  lastFences=key
  const seq=++clientSequence
  try{
   const result=await call('clientFences',args,20000)
   if(seq!==clientSequence)return
   if(result==='permissions')notice('Autorize localização precisa o tempo todo e notificações para avisos de chegada.')
   else if(result==='off')notice('Ative a localização para receber os avisos de chegada.')
   else if(result==='active'&&changed)notice(clients.length>99?'Limite de 99 cercas de clientes atingido.':clients.length===1?'1 cerca de cliente ativa · 50 m':clients.length+' cercas de clientes ativas · 50 m')
  }catch{
   if(seq!==clientSequence)return
   lastFences=undefined
   notice('Não foi possível confirmar as cercas dos clientes. Reabra o app.')
  }
 }
 function saved(diary){
  if(diary.testMode||!apk||!diary.nativeRevision)return
  latest=diary
  dirty=true
  if(ready){
   const active=diary.current.active?diary.current.a.t:0
   if(active!==saved.active)storeFence.route(active,call,major>1||minor>=5)
   syncClients(diary)
   if(running&&active!==saved.active){read('reminders').then(o=>alarm(diary,o)).catch(()=>{})}
   saved.active=active
   flush()
  }
 }
 let initializing=false
 async function initialize(){
  if(initializing||!port||ready)return
  initializing=true
  try{
   const head=await call('head')
   allowed=head.allowed
   base=head.revision||0
   clock=Math.max(clock,base)
   let local=await read('diary')
   if(base && (!local || (local.nativeRevision && local.nativeRevision<base))){
    if(booted){status('Registros encontrados no Android. Reabra o app para recuperar.');return}
    local=await recover(head)
   }
   if(base && local && !local.nativeRevision){status('Dois históricos encontrados. Banco Android preservado.');return}
   if(!local)local={current:draft(),history:[]}
   if(!local.nativeRevision){
    local.nativeRevision=stamp()
    await write('diary',local)
   }
   clock=Math.max(clock,local.nativeRevision)
   ready=true
   showAllowed()
   saved(local)
  }catch{status('Android conectado. Não foi possível ler o banco. Cópia do navegador preservada.')}
  finally{initializing=false}
 }
 async function boot(){
  if(!apk)return
  await Promise.race([connection,delay(2200)])
  if(port)await initialize()
  else status(stage+' Dados mantidos no navegador. Reabra pelo ícone do aplicativo.')
  booted=true
 }
 el('vibrate').checked=localStorage.getItem('haptics')!=='0'
 function tick(){
  if(!el('vibrate').checked)return
  if(port)port.postMessage(JSON.stringify({op:'tick',id:0}))
  else navigator.vibrate?.(12)
 }
 function changed(){
  if(data&&!data.testMode)save()
  else if(ready)read('diary').then(value=>{if(value)save(value)})
 }
 el('vibrate').onchange=()=>{
  localStorage.setItem('haptics',el('vibrate').checked?'1':'0')
  tick()
  changed()
 }
 async function authorize(test=false){
  if(!port){status(stage+' Abra o APK pelo ícone e toque em Sincronizar.');return}
  try{
   await call(test?'test':'authorize',{},60000)
   allowed=true
   scheduled=''
   if(latest)await alarm(latest,await read('reminders'))
   if(test)status('Notificação de teste enviada.')
  }catch(e){
   status(e.message==='denied'?'Permita notificações nas configurações do Android.':e.message==='busy'?'Aguarde o fechamento da câmera ou da tela de permissões.':'Android conectado, mas o pedido de notificação não foi confirmado.')
  }
  showAllowed()
 }
 el('testNative').onclick=()=>authorize(true)
 el('retryNative').onclick=async()=>{
  if(!port){location.reload();return}
  if(!ready)await initialize()
  else {dirty=true;scheduled='';await flush()}
 }
 async function camera(){
  const length=await call('camera',{},180000)
  try{
   const chunks=[]
   for(let offset=0;offset<length;offset+=size)chunks.push(binary(await call('photo',{offset})))
   return new File(chunks,'painel.jpg',{type:'image/jpeg'})
  }finally{call('discard').catch(()=>{})}
 }
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&ready){syncClients(latest,true);storeFence.sync();scheduled='';dirty=true;flush()}
 })
 async function exportSheet(buffer,name){
  const bytes=new Uint8Array(buffer)
  await call('sheetStart')
  for(let i=0;i<bytes.length;i+=size){
   await call('sheetPart',{body:btoa(String.fromCharCode(...bytes.subarray(i,i+size)))})
  }
  await call('sheetSave',{name},180000)
 }
 return {routeOrigin,routeMatrix:(points,origin)=>call('routeMatrix',{points,origin},30000),refreshClientAlerts(){if(ready)syncClients(latest,true)},exportSheet,resolvePin:link=>call('resolvePin',{link},20000),boot,stamp,freezeEntry,saved,changed,showAllowed,authorize,camera,tick,get ready(){return ready},get linked(){return !!port}}
})()
