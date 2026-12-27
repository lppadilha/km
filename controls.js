function grip(id,name){
 return `<button type="button" class="grip" id="${id}" title="Deslize para ajustar ${name}" aria-label="Ajustar ${name}. Deslize ou use as setas para cima e para baixo."><span></span></button>`
}
function bindGrip(id,step){
 const el=document.getElementById(id)
 let pointer=null,y=0
 el.onpointerdown=e=>{
  if(pointer!==null||!e.isPrimary||e.button!==0)return
  e.preventDefault()
  pointer=e.pointerId
  y=e.clientY
  el.setPointerCapture(pointer)
  el.classList.add('dragging')
 }
 function move(e){
  if(pointer!==e.pointerId)return
  const units=Math.trunc((y-e.clientY)/12)
  if(!units)return
  y-=units*12
  step(units)
 }
 el.onpointermove=move
 el.onpointerup=e=>{move(e);end(e)}
 function end(e){
  if(e.pointerId!==pointer)return
  pointer=null
  el.classList.remove('dragging')
 }
 el.onpointercancel=el.onlostpointercapture=end
 el.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  step(e.key==='ArrowUp'?1:-1)
 }
}
function notice(message){
 const bar=document.getElementById('notice')
 bar.textContent=message
 bar.hidden=false
 clearTimeout(notice.timer)
 notice.timer=setTimeout(()=>bar.hidden=true,4500)
}
function installed(worker){
 return new Promise((ok,no)=>{
  function check(){
   if(worker.state==='redundant')return no(Error('Falha na instalação'))
   if(['installed','activating','activated'].includes(worker.state))ok()
  }
  worker.addEventListener('statechange',check)
  check()
 })
}
const appliedUpdate=sessionStorage.getItem('updated')==='1'
const pageReloaded=performance.getEntriesByType('navigation')[0]?.type==='reload'
window.addEventListener('pagehide',()=>{
 if(document.querySelector('#record'))sessionStorage.setItem('resumeForm','1')
 else if(!sessionStorage.getItem('updated'))sessionStorage.removeItem('resumeForm')
})
async function refreshApp(automatic=false){
 const button=document.getElementById('refresh')
 if(button.classList.contains('busy'))return
 button.classList.add('busy')
 button.disabled=true
 if(!automatic)notice('Buscando atualizações…')
 try{
  const sw=navigator.serviceWorker
  const registration=await sw.getRegistration()
  if(!registration)throw Error('PWA ainda não instalada')
  const previous=sw.controller
  if(!registration.waiting&&!registration.installing&&!button.classList.contains('pending'))await registration.update()
  const worker=registration.waiting||registration.installing
  if(worker){
   await installed(worker)
   if(worker.state==='installed')worker.postMessage('ACTIVATE')
   if(worker!==sw.controller)await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('Tempo esgotado')),15000)
    sw.addEventListener('controllerchange',()=>{clearTimeout(timer);ok()},{once:true})
   })
  }
  if(button.classList.contains('pending')||worker||previous!==sw.controller||(!automatic&&['127.0.0.1','localhost'].includes(location.hostname))){
   sessionStorage.setItem('updated','1')
   if(document.querySelector('#record'))sessionStorage.setItem('resumeForm','1')
   location.reload()
  }else if(!automatic)notice('Você já está na versão mais recente.')
 }catch{
  if(!automatic)notice('Não foi possível atualizar. Confira a conexão e tente novamente.')
 }finally{
  button.disabled=false
  button.classList.remove('busy')
 }
}
if(sessionStorage.getItem('updated')){
 sessionStorage.removeItem('updated')
 notice('Aplicativo atualizado.')
}
