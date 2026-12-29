function demoDiary(){
 const names=['Mercado Horizonte','Loja Imperial','Oficina Central','Casa do Aço','Depósito Aurora','Metal Norte','Mercado da Serra','Centro Comercial','Construtora União','Loja Primavera']
 const random=(min,max)=>min+Math.floor(Math.random()*(max-min+1))
 const now=Date.now(),history=[]
 let odometer=48000,bars=15
 for(let days=74;days>=0;days--){
  const day=new Date(now)
  day.setDate(day.getDate()-days)
  if(days&&day.getDay()===0)continue
  const runs=random(2,5)
  for(let i=0;i<runs;i++){
   day.setHours(7+i*2,random(0,40),0,0)
   let end=+day+random(22,85)*60000
   if(end>now){
    if(i||days)break
    end=now
    day.setTime(Math.max(startOf(now,'day'),end-25*60000))
   }
   const gap=history.length?random(0,14):null
   odometer+=gap??0
   if(bars<4)bars=15
   const a={k:String(odometer),t:+day,bars}
   const stops=[],available=names.slice(),n=random(1,5)
   for(let c=0;c<n;c++)stops.push(available.splice(random(0,available.length-1),1)[0])
   odometer+=random(3,11)*n
   bars-=random(0,2)
   history.push({a,b:{t:end,k:String(odometer),bars},route:stops.join('\n'),deliveries:n,gap})
  }
 }
 return {testMode:true,current:draft(),history:history.reverse()}
}
function openDiary(test,initial=false){
 lock(true)
 const read=db.transaction('routes').objectStore('routes').get(test?'demo':'diary')
 read.onerror=()=>{
  lock(false)
  document.getElementById('testMode').checked=!!data?.testMode
  if(initial)document.getElementById('app').textContent='Não foi possível abrir o histórico. Reabra o aplicativo.'
  else notice('Não foi possível abrir o histórico.')
 }
 read.onsuccess=()=>{
  const value=read.result||(test?demoDiary():{current:draft(),history:[]})
  value.testMode=test
  data=value
  refreshTrash()
  sessionStorage.setItem('testMode',test?'1':'0')
  document.getElementById('testBanner').hidden=!test
  document.getElementById('testMode').checked=test
  if(test&&!read.result)save()
  anchor=Date.now()
  limit=15
  chartKey=null
  period='month'
  const returning=initial && launchParams.get('arrival')==='1' && value.current.active
  render(returning||initial&&sessionStorage.getItem('resumeForm')?'form':'home')
  if(initial&&launchParams.has('arrival')){
   const url=new URL(location.href)
   url.searchParams.delete('arrival')
   history.replaceState(history.state,'',url)
  }
  sessionStorage.removeItem('resumeForm')
  window.syncDrive?.()
  if(!initial)notice(test?'Modo teste ativado.':'Seus registros estão de volta.')
 }
}
const prefs=document.getElementById('preferences')
const prefsPage=document.getElementById('prefsPage')
const backPrefs=document.getElementById('backPrefs')
const pageButtons=[...document.querySelectorAll('#mainPrefs [data-page],#menuOptions [data-page]')]
let pageOrigin,prefsTop=0
function openPrefsPage(id){
 const button=pageButtons.find(el=>el.dataset.page===id)
 const target=document.getElementById(id+'Page')||document.getElementById(id)
 if(!button||!target)return
 pageOrigin=prefs.open||mobileMenu.open?button:null
 backPrefs.setAttribute('aria-label',mobileMenu.open?'Voltar ao menu':'Voltar às configurações')
 if(mobileMenu.open)mobileMenu.close()
 if(prefs.open){
  prefsTop=prefs.scrollTop
  prefs.close()
 }
 backPrefs.hidden=!pageOrigin
 document.getElementById('prefsPageTitle').textContent=button.dataset.title||button.querySelector('span').textContent
 for(const child of document.getElementById('prefsBody').children)child.hidden=child!==target
 if(id==='trashSettings')refreshTrash()
 if(!prefsPage.open)prefsPage.showModal()
 document.getElementById('prefsBody').scrollTop=0
}
for(const button of pageButtons)button.onclick=()=>openPrefsPage(button.dataset.page)
backPrefs.onclick=()=>prefsPage.close()
function closePreferences(){
 pageOrigin=null
 if(prefsPage.open)prefsPage.close()
 if(prefs.open)prefs.close()
}
document.getElementById('closePage').onclick=closePreferences
prefsPage.addEventListener('close',()=>{
 if(prefsPage.open)return
 if(pageOrigin&&menuOptions.contains(pageOrigin)){
  if(mobileLayout.matches)showMenu()
  pageOrigin.focus({preventScroll:true})
 }else if(pageOrigin){
  prefs.showModal()
  prefs.scrollTop=prefsTop
  pageOrigin.focus({preventScroll:true})
 }
 pageOrigin=null
})
const mobileMenu=document.getElementById('mobileMenu')
const menuTrigger=document.getElementById('openMenu')
const settingsButton=document.getElementById('settings')
const mobileLayout=matchMedia('(max-width:1060px)')
const menuOptions=document.getElementById('menuOptions')
function positionMenu(){
 if(!mobileLayout.matches&&mobileMenu.open)mobileMenu.close()
 const host=mobileLayout.matches?mobileMenu:document.querySelector('.sidebar')
 if(menuOptions.parentElement!==host)host.append(menuOptions)
}
positionMenu()
mobileLayout.addEventListener('change',positionMenu)
menuTrigger.onclick=showMenu
function showMenu(){
 mobileMenu.showModal()
 menuTrigger.setAttribute('aria-expanded','true')
}
mobileMenu.onclose=()=>menuTrigger.setAttribute('aria-expanded','false')
document.getElementById('closeMenu').onclick=()=>mobileMenu.close()
mobileMenu.onclick=e=>{
 if(e.target===mobileMenu&&e.clientX<mobileMenu.getBoundingClientRect().left)mobileMenu.close()
}
settingsButton.onclick=()=>{
 if(mobileMenu.open)mobileMenu.close()
 refreshTrash()
 prefs.showModal()
}
document.getElementById('donePrefs').onclick=document.getElementById('closePrefs').onclick=()=>prefs.close()
document.getElementById('testMode').onchange=e=>{
 closePreferences()
 openDiary(e.target.checked)
}
document.getElementById('exitTest').onclick=()=>openDiary(false)
document.addEventListener('contextmenu',e=>{
 if(!e.target.closest('input,textarea,[contenteditable],img'))e.preventDefault()
})
// O APK abre com ?android=1. Preserve a origem durante o login no Drive.
const launchParams=new URLSearchParams(location.search)
if(launchParams.get('android')==='1'||document.referrer.startsWith('android-app://br.local.fiorino.hibrido/')){
 sessionStorage.setItem('apkLaunch','1')
 const version=launchParams.get('version')
 if(launchParams.get('android')==='1'){
  if(/^\d+\.\d+\.\d+(-debug)?$/.test(version))sessionStorage.setItem('installedVersion',version)
  else sessionStorage.removeItem('installedVersion')
 }
}else if(!launchParams.has('drive')&&!pageReloaded){
 sessionStorage.removeItem('apkLaunch')
 sessionStorage.removeItem('installedVersion')
}
if(sessionStorage.getItem('apkLaunch')==='1'){
 const installed=sessionStorage.getItem('installedVersion')
 if(installed)document.getElementById('menuVersion').textContent='Rotas · v'+installed.replace('-debug',' · Teste')
 const label=document.getElementById('apkVersion')
 const available=label.textContent.match(/\d+\.\d+\.\d+/)?.[0]
 label.textContent=installed?'Versão desta sessão · '+installed:'Versão da sessão não informada'
 const link=document.getElementById('apkDownload')
 link.removeAttribute('href')
 link.removeAttribute('download')
 link.setAttribute('role','link')
 link.setAttribute('aria-disabled','true')
 link.nextElementSibling.textContent=available&&installed!==available
  ? 'APK disponível · '+available+'. Se já atualizou, feche o app e abra pelo ícone. Atualizar a página não instala o APK.'
  : 'O aplicativo Android já está instalado.'
}
document.getElementById('reloadVersion').onclick=()=>location.reload()
function watchUpdates(reg){
 const sw=navigator.serviceWorker,button=document.getElementById('settings')
 const mark=()=>{
  document.getElementById('reloadVersion').hidden=false
  button.classList.add('pending')
  button.title='Configurações · Recarregue a página para atualizar'
  button.setAttribute('aria-label',button.title)
 }
 const observe=()=>{
  const worker=reg.installing
  if(!worker)return
  const check=()=>{if(worker.state==='installed'&&sw.controller)mark()}
  worker.addEventListener('statechange',check)
  check()
 }
 if(reg.waiting&&sw.controller)mark()
 reg.addEventListener('updatefound',observe)
 observe()
 let controlled=!!sw.controller
 sw.addEventListener('controllerchange',()=>{
  if(controlled)mark()
  controlled=true
 })
 function checkOnline(){
  if(!document.hidden&&navigator.onLine&&!reg.waiting&&!reg.installing)reg.update().catch(()=>{})
 }
 window.addEventListener('online',checkOnline)
 document.addEventListener('visibilitychange',checkOnline)
 whileVisible(checkOnline,15*60*1000)
 if(pageReloaded&&!appliedUpdate&&sw.controller){
  if(document.readyState==='complete')refreshApp()
  else window.addEventListener('load',()=>refreshApp(),{once:true})
 }
}

