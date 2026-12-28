function watchDuplicates(field){
 const warning=document.createElement('div')
 warning.className='route-warning'
 warning.setAttribute('role','status')
 field.parentElement.append(warning)
 const check=()=>{
  const seen=new Map(),duplicates=new Set()
  for(const name of places({route:field.value})){
   const key=clientSearchKey(name)
   if(seen.has(key))duplicates.add(seen.get(key))
   else seen.set(key,name)
  }
  warning.hidden=!duplicates.size
  warning.textContent='⚠ Destino repetido · '+[...duplicates].join(', ')+'. Confira se as duas paradas são necessárias.'
 }
 field.addEventListener('input',check)
 check()
}
function hasDraft(r){
 return !!(r.active||r.route.trim()||Object.keys(r.a).length)
}
function recordActions(item){
 const i=data.history.indexOf(item)
 return `<div class="record-actions">${i===0&&!hasDraft(data.current)?'<button onclick="changeRoute(0,\'undo\')">Desfazer retorno</button>':''}
 <button class="danger" onclick="changeRoute(${i},'delete')">Excluir rota</button></div>`
}
const trashLifetime=7*24*60*60*1000
let trashTimer
function trashTime(r){
 // Earlier versions stamped editedAt when deleting or cancelling a route.
 return [r.deletedAt,r.editedAt].find(t=>Number.isSafeInteger(t)&&t>0&&t<8640000000000000-trashLifetime)
}
function trashExpired(r,now=Date.now()){
 return r.purged===true||trashTime(r)+trashLifetime<=now
}
function refreshTrash(){
 clearTimeout(trashTimer)
 if(!data)return
 const now=Date.now(),list=data.trash||[]
 let changed=false,delay=trashLifetime
 const keep=[]
 for(const r of list){
  if(!trashTime(r)){r.deletedAt=now;changed=true}
  const remaining=trashTime(r)+trashLifetime-now
  if(remaining>0){
   keep.push(r)
   delay=Math.min(delay,remaining)
  }else{
   // Keep only a deletion marker so an older Drive copy cannot revive this route.
   if(!data.testMode){
    data.purged??=[]
    data.purged.push({a:{t:r.a.t,k:r.originalKm??r.a.k},purged:true,deleted:true,editedAt:now})
   }
   changed=true
  }
 }
 if(changed){
  data.trash=keep
  save().then(ok=>{if(ok)window.syncDrive?.()})
 }
 if(keep.length)trashTimer=setTimeout(refreshTrash,delay)
 $('#trashCount').textContent=keep.length
 $('#trashFeedback').textContent=''
 $('#trashList').innerHTML=keep.map((r,i)=>`<div><span>${esc(places(r).join(', ')||'Sem entrega')}<small>${date(r.a)} · ${r.active?'Cancelada':summaryTrash(r)}</small>
 <small>Exclusão em ${date({t:trashTime(r)+trashLifetime})}</small></span>
 <button type="button" onclick="changeRoute(${i},'restore')">Restaurar</button></div>`).join('')||'<div><small>A lixeira está vazia.</small></div>'
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&data)refreshTrash()})
document.getElementById('trashSettings').addEventListener('toggle',e=>{if(e.target.open)refreshTrash()})
function routeWarning(message){
 if(prefs.open){$('#trashFeedback').textContent=message;return}
 notice(message)
}
function summaryTrash(r){return km(r.b.k-r.a.k)+' · '+deliveries(count(r))}
function revised(r){return {...r,editedAt:Math.max(Date.now(),(r.editedAt||0)+1)}}
async function changeRoute(index,action){
 const current=data.current,history=[...data.history],trash=[...(data.trash||[])]
 const undo=action==='undo',restore=action==='restore',cancel=action==='cancel'
 const item=restore?trash[index]:cancel?current:history[index]
 if(!item)return
 if(undo&&(index!==0||hasDraft(current)))return notice('Há outra rota ou saída em andamento.')
 if(restore&&trashExpired(item)){refreshTrash();return routeWarning('O prazo para restaurar esta rota terminou.')}
 if(restore&&item.active&&(hasDraft(current)||history[0]?.b.t>item.a.t||+history[0]?.b.k>+item.a.k))return routeWarning('A saída conflita com uma rota posterior ou em andamento.')
 if(restore&&!item.active){
  const newer=history.filter(r=>r.b.t>item.b.t).at(-1)||(current.active?current:null)
  const older=history.find(r=>r.b.t<=item.b.t)
  if(newer&&(+newer.a.k<+item.b.k||newer.a.t<item.b.t)||older&&(+older.b.k>+item.a.k||older.b.t>item.a.t))return routeWarning('Os horários ou quilômetros conflitam com outra rota.')
 }
 const question=undo?'Reabrir a última rota? A saída e os destinos serão mantidos. O horário, a foto e as leituras do retorno serão removidos.':cancel?'Cancelar a rota em andamento e mover para a lixeira?':restore?'Restaurar esta rota?':'Mover esta rota para a lixeira? Ela deixará de contar nos totais.'
 if(!confirm(question))return
 if(restore&&trashExpired(item)){refreshTrash();return routeWarning('O prazo para restaurar esta rota terminou.')}
 const next={...data,history,trash}
 const changed=revised(item)
 if(restore){
  trash.splice(index,1)
  delete changed.deleted
  delete changed.deletedAt
  if(changed.active)next.current=changed
  else{history.push(changed);history.sort((a,b)=>b.b.t-a.b.t)}
 }else{
  if(cancel)next.current=draft()
  else history.splice(index,1)
  if(undo)next.current={...changed,active:true,b:{}}
  else trash.unshift({...changed,deleted:true,deletedAt:Date.now()})
 }
 // Recalcula os intervalos depois da mudança na ordem das rotas.
 const chain=next.current.active?[next.current,...history]:history
 for(let i=0;i<chain.length;i++){
  const r=chain[i],prev=chain[i+1]
  const gap=prev?Math.max(0,r.a.k-prev.b.k):null
  if((r.gap??null)===gap)continue
  const adjusted={...revised(r),gap}
  if(r===next.current)next.current=adjusted
  else history[i-(next.current.active?1:0)]=adjusted
 }
 lock(true)
 if(!await save(next)){lock(false);return}
 data=next
 refreshTrash()
 if(restore&&prefs.open)prefs.close()
 if(restore&&!item.active)anchor=item.b.t
 render(undo||cancel||restore&&item.active?'home':'history')
 window.syncDrive?.()
 notice(undo?'Rota reaberta.':restore?'Rota restaurada.':'Rota movida para a lixeira.')
}
const reminderSwitch=document.getElementById('reminderSwitch')
let checkingReminder=false
async function checkReminder(){
 if(!data)return
 const r=data.current
 const banner=$('#lateRoute')
 const due=reminderSwitch.checked?routeDeadline(r,Date.now(),reminderTimes):0
 banner.hidden=!due
 if(due)banner.textContent='⚠ Rota aberta desde '+date(r.a)+'. Já voltou? Registre o retorno.'
 if(androidDiary.ready||data.testMode||checkingReminder||!reminderSwitch.checked||!navigator.serviceWorker||window.Notification?.permission!=='granted'||prefs.open)return
 checkingReminder=true
 try{
  const reg=await navigator.serviceWorker.getRegistration()
  if(!reg)return
  if(!due){for(const n of await reg.getNotifications({tag:'fiorino-return'}))n.close()}
  else await notifyOpenRoute(reg)
 }catch{}finally{checkingReminder=false}
}
let reminderTimer
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkReminder()})
let reminderTimes=[...defaultTimes]
const firstReminder=document.getElementById('firstReminder')
const secondReminder=document.getElementById('secondReminder')
const secondEnabled=document.getElementById('secondEnabled')
function updateReminderOptions(){
 const enabled=reminderSwitch.checked
 if(enabled&&reminderTimer==null)reminderTimer=setInterval(checkReminder,30000)
 if(!enabled&&reminderTimer!=null){
  clearInterval(reminderTimer)
  reminderTimer=null
 }
 $('#reminderOptions').hidden=!enabled
 secondReminder.disabled=!secondEnabled.checked
 $('#reminderStatus').textContent=window.Notification?.permission==='granted'&&navigator.serviceWorker
  ?'Com o app fechado, o aviso pode atrasar até a próxima abertura.'
  :'Aviso somente no app. Permita notificações no navegador para receber no celular.'
 androidDiary.showAllowed()
}
function loadReminders(){
 const read=db.transaction('routes').objectStore('routes').get('reminders')
 read.onsuccess=()=>{
  const options=read.result
  reminderTimes=options?.times||[...defaultTimes]
  reminderSwitch.checked=!!options?.enabled
  firstReminder.value=reminderTimes[0]
  secondEnabled.checked=reminderTimes.length>1
  secondReminder.value=options?.second||reminderTimes[1]||defaultTimes[1]
  updateReminderOptions()
  checkReminder()
 }
}
function storeReminders(){
 if(!firstReminder.value)firstReminder.value=reminderTimes[0]
 if(!secondReminder.value)secondReminder.value=reminderTimes[1]||defaultTimes[1]
 reminderTimes=[firstReminder.value]
 if(secondEnabled.checked)reminderTimes.push(secondReminder.value)
 const enabled=reminderSwitch.checked
 const times=[...reminderTimes]
 const second=secondReminder.value
 updateReminderOptions()
 const store=db.transaction('routes','readwrite').objectStore('routes')
 const req=store.get('reminders')
 req.onsuccess=()=>store.put({...req.result,enabled,times,second},'reminders')
 store.transaction.oncomplete=()=>{checkReminder();androidDiary.changed()}
 store.transaction.onabort=()=>{loadReminders();notice('Não foi possível salvar os horários.')}
}
for(const field of [firstReminder,secondReminder,secondEnabled])field.onchange=storeReminders
reminderSwitch.onchange=async()=>{
 storeReminders()
 if(androidDiary.linked){if(reminderSwitch.checked)await androidDiary.authorize();return}
 try{
  if(reminderSwitch.checked&&window.Notification?.permission==='default')await Notification.requestPermission()
  updateReminderOptions()
  const reg=await navigator.serviceWorker?.getRegistration()
  if(!reg)return
  if(!reminderSwitch.checked){
   for(const n of await reg.getNotifications({tag:'fiorino-return'}))n.close()
   await reg.periodicSync?.unregister('route-reminder')
  }else if(window.Notification?.permission==='granted'){
   await reg.periodicSync?.register('route-reminder',{minInterval:3600000})
  }
 }catch{}finally{checkReminder()}
}
prefs.addEventListener('close',checkReminder)
