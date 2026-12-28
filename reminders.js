const defaultTimes=['12:20','17:50']
function routeDeadline(route,now=Date.now(),times=defaultTimes){
 if(!route?.active||!route.a.t)return 0
 let due=0
 for(const time of times){
  const [hour,minute]=time.split(':').map(Number)
  const candidate=new Date(now)
  candidate.setHours(hour,minute,0,0)
  if(+candidate>now)candidate.setDate(candidate.getDate()-1)
  if(+candidate>route.a.t)due=Math.max(due,+candidate)
 }
 return due
}
async function notifyOpenRoute(reg){
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('fiorino')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
 try{
  const read=key=>new Promise((resolve,reject)=>{
   const req=db.transaction('routes').objectStore('routes').get(key)
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
  const options=await read('reminders')
  if(!options?.enabled||options.native)return
  const route=(await read('diary'))?.current
  const due=routeDeadline(route,Date.now(),options.times)
  if(!due)return
  const key=route.a.t+'-'+due
  if(options.last===key)return
  const time=new Date(route.a.t).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
  await reg.showNotification('Rota ainda aberta',{body:'Saída em '+time+'. Já voltou? Registre o retorno da Fiorino.',tag:'fiorino-return',icon:'192.png'})
  const store=db.transaction('routes','readwrite').objectStore('routes')
  const req=store.get('reminders')
  req.onsuccess=()=>{if(req.result?.enabled)store.put({...req.result,last:key},'reminders')}
 }finally{db.close()}
}
