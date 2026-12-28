function compareMetric(value,previous){
 if(value===previous)return '<small class="trend">Sem alteração</small>'
 if(!previous)return '<small class="trend">Anterior · 0</small>'
 const change=(value-previous)/previous
 const percent=Math.abs(change).toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:1})
 return '<small class="trend '+(change>0?'up':'down')+'">'+(change>0?'↑ ':'↓ ')+(percent==='0%'?'&lt; 0,1%':percent)+'</small>'
}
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
  warning.textContent='⚠ Destino repetido · '+[...duplicates].join(', ')+'. Cada linha conta como uma entrega.'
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
 const due=routeDeadline(r)
 banner.hidden=!due
 if(due)banner.textContent='⚠ Rota aberta desde '+date(r.a)+'. Já voltou? Registre o retorno.'
 if(data.testMode||checkingReminder||!reminderSwitch.checked||!navigator.serviceWorker)return
 checkingReminder=true
 try{
  const reg=await navigator.serviceWorker.getRegistration()
  if(!reg)return
  if(!due){for(const n of await reg.getNotifications({tag:'fiorino-return'}))n.close()}
  else await notifyOpenRoute(reg)
 }catch{}finally{checkingReminder=false}
}
function loadReminders(){
 const read=db.transaction('routes').objectStore('routes').get('reminders')
 read.onsuccess=()=>{
  reminderSwitch.checked=!!read.result?.enabled&&window.Notification?.permission==='granted'
  checkReminder()
 }
}
reminderSwitch.onchange=async()=>{
 const enabled=reminderSwitch.checked
 if(enabled&&(!window.Notification||!navigator.serviceWorker||await Notification.requestPermission()!=='granted')){
  reminderSwitch.checked=false
  $('#reminderHelp').textContent='Ative as notificações do site no navegador. O aviso dentro do app continua funcionando.'
  return
 }
 const store=db.transaction('routes','readwrite').objectStore('routes')
 const req=store.get('reminders')
 req.onsuccess=()=>store.put({...req.result,enabled},'reminders')
 store.transaction.oncomplete=()=>checkReminder()
 const reg=await navigator.serviceWorker?.getRegistration()
 if(!reg)return
 if(!enabled)for(const n of await reg.getNotifications({tag:'fiorino-return'}))n.close()
 try{
  if(enabled)await reg.periodicSync?.register('route-reminder',{minInterval:3600000})
  else await reg.periodicSync?.unregister('route-reminder')
 }catch{}
}
setInterval(checkReminder,30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkReminder()})
