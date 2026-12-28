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
function trashView(){
 if(!data.trash?.length)return ''
 return `<section class="trash"><details><summary>Lixeira (${data.trash.length})</summary>
 <small>Os registros ficam fora dos totais até serem restaurados.</small>
 ${data.trash.map((r,i)=>`<div><span>${esc(places(r).join(', '))}<small>${date(r.a)} · ${r.active?'Cancelada':summaryTrash(r)}</small></span>
 <button onclick="changeRoute(${i},'restore')">Restaurar</button></div>`).join('')}</details></section>`
}
function summaryTrash(r){return km(r.b.k-r.a.k)+' · '+deliveries(count(r))}
function revised(r){return {...r,editedAt:Math.max(Date.now(),(r.editedAt||0)+1)}}
async function changeRoute(index,action){
 const current=data.current,history=[...data.history],trash=[...(data.trash||[])]
 const undo=action==='undo',restore=action==='restore',cancel=action==='cancel'
 const item=restore?trash[index]:cancel?current:history[index]
 if(!item)return
 if(undo&&(index!==0||hasDraft(current)))return notice('Há outra rota ou saída em andamento.')
 if(restore&&item.active&&(hasDraft(current)||history[0]?.b.t>item.a.t||+history[0]?.b.k>+item.a.k))return notice('A saída conflita com uma rota posterior ou em andamento.')
 if(restore&&!item.active){
  const newer=history.filter(r=>r.b.t>item.b.t).at(-1)||(current.active?current:null)
  const older=history.find(r=>r.b.t<=item.b.t)
  if(newer&&(+newer.a.k<+item.b.k||newer.a.t<item.b.t)||older&&(+older.b.k>+item.a.k||older.b.t>item.a.t))return notice('Os horários ou quilômetros conflitam com outra rota.')
 }
 const question=undo?'Reabrir a última rota? A saída e os destinos serão mantidos. O horário, a foto e as leituras do retorno serão removidos.':cancel?'Cancelar a rota em andamento e mover para a lixeira?':restore?'Restaurar esta rota?':'Mover esta rota para a lixeira? Ela deixará de contar nos totais.'
 if(!confirm(question))return
 const next={...data,history,trash}
 const changed=revised(item)
 if(restore){
  trash.splice(index,1)
  delete changed.deleted
  if(changed.active)next.current=changed
  else{history.push(changed);history.sort((a,b)=>b.b.t-a.b.t)}
 }else{
  if(cancel)next.current=draft()
  else history.splice(index,1)
  if(undo)next.current={...changed,active:true,b:{}}
  else trash.unshift({...changed,deleted:true})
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
