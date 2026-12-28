// Horários locais. A chave evita avisar duas vezes pelo mesmo turno.
function routeDeadline(route,now=Date.now()){
 if(!route?.active||!route.a.t)return 0
 const start=new Date(route.a.t)
 const end=new Date(start)
 end.setHours(12,20,0,0)
 if(start>=end)end.setHours(17,50,0,0)
 if(start>=end){end.setDate(end.getDate()+1);end.setHours(12,20,0,0)}
 if(now<+end)return 0
 const evening=new Date(start)
 evening.setHours(17,50,0,0)
 return start<evening&&now>=+evening?+evening:+end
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
  if(!options?.enabled)return
  const route=(await read('diary'))?.current
  const due=routeDeadline(route)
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
