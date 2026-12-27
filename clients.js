const clientKey=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim().replace(/ +/g,' ')
const clientPoint=name=>data.locations?.['id:'+clientKey(name)]
function clientBook(){
 const clients=new Map()
 function add(raw,visited){
  const name=formatStops(raw).trim(),key=clientKey(name)
  if(!key)return
  if(!clients.has(key))clients.set(key,{key,name,n:0})
  if(visited)clients.get(key).n++
 }
 for(const entry of Object.values(data.locations||{}))add(entry.name,false)
 for(const item of data.history)for(const raw of places(item))add(raw,true)
 return clients
}
function locationWarning(){
 return '<svg class="no-point" role="img" aria-label="Sem localização" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5m0 3h.01"/></svg>'
}
function warnStops(field){
 const area=document.createElement('div')
 area.className='missing-points'
 field.parentElement.append(area)
 function update(){
  area.replaceChildren()
  const names=new Map()
  for(const name of places({route:field.value}))if(!clientPoint(name))names.set(clientKey(name),name)
  for(const name of names.values()){
   const button=document.createElement('button')
   button.type='button'
   button.innerHTML=locationWarning()+'<span>'+esc(name)+'</span><small>Marcar no mapa</small>'
   button.onclick=()=>openPoint(name,update)
   area.append(button)
  }
 }
 field.addEventListener('input',update)
 update()
}
function clientsPage(){
 return `<section class="clients"><div class="line"><h1>Clientes</h1><button class="primary" id="addClient">${icon('plus')} Novo cliente</button></div>
 <input id="findClient" type="search" aria-label="Buscar cliente" placeholder="Buscar cliente" autocomplete="off">
 <div class="line client-filter"><small id="clientsTotal"></small><button aria-pressed="false" id="onlyMissing">Sem localização</button></div>
 <div id="clientRows"></div></section>`
}
function bindClients(){
 const input=$('#findClient'),filter=$('#onlyMissing')
 function update(){
  const all=clientBook()
  for(const name of places(data.current)){
   const key=clientKey(name)
   if(!all.has(key))all.set(key,{name,key,n:0})
  }
  const matches=[...all.values()].filter(c=>c.key.includes(clientKey(input.value))&&(filter.ariaPressed!=='true'||!clientPoint(c.name)))
  matches.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))
  $('#clientsTotal').textContent=matches.length+(matches.length===1?' cliente':' clientes')
  const list=$('#clientRows')
  list.replaceChildren()
  if(!matches.length)list.innerHTML='<p>'+(all.size?'Nenhum cliente encontrado.':'Os clientes das suas entregas aparecerão aqui.')+'</p>'
  for(const c of matches){
   const saved=clientPoint(c.name)
   const row=document.createElement('button')
   row.className='client-row'
   row.innerHTML='<i>'+(saved?icon('pin'):locationWarning())+'</i><span>'+esc(c.name)+'<small>'+(saved?'Localização salva':'Sem localização')+'</small></span>'+icon('right')
   row.onclick=()=>openPoint(c.name,update)
   list.append(row)
  }
 }
 input.oninput=update
 filter.onclick=()=>{filter.ariaPressed=String(filter.ariaPressed!=='true');update()}
 $('#addClient').onclick=()=>openPoint('',update)
 update()
}
let mapsReady
async function loadMapLibrary(){
 if(window.google?.maps?.importLibrary)return google.maps.importLibrary('maps')
 if(!mapsReady)mapsReady=(async()=>{
  const response=await fetch('/api/maps',{cache:'no-store'})
  const {key}=response.ok?await response.json():{}
  if(!key)throw Error('config')
  await new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   const timeout=setTimeout(()=>reject(Error('timeout')),20000)
   window.fiorinoMapReady=()=>{clearTimeout(timeout);resolve()}
   script.onerror=()=>{clearTimeout(timeout);reject(Error('network'))}
   script.src='https://maps.googleapis.com/maps/api/js?'+new URLSearchParams({key,language:'pt-BR',region:'BR',loading:'async',callback:'fiorinoMapReady'})
   document.head.append(script)
  })
  return google.maps.importLibrary('maps')
 })().catch(e=>{mapsReady=null;throw e})
 return mapsReady
}
function openPoint(name,refresh){
 const dialog=$('#pointDialog')
 dialog.cleanup?.()
 const existing=clientPoint(name)
 let point=existing?{lat:existing.lat,lng:existing.lng}:null
 let map,closed=false,searchId=0
 dialog.innerHTML=`<div class="line"><h2 id="pointTitle">${esc(name)||'Novo cliente'}</h2><button class="plain" id="closePoint" aria-label="Fechar">✕</button></div>
 ${name?'':'<input id="clientName" aria-label="Nome do cliente" placeholder="Nome do cliente" autocorrect="off" autocomplete="off">'}
 <form id="pointSearch"><input type="search" aria-label="Pesquisar endereço" placeholder="Rua, número e cidade" required><button aria-label="Buscar endereço">Buscar</button></form>
 <div id="pointResults"></div>
 <div id="mapBox"><div id="clientMap"></div><div id="mapPin" hidden>${icon('pin')}</div></div>
 <small id="mapInfo" role="status">Carregando o Google Maps…</small>
 <button class="plain" id="useGPS">Usar minha localização</button>
 <div class="coords"><label>Latitude<input id="pointLat" type="text" placeholder="-23.55052"></label><label>Longitude<input id="pointLng" type="text" placeholder="-46.63331"></label></div>
 <small id="pointError" role="alert"></small>
 <button class="primary" id="savePoint">Salvar localização</button>`
 dialog.showModal()
 const info=$('#mapInfo'),error=$('#pointError'),results=$('#pointResults'),search=$('#pointSearch')
 const lat=$('#pointLat'),lng=$('#pointLng')
 const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180
 function mark(p,move=true){
  point=p
  lat.value=p.lat.toFixed(7)
  lng.value=p.lng.toFixed(7)
  error.textContent=''
  if(map){
   $('#mapPin').hidden=false
   if(move){map.setZoom(18);map.setCenter(p)}
  }
 }
 if(point)mark(point)
 function read(){
  const number=field=>field.value.trim()?Number(field.value.trim().replace(',','.')):NaN
  return {lat:number(lat),lng:number(lng)}
 }
 lat.onchange=lng.onchange=()=>{if(valid(read()))mark(read())}
 $('#closePoint').onclick=()=>dialog.close()
 dialog.cleanup=()=>{closed=true;map=null;dialog.replaceChildren();dialog.cleanup=null}
 dialog.onclose=()=>{if(!dialog.open)dialog.cleanup?.()}
 function fallback(message){
  if(closed)return
  $('#mapBox').hidden=true
  search.hidden=true
  info.textContent=message+' Você pode usar o GPS ou digitar as coordenadas.'
 }
 function mapFailed(){fallback('Mapa indisponível. Verifique a conexão e a chave do Google Maps.')}
 window.gm_authFailure=mapFailed
 if(!navigator.onLine)fallback('Sem internet.')
 else loadMapLibrary().then(lib=>{
  if(closed)return
  map=new lib.Map($('#clientMap'),{center:point||{lat:-14.23,lng:-51.92},zoom:point?18:4,streetViewControl:false,fullscreenControl:false,mapTypeControl:false,gestureHandling:'greedy',clickableIcons:false})
  $('#mapPin').hidden=!point
  info.textContent='Toque no local ou mova o mapa para ajustar o pin.'
  map.addListener('click',e=>{if(!closed&&e.latLng)mark(e.latLng.toJSON())})
  map.addListener('dragend',()=>{if(!closed)mark(map.getCenter().toJSON(),false)})
  map.addListener('idle',()=>{if(!closed&&point&&valid(read())&&document.activeElement!==lat&&document.activeElement!==lng)mark(map.getCenter().toJSON(),false)})
 }).catch(e=>e.message==='config'?fallback('Falta configurar a chave do Google Maps na Vercel.'):mapFailed())
 search.onsubmit=async e=>{
  e.preventDefault()
  if(!map)return
  const id=++searchId
  results.replaceChildren()
  error.textContent='Buscando…'
  try{
   const {Geocoder}=await google.maps.importLibrary('geocoding')
   const response=await new Geocoder().geocode({address:search.querySelector('input').value,region:'br'})
   if(closed||id!==searchId)return
   error.textContent=''
   for(const result of response.results.slice(0,5)){
    const button=document.createElement('button')
    button.textContent=result.formatted_address
    button.onclick=()=>{
     results.replaceChildren()
     mark(result.geometry.location.toJSON())
     info.textContent='Confira o pin e ajuste até a entrada do cliente.'
    }
    results.append(button)
   }
  }catch{if(!closed&&id===searchId)error.textContent='Endereço não encontrado. Confira o endereço e a conexão.'}
 }
 $('#useGPS').onclick=()=>{
  const fail=()=>{if(!closed)error.textContent='Não foi possível obter o GPS. Confira a permissão de localização.'}
  if(!navigator.geolocation)return fail()
  error.textContent='Obtendo localização…'
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(!closed){mark({lat:coords.latitude,lng:coords.longitude});error.textContent='Precisão aproximada de '+Math.round(coords.accuracy)+' m.'}
  },fail,{enableHighAccuracy:true,timeout:15000})
 }
 $('#savePoint').onclick=async()=>{
  const label=name||formatStops($('#clientName').value).trim()
  if(!label)return error.textContent='Digite o nome do cliente.'
  if(!name&&clientPoint(label))return error.textContent='Este cliente já tem localização. Selecione o nome na lista para editar.'
  const coords=read()
  if(!valid(coords))return error.textContent='Marque o local ou informe coordenadas válidas.'
  const old=data.locations
  data.locations={...old,['id:'+clientKey(label)]:{name:label,...coords}}
  $('#savePoint').disabled=true
  if(!await save()){data.locations=old;$('#savePoint').disabled=false;return}
  dialog.close()
  refresh()
  notice('Localização salva neste aparelho.')
 }
}
